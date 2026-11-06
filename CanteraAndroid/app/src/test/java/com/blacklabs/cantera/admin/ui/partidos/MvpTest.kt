package com.blacklabs.cantera.admin.ui.partidos

import com.blacklabs.cantera.admin.data.Game
import com.blacklabs.cantera.admin.data.GameMvp
import com.blacklabs.cantera.admin.data.GamePlayer
import com.blacklabs.cantera.admin.data.GameTeam
import com.blacklabs.cantera.admin.data.SumaStats
import com.blacklabs.cantera.admin.data.jugadorFrom
import com.blacklabs.cantera.admin.data.torneoFrom
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Test

class MvpTest {

    private val ana = JugadorPartido("ANA", goles = 2, faltas = 1, jugadorId = "ana")
    private val beto = JugadorPartido("BETO", goles = 0, jugadorId = "beto")
    private val ausente = JugadorPartido("CARLOS", asistencia = false, jugadorId = "carlos")
    private val sinFicha = JugadorPartido("DIEGO", goles = 1)

    @Test
    fun `el mvp suma 1 ademas de su partido, goles y faltas`() {
        val stats = statsDelPartido(listOf(ana, beto, ausente, sinFicha), mvpId = "ana")
        assertEquals(SumaStats(partidos = 1, goles = 2, faltas = 1, mvp = 1), stats["ana"])
        assertEquals(SumaStats(partidos = 1), stats["beto"])
        assertFalse("carlos" in stats)
        assertEquals(2, stats.size)
    }

    @Test
    fun `sin mvp nadie suma mvp`() {
        val stats = statsDelPartido(listOf(ana, beto), mvpId = null)
        assertEquals(0, stats.values.sumOf { it.mvp })
    }

    @Test
    fun `un mvp ausente o sin ficha no suma`() {
        assertNull(statsDelPartido(listOf(ana, ausente), mvpId = "carlos")["carlos"])
        assertEquals(0, statsDelPartido(listOf(ana, sinFicha), mvpId = null).values.sumOf { it.mvp })
    }

    @Test
    fun `el mvp se guarda en el partido y se vuelve a leer`() {
        val game = Game(
            GameTeam("TIGRES", listOf(GamePlayer("ANA", 2, jugadorId = "ana"))),
            GameTeam("LEONES", emptyList()),
            timestamp = "2026-11-06T20:00:00Z",
            mvp = GameMvp("ANA", "TIGRES", "ana"),
        )
        val leido = torneoFrom("t", mapOf("nombre" to "T", "games" to listOf(game.toMap()))).games.single()
        assertEquals(GameMvp("ANA", "TIGRES", "ana"), leido.mvp)
        assertFalse("mvp" in game.copy(mvp = null).toMap())
    }

    @Test
    fun `los jugadores sin mvp guardado empiezan en cero`() {
        assertEquals(0, jugadorFrom("x", mapOf("nombre" to "ANA")).mvp)
        assertEquals(3, jugadorFrom("x", mapOf("nombre" to "ANA", "mvp" to 3L)).mvp)
    }
}
