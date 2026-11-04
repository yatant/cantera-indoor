package com.blacklabs.cantera.admin.data

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Test

class ResumenWebTest {

    @Test
    fun `el resumen solo lleva el anio de nacimiento y las estadisticas como Long`() {
        val j = Jugador("x", "ANA", "2010-05-17", partidos = 3, goles = 5, faltas = 1, torneos = 1, campeonatos = 0, campeonGoleador = 1)
        val esperado = mapOf(
            "nombre" to "ANA", "anioNacimiento" to 2010L,
            "partidos" to 3L, "goles" to 5L, "faltas" to 1L,
            "torneos" to 1L, "campeonatos" to 0L, "campeonGoleador" to 1L,
        )
        assertEquals(esperado, j.resumenWeb())
    }

    @Test
    fun `sin fecha de nacimiento no lleva anio`() {
        assertFalse("anioNacimiento" in Jugador("x", "BETO").resumenWeb())
    }
}
