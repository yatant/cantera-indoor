package com.blacklabs.cantera.admin.domain

import com.blacklabs.cantera.admin.data.Equipo
import com.blacklabs.cantera.admin.data.JugadorEquipo
import com.blacklabs.cantera.admin.data.PartidoSemana
import com.blacklabs.cantera.admin.data.Torneo
import com.blacklabs.cantera.admin.data.TorneoStatus
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/** Mismos casos que scripts/jornada.test.mjs del panel web (empalmes.js). */
class EmpalmesTest {

    private fun partido(slot: String, local: String, visitor: String?) = PartidoSemana(slot, local, visitor, "t", "Liga")

    private fun torneo(id: String, cancha: String, vararg equipos: Pair<String, List<String>>, status: TorneoStatus = TorneoStatus.Activo, conFicha: Boolean = true) = Torneo(
        id = id, nombre = id, status = status,
        equipos = equipos.map { (n, js) -> Equipo(n, js.map { JugadorEquipo(it, if (conFicha) "id-$it" else null) }) },
        horariosPermitidos = emptyList(), games = emptyList(), configLiguilla = null, canchaId = cancha,
    )

    private val torneos = listOf(
        torneo("r", "rapido", "Tigres" to listOf("ana", "beto", "caro"), "Pumas" to listOf("dani")),
        torneo("m", "mini6", "Leones" to listOf("ana", "beto", "gil"), "Osos" to listOf("eva")),
    )
    private val otras = mapOf("mini6" to mapOf(
        "Lunes-18:20" to partido("Lunes-18:20", "leones ", "Osos"),
        "Martes-19:40" to partido("Martes-19:40", "Osos", null),
    ))

    @Test
    fun `marca la hora en que un equipo con jugadores en comun juega en otra cancha`() {
        val o = Empalmes.ocupados("rapido", torneos, otras)
        assertEquals(setOf("Lunes-18:20"), o.keys)
        assertEquals(listOf(Empalmes.Empalme("Tigres", "Leones", "mini6", listOf("ana", "beto"))), o["Lunes-18:20"])
        assertEquals(mapOf("Lunes-18:20" to setOf("TIGRES")), Empalmes.bloqueos(o).mapValues { it.value.map(String::uppercase).toSet() })
        assertEquals("ana y beto (Tigres) ya juegan en 6vs6 (SOCCA) a esta hora con Leones", o.getValue("Lunes-18:20").single().texto)
    }

    @Test
    fun `sin jugadores en comun, en la misma cancha o en torneos inactivos no marca nada`() {
        assertTrue(Empalmes.ocupados("mini6", torneos, otras).isEmpty())
        assertTrue(Empalmes.ocupados("rapido", listOf(torneos[0], torneo("m", "mini6", "Leones" to listOf("ana"), status = TorneoStatus.Inactivo)), otras).isEmpty())
        assertTrue(Empalmes.ocupados("rapido", listOf(torneo("r", "rapido", "Pumas" to listOf("dani")), torneos[1]), otras).isEmpty())
    }

    @Test
    fun `sin ficha compara por nombre normalizado`() {
        val o = Empalmes.ocupados(
            "rapido",
            listOf(torneo("r", "rapido", "Tigres" to listOf("José Pérez"), conFicha = false), torneo("m", "mini6", "Leones" to listOf("JOSE PEREZ "), conFicha = false)),
            otras,
        )
        assertEquals(1, o.getValue("Lunes-18:20").single().jugadores.size)
        assertEquals("José Pérez (Tigres) ya juega en 6vs6 (SOCCA) a esta hora con Leones", o.getValue("Lunes-18:20").single().texto)
    }

    @Test
    fun `detecta el empalme de un partido y del tablero`() {
        val o = Empalmes.ocupados("rapido", torneos, otras)
        assertEquals(1, Empalmes.empalmesDe("Lunes-18:20", "Pumas", "TIGRES", o).size)
        assertEquals(0, Empalmes.empalmesDe("Lunes-19:10", "Pumas", "Tigres", o).size)
        val tablero = mapOf(
            "Lunes-18:20" to partido("Lunes-18:20", "Tigres", "Pumas"),
            "Lunes-19:10" to partido("Lunes-19:10", "Tigres", "Pumas"),
        )
        assertEquals(setOf("Lunes-18:20"), Empalmes.choques(tablero, o).keys)
    }

    @Test
    fun `textos del aviso de jugadores en comun`() {
        assertEquals("ana", Empalmes.listaNombres(listOf("ana")))
        assertEquals("ana, beto y caro", Empalmes.listaNombres(listOf("ana", "beto", "caro")))
        assertEquals("a, b, c y 2 más", Empalmes.listaNombres(listOf("a", "b", "c", "d", "e")))
        assertEquals("", Empalmes.avisoJugadores(0))
        assertEquals(" Ojo: 1 partido tiene jugadores que también juegan en otra cancha a esa hora.", Empalmes.avisoJugadores(1))
        assertEquals(" Ojo: 3 partidos tienen jugadores que también juegan en otra cancha a esa hora.", Empalmes.avisoJugadores(3))
    }
}
