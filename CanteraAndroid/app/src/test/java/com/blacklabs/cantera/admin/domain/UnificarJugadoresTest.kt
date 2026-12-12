package com.blacklabs.cantera.admin.domain

import com.blacklabs.cantera.admin.domain.UnificarJugadores.Quien
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertSame
import org.junit.Assert.assertTrue
import org.junit.Test

/** Espejo de scripts/unificar.test.mjs: mismos casos. Firestore entrega los números como Long. */
class UnificarJugadoresTest {
    private val queda = Quien("a", "JOSÉ LUIS RAMÍREZ")
    private val quita = Quien("b", "JOSE LUIS RAMIRES")

    @Test
    fun `sumar fichas conserva el anio de quien queda o el del otro`() {
        assertEquals(
            mapOf("partidos" to 5L, "goles" to 6L, "faltas" to 1L, "torneos" to 1L, "campeonatos" to 0L, "campeonGoleador" to 0L, "mvp" to 1L, "anioNacimiento" to 1995L),
            UnificarJugadores.sumarFichas(
                mapOf("partidos" to 3L, "goles" to 2L, "mvp" to 1L, "anioNacimiento" to 1995L),
                mapOf("partidos" to 2L, "goles" to 4L, "faltas" to 1L, "torneos" to 1L, "anioNacimiento" to 1996L),
            ),
        )
        assertEquals(1990L, UnificarJugadores.sumarFichas(mapOf("partidos" to 1L), mapOf("anioNacimiento" to 1990L))["anioNacimiento"])
    }

    @Test
    fun `en un torneo plantillas partidos y MVP pasan a quien queda y los repetidos se juntan`() {
        val equipos = listOf(
            mapOf("nombre" to "PORCINOS", "jugadores" to listOf(mapOf("nombre" to "JOSE LUIS RAMIRES", "jugadorId" to "b"), mapOf("nombre" to "OTRO", "jugadorId" to "c"))),
            mapOf("nombre" to "CUATIZA", "jugadores" to listOf(mapOf("nombre" to "JOSÉ LUIS RAMÍREZ", "jugadorId" to "a"), mapOf("nombre" to "JOSE LUIS RAMIRES", "jugadorId" to "b"))),
        )
        val games = listOf(
            mapOf(
                "timestamp" to "t1",
                "local" to mapOf("nombre" to "PORCINOS", "jugadores" to listOf(mapOf("nombre" to "JOSE LUIS RAMIRES", "jugadorId" to "b", "goles" to 2L), "JOSE LUIS RAMIRES")),
                "visitor" to mapOf("nombre" to "X", "jugadores" to listOf(mapOf("nombre" to "JOSE LUIS RAMIRES", "goles" to 1L))),
                "mvp" to mapOf("nombre" to "JOSE LUIS RAMIRES", "equipo" to "PORCINOS", "jugadorId" to "b"),
            ),
            mapOf(
                "timestamp" to "t2",
                "local" to mapOf("nombre" to "CUATIZA", "jugadores" to listOf(mapOf("nombre" to "JOSÉ LUIS RAMÍREZ", "jugadorId" to "a", "goles" to 1L), mapOf("nombre" to "JOSE LUIS RAMIRES", "jugadorId" to "b", "goles" to 2L, "faltas" to 1L))),
                "visitor" to mapOf("nombre" to "Y", "jugadores" to emptyList<Any>()),
            ),
        )
        val r = UnificarJugadores.enTorneo(equipos, games, quita, queda)
        assertTrue(r.cambio)
        val a = mapOf("nombre" to "JOSÉ LUIS RAMÍREZ", "jugadorId" to "a")
        assertEquals(listOf(a, mapOf("nombre" to "OTRO", "jugadorId" to "c")), (r.equipos[0] as Map<*, *>)["jugadores"])
        assertEquals(listOf(a), (r.equipos[1] as Map<*, *>)["jugadores"])
        val g0 = r.games[0] as Map<*, *>
        assertEquals(listOf(a + ("goles" to 2L)), (g0["local"] as Map<*, *>)["jugadores"])
        assertEquals(listOf(mapOf("nombre" to "JOSE LUIS RAMIRES", "goles" to 1L)), (g0["visitor"] as Map<*, *>)["jugadores"])
        assertEquals(mapOf("nombre" to "JOSÉ LUIS RAMÍREZ", "equipo" to "PORCINOS", "jugadorId" to "a"), g0["mvp"])
        assertEquals(listOf(a + mapOf("goles" to 3L, "faltas" to 1L)), ((r.games[1] as Map<*, *>)["local"] as Map<*, *>)["jugadores"])
        assertFalse(UnificarJugadores.enTorneo(listOf(mapOf("nombre" to "Z", "jugadores" to listOf(mapOf("nombre" to "C", "jugadorId" to "c")))), emptyList<Any>(), quita, queda).cambio)
    }

