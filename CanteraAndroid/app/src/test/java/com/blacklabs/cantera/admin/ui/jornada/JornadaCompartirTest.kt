package com.blacklabs.cantera.admin.ui.jornada

import com.blacklabs.cantera.admin.data.PartidoSemana
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.LocalDate

class JornadaCompartirTest {

    /** Domingo 8 de noviembre de 2026: el lunes es el 9 y el sábado el 14. */
    private val domingo = LocalDate.of(2026, 11, 8)

    private fun p(key: String, local: String, visitor: String?, torneo: String = "Liga Prueba") =
        PartidoSemana(key = key, local = local, visitor = visitor, torneoId = "t", nombreTorneo = torneo)

    @Test
    fun hora12() {
        assertEquals("3:00 pm", JornadaCompartir.hora12("15:00"))
        assertEquals("9:00 am", JornadaCompartir.hora12("09:00"))
        assertEquals("12:30 pm", JornadaCompartir.hora12("12:30"))
        assertEquals("10:50 pm", JornadaCompartir.hora12("22:50"))
    }

    @Test
    fun porDia_ordenaPorHoraYOmiteDiasVacios() {
        val d = JornadaCompartir.porDia(
            listOf(p("Martes-20:30", "C", "D"), p("Lunes-20:50", "A", null), p("Lunes-20:00", "E", "F")),
            domingo,
        )
        assertEquals(listOf("Lunes", "Martes"), d.dias.map { it.dia })
        assertEquals(LocalDate.of(2026, 11, 9), d.dias[0].fecha)
        assertEquals(listOf("20:00", "20:50"), d.dias[0].partidos.map { it.hora })
        assertEquals("Por definir", d.dias[0].partidos[1].visitor)
        assertEquals(3, d.total)
        assertEquals(listOf("Liga Prueba"), d.torneos)
    }

    @Test
    fun texto_unTorneo_vaArribaYNoEnCadaPartido() {
        val t = JornadaCompartir.texto(
            JornadaCompartir.porDia(listOf(p("Lunes-20:00", "Tigres", "Lobos"), p("Sábado-09:00", "Pumas", null)), domingo),
            "Fútbol rápido",
        )
        val esperado = """
            ⚽ JORNADA DE LA SEMANA · Fútbol rápido
            🏆 Liga Prueba
            Del lunes 9 al sábado 14 de noviembre

            📅 LUNES 9 DE NOVIEMBRE
            8:00 pm · Tigres vs Lobos

            📅 SÁBADO 14 DE NOVIEMBRE
            9:00 am · Pumas vs Por definir

            📍 La Cantera Indoor
            Tabla, resultados y partidos en vivo: https://cantera-indoor.web.app
        """.trimIndent()
        assertEquals(esperado, t)
    }

    @Test
    fun texto_variosTorneos_cadaPartidoLlevaSuTorneo() {
        val t = JornadaCompartir.texto(
            JornadaCompartir.porDia(listOf(p("Lunes-20:00", "A", "B", "Libre"), p("Lunes-20:50", "C", "D", "Veteranos")), domingo),
            "7 vs 7",
        )
        assertFalse(t.contains("🏆"))
        assertTrue(t.contains("8:00 pm · A vs B (Libre)"))
        assertTrue(t.contains("8:50 pm · C vs D (Veteranos)"))
        assertTrue(t.contains("Lunes 9 de noviembre"))
    }

    @Test
    fun texto_rangoEntreMeses() {
        // Semana del domingo 29 de noviembre: lunes 30 de noviembre, martes 1 de diciembre
        val t = JornadaCompartir.texto(
            JornadaCompartir.porDia(listOf(p("Lunes-20:00", "A", "B"), p("Martes-20:00", "C", "D")), LocalDate.of(2026, 11, 29)),
            "Fútbol rápido",
        )
        assertTrue(t.lines()[2], t.contains("Del lunes 30 de noviembre al martes 1 de diciembre"))
    }
}
