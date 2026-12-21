package com.blacklabs.cantera.admin.domain

import com.blacklabs.cantera.admin.data.CategoriaGasto
import com.blacklabs.cantera.admin.data.Cobro
import com.blacklabs.cantera.admin.data.Compra
import com.blacklabs.cantera.admin.data.EstadoCompra
import com.blacklabs.cantera.admin.data.ItemCompra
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
                cobro(ConceptoCobro.Padel, 30_000),
                cobro(ConceptoCobro.Padel, 9_000, estado = "cancelado"),
            ),
            pagosEscuela = listOf(PagoMes(60_000, "efectivo", "2026-11-03"), PagoMes(60_000, "transferencia", "2026-11-05")),
            gastos = listOf(gasto(CategoriaGasto.Renta, 500_000), gasto(CategoriaGasto.Sueldos, 200_000), gasto(CategoriaGasto.Otros, 1, estado = "cancelado")),
        )
        val porEtiqueta = r.ingresos.associate { it.etiqueta to it.cent }
        assertEquals(1_000_000L, porEtiqueta["Tienda"])
        assertEquals(300_000L, porEtiqueta["Inscripciones"])
        assertEquals(100_000L, porEtiqueta["Arbitrajes y abonos"])
        assertEquals(120_000L, porEtiqueta["Rentas de cancha"])
        assertEquals(30_000L, porEtiqueta["Rentas de pádel"])
        assertEquals(120_000L, porEtiqueta["Escuelita"])
        assertEquals(1_670_000, r.ingresosCent)
        assertEquals(700_000, r.gastosCent)
        assertEquals(1_670_000 - 400_000 - 700_000L, r.utilidadCent)
        assertEquals(570_000 * 100.0 / 1_670_000, r.margenPct!!, 0.0001)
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
        assertEquals("Fecha,Tipo,Concepto,Detalle,Forma de pago,Ingreso,Egreso,Folio,RFC,Folio fiscal", csv.first())
        assertEquals(6, csv.size) // encabezado + tienda + costo + cobro + escuelita + gasto
        org.junit.Assert.assertTrue(csv.any { it.startsWith("2026-11,Ingreso,Tienda,") && it.contains(",123.45,") })
        org.junit.Assert.assertTrue(csv.any { it.contains("Cuota 2026-11 · ANA") && it.contains(",600.00,") })
        org.junit.Assert.assertTrue(csv.any { it.contains("\"Cal, pintura\"") && it.endsWith(",20.00,G1,,") })
    }

    @Test
    fun `ventas por dia salen de los resumenes diarios, sin metodos en cero, por dia y metodo`() {
        val dias = EstadoResultados.ventasPorDia(listOf(
            "2026-11-07" to mapOf("metodos" to mapOf("tarjeta" to mapOf("cent" to 5_000L, "tickets" to 2L), "efectivo" to mapOf("cent" to 0L, "tickets" to 0L))),
            "2026-11-06" to mapOf("metodos" to mapOf("transferencia" to mapOf("cent" to 1_000L, "tickets" to 1L), "efectivo" to mapOf("cent" to 3_000L, "tickets" to 3L))),
            "2026-11-08" to emptyMap(),
        ))
        assertEquals(
            listOf(
                EstadoResultados.VentaDia("2026-11-06", "efectivo", 3_000, 3),
                EstadoResultados.VentaDia("2026-11-06", "transferencia", 1_000, 1),
                EstadoResultados.VentaDia("2026-11-07", "tarjeta", 5_000, 2),
            ),
            dias,
        )
    }

    @Test
    fun `libro csv con ventas por dia, compras a proveedor y datos de la factura de los gastos`() {
        fun compra(id: String, dia: String, prov: String, rfc: String, folio: String, piezas: List<Long>, total: Long, pagado: Long, credito: Boolean, vence: String, estado: EstadoCompra) =
            Compra(id, "pv", prov, rfc, folio, items = piezas.map { ItemCompra("p", "P", it, 0) }, totalCent = total, dia = dia, credito = credito, vence = vence, pagadoCent = pagado, estado = estado)
        val csv = EstadoResultados.libroCsv(
            mes = "2026-11",
            ventasPorMetodo = mapOf("efectivo" to 4_000),
            costoCent = 0,
            cobros = emptyList(),
            pagosEscuela = emptyMap(),
            gastos = listOf(Gasto("g2", "2026-11-05", 50_000, CategoriaGasto.Servicios, "Luz", PagoGasto.Transferencia, rfc = "CFE370814QI0", folioFiscal = "6F9619FF-8B86-D011-B42D-00C04FC964FF")),
            dias = listOf(EstadoResultados.VentaDia("2026-11-06", "efectivo", 3_000, 3), EstadoResultados.VentaDia("2026-11-07", "efectivo", 1_000, 1)),
            compras = listOf(
                compra("compra01x", "2026-11-04", "Refrescos SA", "RBA010101AB1", "A-123", listOf(24, 1), 30_000, 10_000, true, "2026-11-11", EstadoCompra.Pendiente),
                compra("compra02x", "2026-11-05", "Botanas", "", "", listOf(1), 5_000, 5_000, false, "", EstadoCompra.Pagada),
                compra("compra03x", "2026-11-05", "Cancelada", "", "", emptyList(), 9_900, 0, false, "", EstadoCompra.Cancelada),
            ),
        ).removePrefix("\uFEFF").trim().lines()
        assertEquals(6, csv.size) // encabezado + 2 días de tienda (no el resumen del mes) + gasto + 2 compras
        org.junit.Assert.assertFalse(csv.any { it.contains("Ventas del mes") })
        assertEquals("2026-11-04,Compra,Mercancía,\"Refrescos SA · 25 piezas · debe \$200.00, vence 2026-11-11\",Crédito,,300.00,COMPRA01,RBA010101AB1,A-123", csv[1])
        assertEquals("2026-11-05,Egreso,\"Luz, agua e internet\",Luz,Transferencia,,500.00,G2,CFE370814QI0,6F9619FF-8B86-D011-B42D-00C04FC964FF", csv[2])
        assertEquals("2026-11-05,Compra,Mercancía,Botanas · 1 pieza · pagada,Contado,,50.00,COMPRA02,,", csv[3])
        assertEquals("2026-11-06,Ingreso,Tienda,Ventas del día · 3 tickets,Efectivo,30.00,,,,", csv[4])
        assertEquals("2026-11-07,Ingreso,Tienda,Ventas del día · 1 ticket,Efectivo,10.00,,,,", csv[5])
    }

    @Test
    fun `las cortesias se restan a costo en la utilidad y salen en el libro`() {
        val r = EstadoResultados.calcular(
            ventasCent = 100_000, costoCent = 40_000, cobros = emptyList(), pagosEscuela = emptyList(),
            gastos = listOf(gasto(CategoriaGasto.Otros, 10_000)), cortesiasCostoCent = 5_000,
        )
        assertEquals(5_000L, r.cortesiasCostoCent)
        assertEquals(55_000L, r.utilidadBrutaCent)
        assertEquals(45_000L, r.utilidadCent)
        assertEquals(100_000L, r.ingresosCent) // una cortesía no es ingreso
        val sin = EstadoResultados.calcular(100_000, 40_000, emptyList(), emptyList(), emptyList())
        assertEquals(0L, sin.cortesiasCostoCent)
        val csv = EstadoResultados.libroCsv("2026-11", mapOf("efectivo" to 100_000L), 40_000, emptyList(), emptyMap(), emptyList(), cortesiasCostoCent = 5_000)
        assert(csv.contains("2026-11,Costo,Cortesías,Tienda · regalado a costo,,,50.00,"))
        assert(!EstadoResultados.libroCsv("2026-11", emptyMap(), 1, emptyList(), emptyMap(), emptyList()).contains("Cortesías"))
    }
}
