package com.blacklabs.cantera.admin.domain

import com.blacklabs.cantera.admin.data.Equipo
import com.blacklabs.cantera.admin.data.GrupoLigado
import com.blacklabs.cantera.admin.data.JugadorEquipo
import com.blacklabs.cantera.admin.data.MiembroLigado
import com.blacklabs.cantera.admin.data.PartidoSemana
import com.blacklabs.cantera.admin.data.Torneo
import com.blacklabs.cantera.admin.data.TorneoStatus
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** Mismos casos que scripts/jornada.test.mjs del panel web. */
class EquiposLigadosTest {

    private val tigres = GrupoLigado(
        "g1", "Tigres",
        listOf(MiembroLigado("rapido", "Tigres"), MiembroLigado("f7", "Tigres FC"), MiembroLigado("mini6", "Felinos")),
    )

    private fun partido(slot: String, local: String, visitor: String?) =
        PartidoSemana(slot, local, visitor, "t", "Liga")

    private val otras = mapOf(
        "f7" to mapOf("Lunes-18:20" to partido("Lunes-18:20", "tigres fc ", "Leones")),
        "mini6" to mapOf("Martes-20:30" to partido("Martes-20:30", "Águilas", "Felinos")),
    )

    @Test
    fun `marca la hora en que el equipo ligado juega en otra cancha`() {
        val o = EquiposLigados.ocupados("rapido", listOf(tigres), otras)
        assertEquals(setOf("Lunes-18:20", "Martes-20:30"), o.keys)
        assertEquals(EquiposLigados.Empalme("Tigres", "Tigres FC", "f7"), o["Lunes-18:20"]!!.single())
        assertEquals(mapOf("Lunes-18:20" to setOf("TIGRES"), "Martes-20:30" to setOf("TIGRES")), EquiposLigados.bloqueos(o))
    }

    @Test
    fun `no marca nada para equipos sin liga ni para la misma cancha`() {
        val o = EquiposLigados.ocupados("f7", listOf(tigres), mapOf("f7" to otras.getValue("f7")))
        assertTrue(o.isEmpty())
    }

    @Test
    fun `detecta el empalme de un partido y del tablero`() {
        val o = EquiposLigados.ocupados("rapido", listOf(tigres), otras)
        assertEquals(1, EquiposLigados.empalmesDe("Lunes-18:20", "Pumas", "TIGRES", o).size)
        assertTrue(EquiposLigados.empalmesDe("Lunes-19:10", "Pumas", "Tigres", o).isEmpty())
        val tablero = mapOf(
            "Lunes-18:20" to partido("Lunes-18:20", "Tigres", "Pumas"),
            "Martes-20:30" to partido("Martes-20:30", "Pumas", "Toros"),
        )
        assertEquals(setOf("Lunes-18:20"), EquiposLigados.choques(tablero, o).keys)
    }

    @Test
    fun `valida nombre, dos canchas, uno por cancha y equipos ya ligados`() {
        val otro = GrupoLigado("", "Otro", listOf(MiembroLigado("rapido", "Pumas"), MiembroLigado("f7", "Pumas 7")))
        assertNull(EquiposLigados.validar(otro, listOf(tigres)))
        assertEquals("Ponle nombre al grupo.", EquiposLigados.validar(otro.copy(nombre = " "), emptyList()))
        assertEquals("Elige equipos de al menos dos canchas.", EquiposLigados.validar(otro.copy(miembros = otro.miembros.take(1)), emptyList()))
        assertEquals(
            "Solo un equipo por cancha.",
            EquiposLigados.validar(otro.copy(miembros = otro.miembros + MiembroLigado("f7", "Otro")), emptyList()),
        )
        assertEquals(
            "TIGRES (Rápido) ya está ligado en «Tigres».",
            EquiposLigados.validar(otro.copy(miembros = listOf(MiembroLigado("rapido", "TIGRES"), MiembroLigado("f7", "X"))), listOf(tigres)),
        )
        // Editar el mismo grupo no choca consigo mismo
        assertNull(EquiposLigados.validar(tigres, listOf(tigres)))
    }

    @Test
    fun `al renombrar un equipo la liga sigue al nuevo nombre solo en su cancha`() {
        val r = EquiposLigados.renombrar(listOf(tigres), "f7", mapOf("Tigres FC" to "Tigres Siete"))
        assertEquals("Tigres Siete", r.single().miembros[1].equipo)
        assertEquals("Tigres", r.single().miembros[0].equipo)
        assertTrue(EquiposLigados.renombrar(listOf(tigres), "rapido", mapOf("Tigres FC" to "X")).isEmpty())
    }

    private fun torneo(id: String, cancha: String, vararg equipos: Pair<String, List<String>>) = Torneo(
        id = id, nombre = id, status = TorneoStatus.Activo,
        equipos = equipos.map { (n, js) -> Equipo(n, js.map { JugadorEquipo(it, "id-$it") }) },
        horariosPermitidos = emptyList(), games = emptyList(), configLiguilla = null, canchaId = cancha,
    )

