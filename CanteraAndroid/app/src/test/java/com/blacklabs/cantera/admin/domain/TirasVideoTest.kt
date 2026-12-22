package com.blacklabs.cantera.admin.domain

import com.blacklabs.cantera.admin.data.Game
import com.blacklabs.cantera.admin.data.GamePlayer
import com.blacklabs.cantera.admin.data.GameTeam
import com.blacklabs.cantera.admin.data.Torneo
import com.blacklabs.cantera.admin.data.TorneoStatus
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.Instant
import java.time.ZoneId

class TirasVideoTest {

    private val zona = ZoneId.of("America/Chihuahua")

    private fun torneo(nombre: String, vararg games: Game) = Torneo(
        id = nombre, nombre = nombre, status = TorneoStatus.Activo, equipos = emptyList(),
        horariosPermitidos = emptyList(), games = games.toList(), configLiguilla = null,
    )

    private fun g(local: String, gl: Int, visitor: String, gv: Int, cuando: String?, desempate: String? = null) = Game(
        GameTeam(local, listOf(GamePlayer("x", gl))), GameTeam(visitor, listOf(GamePlayer("y", gv))),
        ganadorShootouts = desempate, timestamp = cuando,
    )

    @Test
    fun `limpiar quita espacios de mas y corta`() {
        assertEquals("Feliz cumpleaños Juan", TirasVideo.limpiar("  Feliz   cumpleaños\nJuan ", 70))
        assertEquals("abc", TirasVideo.limpiar("abc   def", 4))
        assertEquals("", TirasVideo.limpiar("   ", 10))
    }

    @Test
    fun `resultados de hoy en la hora de la cancha sin el partido que se transmite`() {
        // 22 dic 2026, 21:00 en Chihuahua (UTC-6) = 23 dic 03:00 UTC
        val ahora = Instant.parse("2026-12-23T03:00:00Z")
        val primera = torneo(
            "Primera",
            g("Amaya", 3, "Toros", 1, "2026-12-23T01:30:00Z"),
            g("Ferro FC", 2, "Leones", 2, "2026-12-22T20:00:00Z", desempate = "Leones"),
            // Ayer en la cancha aunque en UTC ya sea hoy
            g("Viejo", 1, "Otro", 0, "2026-12-22T05:00:00Z"),
            g("Sin fecha", 1, "Nada", 0, null),
            // El que se transmite
            g("Rayos", 0, "Halcones", 1, "2026-12-23T02:00:00Z"),
        )
        val segunda = torneo("Segunda", g("Pumas", 4, "Lobos", 0, "2026-12-22T18:00:00Z"))
        val lista = TirasVideo.resultadosDeHoy(listOf(primera, segunda), ahora, zona, "Halcones", "Rayos")
        assertEquals(
            listOf(
                "PUMAS 4 - 0 LOBOS",
                "FERRO FC 2 - 2 LEONES (GANA LEONES EN DESEMPATE)",
                "AMAYA 3 - 1 TOROS",
            ),
            lista.map { it.texto },
        )
        assertEquals(listOf("Segunda", "Primera", "Primera"), lista.map { it.torneo })
    }

    @Test
    fun `solo los ultimos resultados caben`() {
        val ahora = Instant.parse("2026-12-22T23:00:00Z")
        val juegos = (0 until 15).map { g("L$it", it, "V$it", 0, "2026-12-22T%02d:00:00Z".format(8 + it)) }
        val lista = TirasVideo.resultadosDeHoy(listOf(torneo("T", *juegos.toTypedArray())), ahora, zona, null, null)
        assertEquals(TirasVideo.MAX_RESULTADOS, lista.size)
        assertEquals("L14", lista.last().local)
        assertTrue(TirasVideo.resultadosDeHoy(emptyList(), ahora, zona, null, null).isEmpty())
    }

    @Test
    fun `la cinta corre y vuelve a empezar`() {
        assertEquals(0f, TirasVideo.desplazamiento(0, 150f, 10f), 0.001f)
        assertEquals(20f, TirasVideo.desplazamiento(2000, 150f, 10f), 0.001f)
        assertEquals(10f, TirasVideo.desplazamiento(16_000, 150f, 10f), 0.001f)
        assertEquals(0f, TirasVideo.desplazamiento(5000, 0f, 10f), 0.001f)
    }
}
