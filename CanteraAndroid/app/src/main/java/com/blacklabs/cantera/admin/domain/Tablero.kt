package com.blacklabs.cantera.admin.domain

import com.blacklabs.cantera.admin.data.Cobro
import com.blacklabs.cantera.admin.data.Gasto
import com.blacklabs.cantera.admin.data.PagoMes
import java.time.YearMonth
import kotlin.math.roundToLong

/**
 * Tablero del dueño (Tienda → Dinero → Tablero): cálculos puros (sin Firebase). Espejo de
 * public/js/admin/tienda/tablero-calc.js en el panel web; mismos casos en TableroTest.kt y scripts/tablero.test.mjs.
 *
 * Junta en una pantalla lo que está repartido entre Resultados, Estadísticas y Cobros: cuánto entró en el mes y
 * de dónde, cómo va contra el mes anterior al mismo día, la proyección al cierre, lo de hoy y los productos que
 * más ganancia dejan. Reusa [EstadoResultados.calcular] para que las fuentes digan lo mismo que Resultados.
 */
object Tablero {

    /** Producto del resumen mensual (`pos_resumen_mensual.productos.{id}`). */
    data class ProductoMes(val nombre: String, val unidades: Long, val cent: Long, val costoCent: Long)

    /** Lo leído de un mes. Del mes anterior no hacen falta costo, gastos ni productos. */
    data class Mes(
        /** "2026-11". */
        val mes: String,
        val ventasCent: Long = 0,
        val costoCent: Long = 0,
        /** `pos_resumen_mensual.cortesias.costoCent`: se resta en la utilidad, igual que Resultados. */
        val cortesiasCostoCent: Long = 0,
        val ventasPorMetodo: Map<String, Long> = emptyMap(),
        /** "06" → centavos (`pos_resumen_mensual.dias.{dd}.cent`). */
        val ventasPorDia: Map<String, Long> = emptyMap(),
        val productos: Map<String, ProductoMes> = emptyMap(),
        val cobros: List<Cobro> = emptyList(),
        val pagosEscuela: Collection<PagoMes> = emptyList(),
        val gastos: List<Gasto> = emptyList(),
    )

    data class Fuente(
        val etiqueta: String,
        /** Todo el mes elegido. */
        val cent: Long,
        val mismoDiaCent: Long,
        val anteriorMismoDiaCent: Long,
        val variacionPct: Double?,
    )

    data class ProductoTop(val id: String, val nombre: String, val unidades: Long, val ventaCent: Long, val gananciaCent: Long, val margenPct: Double)

    data class Resultado(
        val mes: String,
        val enCurso: Boolean,
        val diaCorte: Int,
        val diasDelMes: Int,
        val ingresosCent: Long,
        val utilidadCent: Long,
        val margenPct: Double?,
        val gastosCent: Long,
        /** Ingresos hasta el día de corte, contra el mes anterior al mismo día. */
        val mismoDiaCent: Long,
        val anteriorMismoDiaCent: Long,
        val variacionPct: Double?,
        val anteriorCompletoCent: Long,
        /** Promedio por día transcurrido y, en el mes en curso, a cuánto llegaría el mes a ese ritmo. */
        val promedioDiarioCent: Long,
        val proyeccionCent: Long?,
        val fuentes: List<Fuente>,
        /** Lo que entró hoy (solo en el mes en curso). */
        val hoyCent: Long?,
        val hoyPorFuente: List<EstadoResultados.Ingreso>,
        val topProductos: List<ProductoTop>,
    )

    /** Días que tiene un mes "2026-11" (30). */
    fun diasDelMes(mes: String) = YearMonth.parse(mes).lengthOfMonth()

    /** Hasta qué día se compara: hoy si es el mes en curso, el último día si ya pasó, 0 si es futuro. [hoy]: "2026-11-19". */
    fun diaDeCorte(mes: String, hoy: String): Int {
        val mesHoy = hoy.take(7)
        return when {
            mes < mesHoy -> diasDelMes(mes)
            mes > mesHoy -> 0
            else -> hoy.substring(8, 10).toInt()
        }
    }

    /**
     * Ingresos por fuente de un mes contando solo hasta el día [dia] (inclusive). Mismas etiquetas que Resultados.
     * La escuelita cuenta por la fecha del pago (una cuota pagada antes del mes cuenta desde el día 1).
     */
    fun ingresosHastaDia(m: Mes, dia: Int): List<EstadoResultados.Ingreso> {
        val tope = "${m.mes}-%02d".format(dia)
        return EstadoResultados.calcular(
            ventasCent = m.ventasPorDia.filterKeys { (it.toIntOrNull() ?: 99) <= dia }.values.sum(),
            costoCent = 0,
            cobros = m.cobros.filter { it.dia <= tope },
            pagosEscuela = m.pagosEscuela.filter { it.fecha.take(10) <= tope },
            gastos = emptyList(),
        ).ingresos
    }

