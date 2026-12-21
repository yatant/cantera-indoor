package com.blacklabs.cantera.admin.domain

import com.blacklabs.cantera.admin.domain.Cedula.EquipoCedula
import com.blacklabs.cantera.admin.domain.Cedula.JugadorCedula
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.security.MessageDigest

/** Mismos casos que scripts/cedula.test.mjs del panel. */
class CedulaTest {

    private val local = EquipoCedula("Tigres", listOf(JugadorCedula("Ana"), JugadorCedula("Juan", "Suspendido: roja contra Pumas")))
    private val visitor = EquipoCedula("Lobos", listOf(JugadorCedula("Leo")))
    private fun html(v: EquipoCedula? = visitor) = Cedula.html("Liga <A>", "Fútbol 7 vs 7", "2026-12-21", "18:00", local, v)

    @Test
    fun `encabezado, plantillas con suspendidos marcados y renglones extra`() {
        val h = html()
        assertTrue(h.startsWith("<!doctype html>"))
        assertTrue(h.contains("<p><b>Liga &lt;A&gt;</b> · Fútbol 7 vs 7</p>"))
        assertTrue(h.contains("<p>lunes 21 de diciembre · 18:00 · <b>Tigres</b> vs <b>Lobos</b></p>"))
        assertTrue(h.contains("<tr class=\"x\"><td>2</td><td>Juan <span class=\"s\">SUSPENDIDO: ROJA CONTRA PUMAS</span></td>"))
        assertEquals(3, Cedula.RENGLONES_EXTRA)
        assertEquals(2 + 3 + 1 + 3, Regex("<tr>|<tr class=\"x\">").findAll(h).count() - 2)
        assertTrue(h.contains("<td>5</td><td></td>"))
        assertTrue(h.contains("Marcador final: Tigres ______ – ______ Lobos"))
    }

    @Test
    fun `sin rival sale Por definir`() {
        val h = html(null)
        assertTrue(h.contains("<b>Tigres</b> vs <b>Por definir</b>"))
        assertTrue(h.contains("<h2>Por definir</h2>"))
    }

    @Test
    fun `el HTML es identico al del panel (huella)`() {
        val huella = MessageDigest.getInstance("SHA-256").digest(html().toByteArray()).joinToString("") { "%02x".format(it) }.take(16)
        assertEquals("7d3267f66d73f568", huella)
    }
}
