package com.blacklabs.cantera.admin.domain

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/** Espejo de scripts/paginas.test.mjs: mismos casos. */
class PaginasTest {
    @Test
    fun `primero las vivas y luego las cargadas sin repetir`() {
        val r = Paginas.unir(listOf("n", "a", "b"), listOf("a", "b", "c", "c", "d")) { it }
        assertEquals(listOf("n", "a", "b", "c", "d"), r)
    }

    @Test
    fun `una entrada empujada fuera de la pagina en vivo no se pierde`() {
        // Al pedir más, la página en vivo era [a, b]; después entró «n» y «b» salió de la página en vivo
        val r = Paginas.unir(listOf("n", "a"), listOf("a", "b", "c")) { it }
        assertEquals(listOf("n", "a", "b", "c"), r)
    }

    @Test
    fun `hay mas solo si la pagina llego llena`() {
        assertTrue(Paginas.hayMas(100))
        assertFalse(Paginas.hayMas(99))
        assertTrue(Paginas.hayMas(3, tam = 3))
    }
}
