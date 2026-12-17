package com.blacklabs.cantera.admin.domain

/**
 * Formularios por pasos (los de más de 5 campos): a qué paso ir al tocar «Siguiente».
 * Espejo: public/js/admin/comun/formulario.js (siguientePaso). Pruebas: PasosFormularioTest.kt ↔ scripts/formulario.test.mjs.
 */
object PasosFormulario {
    /**
     * [error] es el primer error de todo el formulario y [pasoDelError] el paso de su campo (0 si no es de un
     * campo). Si el error es de este paso o de uno anterior, se queda (y regresa a ese paso); si es de uno
     * posterior o no hay error, avanza.
     */
    fun siguiente(paso: Int, total: Int, error: String?, pasoDelError: Int): Int = when {
        !error.isNullOrEmpty() && pasoDelError in 1..paso -> pasoDelError
        !error.isNullOrEmpty() && pasoDelError == 0 -> paso
        else -> minOf(paso + 1, total)
    }
}
