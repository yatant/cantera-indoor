package com.blacklabs.cantera.admin.domain

import com.blacklabs.cantera.admin.data.Equipo
import com.blacklabs.cantera.admin.data.PartidoSemana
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
}
