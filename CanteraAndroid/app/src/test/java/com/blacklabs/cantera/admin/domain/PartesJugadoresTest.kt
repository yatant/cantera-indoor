package com.blacklabs.cantera.admin.domain

import org.junit.Assert.assertEquals
import org.junit.Test

/** Mismos casos que scripts/partes-jugadores.test.mjs. */
class PartesJugadoresTest {

    @Test
    fun `la parte sale de la primera letra del id`() {
        assertEquals(4, PartesJugadores.PARTES)
        listOf("0abc", "9x", "Aq", "F1").forEach { assertEquals(it, 0, PartesJugadores.parte(it)) }
        listOf("G", "M2", "U9").forEach { assertEquals(it, 1, PartesJugadores.parte(it)) }
        listOf("V", "Z", "a", "k0").forEach { assertEquals(it, 2, PartesJugadores.parte(it)) }
        listOf("l", "q", "z").forEach { assertEquals(it, 3, PartesJugadores.parte(it)) }
    }

    @Test
    fun `un id raro o vacio va a la parte 0`() {
        listOf("", null, "_x", "-a", "ñ", "é").forEach { assertEquals(it.toString(), 0, PartesJugadores.parte(it)) }
    }

    @Test
    fun `nombres de los documentos`() {
        assertEquals("jugadores_2", PartesJugadores.idParte(2))
        assertEquals(listOf("jugadores_0", "jugadores_1", "jugadores_2", "jugadores_3"), PartesJugadores.idsPartes())
        assertEquals("jugadores_3", PartesJugadores.idParteDe("zz"))
    }

    @Test
    fun `repartir y unir regresan lo mismo`() {
        val mapa = mapOf(
            "A1" to mapOf("nombre" to "UNO"), "H2" to mapOf("nombre" to "DOS"), "b3" to mapOf("nombre" to "TRES"),
            "x4" to mapOf("nombre" to "CUATRO"), "C5" to mapOf("nombre" to "CINCO"),
        )
        val partes = PartesJugadores.repartir(mapa)
        assertEquals(4, partes.size)
        assertEquals(setOf("A1", "C5"), partes[0].keys)
        assertEquals(setOf("H2"), partes[1].keys)
        assertEquals(setOf("b3"), partes[2].keys)
        assertEquals(setOf("x4"), partes[3].keys)
        assertEquals(mapa, PartesJugadores.unir(partes))
        assertEquals(listOf(0, 0, 0, 0), PartesJugadores.repartir(emptyMap<String, Any>()).map { it.size })
        assertEquals(mapOf("a" to 1), PartesJugadores.unir(listOf(null, mapOf("a" to 1), "x")))
    }

    @Test
    fun `ids automaticos quedan parejos entre las partes`() {
        val letras = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz"
        val cuenta = IntArray(4)
        letras.forEach { cuenta[PartesJugadores.parte("${it}resto")]++ }
        assertEquals(listOf(16, 15, 16, 15), cuenta.toList())
    }

    @Test
    fun `ocupacion total y porcentaje de la parte mas llena`() {
        assertEquals(PartesJugadores.Ocupacion(0, listOf(0, 0, 0, 0), 0, 18000), PartesJugadores.ocupacion(emptyList()))
        val ids = (0 until 900).map { "A$it" } + (0 until 450).map { "z$it" }
        val o = PartesJugadores.ocupacion(ids)
        assertEquals(1350, o.total)
        assertEquals(listOf(900, 0, 0, 450), o.porParte)
        assertEquals(20, o.porcentaje)
    }

    @Test
    fun `texto de ocupacion para el contador`() {
        assertEquals("Espacio usado: 7 % · caben ~18,000", PartesJugadores.textoOcupacion(PartesJugadores.Ocupacion(10, listOf(), 7)))
        assertEquals(
            "Espacio casi lleno (80 %): hay que agregar partes al resumen",
            PartesJugadores.textoOcupacion(PartesJugadores.Ocupacion(10, listOf(), 80)),
        )
    }
}
