package com.blacklabs.cantera.admin.data

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class ResumenWebTest {

    @Test
    fun `el resumen solo lleva el anio de nacimiento y las estadisticas como Long`() {
        val j = Jugador("x", "ANA", 2010, partidos = 3, goles = 5, faltas = 1, torneos = 1, campeonatos = 0, campeonGoleador = 1)
        val esperado = mapOf(
            "nombre" to "ANA", "anioNacimiento" to 2010L,
            "partidos" to 3L, "goles" to 5L, "faltas" to 1L,
            "torneos" to 1L, "campeonatos" to 0L, "campeonGoleador" to 1L, "mvp" to 0L,
        )
        assertEquals(esperado, j.resumenWeb())
    }

    @Test
    fun `sin fecha de nacimiento no lleva anio`() {
        assertFalse("anioNacimiento" in Jugador("x", "BETO").resumenWeb())
    }

    @Test
    fun `lee el anio del formato nuevo`() {
        val j = jugadorFrom("x", mapOf("nombre" to "ANA", "anioNacimiento" to 2012L))
        assertEquals(2012, j.anioNacimiento)
        assertFalse(j.tieneFechaCompleta)
    }

    @Test
    fun `del formato anterior saca el anio y marca la fecha completa para borrarla`() {
        val j = jugadorFrom("x", mapOf("nombre" to "ANA", "fechaNacimiento" to "2010-05-17"))
        assertEquals(2010, j.anioNacimiento)
        assertTrue(j.tieneFechaCompleta)
        assertEquals(2010L, j.resumenWeb()["anioNacimiento"])
    }

    @Test
    fun `la edad es la que cumple este anio`() {
        val anio = java.time.LocalDate.now().year
        assertEquals(14, Jugador("x", "ANA", anio - 14).edad)
        assertNull(Jugador("x", "BETO").edad)
    }
}
