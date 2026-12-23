package com.blacklabs.cantera.admin.domain

/**
 * Historiales por páginas con cursor (bitácora): la primera página llega en vivo y las anteriores se
 * piden una sola vez con startAfter, así «Cargar más» lee solo las nuevas (no vuelve a leer todo).
 * Espejo de public/js/admin/comun/paginas.js (mismos casos en PaginasTest.kt y scripts/paginas.test.mjs).
 */
object Paginas {
    /** Entradas por página. */
    const val TAM_PAGINA = 100

    /**
     * Lista completa: primero las de la página en vivo y después las ya cargadas que no estén en ella
     * (por id, sin repetir). Las cargadas incluyen las que estaban en vivo al pedir más, para que no se
     * pierdan si entran nuevas y las empujan fuera de la primera página.
     */
    fun <T> unir(vivas: List<T>, cargadas: List<T>, id: (T) -> String): List<T> {
        val ids = vivas.map(id).toMutableSet()
        return vivas + cargadas.filter { ids.add(id(it)) }
    }

    /** Hay más si la página llegó llena. */
    fun hayMas(recibidas: Int, tam: Int = TAM_PAGINA) = recibidas >= tam
}
