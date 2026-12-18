package com.blacklabs.cantera.admin.data

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** Mismos casos que scripts/contacto.test.mjs (public/js/public-index/contacto.js). Si cambias uno, cambia el otro. */
class ContactoTest {

    @Test
    fun `el telefono se limpia a 10 digitos, escrito como sea`() {
        assertEquals("6271234567", Contacto.limpiarTelefono("627 123 4567"))
        assertEquals("6271234567", Contacto.limpiarTelefono("(627) 123-45-67"))
        assertEquals("6271234567", Contacto.limpiarTelefono("+52 627 123 4567"))
        assertEquals("6271234567", Contacto.limpiarTelefono("+52 1 627 123 4567"))
        assertEquals("", Contacto.limpiarTelefono("123 4567"))
        assertEquals("", Contacto.limpiarTelefono("62712345678"))
        assertEquals("", Contacto.limpiarTelefono(""))
        assertEquals("", Contacto.limpiarTelefono(null))
    }

    @Test
    fun `vacio se vale, mal escrito no`() {
        assertNull(Contacto.errorTelefono(""))
        assertNull(Contacto.errorTelefono("   "))
        assertNull(Contacto.errorTelefono("627 123 4567"))
        assertTrue(Contacto.errorTelefono("12345")!!.contains("10 dígitos"))
    }

    @Test
    fun `de Firestore solo pasan 10 digitos`() {
        assertEquals("6271234567", Contacto.whatsappDe(mapOf("whatsapp" to "6271234567")))
        assertEquals("", Contacto.whatsappDe(mapOf("whatsapp" to "627 123 4567")))
        assertEquals("", Contacto.whatsappDe(mapOf("whatsapp" to 6271234567L)))
        assertEquals("", Contacto.whatsappDe(null))
    }

    @Test
    fun `formato bonito`() {
        assertEquals("627 123 4567", Contacto.telefonoBonito("6271234567"))
        assertEquals("", Contacto.telefonoBonito(""))
    }
}
