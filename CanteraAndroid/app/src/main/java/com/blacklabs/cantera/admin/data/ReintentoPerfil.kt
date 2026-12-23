package com.blacklabs.cantera.admin.data

import com.google.firebase.firestore.FirebaseFirestoreException

/**
 * Cuándo volver a leer el perfil (`usuarios/{uid}`) si Firestore corta la escucha.
 * Igual que public/js/admin/comun/sesion.js del panel web.
 *
 * Las reglas siempre dejan leer el propio perfil, pero un rechazo pasajero (el token de sesión se renueva
 * justo cuando la conexión se reabre, p. ej. al volver de segundo plano) corta la escucha para siempre.
 * Antes de mostrar «Sin acceso» se renueva el token y se vuelve a escuchar unas veces.
 */
object ReintentoPerfil {
    /** Veces que se vuelve a intentar seguidas antes de dar el error por bueno. */
    const val REINTENTOS = 2

    /** Errores que pueden ser pasajeros, con el mismo nombre que en el panel web. */
    private val PASAJEROS = setOf("permission-denied", "unauthenticated", "unavailable")

    /** ¿Se vuelve a escuchar el perfil después del error [codigo]? [fallos] = intentos fallidos seguidos hasta ahora. */
    fun debeReintentar(codigo: String?, fallos: Int): Boolean = codigo in PASAJEROS && fallos < REINTENTOS

    /** Milisegundos que se espera antes del intento número [fallos] (0, 1…): 1.5 s y luego 3 s. */
    fun espera(fallos: Int): Long = 1500L * (fallos + 1)

    /** Código de un error de Firestore como lo nombra el panel web ("permission-denied"); null si no es de Firestore. */
    fun codigo(e: Throwable): String? =
        (e as? FirebaseFirestoreException)?.code?.name?.lowercase()?.replace('_', '-')
}
