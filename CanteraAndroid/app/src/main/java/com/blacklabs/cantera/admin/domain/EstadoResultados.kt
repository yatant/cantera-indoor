package com.blacklabs.cantera.admin.domain

import com.blacklabs.cantera.admin.data.CategoriaGasto
import com.blacklabs.cantera.admin.data.Cobro
import com.blacklabs.cantera.admin.data.Compra
import com.blacklabs.cantera.admin.data.EstadoCompra
import com.blacklabs.cantera.admin.data.ConceptoCobro
import com.blacklabs.cantera.admin.data.Gasto
import com.blacklabs.cantera.admin.data.MetodoPago
import com.blacklabs.cantera.admin.data.PagoMes
import com.blacklabs.cantera.admin.data.ResumenGastos

/**
 * Estado de resultados de un mes: todo lo que entró (tienda, cuotas de equipos, rentas, pádel, escuelita)
 * menos el costo de lo vendido, las cortesías y los gastos. Lecturas: 1 resumen mensual del POS + los cobros y los
 * gastos del mes + 1 documento de pagos de la escuelita.
 */
object EstadoResultados {

    data class Ingreso(val etiqueta: String, val cent: Long)

    data class Resultado(
        val ingresos: List<Ingreso>,
        /** Costo de los productos vendidos en la tienda. */
        val costoVentasCent: Long,
        val gastos: List<Pair<CategoriaGasto, Long>>,
        /** Dinero que entró por forma de pago (efectivo, tarjeta, transferencia), de mayor a menor. */
        val entradasPorMetodo: List<Pair<String, Long>> = emptyList(),
        /** Gastos por cómo se pagaron (transferencia, efectivo aparte, del cajón…), de mayor a menor. */
        val salidasPorMetodo: List<Pair<String, Long>> = emptyList(),
        /** Costo de lo regalado en cortesías (no es venta, pero sí salió del inventario). */
        val cortesiasCostoCent: Long = 0,
    ) {
        val ingresosCent get() = ingresos.sumOf { it.cent }
        val gastosCent get() = gastos.sumOf { it.second }
        val utilidadBrutaCent get() = ingresosCent - costoVentasCent - cortesiasCostoCent
        val utilidadCent get() = utilidadBrutaCent - gastosCent

        /** Margen sobre los ingresos, en porcentaje; null si no hubo ingresos. */
        val margenPct get() = if (ingresosCent > 0) utilidadCent * 100.0 / ingresosCent else null
    }

    /**
     * [ventasCent] y [costoCent]: del resumen mensual del POS (ya sin las ventas canceladas).
     * [pagosEscuela]: los del documento `escuela_pagos/{mes}` (cuotas de ese mes).
     */
    fun calcular(
        ventasCent: Long,
        costoCent: Long,
        cobros: List<Cobro>,
        pagosEscuela: Collection<PagoMes>,
        gastos: List<Gasto>,
        /** Ventas de la tienda por método (`pos_resumen_mensual.metodos.{metodo}.cent`). */
        ventasPorMetodo: Map<String, Long> = emptyMap(),
        /**
         * Lo regalado a costo (`pos_resumen_mensual.cortesias.costoCent`); se resta como costo, igual que
         * la «ganancia real» de Estadísticas.
         */
        cortesiasCostoCent: Long = 0,
    ): Resultado {
        val ok = cobros.filterNot { it.cancelado }
        fun suma(vararg c: ConceptoCobro) = ok.filter { it.concepto in c }.sumOf { it.montoCent }
        val ingresos = listOf(
            Ingreso("Tienda", ventasCent),
            Ingreso("Inscripciones", suma(ConceptoCobro.Inscripcion)),
            Ingreso("Arbitrajes y abonos", suma(ConceptoCobro.Arbitraje, ConceptoCobro.Abono)),
            Ingreso("Rentas de cancha", suma(ConceptoCobro.Renta)),
            Ingreso("Rentas de pádel", suma(ConceptoCobro.Padel)),
            Ingreso("Escuelita", pagosEscuela.sumOf { it.montoCent }),
        )
        val entradas = mutableMapOf<String, Long>()
        fun entra(metodo: String, cent: Long) { if (cent != 0L) entradas.merge(MetodoPago.etiqueta(metodo), cent, Long::plus) }
        ventasPorMetodo.forEach { (m, c) -> entra(m, c) }
        ok.forEach { entra(it.metodo, it.montoCent) }
        pagosEscuela.forEach { entra(it.metodo, it.montoCent) }
        val salidas = gastos.filterNot { it.cancelado }.groupBy { it.pago.label }
            .mapValues { (_, l) -> l.sumOf { it.montoCent } }
        return Resultado(
            ingresos, costoCent, ResumenGastos.de(gastos).porCategoria,
            entradasPorMetodo = entradas.toList().sortedByDescending { it.second },
            salidasPorMetodo = salidas.toList().sortedByDescending { it.second },
            cortesiasCostoCent = cortesiasCostoCent.coerceAtLeast(0),
        )
    }

