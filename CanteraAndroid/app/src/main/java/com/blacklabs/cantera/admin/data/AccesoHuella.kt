package com.blacklabs.cantera.admin.data

import android.content.Context
import android.content.SharedPreferences
import android.content.pm.PackageManager
import android.hardware.biometrics.BiometricManager
import android.os.Build
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import androidx.core.content.edit
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.withContext
import java.security.KeyFactory
import java.security.KeyPairGenerator
import java.security.KeyStore
import java.security.PrivateKey
import java.security.spec.MGF1ParameterSpec
import java.security.spec.X509EncodedKeySpec
import javax.crypto.Cipher
import javax.crypto.spec.OAEPParameterSpec
import javax.crypto.spec.PSource

/** Cifra la contraseña de modo que solo se pueda abrir con la huella. Es una interfaz para probar sin el Keystore. */
interface CifradorHuella {
    /** Crea una llave nueva (reemplaza la anterior) y cifra con ella. No pide la huella. */
    fun cifrar(texto: ByteArray): ByteArray

    /** Cifrador listo para que la huella lo desbloquee. Falla si la llave ya no sirve (p. ej. se registró otra huella). */
    fun paraAbrir(): Cipher

    fun borrar()
}

/**
 * Llave RSA en el Keystore del teléfono: la parte pública cifra sin pedir nada (al entrar o cambiar la contraseña) y
 * la privada, que nunca sale del Keystore, exige la huella en cada uso.
 * Android la anula si se registra una huella nueva o se quita el bloqueo de pantalla.
 */
class CifradorKeystore : CifradorHuella {
    private fun almacen() = KeyStore.getInstance(ALMACEN).apply { load(null) }

    override fun cifrar(texto: ByteArray): ByteArray {
        val publica = KeyPairGenerator.getInstance(KeyProperties.KEY_ALGORITHM_RSA, ALMACEN).apply {
            initialize(
                KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_DECRYPT)
                    .setKeySize(2048)
                    .setDigests(KeyProperties.DIGEST_SHA256, KeyProperties.DIGEST_SHA1)
                    .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_RSA_OAEP)
                    .setUserAuthenticationRequired(true)
                    .setInvalidatedByBiometricEnrollment(true)
                    .build()
            )
        }.generateKeyPair().public
        // Fuera del Keystore: ahí también la llave pública hereda la exigencia de huella en algunos Android
        val libre = KeyFactory.getInstance(publica.algorithm).generatePublic(X509EncodedKeySpec(publica.encoded))
        return Cipher.getInstance(TRANSFORMACION).run {
            init(Cipher.ENCRYPT_MODE, libre, OAEP)
            doFinal(texto)
        }
    }

    override fun paraAbrir(): Cipher {
        val privada = almacen().getKey(ALIAS, null) as? PrivateKey ?: error("No hay llave de huella")
        return Cipher.getInstance(TRANSFORMACION).apply { init(Cipher.DECRYPT_MODE, privada, OAEP) }
    }

    override fun borrar() = almacen().deleteEntry(ALIAS)

    private companion object {
        const val ALMACEN = "AndroidKeyStore"
        const val ALIAS = "acceso-huella"
        const val TRANSFORMACION = "RSA/ECB/OAEPWithSHA-256AndMGF1Padding"

        /** El Keystore usa SHA-1 en MGF1; hay que decirlo o lo cifrado fuera de él no se puede abrir. */
        val OAEP = OAEPParameterSpec("SHA-256", "MGF1", MGF1ParameterSpec.SHA1, PSource.PSpecified.DEFAULT)
    }
}

/**
 * Entrar con huella (solo Android 10 o más). Guarda en este teléfono el correo y la contraseña cifrada de
 * **una** cuenta: la última que lo activó. Las preferencias están fuera del respaldo (res/xml/data_extraction_rules.xml).
 */
class AccesoHuella(private val prefs: SharedPreferences, private val cifrador: CifradorHuella) {
    data class Credencial(val email: String, val password: String)

    private val _correo = MutableStateFlow(prefs.getString(CORREO, null))

    /** Correo de la cuenta que entra con huella en este teléfono; null si no hay. */
    val correo = _correo.asStateFlow()

    fun esDe(email: String) = _correo.value == normal(email)

    /** Activa la huella para esta cuenta, en lugar de la que hubiera. false si el teléfono no pudo. */
    suspend fun guardar(email: String, password: String): Boolean = withContext(Dispatchers.IO) {
        runCatching {
            val cifrada = Base64.encodeToString(cifrador.cifrar(password.toByteArray()), Base64.NO_WRAP)
            prefs.edit { putString(CORREO, normal(email)); putString(CLAVE, cifrada) }
            _correo.value = normal(email)
        }.onFailure { borrar() }.isSuccess
    }

    /** Tras entrar con contraseña o cambiarla: si esta cuenta ya usa la huella, guarda la contraseña vigente. */
    suspend fun actualizar(email: String, password: String) {
        if (esDe(email)) guardar(email, password)
    }

    suspend fun olvidar() = withContext(Dispatchers.IO) { borrar() }

    private fun borrar() {
        prefs.edit { clear() }
        _correo.value = null
        runCatching { cifrador.borrar() }
    }

    /** Cifrador para el aviso de huella; null (y se olvida la cuenta) si la llave ya no sirve. */
    suspend fun preparar(): Cipher? = withContext(Dispatchers.IO) {
        runCatching { cifrador.paraAbrir() }.onFailure { borrar() }.getOrNull()
    }

    /** Correo y contraseña guardados, con el [cifrador] que la huella ya desbloqueó. */
    suspend fun abrir(cifrador: Cipher): Credencial = withContext(Dispatchers.IO) {
        val email = prefs.getString(CORREO, null) ?: error("No hay huella guardada")
        val cifrada = prefs.getString(CLAVE, null) ?: error("No hay huella guardada")
        Credencial(email, String(cifrador.doFinal(Base64.decode(cifrada, Base64.NO_WRAP))))
    }

    companion object {
        private const val CORREO = "correo"
        private const val CLAVE = "clave"

        private fun normal(email: String) = email.trim().lowercase()

        lateinit var instance: AccesoHuella
            private set

        fun iniciar(context: Context) {
            instance = AccesoHuella(context.getSharedPreferences("huella", Context.MODE_PRIVATE), CifradorKeystore())
        }

        /** El teléfono tiene lector y al menos una huella registrada. Antes de Android 10 no hay forma vigente de saberlo. */
        fun disponible(context: Context): Boolean {
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return false
            val lector = context.getSystemService(BiometricManager::class.java) ?: return false
            val estado = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                lector.canAuthenticate(BiometricManager.Authenticators.BIOMETRIC_STRONG)
            } else {
                @Suppress("DEPRECATION")
                lector.canAuthenticate()
            }
            return estado == BiometricManager.BIOMETRIC_SUCCESS &&
                context.packageManager.hasSystemFeature(PackageManager.FEATURE_FINGERPRINT)
        }
    }
}
