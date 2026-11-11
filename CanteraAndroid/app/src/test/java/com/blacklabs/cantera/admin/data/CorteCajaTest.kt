package com.blacklabs.cantera.admin.data

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Test
import java.time.LocalDateTime

class CorteCajaTest {

    private fun venta(totalCent: Long, metodo: String, estado: String = "ok") = VentaGuardada(
        id = "v$totalCent$metodo", items = emptyList(), metodoValue = metodo, cajeroId = "caja", cajeroNombre = "Caja",
        dia = "2026-11-06", mes = "2026-11", hora = 13, diaSemana = 5, totalCent = totalCent, costoCent = 0,
        unidades = 1, estado = estado, horaTexto = "13:00", turnoId = "t1",
    )

    private val ventas = listOf(
        venta(4_000, "efectivo"),
        venta(2_550, "efectivo"),
        venta(10_000, "tarjeta"),
        venta(3_000, "transferencia"),
        venta(9_900, "efectivo", estado = "cancelada"),
    )

    @Test
    fun `lo esperado es el fondo mas el efectivo, sin las canceladas`() {
        val c = CorteCaja.calcular(fondoCent = 50_000, ventas = ventas)
        assertEquals(6_550, c.efectivoCent)
        assertEquals(10_000, c.tarjetaCent)
        assertEquals(3_000, c.transferenciaCent)
        assertEquals(19_550, c.ventasCent)
        assertEquals(4, c.tickets)
        assertEquals(1, c.canceladas)
        assertEquals(9_900, c.canceladasCent)
        assertEquals(56_550, c.esperadoEfectivoCent)
    }

    @Test
    fun `la diferencia es positiva si sobra y negativa si falta`() {
        val c = CorteCaja.calcular(50_000, ventas)
        assertEquals(0, c.diferencia(56_550))
        assertEquals(1_000, c.diferencia(57_550))
        assertEquals(-550, c.diferencia(56_000))
    }

    @Test
    fun `los pagos a proveedores del cajon se restan de lo esperado`() {
        fun pago(monto: Long, pago: PagoGasto, cancelado: Boolean = false) =
            PagoProveedor("p$monto", "c1", "Refrescos", montoCent = monto, pago = pago, dia = "2026-11-06", turnoId = "t1", cajeroId = "caja", cancelado = cancelado)
        val c = CorteCaja.calcular(50_000, ventas, pagosProveedor = listOf(pago(20_000, PagoGasto.Caja), pago(5_000, PagoGasto.Caja, cancelado = true), pago(9_000, PagoGasto.Transferencia)))
        assertEquals(1, c.pagosProveedor)
        assertEquals(20_000, c.pagosProveedorCent)
        assertEquals(56_550 - 20_000L, c.esperadoEfectivoCent)
        assertEquals(20_000L, c.toMap()["pagosProveedorCent"])
    }

    @Test
    fun `turno sin ventas solo espera el fondo`() {
        val c = CorteCaja.calcular(30_000, emptyList())
        assertEquals(30_000, c.esperadoEfectivoCent)
        assertEquals(0, c.tickets)
    }

    @Test
    fun `el conteo por billetes y monedas suma en centavos e ignora negativos`() {
        val conteo = mapOf(50_000L to 1L, 20_000L to 2L, 1_000L to 3L, 50L to 4L, 500L to -2L)
        assertEquals(50_000 + 40_000 + 3_000 + 200L, CorteCaja.totalConteo(conteo))
    }

    @Test
    fun `la venta lleva su turno y se vuelve a leer`() {
        val v = VentaNueva(emptyList(), MetodoPago.Efectivo, "caja", "Caja", LocalDateTime.of(2026, 11, 6, 13, 0), turnoId = "t1")
        assertEquals("t1", v.toMap()["turnoId"])
        assertFalse("turnoId" in v.copy(turnoId = null).toMap())
        assertEquals("t1", ventaFrom("x", v.toMap()).turnoId)
    }

    @Test
    fun `un turno cerrado se lee con su corte`() {
        val t = turnoFrom(
            "t1",
            mapOf(
                "cajeroId" to "caja", "cajeroNombre" to "Caja 1", "fondoCent" to 50_000L, "estado" to "cerrado",
                "aperturaLocal" to "2026-11-06T09:05:00", "cierreLocal" to "2026-11-06T18:30:00",
                "contadoCent" to 56_000L, "esperadoEfectivoCent" to 56_550L, "diferenciaCent" to -550L,
                "ventas" to mapOf("tickets" to 4L, "ventasCent" to 19_550L, "efectivoCent" to 6_550L, "tarjetaCent" to 10_000L),
            ),
        )
        assertFalse(t.abierto)
        assertEquals("09:05", t.horaApertura)
        assertEquals("18:30", t.horaCierre)
        assertEquals(-550L, t.diferenciaCent)
        assertEquals(56_550, t.corte!!.esperadoEfectivoCent)
        assertNull(turnoFrom("t2", mapOf("estado" to "abierto")).corte)
    }
}