    @Test
    fun `avisa si un equipo comparte jugadores con uno que juega a esa hora en otra cancha, sin ligarlos`() {
        val torneos = listOf(
            torneo("r", "rapido", "Tigres" to listOf("ana", "beto", "caro"), "Pumas" to listOf("dani")),
            torneo("m", "mini6", "Leones" to listOf("ana", "beto", "gil"), "Osos" to listOf("eva")),
        )
        val otras = mapOf("mini6" to mapOf(
            "Lunes-18:20" to partido("Lunes-18:20", "Leones", "Osos"),
            "Martes-19:40" to partido("Martes-19:40", "Osos", null),
        ))
        val o = EquiposLigados.ocupadosPorJugadores("rapido", torneos, otras)
        assertEquals(setOf("Lunes-18:20"), o.keys)
        assertEquals(listOf(EquiposLigados.Empalme("Tigres", "Leones", "mini6", listOf("ana", "beto"))), o["Lunes-18:20"])
        assertEquals("ana y beto (Tigres) ya juegan en 6vs6 (SOCCA) a esta hora con Leones", o.getValue("Lunes-18:20").single().texto)
        // Solo se avisa en el partido de Tigres a esa hora, y el autogenerador lo evita
        val ch = EquiposLigados.choques(mapOf(
            "Lunes-18:20" to partido("Lunes-18:20", "Tigres", "Pumas"),
            "Lunes-19:10" to partido("Lunes-19:10", "Tigres", "Pumas"),
        ), o)
        assertEquals(setOf("Lunes-18:20"), ch.keys)
        assertEquals(mapOf("Lunes-18:20" to setOf("TIGRES")), EquiposLigados.bloqueos(o).mapValues { it.value.map(String::uppercase).toSet() })
    }

    @Test
    fun `si el par ya esta ligado queda un solo aviso, el de ligados`() {
        val porLigados = mapOf("Lunes-18:20" to listOf(EquiposLigados.Empalme("Tigres", "Leones", "mini6")))
        val porJugadores = mapOf(
            "Lunes-18:20" to listOf(EquiposLigados.Empalme("TIGRES", "Leones", "mini6", listOf("ana"))),
            "Lunes-19:10" to listOf(EquiposLigados.Empalme("Pumas", "Osos", "mini6", listOf("eva"))),
        )
        val j = EquiposLigados.juntarOcupados(porLigados, porJugadores)
        assertEquals(porLigados["Lunes-18:20"], j["Lunes-18:20"])
        assertEquals("eva (Pumas) ya juega en 6vs6 (SOCCA) a esta hora con Osos", j.getValue("Lunes-19:10").single().texto)
    }

    @Test
    fun `textos del aviso de jugadores en comun`() {
        assertEquals("ana", EquiposLigados.listaNombres(listOf("ana")))
        assertEquals("ana, beto y caro", EquiposLigados.listaNombres(listOf("ana", "beto", "caro")))
        assertEquals("a, b, c y 2 más", EquiposLigados.listaNombres(listOf("a", "b", "c", "d", "e")))
        assertEquals("", EquiposLigados.avisoJugadores(0))
        assertEquals(" Ojo: 1 partido tiene jugadores que también juegan en otra cancha a esa hora.", EquiposLigados.avisoJugadores(1))
        assertEquals(" Ojo: 3 partidos tienen jugadores que también juegan en otra cancha a esa hora.", EquiposLigados.avisoJugadores(3))
    }

    @Test
    fun `sugiere equipos que comparten jugadores aunque se llamen distinto, sin ligarlos solos`() {
        val torneos = listOf(
            torneo("r", "rapido", "Tigres" to listOf("ana", "beto", "caro"), "Pumas" to listOf("dani")),
            torneo("s", "f7", "Felinos" to listOf("ana", "beto", "eva"), "Pumas" to listOf("fer")),
            torneo("m", "mini6", "Gatos" to listOf("caro", "ana", "beto", "gil")),
        )
        val s = EquiposLigados.sugerencias(torneos, emptyList())
        val tigres = s.first()
        assertEquals(listOf("rapido" to "Tigres", "mini6" to "Gatos", "f7" to "Felinos"), tigres.miembros.map { it.canchaId to it.equipo })
        assertEquals(3, tigres.compartidos)
        // Mismo nombre sin jugadores en común también se sugiere (no se liga solo)
        val pumas = s.single { it.mismoNombre }
        assertEquals(listOf("Pumas", "Pumas"), pumas.miembros.map { it.equipo })
        assertEquals("Mismo nombre", pumas.motivo)
        // Los ya ligados no se vuelven a sugerir
        val ligado = GrupoLigado("g", "Pumas", pumas.miembros)
        assertTrue(EquiposLigados.sugerencias(torneos, listOf(ligado)).none { it.mismoNombre })
    }

    @Test
    fun `basta 1 jugador en comun para sugerir ligar`() {
        val s = EquiposLigados.sugerencias(
            listOf(
                torneo("r", "rapido", "Tigres" to listOf("ana", "beto")),
                torneo("m", "mini6", "Leones" to listOf("ana", "caro")),
            ),
            emptyList(),
        )
        assertEquals(1, s.size)
        assertEquals(listOf("Tigres", "Leones"), s.single().miembros.map { it.equipo })
        assertEquals("Comparten 1 jugador", s.single().motivo)
    }
}
