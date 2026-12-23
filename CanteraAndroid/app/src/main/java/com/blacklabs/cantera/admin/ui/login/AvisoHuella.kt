package com.blacklabs.cantera.admin.ui.login

import android.content.Context
import android.hardware.biometrics.BiometricManager
import android.hardware.biometrics.BiometricPrompt
import android.os.Build
import android.os.CancellationSignal
import javax.crypto.Cipher

/**
 * Muestra el aviso de huella del sistema para desbloquear [cifrador].
 * [onError] recibe null si el usuario canceló, o el motivo (p. ej. demasiados intentos).
 */
fun pedirHuella(context: Context, cifrador: Cipher, onExito: (Cipher) -> Unit, onError: (String?) -> Unit) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return onError(null)
    val hilo = context.mainExecutor
    val aviso = BiometricPrompt.Builder(context)
        .setTitle("Entrar con huella")
        .setSubtitle("Cantera Admin")
        .setNegativeButton("Usar contraseña", hilo) { _, _ -> onError(null) }
        .apply {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                setAllowedAuthenticators(BiometricManager.Authenticators.BIOMETRIC_STRONG)
            }
        }
        .build()
    aviso.authenticate(
        BiometricPrompt.CryptoObject(cifrador), CancellationSignal(), hilo,
        object : BiometricPrompt.AuthenticationCallback() {
            override fun onAuthenticationSucceeded(result: BiometricPrompt.AuthenticationResult) {
                result.cryptoObject?.cipher?.let(onExito) ?: onError("No se pudo leer la huella.")
            }

            override fun onAuthenticationError(errorCode: Int, errString: CharSequence?) {
                val cancelado = errorCode == BiometricPrompt.BIOMETRIC_ERROR_USER_CANCELED ||
                    errorCode == BiometricPrompt.BIOMETRIC_ERROR_CANCELED
                onError(if (cancelado) null else errString?.toString() ?: "No se pudo leer la huella.")
            }
        },
    )
}
