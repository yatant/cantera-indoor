package com.blacklabs.cantera.admin.data

import org.junit.Assert.assertEquals
import org.junit.Test

class MasVendidosTest {

    private fun p(id: String, vendidos: Long?) = Producto(id, nombre = id.uppercase(), vendidos = vendidos)

    @Test
    fun `ordena por piezas vendidas y empata por nombre`() {
        val r = MasVendidos.de(listOf(p("c", 5), p("a", 9), p("b", 5)), cuantos = 3)
        assertEquals(listOf("a", "b", "c"), r.map { it.id })
    }

    @Test
    fun `toma solo los primeros`() {
        val productos = (1..30).map { p("p$it", it.toLong()) }
        val r = MasVendidos.de(productos)
        assertEquals(MasVendidos.CUANTOS, r.size)
        assertEquals("p30", r.first().id)
    }

    @Test
    fun `si hay pocos con ventas completa con los demas por nombre`() {
        val r = MasVendidos.de(listOf(p("z", null), p("y", 0), p("x", 3), p("w", null)), cuantos = 3)
        assertEquals(listOf("x", "w", "y"), r.map { it.id })
    }

    @Test
    fun `suma las piezas de varios resumenes mensuales`() {
        val r = MasVendidos.unidadesDeResumenes(
            listOf(
                mapOf("productos" to mapOf("coca" to mapOf("unidades" to 4L, "cent" to 8000L), "agua" to mapOf("unidades" to 1L))),
                mapOf("productos" to mapOf("coca" to mapOf("unidades" to 2L), "chips" to mapOf("unidades" to 0L))),
                mapOf("numTickets" to 3L),
            ),
        )
        assertEquals(mapOf("coca" to 6L, "agua" to 1L), r)
    }
}
