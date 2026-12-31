package com.blacklabs.cantera.admin.data

import org.junit.Assert.assertEquals
import org.junit.Test
import java.time.LocalDate
import java.time.ZoneId
import java.time.ZonedDateTime

/** El id de semana debe coincidir con obtenerIdSemana() de la web (public/js/public-index/utils.js). */
class HorariosTest {

    private val zona = ZoneId.of("America/Mexico_City")
    private fun id(anio: Int, mes: Int, dia: Int, hora: Int = 12) =
        Horarios.semanaId(ZonedDateTime.of(anio, mes, dia, hora, 0, 0, 0, zona))

    @Test
    fun `toda la semana de domingo a sabado comparte id`() {
        // Domingo 1 a sábado 7 de noviembre de 2026
        (1..7).forEach { dia -> assertEquals("2026-W45", id(2026, 11, dia)) }
        assertEquals("2026-W46", id(2026, 11, 8))
    }

    @Test
    fun `la semana de Anio Nuevo no se parte`() {
        // Domingo 27/12/2026 a sábado 2/1/2027: todo es 2026-W53
        listOf(
            LocalDate.of(2026, 12, 27), LocalDate.of(2026, 12, 31),
            LocalDate.of(2027, 1, 1), LocalDate.of(2027, 1, 2),
        ).forEach { assertEquals("2026-W53", id(it.year, it.monthValue, it.dayOfMonth)) }
        // La siguiente semana empieza en W2 (W1 quedó dentro de 2026-W53)
        assertEquals("2027-W2", id(2027, 1, 3))
    }

    @Test
    fun `las semanas que no cruzan de anio conservan el id de siempre`() {
        assertEquals("2026-W8", id(2026, 2, 16))
        assertEquals("2026-W45", id(2026, 11, 4, hora = 0))
        assertEquals("2026-W45", id(2026, 11, 7, hora = 23))
    }

    @Test
    fun `domingo muestra el lunes`() {
        assertEquals("Lunes", Horarios.diaDeHoy(ZonedDateTime.of(2026, 11, 1, 12, 0, 0, 0, zona)))
        assertEquals("Sábado", Horarios.diaDeHoy(ZonedDateTime.of(2026, 11, 7, 12, 0, 0, 0, zona)))
    }

    @Test
    fun `ordenSemana compara bien semanas de uno y dos digitos y entre anios`() {
        val w5 = Horarios.ordenSemana("2026-W5")!!
        val w45 = Horarios.ordenSemana("2026-W45")!!
        val w53 = Horarios.ordenSemana("2026-W53")!!
        val sig = Horarios.ordenSemana("2027-W2")!!
        org.junit.Assert.assertTrue(w5 < w45 && w45 < w53 && w53 < sig)
        org.junit.Assert.assertNull(Horarios.ordenSemana("2026-W45_f7"))
        org.junit.Assert.assertNull(Horarios.ordenSemana("basura"))
    }

    @Test
    fun `semanaDeJornada solo reconoce las jornadas de su cancha`() {
        val rapido = Canchas.de(Cancha.RAPIDO)
        val f7 = Canchas.de("f7")
        assertEquals("2026-W45", Horarios.semanaDeJornada("2026-W45", rapido))
        org.junit.Assert.assertNull(Horarios.semanaDeJornada("2026-W45_f7", rapido))
        assertEquals("2026-W45", Horarios.semanaDeJornada("2026-W45_f7", f7))
        org.junit.Assert.assertNull(Horarios.semanaDeJornada("2026-W45", f7))
    }

    @Test fun `fecha de cada dia de la semana, de domingo a sabado`() {
        val jueves = java.time.ZonedDateTime.of(2026, 12, 10, 12, 0, 0, 0, java.time.ZoneId.of("America/Chihuahua"))
        org.junit.Assert.assertEquals(java.time.LocalDate.of(2026, 12, 7), Horarios.fechaDe("Lunes", jueves))
        org.junit.Assert.assertEquals(java.time.LocalDate.of(2026, 12, 12), Horarios.fechaDe("Sábado", jueves))
        // El domingo ya cuenta para la semana que empieza
        val domingo = java.time.ZonedDateTime.of(2026, 12, 13, 12, 0, 0, 0, java.time.ZoneId.of("America/Chihuahua"))
        org.junit.Assert.assertEquals(java.time.LocalDate.of(2026, 12, 14), Horarios.fechaDe("Lunes", domingo))
        org.junit.Assert.assertEquals("7 dic", Horarios.fechaCorta("Lunes", jueves))
    }

    @Test
    fun `horarios que ya pasaron en la semana`() {
        fun pasados(dia: Int, hora: Int, minuto: Int) = Horarios.pasados(ZonedDateTime.of(2026, 11, dia, hora, minuto, 0, 0, zona))
        val jueves = pasados(5, 18, 0)
        assertEquals(true, "Lunes-21:40" in jueves && "Jueves-18:00" in jueves)
        assertEquals(false, "Jueves-18:50" in jueves || "Viernes-15:00" in jueves)
        assertEquals(9 + 8 + 8 + 4, jueves.size)
        assertEquals(0, pasados(1, 23, 0).size) // domingo: empieza la semana
        assertEquals(true, "Sábado-09:00" in pasados(7, 9, 5))
    }
}
