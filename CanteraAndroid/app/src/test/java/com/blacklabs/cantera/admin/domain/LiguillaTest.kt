package com.blacklabs.cantera.admin.domain

import com.blacklabs.cantera.admin.data.Cruce
import com.blacklabs.cantera.admin.data.Equipo
import com.blacklabs.cantera.admin.data.Game
import com.blacklabs.cantera.admin.data.GamePlayer
import com.blacklabs.cantera.admin.data.GameTeam
import com.blacklabs.cantera.admin.data.Torneo
import com.blacklabs.cantera.admin.data.TorneoStatus
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class LiguillaTest {

    private val equipos = listOf("A", "B", "C", "D", "E", "F")

    private fun torneo(games: List<Game> = emptyList()) = Torneo(
        id = "t1", nombre = "Liga", status = TorneoStatus.Liguilla,
        equipos = equipos.map { Equipo(it) }, horariosPermitidos = emptyList(),
        games = games, configLiguilla = null,
    )

    private var minuto = 0
    /** Partido jugado después del inicio de la liguilla (2026-01-01). */
    private fun partido(local: String, gl: Int, visitor: String, gv: Int, shootouts: String? = null) = Game(
        local = GameTeam(local, listOf(GamePlayer("x", gl))),
        visitor = GameTeam(visitor, listOf(GamePlayer("y", gv))),
        ganadorShootouts = shootouts,
        timestamp = "2026-02-01T00:%02d:00Z".format(minuto++),
    )

    private fun iniciada(): Torneo {
        val config = Liguilla.iniciar(torneo(), 6).getOrThrow().copy(fechaInicio = "2026-01-01T00:00:00Z")
        return torneo().copy(configLiguilla = config)
    }

    @Test
    fun `crearCruces empareja primero contra ultimo`() {
        assertEquals(listOf(Cruce("A", "D"), Cruce("B", "C")), Liguilla.crearCruces(listOf("A", "B", "C", "D")))
    }

    @Test
    fun `con 6 equipos el 1 y el 2 esperan en semifinales`() {
        val config = iniciada().configLiguilla!!
        assertEquals("Cuartos de Final", config.rondaActual)
        assertEquals(listOf(Cruce("C", "F"), Cruce("D", "E")), config.rondas["Cuartos de Final"]!!.partidos)
        assertEquals(listOf("A", "B"), config.rondas["Semifinales"]!!.equiposEsperando)
        assertEquals("Arranca en Cuartos de Final · del 1º al 2º pasan directo a Semifinales", Liguilla.descripcion(6))
    }

    @Test
    fun `no avanza si falta jugar un cruce`() {
        val t = iniciada().let { it.copy(games = listOf(partido("C", 2, "F", 0))) }
        val avance = Liguilla.avanzar(t)
        assertTrue(avance is Liguilla.Avance.Error)
        assertEquals("Falta jugar D vs E", (avance as Liguilla.Avance.Error).mensaje)
    }

    @Test
    fun `los partidos de temporada regular no cuentan para la liguilla`() {
        val regular = Game(GameTeam("C", listOf(GamePlayer("x", 3))), GameTeam("F", emptyList()), timestamp = "2025-12-01T00:00:00Z")
        val avance = Liguilla.avanzar(iniciada().copy(games = listOf(regular)))
        assertEquals("Falta jugar C vs F", (avance as Liguilla.Avance.Error).mensaje)
    }

    @Test
    fun `liguilla completa con resiembra hasta el campeon`() {
        var t = iniciada()
        val games = mutableListOf<Game>()

        // Cuartos: C gana a F; E gana a D en shootouts
        games += partido("C", 2, "F", 1)
        games += partido("D", 1, "E", 1, shootouts = "E")
        var avance = Liguilla.avanzar(t.copy(games = games)) as Liguilla.Avance.Listo
        assertEquals("Semifinales", avance.siguiente)
        // Resiembra: 1º vs peor sembrado que sigue vivo
        assertEquals(listOf(Cruce("A", "E"), Cruce("B", "C")), avance.config.rondas["Semifinales"]!!.partidos)
        t = t.copy(configLiguilla = avance.config)

        // Semifinales: A y C avanzan
        games += partido("A", 3, "E", 0)
        games += partido("B", 0, "C", 1)
        avance = Liguilla.avanzar(t.copy(games = games)) as Liguilla.Avance.Listo
        assertEquals("Final", avance.siguiente)
        assertEquals(listOf(Cruce("A", "C")), avance.config.rondas["Final"]!!.partidos)
        t = t.copy(configLiguilla = avance.config)

        // Final: C campeón
        games += partido("A", 1, "C", 2)
        val campeon = Liguilla.avanzar(t.copy(games = games)) as Liguilla.Avance.Campeon
        assertEquals("C", campeon.campeon)
        assertEquals("C", campeon.config.campeon)

        // Ya no se puede avanzar más
        val despues = Liguilla.avanzar(t.copy(configLiguilla = campeon.config, games = games))
        assertTrue(despues is Liguilla.Avance.Error)
    }

    // Mismos casos que scripts/estados-torneo.test.mjs
    @Test
    fun `liguilla no se puede elegir a mano, solo aparece si ya se inicio`() {
        val sin = listOf(TorneoStatus.Activo, TorneoStatus.Inactivo)
        val con = listOf(TorneoStatus.Activo, TorneoStatus.Liguilla, TorneoStatus.Inactivo)
        val t = iniciada()
        assertEquals(sin, Liguilla.estadosDisponibles(null, TorneoStatus.Activo))
        assertEquals(sin, Liguilla.estadosDisponibles(t.copy(status = TorneoStatus.Activo, configLiguilla = null), TorneoStatus.Activo))
        assertEquals(con, Liguilla.estadosDisponibles(t.copy(status = TorneoStatus.Liguilla), TorneoStatus.Liguilla))
        assertEquals(con, Liguilla.estadosDisponibles(t.copy(status = TorneoStatus.Liguilla), TorneoStatus.Inactivo))
        assertEquals(con, Liguilla.estadosDisponibles(t.copy(status = TorneoStatus.Inactivo), TorneoStatus.Inactivo))
        val archivado = t.copy(status = TorneoStatus.Inactivo, configLiguilla = t.configLiguilla!!.copy(campeon = "A"))
        assertEquals(sin, Liguilla.estadosDisponibles(archivado, TorneoStatus.Inactivo))
    }
}
