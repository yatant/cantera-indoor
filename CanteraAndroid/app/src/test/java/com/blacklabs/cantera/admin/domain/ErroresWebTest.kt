package com.blacklabs.cantera.admin.domain

import org.junit.Assert.assertEquals
import org.junit.Test

/** Mismos casos que «agrupa el mismo error de varios días» en scripts/errores-web.test.mjs. */
class ErroresWebTest {
    private fun d(id: String, dia: String, mensaje: String, veces: Long, navegador: String = "Chrome") = ErrorWebDia(id, dia, mensaje, "o", "/", navegador, veces)

    @Test
    fun `agrupa el mismo error de varios dias, el mas reciente primero`() {
        val r = ErroresWeb.agrupar(listOf(d("1", "2026-12-01", "A", 2, "Safari"), d("2", "2026-12-03", "A", 1), d("3", "2026-12-02", "B", 9)))
        assertEquals(
            listOf(
                ErrorWeb(listOf("2", "1"), "A", "o", "/", "Chrome", 3, 2, "2026-12-03"),
                ErrorWeb(listOf("3"), "B", "o", "/", "Chrome", 9, 1, "2026-12-02"),
            ),
            r,
        )
    }

    @Test
    fun `lee el documento`() {
        val m = mapOf("dia" to "2026-12-01", "mensaje" to "A", "origen" to "o", "pagina" to "/", "navegador" to "Safari", "veces" to 2L, "version" to "x")
        assertEquals(d("1", "2026-12-01", "A", 2, "Safari"), ErrorWebDia.de("1", m))
    }
}
