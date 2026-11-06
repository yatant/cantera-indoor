package com.blacklabs.cantera.admin.domain

import com.blacklabs.cantera.admin.data.CategoriaGasto
import com.blacklabs.cantera.admin.data.Cobro
import com.blacklabs.cantera.admin.data.ConceptoCobro
import com.blacklabs.cantera.admin.data.Gasto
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
        return Resultado(ingresos, costoCent, ResumenGastos.de(gastos).porCategoria)
    }
}
