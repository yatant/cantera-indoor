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
        assertNull(AgendaRentas.diaJornada(LocalDate.of(2026, 11, 15)))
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
}
