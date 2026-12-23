package com.blacklabs.cantera.admin.data

import android.app.Application
import android.content.Context
import androidx.test.core.app.ApplicationProvider
import androidx.test.ext.junit.runners.AndroidJUnit4
import kotlinx.coroutines.runBlocking
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.annotation.Config
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey

/** Cuenta que entra con huella. El Keystore se cambia por una llave de prueba: aquí no se pide ninguna huella. */
@RunWith(AndroidJUnit4::class)
@Config(application = Application::class, sdk = [35])
class AccesoHuellaTest {
    private class CifradorPrueba : CifradorHuella {
        var llave: SecretKey? = null
        var falla = false

        override fun cifrar(texto: ByteArray): ByteArray {
            if (falla) error("sin Keystore")
            llave = KeyGenerator.getInstance("AES").generateKey()
            return Cipher.getInstance(MODO).run { init(Cipher.ENCRYPT_MODE, llave); doFinal(texto) }
        }

        override fun paraAbrir(): Cipher =
            Cipher.getInstance(MODO).apply { init(Cipher.DECRYPT_MODE, llave ?: error("llave anulada")) }

        override fun borrar() { llave = null }

        private companion object { const val MODO = "AES/ECB/PKCS5Padding" }
    }

    private val prefs = ApplicationProvider.getApplicationContext<Context>().getSharedPreferences("huella", Context.MODE_PRIVATE)
    private val cifrador = CifradorPrueba()
    private val huella = AccesoHuella(prefs, cifrador)

    private suspend fun leer() = huella.preparar()?.let { huella.abrir(it) }

    @Test
    fun `guarda la contraseña cifrada y la recupera`() = runBlocking {
        assertNull(huella.correo.value)
        assertTrue(huella.guardar(" Ana@Correo.com ", "sécreta1"))
        assertEquals("ana@correo.com", huella.correo.value)
        assertFalse(prefs.all.values.any { "sécreta1" in it.toString() })
        assertEquals(AccesoHuella.Credencial("ana@correo.com", "sécreta1"), leer())
        // Sigue ahí al volver a abrir la app
        assertEquals("ana@correo.com", AccesoHuella(prefs, cifrador).correo.value)
    }

    @Test
    fun `al cambiar la contraseña solo se actualiza la cuenta que usa la huella`() = runBlocking {
        huella.actualizar("ana@correo.com", "uno111")
        assertNull(huella.correo.value)
        huella.guardar("ana@correo.com", "uno111")
        huella.actualizar("beto@correo.com", "otra22")
        assertEquals("uno111", leer()?.password)
        huella.actualizar("ANA@correo.com", "dos222")
        assertEquals("dos222", leer()?.password)
    }

    @Test
    fun `si la llave se anula se olvida la cuenta`() = runBlocking {
        huella.guardar("ana@correo.com", "uno111")
        cifrador.llave = null
        assertNull(huella.preparar())
        assertNull(huella.correo.value)
        assertTrue(prefs.all.isEmpty())
    }

    @Test
    fun `si no se puede cifrar no queda nada guardado`() = runBlocking {
        huella.guardar("ana@correo.com", "uno111")
        cifrador.falla = true
        assertFalse(huella.guardar("ana@correo.com", "dos222"))
        assertNull(huella.correo.value)
        assertTrue(prefs.all.isEmpty())
    }
}
