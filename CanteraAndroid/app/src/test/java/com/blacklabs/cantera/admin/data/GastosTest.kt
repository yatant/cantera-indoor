package com.blacklabs.cantera.admin.data

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.LocalDate
import java.time.LocalDateTime

class GastosTest {

    private fun gasto(
        montoCent: Long, categoria: CategoriaGasto = CategoriaGasto.Insumos, pago: PagoGasto = PagoGasto.Caja,
        estado: String = "ok", persona: String? = null,
    ) = Gasto(
        id = "g$montoCent${categoria.value}", dia = "2026-11-06", montoCent = montoCent, categoria = categoria,
        descripcion = "x", pago = pago, turnoId = "t1".takeIf { pago == PagoGasto.Caja }, estado = estado,
        personalId = persona, personalNombre = persona,
    )

    private fun venta(totalCent: Long, metodo: String) = VentaGuardada(
        id = "v$totalCent", items = emptyList(), metodoValue = metodo, cajeroId = "caja", cajeroNombre = "Caja",
        dia = "2026-11-06", mes = "2026-11", hora = 13, diaSemana = 5, totalCent = totalCent, costoCent = 0,
        unidades = 1, estado = "ok", horaTexto = "13:00",
    )

    @Test
    fun `el corte resta las salidas del cajon, sin las canceladas ni las de otro pago`() {
        val gastos = listOf(
            gasto(5_000),
            gasto(80_000, CategoriaGasto.Sueldos, persona = "Luis"),
            gasto(3_000, estado = "cancelado"),
            gasto(10_000, pago = PagoGasto.Transferencia),
        )
        val c = CorteCaja.calcular(50_000, listOf(venta(40_000, "efectivo"), venta(9_000, "tarjeta")), gastos)
        assertEquals(2, c.salidas)
        assertEquals(85_000, c.salidasCent)
        assertEquals(50_000 + 40_000 - 85_000L, c.esperadoEfectivoCent)
        assertEquals(0, c.diferencia(5_000))
    }

    @Test
    fun `lo esperado puede quedar por debajo del fondo`() {
        val c = CorteCaja.calcular(10_000, emptyList(), listOf(gasto(15_000)))
        assertEquals(-5_000, c.esperadoEfectivoCent)
    }

    @Test
    fun `el resumen suma por categoria y por persona sin cancelados`() {
        val r = ResumenGastos.de(
            listOf(
                gasto(80_000, CategoriaGasto.Sueldos, PagoGasto.Transferencia, persona = "Luis"),
                gasto(80_001, CategoriaGasto.Sueldos, PagoGasto.Caja, persona = "Luis"),
                gasto(50_000, CategoriaGasto.Sueldos, PagoGasto.Transferencia, persona = "Ana"),
                gasto(300_000, CategoriaGasto.Renta, PagoGasto.Transferencia),
                gasto(9_999, CategoriaGasto.Renta, PagoGasto.Transferencia, estado = "cancelado"),
            )
        )
        assertEquals(510_001, r.totalCent)
        assertEquals(CategoriaGasto.Renta to 300_000L, r.porCategoria.first())
        assertEquals(listOf("Luis" to 160_001L, "Ana" to 50_000L), r.porPersona.map { it.nombre to it.cent })
        assertEquals(2, r.porPersona.first().pagos)
        assertEquals(80_001, r.delCajonCent)
    }

    @Test
    fun `ganancia real es ventas menos costo menos gastos`() {
        assertEquals(1_000, ResumenGastos.gananciaNeta(10_000, 4_000, 5_000))
        assertEquals(-2_000, ResumenGastos.gananciaNeta(10_000, 4_000, 8_000))
    }

    @Test
    fun `un gasto del cajon lleva su turno y su cajero, los demas no`() {
        val base = GastoNuevo(
            dia = LocalDate.of(2026, 11, 6), montoCent = 5_000, categoria = CategoriaGasto.Insumos, descripcion = " Hielo ",
            pago = PagoGasto.Caja, registradoPor = "caja", registradoNombre = "Caja 1",
            momento = LocalDateTime.of(2026, 11, 6, 12, 0), turnoId = "t1", cajeroId = "caja",
        )
        val m = base.toMap()
        assertEquals("t1", m["turnoId"])
        assertEquals("caja", m["cajeroId"])
        assertEquals("2026-11", m["mes"])
        assertEquals("Hielo", m["descripcion"])
        val leido = gastoFrom("g", m)
        assertEquals(PagoGasto.Caja, leido.pago)
        assertEquals("12:00", leido.hora)

        val transf = base.copy(pago = PagoGasto.Transferencia).toMap()
        assertFalse("turnoId" in transf)
        assertFalse("cajeroId" in transf)
    }

    @Test
    fun `sueldos y renta solo los registra el admin`() {
        assertTrue(CategoriaGasto.Sueldos.soloAdmin)
        assertTrue(CategoriaGasto.Renta.soloAdmin)
        assertFalse(CategoriaGasto.Arbitraje.soloAdmin)
        assertEquals(CategoriaGasto.Otros, CategoriaGasto.de("desconocida"))
    }

    @Test
    fun `el personal se guarda y se lee`() {
        val p = Personal("p1", " Luis ", "Árbitro", 80_000, Periodicidad.PorJornada)
        val leido = personalFrom("p1", p.toMap())
        assertEquals("Luis", leido.nombre)
        assertEquals(Periodicidad.PorJornada, leido.periodicidad)
        assertEquals(80_000, leido.sueldoCent)
    }
}
