package com.blacklabs.cantera.admin.domain

import com.blacklabs.cantera.admin.data.Game
import com.blacklabs.cantera.admin.data.GamePlayer
import com.blacklabs.cantera.admin.data.GameTeam
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** Mismos casos que scripts/suspensiones.test.mjs. */
class SuspensionesTest {

    private fun juego(local: String, visitor: String, jl: List<GamePlayer> = emptyList(), jv: List<GamePlayer> = emptyList()) =
        Game(GameTeam(local, jl), GameTeam(visitor, jv))

    @Test
    fun `el expulsado en el ultimo partido del equipo queda suspendido`() {
        val games = listOf(juego("Tigres", "Pumas", jl = listOf(GamePlayer("Juan", rojas = 1, jugadorId = "j1"), GamePlayer("Luis"))))
        val s = Suspensiones.pendientes(games, "Tigres")
        assertEquals(listOf(Suspensiones.Expulsado("Juan", "j1", "Pumas")), s)
        assertEquals("Suspendido: roja contra Pumas", s.single().motivo)
    }

    @Test
    fun `ya cumplio en cuanto el equipo juega otro partido`() {
        val games = listOf(
            juego("Tigres", "Pumas", jl = listOf(GamePlayer("Juan", rojas = 1))),
            juego("Leones", "Tigres"),
        )
        assertTrue(Suspensiones.pendientes(games, "Tigres").isEmpty())
    }

    @Test
    fun `solo cuenta el ultimo partido del propio equipo`() {
        val games = listOf(
            juego("Tigres", "Pumas", jv = listOf(GamePlayer("Pedro", rojas = 1))),
            juego("Tigres", "Leones"),
        )
        // Pumas no ha vuelto a jugar: Pedro sigue suspendido aunque Tigres ya jugó otro
        assertEquals("Tigres", Suspensiones.pendientes(games, "pumas").single().rival)
        assertTrue(Suspensiones.pendientes(games, "Tigres").isEmpty())
    }

    @Test
    fun `partidos viejos sin rojas cuentan 6 faltas como roja`() {
        val games = listOf(juego("Tigres", "Pumas", jl = listOf(GamePlayer("Juan", faltas = 6), GamePlayer("Luis", faltas = 5))))
        assertEquals(listOf("Juan"), Suspensiones.pendientes(games, "Tigres").map { it.nombre })
    }

    @Test
    fun `equipo sin partidos no tiene suspendidos`() {
        assertTrue(Suspensiones.pendientes(emptyList(), "Tigres").isEmpty())
    }

    @Test
    fun `se busca por id y si falta por nombre normalizado`() {
        val exp = listOf(Suspensiones.Expulsado("José Pérez", null, "Pumas"), Suspensiones.Expulsado("Luis", "j2", "Pumas"))
        assertEquals("José Pérez", Suspensiones.buscar(exp, null, "jose  perez")?.nombre)
        assertEquals("Luis", Suspensiones.buscar(exp, "j2", "Otro nombre")?.nombre)
        // Mismo nombre pero otro jugador (ids distintos): no es él
        assertNull(Suspensiones.buscar(exp, "j9", "Luis"))
    }
}
