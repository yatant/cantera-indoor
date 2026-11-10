package com.blacklabs.cantera.admin.domain

import com.blacklabs.cantera.admin.data.CategoriaGasto
import com.blacklabs.cantera.admin.data.Cobro
import com.blacklabs.cantera.admin.data.ConceptoCobro
import com.blacklabs.cantera.admin.data.Gasto
import com.blacklabs.cantera.admin.data.MetodoPago
import com.blacklabs.cantera.admin.data.PagoMes
import com.blacklabs.cantera.admin.data.ResumenGastos

/**
 * Estado de resultados de un mes: todo lo que entró (tienda, cuotas de equipos, rentas, escuelita)
 * menos el costo de lo vendido y los gastos. Lecturas: 1 resumen mensual del POS + los cobros y los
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
    ) {
        val ingresosCent get() = ingresos.sumOf { it.cent }
        val gastosCent get() = gastos.sumOf { it.second }
        val utilidadBrutaCent get() = ingresosCent - costoVentasCent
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
    ): Resultado {
        val ok = cobros.filterNot { it.cancelado }
        fun suma(vararg c: ConceptoCobro) = ok.filter { it.concepto in c }.sumOf { it.montoCent }
        val ingresos = listOf(
            Ingreso("Tienda", ventasCent),
            Ingreso("Inscripciones", suma(ConceptoCobro.Inscripcion)),
            Ingreso("Arbitrajes y abonos", suma(ConceptoCobro.Arbitraje, ConceptoCobro.Abono)),
            Ingreso("Rentas de cancha", suma(ConceptoCobro.Renta)),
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
        )
    }

    /**
     * Libro del mes en CSV para el contador o una hoja de cálculo: una fila por cobro, pago de la
     * escuelita y gasto (sin cancelados), más la tienda resumida por forma de pago y su costo.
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
    ): String {
        data class Fila(val fecha: String, val tipo: String, val concepto: String, val detalle: String, val metodo: String, val ingreso: Long, val egreso: Long, val folio: String)
        val filas = mutableListOf<Fila>()
        ventasPorMetodo.filterValues { it != 0L }.toSortedMap().forEach { (m, c) ->
            filas += Fila(mes, "Ingreso", "Tienda", "Ventas del mes (resumen)", MetodoPago.etiqueta(m), c, 0, "")
        }
        if (costoCent != 0L) filas += Fila(mes, "Costo", "Costo de lo vendido", "Tienda", "", 0, costoCent, "")
        cobros.filterNot { it.cancelado }.forEach { c ->
            val detalle = if (c.tipo == com.blacklabs.cantera.admin.data.TipoCobro.Renta) "${c.cliente} · renta ${c.rentaFecha}".trim()
            else "${c.equipo} · ${c.torneoNombre}"
            filas += Fila(c.dia, "Ingreso", c.concepto.label, detalle, MetodoPago.etiqueta(c.metodo), c.montoCent, 0, c.folio)
        }
        pagosEscuela.forEach { (alumnoId, p) ->
            filas += Fila(p.fecha.take(10), "Ingreso", "Escuelita", "Cuota $mes · ${alumnos[alumnoId] ?: alumnoId.take(8)}", MetodoPago.etiqueta(p.metodo), p.montoCent, 0, "")
        }
        gastos.filterNot { it.cancelado }.forEach { g ->
            val detalle = listOf(g.descripcion, g.personalNombre.orEmpty(), g.periodo).filter { it.isNotBlank() }.joinToString(" · ")
            filas += Fila(g.dia, "Egreso", g.categoria.label, detalle, g.pago.label, 0, g.montoCent, g.id.take(8).uppercase())
        }
        fun pesos(c: Long) = if (c == 0L) "" else java.math.BigDecimal.valueOf(c, 2).toPlainString()
        fun celda(s: String) = if (s.any { it == ',' || it == '"' || it == '\n' }) "\"" + s.replace("\"", "\"\"") + "\"" else s
        return buildString {
            append('\uFEFF')
            append("Fecha,Tipo,Concepto,Detalle,Forma de pago,Ingreso,Egreso,Folio\n")
            filas.sortedBy { it.fecha }.forEach { f ->
                append(listOf(f.fecha, f.tipo, f.concepto, f.detalle, f.metodo, pesos(f.ingreso), pesos(f.egreso), f.folio).joinToString(",") { celda(it) })
                append('\n')
            }
        }
    }
}
