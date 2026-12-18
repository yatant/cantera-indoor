package com.blacklabs.cantera.admin.domain

/**
 * Cuántas lecturas cobra Firestore (aprox.) por cada respuesta. Lógica pura, sin Firebase.
 * Espejo de public/js/admin/comun/lecturas-calc.js (mismos casos en LecturasTest.kt y scripts/lecturas.test.mjs).
 *
 * - Lo que sale de la copia local no cuesta.
 * - Un documento suelto cuesta 1 cada vez que llega del servidor.
 * - Una consulta cuesta todos sus documentos (mínimo 1 aunque venga vacía) la primera vez que llega del
 *   servidor, o la primera después de verse de la copia local (al reabrir); luego, solo los que cambiaron.
 *   Si se reabre antes de 30 min Firestore cobra solo lo que cambió: la cuenta es una cota superior.
 */
object Lecturas {
    /** [anteriorDesdeCache]: la respuesta anterior de esta escucha venía de la copia local (null = es la primera). */
    fun de(
        desdeCache: Boolean,
        esConsulta: Boolean,
        anteriorDesdeCache: Boolean? = null,
        tamano: Int = 0,
        cambios: Int = 0,
    ): Int = when {
        desdeCache -> 0
        !esConsulta -> 1
        anteriorDesdeCache == null || anteriorDesdeCache -> maxOf(1, tamano)
        else -> cambios
    }

    /** Suma por módulo; [resumen] agrega el total. */
    class Medidor {
        private val cuenta = linkedMapOf<String, Int>()

        @Synchronized
        fun sumar(modulo: String, n: Int) {
            if (n > 0) cuenta[modulo] = (cuenta[modulo] ?: 0) + n
        }

        @Synchronized
        fun resumen(): Map<String, Int> = cuenta + ("total" to cuenta.values.sum())
    }
}
