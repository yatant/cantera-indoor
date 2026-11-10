package com.blacklabs.cantera.admin.domain

import com.blacklabs.cantera.admin.data.CategoriaGasto
import com.blacklabs.cantera.admin.data.Cobro
import com.blacklabs.cantera.admin.data.ConceptoCobro
import com.blacklabs.cantera.admin.data.Gasto
import com.blacklabs.cantera.admin.data.PagoGasto
import com.blacklabs.cantera.admin.data.PagoMes
import com.blacklabs.cantera.admin.data.TipoCobro
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class EstadoResultadosTest {

    private fun cobro(concepto: ConceptoCobro, monto: Long, estado: String = "ok") = Cobro(
        id = "c${concepto.value}$monto$estado", tipo = concepto.tipo, concepto = concepto, montoCent = monto, metodo = "efectivo",
        dia = "2026-11-06", fechaLocal = "", registradoNombre = "", estado = estado,
    )

    private fun gasto(cat: CategoriaGasto, monto: Long, estado: String = "ok") =
        Gasto("g${cat.value}$monto$estado", "2026-11-06", monto, cat, "", PagoGasto.Transferencia, estado = estado)

    @Test
    fun `suma todos los ingresos y resta costo y gastos, sin cancelados`() {
        val r = EstadoResultados.calcular(
            ventasCent = 1_000_000, costoCent = 400_000,
            cobros = listOf(
                cobro(ConceptoCobro.Inscripcion, 300_000),
                cobro(ConceptoCobro.Arbitraje, 90_000),
                cobro(ConceptoCobro.Abono, 10_000),
                cobro(ConceptoCobro.Renta, 120_000),
                cobro(ConceptoCobro.Renta, 50_000, estado = "cancelado"),
            ),
            pagosEscuela = listOf(PagoMes(60_000, "efectivo", "2026-11-03"), PagoMes(60_000, "transferencia", "2026-11-05")),
            gastos = listOf(gasto(CategoriaGasto.Renta, 500_000), gasto(CategoriaGasto.Sueldos, 200_000), gasto(CategoriaGasto.Otros, 1, estado = "cancelado")),
        )
        val porEtiqueta = r.ingresos.associate { it.etiqueta to it.cent }
        assertEquals(1_000_000L, porEtiqueta["Tienda"])
        assertEquals(300_000L, porEtiqueta["Inscripciones"])
        assertEquals(100_000L, porEtiqueta["Arbitrajes y abonos"])
        assertEquals(120_000L, porEtiqueta["Rentas de cancha"])
        assertEquals(120_000L, porEtiqueta["Escuelita"])
        assertEquals(1_640_000, r.ingresosCent)
        assertEquals(700_000, r.gastosCent)
        assertEquals(1_640_000 - 400_000 - 700_000L, r.utilidadCent)
        assertEquals(540_000 * 100.0 / 1_640_000, r.margenPct!!, 0.0001)
    }

    @Test
    fun `mes sin ingresos no tiene margen y la perdida es negativa`() {
        val r = EstadoResultados.calcular(0, 0, emptyList(), emptyList(), listOf(gasto(CategoriaGasto.Servicios, 80_000)))
        assertNull(r.margenPct)
        assertEquals(-80_000, r.utilidadCent)
    }

    @Test
    fun `entradas por forma de pago juntan tienda, cobros y escuelita`() {
        val r = EstadoResultados.calcular(
            ventasCent = 50_000, costoCent = 0,
            cobros = listOf(cobro(ConceptoCobro.Renta, 30_000), cobro(ConceptoCobro.Renta, 9_000, estado = "cancelado")),
            pagosEscuela = listOf(PagoMes(20_000, "transferencia", "2026-11-03")),
            gastos = listOf(gasto(CategoriaGasto.Renta, 10_000)),
            ventasPorMetodo = mapOf("efectivo" to 40_000, "tarjeta" to 10_000),
        )
        val entradas = r.entradasPorMetodo.toMap()
        assertEquals(70_000L, entradas["Efectivo"])
        assertEquals(10_000L, entradas["Tarjeta"])
        assertEquals(20_000L, entradas["Transferencia"])
        assertEquals(r.ingresosCent, r.entradasPorMetodo.sumOf { it.second })
        assertEquals(listOf("Transferencia" to 10_000L), r.salidasPorMetodo)
    }

    @Test
    fun `libro csv trae una fila por movimiento, sin cancelados y con comillas cuando hace falta`() {
        val csv = EstadoResultados.libroCsv(
            mes = "2026-11",
            ventasPorMetodo = mapOf("efectivo" to 12_345),
            costoCent = 5_000,
            cobros = listOf(cobro(ConceptoCobro.Inscripcion, 100_000), cobro(ConceptoCobro.Arbitraje, 1, estado = "cancelado")),
            pagosEscuela = mapOf("alumno1234567" to PagoMes(60_000, "efectivo", "2026-11-03")),
            gastos = listOf(Gasto("g1", "2026-11-04", 2_000, CategoriaGasto.Otros, "Cal, pintura", PagoGasto.Caja)),
            alumnos = mapOf("alumno1234567" to "ANA"),
        ).removePrefix("\uFEFF").trim().lines()
        assertEquals("Fecha,Tipo,Concepto,Detalle,Forma de pago,Ingreso,Egreso,Folio", csv.first())
        assertEquals(6, csv.size) // encabezado + tienda + costo + cobro + escuelita + gasto
        org.junit.Assert.assertTrue(csv.any { it.startsWith("2026-11,Ingreso,Tienda,") && it.contains(",123.45,") })
        org.junit.Assert.assertTrue(csv.any { it.contains("Cuota 2026-11 · ANA") && it.contains(",600.00,") })
        org.junit.Assert.assertTrue(csv.any { it.contains("\"Cal, pintura\"") && it.endsWith(",20.00,G1") })
    }
}
