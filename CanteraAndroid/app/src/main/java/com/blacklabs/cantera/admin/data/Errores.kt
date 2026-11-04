package com.blacklabs.cantera.admin.data

import com.google.firebase.FirebaseNetworkException
import com.google.firebase.FirebaseTooManyRequestsException
import com.google.firebase.auth.FirebaseAuthInvalidCredentialsException
import com.google.firebase.auth.FirebaseAuthInvalidUserException
import com.google.firebase.auth.FirebaseAuthRecentLoginRequiredException
import com.google.firebase.auth.FirebaseAuthUserCollisionException
import com.google.firebase.auth.FirebaseAuthWeakPasswordException
import com.google.firebase.firestore.FirebaseFirestoreException

const val PASSWORD_MINIMO = 6

/** Mensaje entendible para los errores más comunes de Firebase. */
fun mensajeDeError(e: Throwable): String = when (e) {
    is FirebaseAuthWeakPasswordException -> "La contraseña debe tener al menos $PASSWORD_MINIMO caracteres."
    is FirebaseAuthUserCollisionException -> "Ya existe una cuenta con ese correo."
    is FirebaseAuthInvalidUserException -> "La cuenta no existe o está deshabilitada."
    is FirebaseAuthInvalidCredentialsException ->
        if (e.errorCode == "ERROR_INVALID_EMAIL") "El correo no es válido." else "La contraseña no es correcta."
    is FirebaseAuthRecentLoginRequiredException -> "Por seguridad, cierra sesión y vuelve a entrar antes de hacer este cambio."
    is FirebaseTooManyRequestsException -> "Demasiados intentos. Espera unos minutos."
    is FirebaseNetworkException -> "Sin conexión. Revisa tu internet."
    is FirebaseFirestoreException ->
        if (e.code == FirebaseFirestoreException.Code.PERMISSION_DENIED) "No tienes permiso para hacer esto."
        else e.message ?: "Error de la base de datos."
    else -> e.message ?: "Ocurrió un error."
}

/** Validación básica de correo antes de mandarlo a Firebase. */
fun correoValido(email: String) = Regex("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$").matches(email.trim())
