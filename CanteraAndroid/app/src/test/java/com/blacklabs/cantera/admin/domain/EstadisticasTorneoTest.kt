package com.blacklabs.cantera.admin.domain

import com.blacklabs.cantera.admin.data.Equipo
import com.blacklabs.cantera.admin.data.Game
import com.blacklabs.cantera.admin.data.GamePlayer
import com.blacklabs.cantera.admin.data.GameTeam
import com.blacklabs.cantera.admin.data.JugadorEquipo
import com.blacklabs.cantera.admin.data.SumaStats
import com.blacklabs.cantera.admin.data.Torneo
import com.blacklabs.cantera.admin.data.TorneoStatus
import org.junit.Assert.assertEquals
import org.junit.Test

class EstadisticasTorneoTest {

    private val torneo = Torneo(
        id = "t1", nombre = "Liga", status = TorneoStatus.Liguilla, horariosPermitidos = emptyList(), configLiguilla = null,
        equipos = listOf(
            Equipo("Tigres", listOf(JugadorEquipo("Ana", "ana"), JugadorEquipo("Luis", "luis"), JugadorEquipo("Sin ficha"))),
            Equipo("Leones", listOf(JugadorEquipo("Beto", "beto"), JugadorEquipo("José Pérez", "jose"))),
        ),
        games = listOf(
            Game(
                GameTeam("Tigres", listOf(GamePlayer("Ana", 2, jugadorId = "ana"), GamePlayer("Sin ficha", 5))),
                GameTeam("Leones", listOf(GamePlayer("Beto", 1, jugadorId = "beto"))),
            ),
            // Partido viejo sin jugadorId: se liga por nombre, sin importar mayúsculas ni acentos
            Game(
                GameTeam("Leones", listOf(GamePlayer("JOSE PEREZ", 2))),
                GameTeam("Tigres", listOf(GamePlayer("Luis", 0, jugadorId = "luis"))),
            ),
        ),
    )

    @Test
    fun `suma torneo a todos, campeonato al campeon y titulo de goleo a los empatados`() {
        val cierre = EstadisticasTorneo.alCerrar(torneo, campeon = "TIGRES")

        assertEquals(SumaStats(torneos = 1, campeonatos = 1, campeonGoleador = 1), cierre.stats["ana"])
        assertEquals(SumaStats(torneos = 1, campeonatos = 1), cierre.stats["luis"])
        assertEquals(SumaStats(torneos = 1), cierre.stats["beto"])
        assertEquals(SumaStats(torneos = 1, campeonGoleador = 1), cierre.stats["jose"])
        // Los jugadores sin ficha no acumulan (aunque hayan metido más goles)
        assertEquals(setOf("ana", "luis", "beto", "jose"), cierre.stats.keys)
        assertEquals(setOf("Ana", "José Pérez"), cierre.goleadores.toSet())
        assertEquals(2, cierre.golesGoleador)
    }

    @Test
    fun `sin goles no hay campeon goleador`() {
        val cierre = EstadisticasTorneo.alCerrar(torneo.copy(games = emptyList()), campeon = "Leones")
        assertEquals(emptyList<String>(), cierre.goleadores)
        assertEquals(SumaStats(torneos = 1, campeonatos = 1), cierre.stats["beto"])
    }
}
