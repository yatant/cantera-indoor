package com.blacklabs.cantera.admin.data

import android.util.Log
import com.google.firebase.database.FirebaseDatabase
import com.google.firebase.database.ServerValue

/**
 * Sube `versiones/{clave}` en Realtime Database (= hora del servidor) después de guardar torneos o jornadas.
 * La web pública y la TV la escuchan (no cobra por lectura) y, si no cambió desde la última vez, muestran su
 * copia local sin volver a pagar las lecturas de Firestore. Espejo de avisarCambio (liga.js) y
 * public-index/versiones.js.
 *
 * No espera respuesta ni falla: sin conexión Realtime Database la manda al volver, y lo peor es que la web
 * tarde unas horas (MAX_COPIA_MS) en ver el cambio.
 */
object Versiones {
    const val TORNEOS = "torneos"
    const val JORNADAS = "jornadas"

    fun subir(vararg claves: String) {
        claves.toSet().forEach { clave ->
            runCatching {
                FirebaseDatabase.getInstance().getReference("versiones").child(clave).setValue(ServerValue.TIMESTAMP)
                    .addOnFailureListener { Log.w("Versiones", "No se subió la versión $clave", it) }
            }.onFailure { Log.w("Versiones", "No se subió la versión $clave", it) }
        }
    }
}
