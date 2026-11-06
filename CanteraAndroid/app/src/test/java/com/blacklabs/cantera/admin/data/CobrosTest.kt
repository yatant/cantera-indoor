package com.blacklabs.cantera.admin.data

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.LocalDateTime

class CobrosTest {

    private val momento = LocalDateTime.of(2026, 11, 6, 20, 15, 30)

    @Test
    fun `un cobro de equipo con turno guarda el turno, el cajero y los campos que exigen las reglas`() {
        val m = CobroNuevo(
            Pagador.DeEquipo("t1", "Liga", "Tigres"), ConceptoCobro.Arbitraje, 30_000, MetodoPago.Efectivo,
            "caja", "Caja 1", momento, turnoId = "turno1",
        ).toMap()
        assertEquals("equipo", m["tipo"])
        assertEquals("arbitraje", m["concepto"])
        assertEquals("2026-11-06", m["dia"])
        assertEquals("2026-11", m["mes"])
        assertEquals("turno1", m["turnoId"])
        assertEquals("caja", m["cajeroId"])
        assertEquals("Tigres", m["equipo"])
        assertFalse(m.containsKey("rentaId"))
        assertFalse(m.containsKey("nota"))
    }

    @Test
    fun `un cobro de renta sin turno no lleva cajero`() {
        val m = CobroNuevo(
            Pagador.DeRenta("r1", "2026-11-14", "Pérez"), ConceptoCobro.Renta, 50_000, MetodoPago.Transferencia,
            "ana", "Ana", momento, nota = " anticipo ",
        ).toMap()
        assertEquals("renta", m["tipo"])
        assertEquals("r1", m["rentaId"])
        assertEquals("anticipo", m["nota"])
        assertFalse(m.containsKey("turnoId"))
        assertFalse(m.containsKey("cajeroId"))
    }

    @Test
    fun `se vuelve a leer igual`() {
        val nuevo = CobroNuevo(Pagador.DeEquipo("t1", "Liga", "Tigres"), ConceptoCobro.Inscripcion, 150_000, MetodoPago.Tarjeta, "caja", "Caja", momento)
        val c = cobroFrom("abcdefgh123", nuevo.toMap())
        assertEquals(ConceptoCobro.Inscripcion, c.concepto)
        assertEquals("ABCDEFGH", c.folio)
        assertEquals("Tigres", c.deQuien)
        assertEquals("20:15", c.hora)
        assertNull(c.turnoId)
    }

    @Test
    fun `el corte suma al cajon solo los cobros en efectivo no cancelados`() {
        fun cobro(monto: Long, metodo: String, estado: String = "ok") = Cobro(
            "c$monto$metodo$estado", TipoCobro.Equipo, ConceptoCobro.Arbitraje, monto, metodo, "2026-11-06", "", "", estado,
        )
        val c = CorteCaja.calcular(
            fondoCent = 50_000, ventas = emptyList(),
            cobros = listOf(cobro(30_000, "efectivo"), cobro(20_000, "transferencia"), cobro(99_000, "efectivo", "cancelado")),
        )
        assertEquals(2, c.cobros)
        assertEquals(50_000, c.cobrosCent)
        assertEquals(30_000, c.cobrosEfectivoCent)
        assertEquals(80_000, c.esperadoEfectivoCent)
        assertEquals(30_000L, c.toMap()["cobrosEfectivoCent"])
    }

    @Test
    fun `renta calcula su fin y el precio sugerido es proporcional`() {
        val r = Renta("r1", "f7", "2026-11-14", "18:30", 90, "Pérez")
        assertEquals("20:00", r.fin)
        val cfg = ConfigRentas(mapOf("f7" to 80_000L))
        assertEquals(120_000, cfg.precio("f7", 90))
        assertEquals(0, cfg.precio("rapido", 60))
        assertTrue(rentaFrom("r1", r.toMap()).let { it.inicio == "18:30" && it.minutos == 90 && it.canchaId == "f7" })
    }

    @Test
    fun `las cuotas se leen del torneo y faltantes valen cero`() {
        assertEquals(CuotasTorneo(150_000, 30_000), cuotasFrom(mapOf("inscripcionCent" to 150_000L, "arbitrajeCent" to 30_000L)))
        assertEquals(CuotasTorneo(), cuotasFrom(null))
        assertFalse(CuotasTorneo().cobra)
    }
}