    /** Ventas de la tienda de un día con una forma de pago (de `pos_resumen_diario`). */
    data class VentaDia(val dia: String, val metodo: String, val cent: Long, val tickets: Long)

    /**
     * Ventas de la tienda por día y forma de pago, de los resúmenes diarios del mes (ya sin
     * canceladas): para la factura global a público en general. Igual que ventasPorDia en la web.
     * [resumenes]: id del día ("2026-11-06") → datos del resumen (`metodos.{metodo}.cent/tickets`).
     */
    fun ventasPorDia(resumenes: List<Pair<String, Map<String, Any?>>>): List<VentaDia> =
        resumenes.flatMap { (dia, datos) ->
            (datos["metodos"] as? Map<*, *>).orEmpty().mapNotNull { (k, v) ->
                val m = v as? Map<*, *> ?: return@mapNotNull null
                val cent = (m["cent"] as? Number)?.toLong() ?: return@mapNotNull null
                if (cent == 0L) null else VentaDia(dia, k as? String ?: return@mapNotNull null, cent, (m["tickets"] as? Number)?.toLong() ?: 0)
            }
        }.sortedWith(compareBy({ it.dia }, { it.metodo }))

    private fun pesos(c: Long) = if (c == 0L) "" else java.math.BigDecimal.valueOf(c, 2).toPlainString()
    private fun plural(n: Long, uno: String, varios: String) = "$n ${if (n == 1L) uno else varios}"

