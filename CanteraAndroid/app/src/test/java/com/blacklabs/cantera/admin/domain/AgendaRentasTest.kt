package com.blacklabs.cantera.admin.domain

import com.blacklabs.cantera.admin.data.Horarios
import com.blacklabs.cantera.admin.data.PartidoSemana
import com.blacklabs.cantera.admin.data.Renta
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.LocalDate

class AgendaRentasTest {

    // Sábado 14 de noviembre de 2026
    private val sabado = LocalDate.of(2026, 11, 14)

    private fun partido(key: String) = PartidoSemana(key, "Tigres", "Leones", "t1", "Liga")

    private fun renta(id: String, inicio: String, minutos: Int, fecha: String = "2026-11-14", cancha: String = "rapido", estado: String = "apartada") =
        Renta(id, cancha, fecha, inicio, minutos, "Cliente $id", estado = estado)

    @Test
    fun `un partido dura hasta el siguiente horario del esquema`() {
        val p = AgendaRentas.partidosDelDia(sabado, mapOf("Sábado-10:00" to partido("Sábado-10:00")), Horarios.esquema)
        assertEquals(1, p.size)
        assertEquals(600, p[0].inicioMin)
        assertEquals(650, p[0].finMin) // siguiente: 10:50
    }

    @Test
    fun `el ultimo partido del dia dura 50 minutos`() {
        val p = AgendaRentas.partidosDelDia(sabado, mapOf("Sábado-20:20" to partido("Sábado-20:20")), Horarios.esquema)
        assertEquals(20 * 60 + 20 + AgendaRentas.DURACION_PARTIDO_MIN, p[0].finMin)
    }

    @Test
    fun `solo cuentan los partidos de ese dia y el domingo no hay jornada`() {
        val partidos = mapOf("Lunes-15:00" to partido("Lunes-15:00"))
        assertTrue(AgendaRentas.partidosDelDia(sabado, partidos, Horarios.esquema).isEmpty())
        assertEquals("Domingo", AgendaRentas.diaJornada(LocalDate.of(2026, 11, 15)))
    }

    @Test
    fun `detecta choques con partidos y con otras rentas, pero no tocar el borde`() {
        val ocupado = AgendaRentas.agenda(
            AgendaRentas.partidosDelDia(sabado, mapOf("Sábado-10:00" to partido("Sábado-10:00")), Horarios.esquema),
            AgendaRentas.rentasDelDia(listOf(renta("r1", "18:00", 90)), "2026-11-14", "rapido"),
        )
        assertEquals(1, AgendaRentas.choques("09:30", 60, ocupado).size) // 9:30–10:30 pisa el partido
        assertTrue(AgendaRentas.choques("10:50", 60, ocupado).isEmpty()) // empieza justo al terminar
        assertTrue(AgendaRentas.choques("17:00", 60, ocupado).isEmpty()) // termina justo a las 18:00
        assertEquals(1, AgendaRentas.choques("19:00", 60, ocupado).size) // la renta va hasta 19:30
    }

    @Test
    fun `ignora rentas canceladas, de otra cancha, de otro dia y la que se esta editando`() {
        val rentas = listOf(
            renta("r1", "18:00", 60, estado = "cancelada"),
            renta("r2", "18:00", 60, cancha = "f7"),
            renta("r3", "18:00", 60, fecha = "2026-11-13"),
            renta("r4", "18:00", 60),
        )
        assertTrue(AgendaRentas.rentasDelDia(rentas, "2026-11-14", "rapido", exceptoId = "r4").isEmpty())
        assertEquals(1, AgendaRentas.rentasDelDia(rentas, "2026-11-14", "rapido").size)
    }

    // ---------- Rentas en la jornada ----------

    private val domingo = LocalDate.of(2026, 11, 8) // semana del sábado 14

    @Test
    fun `la semana empieza en domingo y cada dia de la jornada tiene su fecha`() {
        assertEquals(domingo, AgendaRentas.domingoDe(sabado))
        assertEquals(domingo, AgendaRentas.domingoDe(domingo))
        assertEquals(LocalDate.of(2026, 11, 9), AgendaRentas.fechaDelDia(domingo, "Lunes"))
        assertEquals(sabado, AgendaRentas.fechaDelDia(domingo, "Sábado"))
    }

    @Test
    fun `marca los horarios de la jornada que pisa una renta`() {
        // Sábado: 18:30, 19:20, 20:20. Renta 19:00–20:00 pisa 18:30 (hasta 19:20) y 19:20 (hasta 20:20)
        val r = AgendaRentas.rentasPorSlot(domingo, Horarios.esquema, listOf(renta("r1", "19:00", 60)), "rapido")
        assertEquals(setOf("Sábado-18:30", "Sábado-19:20"), r.keys)
        assertEquals("r1", r.getValue("Sábado-18:30").single().id)
    }

    @Test
    fun `una renta que toca el borde de un horario no lo marca`() {
        // Lunes 15:00–15:50: la renta empieza justo cuando termina
        val r = AgendaRentas.rentasPorSlot(domingo, Horarios.esquema, listOf(renta("r1", "15:50", 50, fecha = "2026-11-09")), "rapido")
        assertEquals(setOf("Lunes-15:50"), r.keys)
    }

    @Test
    fun `no marca rentas canceladas, de otra cancha, de otra semana o en domingo`() {
        val rentas = listOf(
            renta("r1", "18:30", 60, estado = "cancelada"),
            renta("r2", "18:30", 60, cancha = "f7"),
            renta("r3", "18:30", 60, fecha = "2026-11-21"),
            renta("r4", "18:30", 60, fecha = "2026-11-15"), // domingo
        )
        assertTrue(AgendaRentas.rentasPorSlot(domingo, Horarios.esquema, rentas, "rapido").isEmpty())
    }

    @Test
    fun `el autogenerador no usa horarios rentados`() {
        val torneo = com.blacklabs.cantera.admin.data.Torneo(
            id = "t1", nombre = "Liga", status = com.blacklabs.cantera.admin.data.TorneoStatus.Activo,
            equipos = listOf("A", "B", "C", "D").map { com.blacklabs.cantera.admin.data.Equipo(it) },
            horariosPermitidos = listOf("Lunes-15:00", "Lunes-15:50", "Lunes-16:40"),
            games = emptyList(), configLiguilla = null,
        )
        val r = JornadaGenerator.generar(listOf(torneo), emptyMap(), bloqueados = setOf("Lunes-15:00"))
        assertEquals(setOf("Lunes-15:50", "Lunes-16:40"), r.partidos.keys)
    }
}
