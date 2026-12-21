package com.blacklabs.cantera.admin.domain

import com.blacklabs.cantera.admin.data.Equipo
import com.blacklabs.cantera.admin.data.Game
import com.blacklabs.cantera.admin.data.GamePlayer
import com.blacklabs.cantera.admin.data.GameTeam
import com.blacklabs.cantera.admin.data.Torneo
import com.blacklabs.cantera.admin.data.TorneoStatus
import org.junit.Assert.assertEquals
import org.junit.Test

/** Mismos casos que scripts/juego-limpio-torneo.test.mjs del panel. */
class JuegoLimpioTest {

    private fun j(nombre: String, faltas: Int = 0, rojas: Int = 0, id: String? = null) = GamePlayer(nombre, faltas = faltas, jugadorId = id, rojas = rojas)
    private fun g(local: String, jl: List<GamePlayer>, visitor: String, jv: List<GamePlayer>) = Game(GameTeam(local, jl), GameTeam(visitor, jv))
    private fun torneo(equipos: List<String>, games: List<Game>) =
        Torneo("t", "T", TorneoStatus.Activo, equipos.map { Equipo(it) }, emptyList(), games, null)

    private val torneo = torneo(
        listOf("Tigres", "Pumas", "Leones", "Halcones"),
        listOf(
            g("Tigres", listOf(j("Ana", 4)), "Pumas", listOf(j("Beto", 1, 1, "b1"))),
            g("TIGRES ", listOf(j("Ana", 2)), "Leones", listOf(j("Ciro", 6), j("Dani", 1))),
            g("Pumas", listOf(j("Beto", 3, 0, "b1")), "Leones", emptyList()),
        ),
    )

    @Test
    fun `equipos de mejor a peor por puntos por partido, sin los que no han jugado`() {
        val r = JuegoLimpio.equipos(torneo)
        assertEquals(listOf("Tigres", "Leones", "Pumas"), r.map { it.nombre })
        assertEquals(JuegoLimpio.Equipo("Tigres", 2, 6, 1, 0, 1), r[0])
        assertEquals(JuegoLimpio.Equipo("Leones", 2, 7, 0, 1, 3), r[1])
        assertEquals(JuegoLimpio.Equipo("Pumas", 2, 4, 1, 1, 4), r[2])
    }

    @Test
    fun `empate en puntos por partido - menos faltas por partido, luego nombre`() {
        val t = torneo(listOf("B", "A"), listOf(g("B", listOf(j("x", 2)), "A", listOf(j("y", 2)))))
        assertEquals(listOf("A", "B"), JuegoLimpio.equipos(t).map { it.nombre })
        assertEquals(emptyList<JuegoLimpio.Equipo>(), JuegoLimpio.equipos(torneo(emptyList(), emptyList())))
    }

    @Test
    fun `jugadores con mas castigo, juntando por id o por nombre y equipo`() {
        assertEquals(
            listOf(
                JuegoLimpio.Jugador("Beto", "Pumas", 4, 1, 1, 4),
                JuegoLimpio.Jugador("Ciro", "Leones", 6, 0, 1, 3),
                JuegoLimpio.Jugador("Ana", "Tigres", 6, 1, 0, 1),
            ),
            JuegoLimpio.jugadores(torneo),
        )
        assertEquals(1, JuegoLimpio.jugadores(torneo, 1).size)
    }
}