    /**
     * Libro del mes en CSV para el contador o una hoja de cálculo: una fila por cobro, pago de la
     * escuelita, gasto y compra a proveedor (sin cancelados), la tienda por día y forma de pago (o del
     * mes, si no hay resúmenes diarios) y el costo de lo vendido. Las compras son mercancía (Tipo
     * «Compra»): su costo entra en «Costo de lo vendido» cuando se vende, así que no se suman a los egresos.
     * Importes en pesos con punto decimal; separador coma; UTF-8 con BOM para que Excel lea los acentos.
     */
    fun libroCsv(
        mes: String,
        ventasPorMetodo: Map<String, Long>,
        costoCent: Long,
        cobros: List<Cobro>,
        pagosEscuela: Map<String, PagoMes>,
        gastos: List<Gasto>,
        /** alumnoId → nombre, si se conoce (para el detalle de la escuelita). */
        alumnos: Map<String, String> = emptyMap(),
        /** Lo que regresa [ventasPorDia]; vacío = la tienda va resumida por mes. */
        dias: List<VentaDia> = emptyList(),
        /** Compras del mes (`pos_compras` con `mes`). */
        compras: List<Compra> = emptyList(),
        /** Costo de las cortesías del mes (renglón «Cortesías», tipo Costo). */
        cortesiasCostoCent: Long = 0,
    ): String {
        data class Fila(
            val fecha: String, val tipo: String, val concepto: String, val detalle: String, val metodo: String,
            val ingreso: Long, val egreso: Long, val folio: String, val rfc: String = "", val folioFiscal: String = "",
        )
        val filas = mutableListOf<Fila>()
        if (dias.isNotEmpty()) {
            dias.forEach { d ->
                filas += Fila(d.dia, "Ingreso", "Tienda", "Ventas del día · ${plural(d.tickets, "ticket", "tickets")}", MetodoPago.etiqueta(d.metodo), d.cent, 0, "")
            }
        } else {
            ventasPorMetodo.filterValues { it != 0L }.toSortedMap().forEach { (m, c) ->
                filas += Fila(mes, "Ingreso", "Tienda", "Ventas del mes (resumen)", MetodoPago.etiqueta(m), c, 0, "")
            }
        }
        if (costoCent != 0L) filas += Fila(mes, "Costo", "Costo de lo vendido", "Tienda", "", 0, costoCent, "")
        if (cortesiasCostoCent > 0) filas += Fila(mes, "Costo", "Cortesías", "Tienda · regalado a costo", "", 0, cortesiasCostoCent, "")
        cobros.filterNot { it.cancelado }.forEach { c ->
            val detalle = when (c.tipo) {
                com.blacklabs.cantera.admin.data.TipoCobro.Renta -> "${c.cliente} · renta ${c.rentaFecha}".trim()
                com.blacklabs.cantera.admin.data.TipoCobro.Padel -> "${c.cliente} · pádel ${c.rentaFecha} ${Padel.horaYCancha(c.padelId)}".trim()
                com.blacklabs.cantera.admin.data.TipoCobro.Equipo -> "${c.equipo} · ${c.torneoNombre}"
            }
            filas += Fila(c.dia, "Ingreso", c.concepto.label, detalle, MetodoPago.etiqueta(c.metodo), c.montoCent, 0, c.folio)
        }
        pagosEscuela.forEach { (alumnoId, p) ->
            filas += Fila(p.fecha.take(10), "Ingreso", "Escuelita", "Cuota $mes · ${alumnos[alumnoId] ?: alumnoId.take(8)}", MetodoPago.etiqueta(p.metodo), p.montoCent, 0, "")
        }
        gastos.filterNot { it.cancelado }.forEach { g ->
            val detalle = listOf(g.descripcion, g.personalNombre.orEmpty(), g.periodo).filter { it.isNotBlank() }.joinToString(" · ")
            filas += Fila(g.dia, "Egreso", g.categoria.label, detalle, g.pago.label, 0, g.montoCent, g.id.take(8).uppercase(), g.rfc, g.folioFiscal)
        }
        compras.filter { it.estado != EstadoCompra.Cancelada }.forEach { c ->
            val saldo = (c.totalCent - c.pagadoCent).coerceAtLeast(0)
            val estado = if (saldo > 0) "debe \$${pesos(saldo)}, vence ${c.vence}".trim() else "pagada"
            filas += Fila(
                c.dia, "Compra", "Mercanc\u00EDa", "${c.proveedorNombre} \u00B7 ${plural(c.piezas.toLong(), "pieza", "piezas")} \u00B7 $estado",
                if (c.credito) "Cr\u00E9dito" else "Contado", 0, c.totalCent, c.id.take(8).uppercase(), c.proveedorRfc, c.folio,
            )
        }
        fun celda(s: String) = if (s.any { it == ',' || it == '"' || it == '\n' }) "\"" + s.replace("\"", "\"\"") + "\"" else s
        return buildString {
            append('\uFEFF')
            append("Fecha,Tipo,Concepto,Detalle,Forma de pago,Ingreso,Egreso,Folio,RFC,Folio fiscal\n")
            filas.sortedBy { it.fecha }.forEach { f ->
                append(listOf(f.fecha, f.tipo, f.concepto, f.detalle, f.metodo, pesos(f.ingreso), pesos(f.egreso), f.folio, f.rfc, f.folioFiscal).joinToString(",") { celda(it) })
                append('\n')
            }
        }
    }
}
