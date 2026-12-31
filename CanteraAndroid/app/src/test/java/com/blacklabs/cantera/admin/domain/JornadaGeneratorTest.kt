package com.blacklabs.cantera.admin.domain

import com.blacklabs.cantera.admin.data.ConfigLiguilla
import com.blacklabs.cantera.admin.data.Cruce
import com.blacklabs.cantera.admin.data.Equipo
import com.blacklabs.cantera.admin.data.Game
import com.blacklabs.cantera.admin.data.GameTeam
import com.blacklabs.cantera.admin.data.PartidoSemana
import com.blacklabs.cantera.admin.data.Ronda
import com.blacklabs.cantera.admin.data.Torneo
import com.blacklabs.cantera.admin.data.TorneoStatus
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class JornadaGeneratorTest {

    private val lunes = listOf("15:00", "15:50", "16:40", "17:30", "18:20", "19:10", "20:00", "20:50", "21:40")
        .map { "Lunes-$it" }

    private fun torneo(equipos: List<String>, horarios: List<String> = lunes, id: String = "t1") = Torneo(
        id = id, nombre = "Liga $id", status = TorneoStatus.Activo,
        equipos = equipos.map { Equipo(it) }, horariosPermitidos = horarios,
        games = emptyList(), configLiguilla = null,
    )

    private fun vecesPorEquipo(partidos: Collection<PartidoSemana>) =
        partidos.flatMap { listOfNotNull(it.local, it.visitor) }.groupingBy { it }.eachCount()

    @Test
    fun `con equipos pares cada uno juega exactamente una vez`() {
        val r = JornadaGenerator.generar(listOf(torneo(listOf("A", "B", "C", "D"))), emptyMap())
        assertEquals(2, r.agregados)
        assertEquals(mapOf("A" to 1, "B" to 1, "C" to 1, "D" to 1), vecesPorEquipo(r.partidos.values))
        assertTrue(r.sinPartido.isEmpty())
    }

    @Test
    fun `con equipos impares el que sobra juega y solo un rival repite`() {
        val r = JornadaGenerator.generar(listOf(torneo(listOf("A", "B", "C", "D", "E"))), emptyMap())
        val veces = vecesPorEquipo(r.partidos.values)
        assertEquals(3, r.agregados)
        assertEquals(setOf("A", "B", "C", "D", "E"), veces.keys)
        assertEquals(listOf(2), veces.values.filter { it > 1 })
        assertTrue(r.sinPartido.isEmpty())
    }

    @Test
    fun `sin horario de sobra no hay partido extra`() {
        val r = JornadaGenerator.generar(listOf(torneo(listOf("A", "B", "C", "D", "E"), lunes.take(2))), emptyMap())
        assertEquals(2, r.agregados)
        assertTrue(vecesPorEquipo(r.partidos.values).values.all { it == 1 })
        assertEquals(1, r.sinPartido.size)
    }

    @Test
    fun `los partidos normales de otro torneo tienen prioridad sobre el extra`() {
        // 3 horarios: el torneo impar usa 1 y el par necesita 2; no queda lugar para el extra
        val horarios = lunes.take(3)
        val r = JornadaGenerator.generar(
            listOf(torneo(listOf("A", "B", "C"), horarios, "t1"), torneo(listOf("W", "X", "Y", "Z"), horarios, "t2")),
            emptyMap(),
        )
        assertEquals(3, r.agregados)
        assertEquals(2, r.partidos.values.count { it.torneoId == "t2" })
        assertTrue(vecesPorEquipo(r.partidos.values).values.all { it == 1 })
    }

    @Test
    fun `el extra puede ser contra un equipo puesto a mano pero nadie pasa de 2`() {
        val actuales = mapOf(
            "Lunes-15:00" to PartidoSemana("Lunes-15:00", "A", "B", "t1", "Liga t1"),
        )
        val r = JornadaGenerator.generar(listOf(torneo(listOf("A", "B", "C"))), actuales)
        assertEquals(1, r.agregados)
        val nuevo = r.partidos.values.single { it.key != "Lunes-15:00" }
        assertEquals("C", nuevo.local)
        assertTrue(nuevo.visitor in setOf("A", "B"))
        assertTrue(vecesPorEquipo(r.partidos.values).values.all { it <= 2 })
    }

    @Test
    fun `cuenta los partidos del tablero aunque no traigan torneo o cambien mayusculas`() {
        // Tablero viejo: A y B ya jugaron 2 veces, guardados sin torneoId y con otro formato de nombre
        val actuales = mapOf(
            "Lunes-15:00" to PartidoSemana("Lunes-15:00", "a ", "b", "", ""),
            "Lunes-15:50" to PartidoSemana("Lunes-15:50", "A", "B ", "", ""),
        )
        val r = JornadaGenerator.generar(listOf(torneo(listOf("A", "B", "C", "D"))), actuales)
        val nuevos = r.partidos.values.filter { it.key !in actuales }
        assertEquals(1, nuevos.size)
        assertEquals(setOf("C", "D"), setOf(nuevos.single().local, nuevos.single().visitor))
    }

    @Test
    fun `generar varias veces seguidas nunca pasa de 2 partidos por equipo`() {
        val torneos = listOf(torneo(listOf("A", "B", "C", "D", "E")), torneo(listOf("X", "Y", "Z"), id = "t2"))
        var tablero = emptyMap<String, PartidoSemana>()
        repeat(4) { tablero = JornadaGenerator.generar(torneos, tablero).partidos }
        val veces = tablero.values.flatMap { p -> listOfNotNull(p.local, p.visitor).map { p.torneoId to it } }
            .groupingBy { it }.eachCount()
        assertTrue(veces.toString(), veces.values.all { it <= 2 })
    }
    /** Juega [semanas] jornadas seguidas (cada partido generado se registra como jugado). */
    private fun temporada(equipos: List<String>, semanas: Int): Torneo {
        val horarios = lunes + listOf("15:00", "15:50", "16:40", "17:30").map { "Viernes-$it" }
        var t = torneo(equipos, horarios)
        repeat(semanas) {
            val r = JornadaGenerator.generar(listOf(t), emptyMap())
            t = t.copy(games = t.games + r.partidos.values.map { Game(GameTeam(it.local, emptyList()), GameTeam(it.visitor!!, emptyList())) })
        }
        return t
    }

    private fun cruces(t: Torneo) = t.games.groupingBy { setOf(it.local.nombre, it.visitor.nombre) }.eachCount()

    @Test
    fun `con 12 equipos en 11 jornadas todos se enfrentan una sola vez`() {
        val t = temporada(('A'..'L').map { "$it" }, 11)
        val c = cruces(t)
        assertEquals(66, t.games.size)
        assertEquals(66, c.size)
        assertTrue(c.values.all { it == 1 })
    }

    @Test
    fun `con 7 equipos en 7 jornadas no hay cruces repetidos fuera del partido extra`() {
        val t = temporada(('A'..'G').map { "$it" }, 7)
        // 21 cruces posibles: todos se juegan; los repetidos solo vienen del partido extra (regla 7)
        assertEquals(21, cruces(t).size)
    }

    // ---- Regla 8: jugadores que juegan en otra cancha (mismos casos que scripts/jornada.test.mjs) ----

    @Test
    fun `nunca pone a un equipo a la hora en que alguno de sus jugadores juega en otra cancha`() {
        // A no puede en los dos primeros horarios; B tampoco en el primero
        val ocupados = mapOf(lunes[0] to setOf("A", "B"), lunes[1] to setOf("A"))
        val r = JornadaGenerator.generar(listOf(torneo(listOf("A", "B", "C", "D"))), emptyMap(), ocupadosEquipo = ocupados)
        assertEquals(2, r.agregados)
        r.partidos.forEach { (slot, p) ->
            val o = ocupados[slot].orEmpty()
            assertTrue("$slot: ${p.local} vs ${p.visitor}", p.local.uppercase() !in o && p.visitor!!.uppercase() !in o)
        }
        assertTrue(r.sinPartido.isEmpty())
    }

    @Test
    fun `si el unico horario libre esta ocupado para un equipo, ese equipo no juega ahi`() {
        val horarios = lunes.take(1)
        val r = JornadaGenerator.generar(
            listOf(torneo(listOf("A", "B"), horarios)), emptyMap(), ocupadosEquipo = mapOf(lunes[0] to setOf("A")),
        )
        assertEquals(0, r.agregados)
        assertEquals(setOf("A", "B"), r.sinPartido.toSet())
    }

    @Test
    fun `sin empalmes el resultado es el mismo de siempre`() {
        val t = listOf(torneo(listOf("A", "B", "C", "D", "E", "F")))
        assertEquals(
            JornadaGenerator.generar(t, emptyMap()).partidos,
            JornadaGenerator.generar(t, emptyMap(), ocupadosEquipo = mapOf("Sábado-09:00" to setOf("A"))).partidos,
        )
    }

    @Test
    fun `los partidos a mano solo van en horarios permitidos del torneo`() {
        val t = torneo(listOf("A", "B"), lunes.take(2))
        assertTrue(JornadaGenerator.horarioPermitido(t, lunes[0]))
        assertTrue(!JornadaGenerator.horarioPermitido(t, lunes[5]))
        // Un partido viejo fuera de horario se puede dejar donde está, pero no moverlo a otro no permitido
        val viejo = PartidoSemana(lunes[5], "A", "B", "t1", "Liga t1")
        assertTrue(JornadaGenerator.horarioPermitido(t, lunes[5], viejo, origen = lunes[5]))
        assertTrue(!JornadaGenerator.horarioPermitido(t, lunes[6], viejo, origen = lunes[5]))
        assertTrue(!JornadaGenerator.horarioPermitido(torneo(listOf("X", "Y"), lunes.take(1), "t2"), lunes[5], viejo, origen = lunes[5]))
    }

    @Test
    fun `a mano se ofrecen todos los torneos y el autogenerador no sale de los permitidos`() {
        val t1 = torneo(listOf("A", "B"), lunes.take(1), "t1")
        val t2 = torneo(listOf("X", "Y"), lunes.subList(5, 6), "t2")
        val t3 = torneo(listOf("M", "N"), emptyList(), "t3")
        assertEquals(listOf("t2", "t1", "t3"), JornadaGenerator.torneosParaHorarioManual(listOf(t1, t2, t3), lunes[5]).map { it.id })
        assertEquals(listOf("t1", "t3"), JornadaGenerator.torneosParaHorarioManual(listOf(t1, t3), lunes[8]).map { it.id })
        val r = JornadaGenerator.generar(listOf(t1, t2, t3), emptyMap())
        assertEquals(setOf(lunes[0], lunes[5]), r.partidos.keys)
        assertEquals("t1", r.partidos.getValue(lunes[0]).torneoId)
        assertEquals("t2", r.partidos.getValue(lunes[5]).torneoId)
    }

    @Test
    fun `desde Equipos se ofrecen los horarios libres, primero los de su torneo`() {
        val claves = listOf("Lunes-15:00", "Lunes-16:00", "Lunes-17:00", "Martes-15:00")
        val t = torneo(listOf("A", "B"), listOf("Lunes-17:00", "Lunes-16:00"), "t1")
        val r = JornadaGenerator.horariosParaEquipo(t, claves, setOf("Lunes-16:00"))
        assertEquals(
            listOf(
                JornadaGenerator.HorarioParaEquipo("Lunes-17:00", true),
                JornadaGenerator.HorarioParaEquipo("Lunes-15:00", false),
                JornadaGenerator.HorarioParaEquipo("Martes-15:00", false),
            ),
            r,
        )
        assertEquals(emptyList<JornadaGenerator.HorarioParaEquipo>(), JornadaGenerator.horariosParaEquipo(t, claves, claves.toSet()))
    }

    @Test
    fun `el autogenerador completa los horarios con un solo equipo sin moverlo`() {
        val t = torneo(listOf("A", "B", "C", "D")).copy(games = listOf(Game(GameTeam("A", emptyList()), GameTeam("B", emptyList()))))
        val antes = mapOf(lunes[3] to PartidoSemana(lunes[3], "A", null, "t1", "Liga t1"))
        val r = JornadaGenerator.generar(listOf(t), antes)
        // A se queda en su horario y su rival es uno con el que no ha jugado (C, no B)
        assertEquals("A", r.partidos.getValue(lunes[3]).local)
        assertEquals("C", r.partidos.getValue(lunes[3]).visitor)
        assertEquals(listOf(lunes[3]), r.completados)
        // B y D se cruzan en otro horario
        val otros = r.partidos.filterKeys { it != lunes[3] }.values.map { listOf(it.local, it.visitor!!).sorted().joinToString(",") }
        assertEquals(listOf("B,D"), otros)
        assert(lunes[3] in CambiosJornada.horariosNuevos(antes, r.partidos))
        // Si ya todos tienen partido, el rival es uno que solo tiene 1 (no se queda vacío)
        val lleno = antes + (lunes[0] to PartidoSemana(lunes[0], "B", "C", "t1", "Liga t1"))
        val r2 = JornadaGenerator.generar(listOf(torneo(listOf("A", "B", "C"))), lleno)
        assertTrue(r2.partidos.getValue(lunes[3]).visitor in setOf("B", "C"))
        // Sin rival posible (jugador en otra cancha a esa hora) se queda como estaba
        val solo = JornadaGenerator.generar(listOf(torneo(listOf("A", "B"))), antes, ocupadosEquipo = mapOf(lunes[3] to setOf(Empalmes.clave("B"))))
        assertEquals(null, solo.partidos.getValue(lunes[3]).visitor)
        assertEquals(emptyList<String>(), solo.completados)
    }

    // ---- Reglas 9 y 10, liguilla a media semana y equipos fuera (mismos casos que scripts/jornada.test.mjs) ----

    private fun enLiguilla(equipos: List<String>, cruces: List<Pair<String, String>>, ronda: String = "Semifinales") =
        torneo(equipos).copy(
            status = TorneoStatus.Liguilla,
            configLiguilla = ConfigLiguilla(ronda, equipos, equipos, mapOf(ronda to Ronda(cruces.map { Cruce(it.first, it.second) }))),
        )

    @Test
    fun `no usa horarios que ya pasaron ni completa partidos ahi`() {
        val pasados = lunes.take(4).toSet()
        val antes = mapOf(lunes[1] to PartidoSemana(lunes[1], "A", null, "t1", "Liga t1"))
        val r = JornadaGenerator.generar(listOf(torneo(listOf("A", "B", "C", "D", "E"))), antes, pasados = pasados, llenar = true)
        assertTrue(r.agregados > 0)
        assertEquals(antes[lunes[1]], r.partidos[lunes[1]])
        assertEquals(setOf(lunes[1]), r.partidos.keys intersect pasados)
    }

    @Test
    fun `llena los horarios que sobran con segundos partidos, maximo 2 por equipo y sin repetir cruce`() {
        val r = JornadaGenerator.generar(listOf(torneo(listOf("A", "B", "C", "D"))), emptyMap(), llenar = true)
        assertEquals(4, r.agregados)
        assertEquals(2, r.segundos)
        assertEquals(mapOf("A" to 2, "B" to 2, "C" to 2, "D" to 2), vecesPorEquipo(r.partidos.values))
        assertEquals(4, r.partidos.values.map { setOf(it.local, it.visitor) }.toSet().size)
        assertEquals(0, JornadaGenerator.generar(listOf(torneo(listOf("A", "B", "C", "D"), lunes.take(2))), emptyMap(), llenar = true).segundos)
    }

    @Test
    fun `al llenar prefiere otro dia y respeta a los jugadores de otra cancha`() {
        val t = listOf(torneo(listOf("A", "B"), listOf(lunes[0], lunes[1], "Martes-15:30")))
        assertEquals(setOf(lunes[0], "Martes-15:30"), JornadaGenerator.generar(t, emptyMap(), llenar = true).partidos.keys)
        val r = JornadaGenerator.generar(t, emptyMap(), ocupadosEquipo = mapOf("Martes-15:30" to setOf("A")), llenar = true)
        assertEquals(setOf(lunes[0], lunes[1]), r.partidos.keys)
    }

    @Test
    fun `la liguilla se programa aunque el equipo ya haya jugado una vez esa semana`() {
        val t = listOf(enLiguilla(listOf("A", "B", "C", "D"), listOf("A" to "D", "B" to "C")))
        fun jugado(k: String) = k to PartidoSemana(k, "A", "B", "t1", "Liga t1", status = "finalizado")
        val r = JornadaGenerator.generar(t, mapOf(jugado(lunes[0])), llenar = true)
        assertEquals(2, r.agregados)
        assertEquals(emptyList<String>(), r.liguillaPendiente)
        assertEquals(0, JornadaGenerator.generar(t, r.partidos, llenar = true).agregados)
        val dos = JornadaGenerator.generar(t, mapOf(jugado(lunes[0]), jugado(lunes[1])))
        assertEquals(0, dos.agregados)
        assertEquals(listOf("A vs D", "B vs C"), dos.liguillaPendiente)
    }

    @Test
    fun `los eliminados de liguilla nunca reciben partido, ni al llenar horarios`() {
        val t = enLiguilla(listOf("A", "B", "C", "D", "E", "F"), listOf("A" to "B"), "Final")
        val r = JornadaGenerator.generar(listOf(t), emptyMap(), llenar = true)
        assertEquals(listOf("A" to "B"), r.partidos.values.map { it.local to it.visitor })
        assertTrue(r.sinPartido.isEmpty())
    }

    @Test
    fun `no deja fuera a equipos que caben en un horario libre`() {
        val horarios = lunes.take(3)
        val r = JornadaGenerator.generar(
            listOf(torneo(listOf("A", "B", "C", "D"), horarios)), emptyMap(), ocupadosEquipo = horarios.associateWith { setOf("C") },
        )
        assertEquals(listOf("C"), r.sinPartido)
    }

    @Test
    fun `aviso de segundos partidos, liguilla sin lugar y horarios pasados`() {
        fun r(segundos: Int, vararg l: String) = JornadaGenerator.Resultado(emptyMap(), 0, emptyList(), segundos = segundos, liguillaPendiente = l.toList())
        assertEquals("", JornadaGenerator.avisoAutogenerar(r(0), 0))
        assertEquals(
            " 1 es un segundo partido para llenar horarios. 1 cruce de liguilla quedó sin lugar (falta horario o un equipo ya juega 2 veces esta semana): A vs B. No se usó 1 horario que ya pasó.",
            JornadaGenerator.avisoAutogenerar(r(1, "A vs B"), 1),
        )
        assertEquals(
            " 3 son segundos partidos para llenar horarios. 4 cruces de liguilla quedaron sin lugar (falta horario o un equipo ya juega 2 veces esta semana): A vs B, C vs D, E vs F y 1 más. No se usaron 20 horarios que ya pasaron.",
            JornadaGenerator.avisoAutogenerar(r(3, "A vs B", "C vs D", "E vs F", "G vs H"), 20),
        )
    }
}