    /** Cambio en porcentaje de [antes] a [ahora]; null si antes era 0. */
    fun variacionPct(ahora: Long, antes: Long): Double? = if (antes > 0) (ahora - antes) * 100.0 / antes else null

    /** Productos de la tienda que más ganancia dejaron en el mes (venta − costo), de mayor a menor. */
    fun topProductosPorGanancia(productos: Map<String, ProductoMes>, n: Int = 5): List<ProductoTop> =
        productos.map { (id, p) -> ProductoTop(id, p.nombre.ifBlank { id }, p.unidades, p.cent, p.cent - p.costoCent, 0.0) }
            .filter { it.unidades > 0 && it.ventaCent > 0 }
            .map { it.copy(margenPct = it.gananciaCent * 100.0 / it.ventaCent) }
            .sortedWith(compareByDescending<ProductoTop> { it.gananciaCent }.thenBy { it.nombre })
            .take(n)

    /** Tablero de un mes. [hoy]: "2026-11-19". */
    fun calcular(actual: Mes, anterior: Mes, hoy: String): Resultado {
        val res = EstadoResultados.calcular(actual.ventasCent, actual.costoCent, actual.cobros, actual.pagosEscuela, actual.gastos, actual.ventasPorMetodo, actual.cortesiasCostoCent)
        val dias = diasDelMes(actual.mes)
        val corte = diaDeCorte(actual.mes, hoy)
        val enCurso = actual.mes == hoy.take(7)
        // El mes anterior se corta en el mismo día (si el anterior es más corto, en su último día)
        val corteAnterior = minOf(corte, diasDelMes(anterior.mes))
        val ahora = ingresosHastaDia(actual, corte)
        val antes = ingresosHastaDia(anterior, corteAnterior)
        val ahoraTotal = ahora.sumOf { it.cent }
        val antesTotal = antes.sumOf { it.cent }
        val anteriorCompleto = EstadoResultados.calcular(anterior.ventasCent, 0, anterior.cobros, anterior.pagosEscuela, emptyList()).ingresosCent
        val hoyPorFuente = if (enCurso && corte > 0) {
            val previo = if (corte > 1) ingresosHastaDia(actual, corte - 1) else ahora.map { it.copy(cent = 0) }
            ahora.mapIndexed { i, f -> EstadoResultados.Ingreso(f.etiqueta, f.cent - previo[i].cent) }
        } else null
        return Resultado(
            mes = actual.mes,
            enCurso = enCurso,
            diaCorte = corte,
            diasDelMes = dias,
            ingresosCent = res.ingresosCent,
            utilidadCent = res.utilidadCent,
            margenPct = res.margenPct,
            gastosCent = res.gastosCent,
            mismoDiaCent = ahoraTotal,
            anteriorMismoDiaCent = antesTotal,
            variacionPct = variacionPct(ahoraTotal, antesTotal),
            anteriorCompletoCent = anteriorCompleto,
            promedioDiarioCent = if (corte > 0) (ahoraTotal.toDouble() / corte).roundToLong() else 0,
            proyeccionCent = if (enCurso && corte > 0) (ahoraTotal.toDouble() / corte * dias).roundToLong() else null,
            fuentes = ahora.mapIndexed { i, f ->
                Fuente(f.etiqueta, res.ingresos[i].cent, f.cent, antes[i].cent, variacionPct(f.cent, antes[i].cent))
            },
            hoyCent = hoyPorFuente?.sumOf { it.cent },
            hoyPorFuente = hoyPorFuente.orEmpty().filter { it.cent != 0L },
            topProductos = topProductosPorGanancia(actual.productos),
        )
    }

    /** `pos_resumen_mensual.dias` → "06" → centavos. */
    fun ventasPorDia(resumen: Map<String, Any?>): Map<String, Long> =
        (resumen["dias"] as? Map<*, *>).orEmpty().mapNotNull { (k, v) ->
            val cent = ((v as? Map<*, *>)?.get("cent") as? Number)?.toLong() ?: return@mapNotNull null
            (k as? String)?.let { it to cent }
        }.toMap()

    /** `pos_resumen_mensual.productos` → id → producto. */
    fun productos(resumen: Map<String, Any?>): Map<String, ProductoMes> =
        (resumen["productos"] as? Map<*, *>).orEmpty().mapNotNull { (k, v) ->
            val p = v as? Map<*, *> ?: return@mapNotNull null
            val id = k as? String ?: return@mapNotNull null
            id to ProductoMes(
                nombre = p["nombre"] as? String ?: "",
                unidades = (p["unidades"] as? Number)?.toLong() ?: 0,
                cent = (p["cent"] as? Number)?.toLong() ?: 0,
                costoCent = (p["costoCent"] as? Number)?.toLong() ?: 0,
            )
        }.toMap()
}
