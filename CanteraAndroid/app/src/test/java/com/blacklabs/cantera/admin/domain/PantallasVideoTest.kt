package com.blacklabs.cantera.admin.domain

import com.blacklabs.cantera.admin.data.Equipo
import com.blacklabs.cantera.admin.data.Game
import com.blacklabs.cantera.admin.data.GamePlayer
import com.blacklabs.cantera.admin.data.GameTeam
import com.blacklabs.cantera.admin.data.JugadorEquipo
import com.blacklabs.cantera.admin.data.Torneo
import com.blacklabs.cantera.admin.data.TorneoStatus
import com.blacklabs.cantera.admin.domain.AvisosVideo.EquipoVivo
import com.blacklabs.cantera.admin.domain.AvisosVideo.JugadorVivo
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class PantallasVideoTest {

    private fun torneo(equipos: List<Equipo>, games: List<Game> = emptyList(), id: String = "t1", nombre: String = "Primera") = Torneo(
        id = id, nombre = nombre, status = TorneoStatus.Activo, equipos = equipos,
        horariosPermitidos = emptyList(), games = games, configLiguilla = null,
    )

    private fun g(local: String, gl: Int, visitor: String, gv: Int) =
        Game(GameTeam(local, listOf(GamePlayer("x", gl))), GameTeam(visitor, listOf(GamePlayer("y", gv))))

    @Test
    fun `torneo por id y si no por nombre`() {
        val a = torneo(emptyList(), id = "a", nombre = "Primera")
        val b = torneo(emptyList(), id = "b", nombre = "Segunda")
        assertEquals(b, PantallasVideo.torneoDe(listOf(a, b), "b", "Primera"))
        assertEquals(b, PantallasVideo.torneoDe(listOf(a, b), null, " segunda "))
        assertNull(PantallasVideo.torneoDe(listOf(a, b), "z", "Tercera"))
    }

    @Test
    fun `alineacion con el nombre sin importar mayusculas y el resto en y N mas`() {
        val muchos = (1..15).map { JugadorEquipo("Jugador $it") } + JugadorEquipo("  ")
        val t = torneo(listOf(Equipo("Amaya", muchos), Equipo("Ferro FC", listOf(JugadorEquipo(" Luis ")))))
        val amaya = PantallasVideo.alineacion(t, "AMAYA ")
        assertEquals(PantallasVideo.MAX_JUGADORES, amaya.nombres.size)
        assertEquals("Jugador 1", amaya.nombres.first())
        assertEquals(3, amaya.mas)
        assertEquals(PantallasVideo.Lista(listOf("Luis")), PantallasVideo.alineacion(t, "Ferro FC"))
        assertEquals(PantallasVideo.Lista(emptyList()), PantallasVideo.alineacion(null, "Amaya"))
    }

    @Test
    fun `resumen solo con quien anoto o vio tarjeta, primero los goleadores`() {
        val e = EquipoVivo(
            "Amaya", 3,
            listOf(
                JugadorVivo("Beto", goles = 1, amarillas = 1),
                JugadorVivo("Ana", goles = 2),
                JugadorVivo("Carlos", faltas = 3),
                JugadorVivo("Dani", rojas = 1),
            ),
        )
        val r = PantallasVideo.resumen(e)
        assertEquals(listOf("Ana", "Beto", "Dani"), r.map { it.nombre })
        assertEquals("2 goles", r[0].detalle)
        assertEquals("1 gol · 1 amarilla", r[1].detalle)
        assertEquals("1 roja", r[2].detalle)
        assertTrue(PantallasVideo.resumen(null).isEmpty())
    }

    @Test
    fun `tabla con los primeros y siempre los dos equipos del partido`() {
        val nombres = (1..10).map { "E$it" }
        // E1 gana a todos, E2 a todos menos E1… así el orden es E1, E2, …, E10
        val games = nombres.indices.flatMap { i -> (i + 1 until nombres.size).map { j -> g(nombres[i], 1, nombres[j], 0) } }
        val t = torneo(nombres.map { Equipo(it) }, games)
        val tabla = PantallasVideo.tabla(t, "E10", "e2")
        assertEquals(PantallasVideo.MAX_FILAS, tabla.size)
        assertEquals(listOf(1, 2, 3, 4, 5, 6, 7, 10), tabla.map { it.lugar })
        assertEquals(listOf("E2", "E10"), tabla.filter { it.delPartido }.map { it.nombre })
        assertEquals(27, tabla.first().pts)
        assertEquals("+9", PantallasVideo.diferencia(tabla.first().dg))
        assertEquals("-9", PantallasVideo.diferencia(tabla.last().dg))
        assertTrue(PantallasVideo.tabla(null, "A", "B").isEmpty())
    }

    @Test
    fun `goleadores suman por jugador y comparten lugar al empatar`() {
        val juego1 = Game(
            GameTeam("Amaya", listOf(GamePlayer("Luis", 2, jugadorId = "l"), GamePlayer("Ana", 1))),
            GameTeam("Ferro FC", listOf(GamePlayer("Beto", 3), GamePlayer("Sin gol"))),
        )
        val juego2 = Game(
            GameTeam("Amaya", listOf(GamePlayer("Luis Pérez", 2, jugadorId = "l"), GamePlayer(" ana ", 2))),
            GameTeam("Toros", listOf(GamePlayer("Ana", 1))),
        )
        val t = torneo(emptyList(), listOf(juego1, juego2))
        val lista = PantallasVideo.goleadores(t, "Amaya", "Ferro FC")
        // Luis junta 4 por su id; Ana de Amaya junta 3 por nombre; la Ana de Toros es otra
        assertEquals(listOf("Luis" to 4, "Ana" to 3, "Beto" to 3, "Ana" to 1), lista.map { it.nombre to it.goles })
        assertEquals(listOf(1, 2, 2, 4), lista.map { it.lugar })
        assertEquals(listOf(true, true, true, false), lista.map { it.delPartido })
        assertTrue(PantallasVideo.goleadores(null, "a", "b").isEmpty())
    }

    @Test
    fun `goleadores hasta el maximo de filas`() {
        val jugadores = (1..12).map { GamePlayer("J$it", it) }
        val t = torneo(emptyList(), listOf(Game(GameTeam("A", jugadores), GameTeam("B", emptyList()))))
        val lista = PantallasVideo.goleadores(t, "X", "Y")
        assertEquals(PantallasVideo.MAX_GOLEADORES, lista.size)
        assertEquals(12, lista.first().goles)
    }
}
