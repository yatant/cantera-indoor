package com.blacklabs.cantera.admin.data

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/** Códigos de barras de la cámara. Mismos casos que scripts/codigos.test.mjs (web). */
class CodigosTest {
    private fun p(id: String, codigo: String) = Producto(id = id, nombre = id, categoria = "", codigo = codigo)

    @Test
    fun `un UPC-A leido como EAN-13 pierde el 0 de mas`() {
        assertEquals("012345678905", Codigos.leido("0012345678905"))
        assertEquals("7501055300075", Codigos.leido(" 7501055300075 "))
        assertEquals("ABC-1", Codigos.leido("ABC-1"))
        assertEquals("", Codigos.leido(null))
    }

    @Test
    fun `encuentra el producto con o sin el 0 inicial`() {
        val l = listOf(p("a", ""), p("b", "012345678905"), p("c", "0099999999999"))
        assertEquals("b", Codigos.producto(l, "0012345678905")?.id)
        assertEquals("b", Codigos.producto(l, "012345678905")?.id)
        assertEquals("c", Codigos.producto(l, "099999999999")?.id)
        assertNull(Codigos.producto(l, "7501055300075"))
        assertNull(Codigos.producto(l, ""))
    }
}
