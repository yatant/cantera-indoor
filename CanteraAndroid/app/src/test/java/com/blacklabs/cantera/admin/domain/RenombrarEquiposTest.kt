package com.blacklabs.cantera.admin.domain

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class RenombrarEquiposTest {

    private val r = RenombrarEquipos(mapOf("TIGRES" to "TIGRES FC"))

    @Test
    fun `renombra local, visitante y ganador por shootouts conservando los demas campos`() {
        val games = listOf(
            mapOf(
                "local" to mapOf("nombre" to "Tigres", "jugadores" to listOf(mapOf("nombre" to "Ana", "goles" to 2L))),
                "visitor" to mapOf("nombre" to "LEONES", "jugadores" to emptyList<Any>()),
                "ganadorShootouts" to "tigres",
                "timestamp" to "2026-11-01T20:00:00Z",
            ),
        )
        val esperado = listOf(
            mapOf(
                "local" to mapOf("nombre" to "TIGRES FC", "jugadores" to listOf(mapOf("nombre" to "Ana", "goles" to 2L))),
                "visitor" to mapOf("nombre" to "LEONES", "jugadores" to emptyList<Any>()),
                "ganadorShootouts" to "TIGRES FC",
                "timestamp" to "2026-11-01T20:00:00Z",
            ),
        )
        assertEquals(esperado, r.games(games))
    }

    @Test
    fun `renombra la liguilla en sus dos formatos de ronda`() {
        val config = mapOf(
            "rondaActual" to "Semifinales",
            "equiposEnJuego" to listOf("TIGRES", "LEONES"),
            "equiposClasificados" to listOf("PUMAS", "TIGRES", "LEONES"),
            "campeon" to null,
            "rondas" to mapOf(
                "Cuartos de Final" to listOf(mapOf("local" to "TIGRES", "visitante" to "OSOS", "ganador" to "TIGRES")),
                "Semifinales" to mapOf(
                    "partidos" to listOf(mapOf("local" to "PUMAS", "visitante" to "TIGRES")),
                    "equiposEsperando" to listOf("TIGRES"),
                ),
            ),
        )
        val res = r.configLiguilla(config) as Map<*, *>
        assertEquals("Semifinales", res["rondaActual"])
        assertEquals(listOf("TIGRES FC", "LEONES"), res["equiposEnJuego"])
        assertEquals(listOf("PUMAS", "TIGRES FC", "LEONES"), res["equiposClasificados"])
        assertEquals(null, res["campeon"])
        val rondas = res["rondas"] as Map<*, *>
        assertEquals(listOf(mapOf("local" to "TIGRES FC", "visitante" to "OSOS", "ganador" to "TIGRES FC")), rondas["Cuartos de Final"])
        assertEquals(
            mapOf("partidos" to listOf(mapOf("local" to "PUMAS", "visitante" to "TIGRES FC")), "equiposEsperando" to listOf("TIGRES FC")),
            rondas["Semifinales"],
        )
    }

    @Test
    fun `en la jornada solo cambia los partidos del mismo torneo`() {
        val partidos = mapOf(
            "Lunes-18:00" to mapOf("local" to mapOf("nombre" to "TIGRES"), "visitor" to mapOf("nombre" to "LEONES"), "torneoId" to "t1", "status" to "finalizado"),
            "Lunes-18:50" to mapOf("local" to mapOf("nombre" to "TIGRES"), "visitor" to mapOf("nombre" to "OSOS"), "torneoId" to "otro"),
        )
        val res = r.partidosJornada(partidos, "t1") as Map<*, *>
        assertEquals(
            mapOf("local" to mapOf("nombre" to "TIGRES FC"), "visitor" to mapOf("nombre" to "LEONES"), "torneoId" to "t1", "status" to "finalizado"),
            res["Lunes-18:00"],
        )
        assertEquals(partidos["Lunes-18:50"], res["Lunes-18:50"])
    }

    @Test
    fun `intercambiar dos nombres se aplica a la vez`() {
        val swap = RenombrarEquipos(mapOf("A" to "B", "B" to "A"))
        assertEquals(listOf("B", "A", "C"), swap.configLiguilla(mapOf("equiposEnJuego" to listOf("A", "B", "C"))).let { (it as Map<*, *>)["equiposEnJuego"] })
    }

    @Test
    fun `sin renombres o con el mismo nombre no hace nada`() {
        assertTrue(RenombrarEquipos(emptyMap()).vacio)
        assertTrue(RenombrarEquipos(mapOf("A" to "A")).vacio)
    }

    // ---------- registrar ----------

    private val guardados = setOf("A", "B")

    @Test
    fun `registrar acumula y olvida renombres`() {
        var m = RenombrarEquipos.registrar(emptyMap(), guardados, actual = "A", nuevo = "X")
        assertEquals(mapOf("A" to "X"), m)
        m = RenombrarEquipos.registrar(m, guardados, actual = "X", nuevo = "Y")
        assertEquals(mapOf("A" to "Y"), m)
        m = RenombrarEquipos.registrar(m, guardados, actual = "Y", nuevo = "A")
        assertEquals(emptyMap<String, String>(), m)
    }

    @Test
    fun `registrar ignora equipos nuevos aunque tomen un nombre guardado`() {
        assertEquals(emptyMap<String, String>(), RenombrarEquipos.registrar(emptyMap(), guardados, actual = "NUEVO", nuevo = "Z"))
        // A se renombró a X y un equipo nuevo se llamó A: renombrar ese nuevo no toca el renombre de A
        val m = mapOf("A" to "X")
        assertEquals(m, RenombrarEquipos.registrar(m, guardados, actual = "A", nuevo = "Z"))
    }

    @Test
    fun `registrar permite intercambiar nombres con un paso intermedio`() {
        var m = RenombrarEquipos.registrar(emptyMap(), guardados, "A", "TMP")
        m = RenombrarEquipos.registrar(m, guardados, "B", "A")
        m = RenombrarEquipos.registrar(m, guardados, "TMP", "B")
        assertEquals(mapOf("A" to "B", "B" to "A"), m)
    }
}