    @Test
    fun `historiales juntan torneos y partidos sin repetir`() {
        fun p(ts: String, rv: String) = mapOf("ts" to ts, "eq" to "E", "rv" to rv, "pro" to 1L, "con" to 0L, "r" to "G", "g" to 1L, "f" to 0L, "mvp" to false)
        val r = UnificarJugadores.historiales(
            mapOf("torneos" to mapOf("t1" to mapOf("n" to "Liga", "eq" to "E", "camp" to false, "gol" to false, "p" to listOf(p("2", "B"))))),
            mapOf("torneos" to mapOf(
                "t1" to mapOf("n" to "Liga", "eq" to "E", "camp" to true, "gol" to false, "p" to listOf(p("1", "A"), p("2", "B"))),
                "t2" to mapOf("n" to "Otra", "eq" to "F", "camp" to false, "gol" to true, "p" to emptyList<Any>()),
            )),
        )["torneos"] as Map<*, *>
        assertEquals(listOf("t1", "t2"), r.keys.map { it as String }.sorted())
        val t1 = r["t1"] as Map<*, *>
        assertEquals(listOf("1", "2"), (t1["p"] as List<*>).map { (it as Map<*, *>)["ts"] })
        assertEquals(true, t1["camp"])
        assertEquals(true, (r["t2"] as Map<*, *>)["gol"])
        assertEquals(mapOf("torneos" to emptyMap<String, Any>()), UnificarJugadores.historiales(null, null))
    }

    @Test
    fun `salon pasa goleadores record y hat-tricks a quien queda`() {
        val t2 = mapOf("n" to "Otra", "gol" to listOf(mapOf("n" to "OTRO", "id" to "c", "g" to 4L)), "mj" to null, "ht" to emptyList<Any>())
        val torneos = mapOf(
            "t1" to mapOf(
                "n" to "Liga",
                "gol" to listOf(mapOf("n" to "JOSE LUIS RAMIRES", "id" to "b", "g" to 5L)),
                "mj" to mapOf("ts" to "x", "n" to "JOSE LUIS RAMIRES", "id" to "b", "g" to 3L),
                "ht" to listOf(mapOf("k" to "a", "id" to "a", "n" to "JOSÉ LUIS RAMÍREZ", "x" to 1L), mapOf("k" to "b", "id" to "b", "n" to "JOSE LUIS RAMIRES", "x" to 2L)),
            ),
            "t2" to t2,
        )
        val r = UnificarJugadores.salon(torneos, quita, queda)
        assertTrue(r.cambio)
        val t1 = r.torneos["t1"] as Map<*, *>
        assertEquals(listOf(mapOf("n" to "JOSÉ LUIS RAMÍREZ", "id" to "a", "g" to 5L)), t1["gol"])
        assertEquals(mapOf("ts" to "x", "n" to "JOSÉ LUIS RAMÍREZ", "id" to "a", "g" to 3L), t1["mj"])
        assertEquals(listOf(mapOf("k" to "a", "id" to "a", "n" to "JOSÉ LUIS RAMÍREZ", "x" to 3L)), t1["ht"])
        assertSame(t2, r.torneos["t2"])
        assertFalse(UnificarJugadores.salon(mapOf("t2" to t2), quita, queda).cambio)
    }
}
