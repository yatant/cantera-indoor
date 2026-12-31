package com.blacklabs.cantera.admin.domain

import com.blacklabs.cantera.admin.data.MetodoPago
import com.blacklabs.cantera.admin.data.Producto
import com.blacklabs.cantera.admin.data.dinero
import java.time.DayOfWeek
import java.time.LocalDate
import java.time.YearMonth
import java.time.format.DateTimeFormatter
import java.time.temporal.TemporalAdjusters
import java.util.Locale

// Estadísticas del punto de venta a partir de los resúmenes diarios y mensuales (ver POS.md).
// Es el mismo cálculo que hace la web (public/js/pos/pos-app.js), sin Firebase para poder probarlo.

enum class TipoPeriodo(val label: String) { Dia("Día"), Semana("Semana"), Mes("Mes"), Anio("Año") }

private val ES = Locale.forLanguageTag("es-MX")
val DIAS_CORTOS = listOf("Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb")
val MESES_CORTOS = listOf("Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic")

/** 0 = domingo … 6 = sábado, igual que los resúmenes. */
fun LocalDate.dow() = dayOfWeek.value % 7

/**
 * Qué resúmenes leer para un periodo y con cuál se compara:
 * día = 1 diario (contra el mismo día de la semana pasada), semana = 7 diarios (contra la anterior),
 * mes = 1 mensual (contra el mes anterior), año = 12 mensuales (contra el año anterior).
 */
data class Periodo(
    val tipo: TipoPeriodo,
    val mensual: Boolean,
    val desde: String,
    val hasta: String,
    val antDesde: String,
    val antHasta: String,
    val titulo: String,
    val vsTexto: String,
) {
    companion object {
        fun de(tipo: TipoPeriodo, fecha: LocalDate): Periodo = when (tipo) {
            TipoPeriodo.Dia -> {
                val ant = fecha.minusDays(7)
                Periodo(
                    tipo, false, "$fecha", "$fecha", "$ant", "$ant",
                    fecha.format(DateTimeFormatter.ofPattern("EEEE d 'de' MMMM yyyy", ES)).replaceFirstChar { it.uppercase() },
                    "vs. ${DIAS_CORTOS[ant.dow()].lowercase()} ${ant.dayOfMonth}",
                )
            }
            TipoPeriodo.Semana -> {
                val ini = fecha.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY))
                val fin = ini.plusDays(6)
                Periodo(
                    tipo, false, "$ini", "$fin", "${ini.minusDays(7)}", "${ini.minusDays(1)}",
                    "${ini.dayOfMonth} ${MESES_CORTOS[ini.monthValue - 1]} – ${fin.dayOfMonth} ${MESES_CORTOS[fin.monthValue - 1]} ${fin.year}",
                    "vs. semana anterior",
                )
            }
            TipoPeriodo.Mes -> {
                val m = YearMonth.from(fecha)
                val ant = m.minusMonths(1)
                Periodo(
                    tipo, true, "$m", "$m", "$ant", "$ant",
                    m.format(DateTimeFormatter.ofPattern("MMMM yyyy", ES)).replaceFirstChar { it.uppercase() },
                    "vs. ${ant.format(DateTimeFormatter.ofPattern("MMMM", ES))}",
                )
            }
            TipoPeriodo.Anio -> {
                val y = fecha.year
                Periodo(tipo, true, "$y-01", "$y-12", "${y - 1}-01", "${y - 1}-12", "$y", "vs. ${y - 1}")
            }
        }

        fun mover(tipo: TipoPeriodo, fecha: LocalDate, paso: Long): LocalDate = when (tipo) {
            TipoPeriodo.Dia -> fecha.plusDays(paso)
            TipoPeriodo.Semana -> fecha.plusWeeks(paso)
            TipoPeriodo.Mes -> fecha.plusMonths(paso)
            TipoPeriodo.Anio -> fecha.plusYears(paso)
        }
    }

    /** true si [hoy] cae dentro del periodo (no se puede avanzar más). */
    fun contiene(hoy: LocalDate): Boolean {
        val clave = if (mensual) "$hoy".take(7) else "$hoy"
        return clave in desde..hasta
    }
}

/** Suma varios resúmenes: los números se suman (también dentro de mapas); los textos se quedan con el último. */
fun sumarResumenes(lista: List<Map<String, Any?>>): Map<String, Any?> {
    fun mezclar(dst: MutableMap<String, Any?>, src: Map<*, *>) {
        for ((k, v) in src) {
            val key = k as? String ?: continue
            when (v) {
                is Number -> dst[key] = ((dst[key] as? Number)?.toLong() ?: 0L) + v.toLong()
                is Map<*, *> -> {
                    @Suppress("UNCHECKED_CAST")
                    val sub = (dst[key] as? MutableMap<String, Any?>) ?: mutableMapOf<String, Any?>().also { dst[key] = it }
                    mezclar(sub, v)
                }
                is String -> dst[key] = v
            }
        }
    }
    val total = mutableMapOf<String, Any?>()
    lista.forEach { mezclar(total, it) }
    return total
}

private fun Map<String, Any?>.n(k: String) = (this[k] as? Number)?.toLong() ?: 0L

@Suppress("UNCHECKED_CAST")
private fun Map<String, Any?>.m(k: String) = (this[k] as? Map<String, Any?>).orEmpty()

@Suppress("UNCHECKED_CAST")
private fun Map<String, Any?>.mapas(k: String): Map<String, Map<String, Any?>> =
    m(k).mapNotNull { (id, v) -> (v as? Map<String, Any?>)?.let { id to it } }.toMap()

data class Kpi(val label: String, val valor: String, val vs: Double? = null, val nota: String = "", val sinVs: Boolean = false)
data class PuntoSerie(val etiqueta: String, val largo: String, val cent: Long, val tickets: Long)
data class CeldaCalor(val dia: String, val hora: Int, val tickets: Long, val cent: Long, val nivel: Int)
data class Calor(val horas: List<Int>, val filas: List<Pair<String, List<CeldaCalor>>>, val flojas: List<CeldaCalor>, val fuertes: List<CeldaCalor>)
data class ProductoVendido(val id: String, val nombre: String, val categoria: String, val unidades: Long, val cent: Long, val ganancia: Long)
data class Reparto(val etiqueta: String, val cent: Long, val detalle: String, val pct: Double)

data class EstadisticasPos(
    val numTickets: Long,
    val kpis: List<Kpi>,
    val serieTitulo: String,
    val serie: List<PuntoSerie>,
    val mejor: PuntoSerie?,
    val calor: Calor?,
    val productos: List<ProductoVendido>,
    val sinVentas: List<Producto>,
    val metodos: List<Reparto>,
    val categorias: List<Reparto>,
    val cajeros: List<Reparto>,
    /** Ventas por punto de venta (solo las que llevan punto). */
    val puntos: List<Reparto> = emptyList(),
    /** Cortesías (salieron sin cobrarse con PIN de admin) por quién las autorizó, a costo. */
    val cortesiasPor: List<Reparto> = emptyList(),
    /** Costo de las cortesías del periodo (se resta de la ganancia real). */
    val cortesiasCostoCent: Long = 0,
) {
    companion object {
        /**
         * [docs] y [ant] son (id, datos) de los resúmenes del periodo y del periodo de comparación.
         * [catalogo] sirve para los nombres actuales y para los productos sin ventas.
         */
        fun calcular(
            p: Periodo,
            docs: List<Pair<String, Map<String, Any?>>>,
            ant: List<Pair<String, Map<String, Any?>>>,
            catalogo: List<Producto>,
        ): EstadisticasPos {
            val a = sumarResumenes(docs.map { it.second })
            val b = sumarResumenes(ant.map { it.second })
            val serie = serie(p, a, docs)
            val porId = catalogo.associateBy { it.id }
            val productos = a.mapas("productos").map { (id, v) ->
                ProductoVendido(
                    id, porId[id]?.nombre ?: (v["nombre"] as? String ?: id), v["categoria"] as? String ?: "",
                    v.n("unidades"), v.n("cent"), v.n("cent") - v.n("costoCent"),
                )
            }.filter { it.unidades > 0 }
            val vendidos = productos.map { it.id }.toSet()
            return EstadisticasPos(
                numTickets = a.n("numTickets"),
                kpis = kpis(a, b, p),
                serieTitulo = when (p.tipo) {
                    TipoPeriodo.Dia -> "Ventas por hora"; TipoPeriodo.Anio -> "Ventas por mes"; else -> "Ventas por día"
                },
                serie = serie,
                mejor = serie.filter { it.cent > 0 }.maxByOrNull { it.cent },
                calor = calor(p, a, docs),
                productos = productos,
                sinVentas = catalogo.filter { it.activo && it.id !in vendidos },
                metodos = reparto(a.mapas("metodos")) { id, v -> MetodoPago.etiqueta(id) to "${v.n("tickets")} tickets" },
                categorias = reparto(a.mapas("categorias")) { id, v -> id to "${v.n("unidades")} pzas" },
                cajeros = reparto(a.mapas("cajeros")) { id, v -> (v["nombre"] as? String ?: id) to "${v.n("tickets")} tickets" },
                puntos = reparto(a.mapas("puntos")) { id, v -> (v["nombre"] as? String ?: id) to "${v.n("tickets")} tickets" },
                cortesiasPor = reparto(a.mapas("cortesiasPor")) { id, v ->
                    (v["nombre"] as? String ?: id) to "${v.n("unidades")} pzas · ${v.n("tickets")} veces"
                },
                cortesiasCostoCent = a.m("cortesias").n("costoCent"),
            )
        }

        fun variacion(actual: Long, anterior: Long): Double? =
            if (anterior == 0L) null else (actual - anterior).toDouble() / kotlin.math.abs(anterior)

        private fun kpis(a: Map<String, Any?>, b: Map<String, Any?>, p: Periodo): List<Kpi> {
            fun ticket(r: Map<String, Any?>) = if (r.n("numTickets") > 0) r.n("ventasCent") / r.n("numTickets") else 0
            fun ganancia(r: Map<String, Any?>) = r.n("ventasCent") - r.n("costoCent")
            val canc = a.m("cancelaciones")
            // Cortesías: lo regalado con PIN de admin, a costo (igual que estadisticas.js en la web)
            val cort = a.m("cortesias").takeIf { it.n("tickets") > 0 }
            return listOfNotNull(
                Kpi("Ventas", dinero(a.n("ventasCent")), variacion(a.n("ventasCent"), b.n("ventasCent"))),
                Kpi("Tickets", "${a.n("numTickets")}", variacion(a.n("numTickets"), b.n("numTickets"))),
                Kpi("Ticket promedio", dinero(ticket(a)), variacion(ticket(a), ticket(b))),
                Kpi(
                    "Ganancia bruta", dinero(ganancia(a)), variacion(ganancia(a), ganancia(b)),
                    nota = if (a.n("ventasCent") > 0) "Margen ${ganancia(a) * 100 / a.n("ventasCent")}%" else "",
                ),
                Kpi("Piezas vendidas", "${a.n("unidades")}", variacion(a.n("unidades"), b.n("unidades"))),
                Kpi(
                    "Cancelaciones", "${canc.n("tickets")}",
                    nota = if (canc.n("cent") > 0) dinero(canc.n("cent")) else "", sinVs = true,
                ),
                a.m("descuentos").takeIf { it.n("tickets") > 0 }?.let {
                    val n = it.n("tickets")
                    Kpi("Descuentos", dinero(it.n("cent")), nota = "en $n ${if (n == 1L) "ticket" else "tickets"} · ya restado de las ventas", sinVs = true)
                },
                cort?.let {
                    Kpi("Cortesías", dinero(it.n("costoCent")), nota = "${it.n("unidades")} pzas a costo · valían ${dinero(it.n("valorCent"))}", sinVs = true)
                },
            )
        }

        /** De la primera a la última hora con ventas, como mínimo de 9 a 21. */
        fun rangoHoras(conVentas: Collection<Int>): List<Int> =
            ((conVentas + 9).min()..(conVentas + 21).max()).toList()

        private fun serie(p: Periodo, a: Map<String, Any?>, docs: List<Pair<String, Map<String, Any?>>>): List<PuntoSerie> {
            val porId = docs.toMap()
            return when (p.tipo) {
                TipoPeriodo.Dia -> {
                    val horas = a.mapas("horas")
                    rangoHoras(horas.filterValues { it.n("tickets") > 0 }.keys.mapNotNull { it.toIntOrNull() }).map { h ->
                        val v = horas["$h"].orEmpty()
                        PuntoSerie("$h", "$h:00 – ${h + 1}:00", v.n("cent"), v.n("tickets"))
                    }
                }
                TipoPeriodo.Semana -> {
                    val ini = LocalDate.parse(p.desde)
                    (0L..6L).map { i ->
                        val d = ini.plusDays(i)
                        val v = porId["$d"].orEmpty()
                        PuntoSerie("${DIAS_CORTOS[d.dow()]} ${d.dayOfMonth}", fechaLarga(d), v.n("ventasCent"), v.n("numTickets"))
                    }
                }
                TipoPeriodo.Mes -> {
                    val m = YearMonth.parse(p.desde)
                    val dias = a.mapas("dias")
                    (1..m.lengthOfMonth()).map { i ->
                        val v = dias["%02d".format(i)].orEmpty()
                        PuntoSerie("$i", fechaLarga(m.atDay(i)), v.n("cent"), v.n("tickets"))
                    }
                }
                TipoPeriodo.Anio -> {
                    val y = p.desde.take(4)
                    MESES_CORTOS.mapIndexed { i, mes ->
                        val v = porId["$y-%02d".format(i + 1)].orEmpty()
                        PuntoSerie(mes, "$mes $y", v.n("ventasCent"), v.n("numTickets"))
                    }
                }
            }
        }

        private fun fechaLarga(d: LocalDate) =
            d.format(DateTimeFormatter.ofPattern("EEEE d 'de' MMMM", ES)).replaceFirstChar { it.uppercase() }

        /** Mapa de calor día × hora (tickets). En la vista de un día no aplica. */
        private fun calor(p: Periodo, a: Map<String, Any?>, docs: List<Pair<String, Map<String, Any?>>>): Calor? {
            if (p.tipo == TipoPeriodo.Dia) return null
            val celdas = mutableMapOf<String, Map<String, Any?>>() // "dow_h"
            if (p.tipo == TipoPeriodo.Semana) {
                docs.forEach { (id, d) ->
                    val dow = runCatching { LocalDate.parse(id).dow() }.getOrNull() ?: return@forEach
                    d.mapas("horas").forEach { (h, v) -> celdas["${dow}_$h"] = v }
                }
            } else celdas.putAll(a.mapas("diaHora"))

            val horas = rangoHoras(celdas.filterValues { it.n("tickets") > 0 }.keys.mapNotNull { it.substringAfter('_').toIntOrNull() })
            val max = (celdas.values.maxOfOrNull { it.n("tickets") } ?: 0L).coerceAtLeast(1)
            val filas = listOf(1, 2, 3, 4, 5, 6, 0).map { dow ->
                DIAS_CORTOS[dow] to horas.map { h ->
                    val v = celdas["${dow}_$h"].orEmpty()
                    val t = v.n("tickets")
                    CeldaCalor(DIAS_CORTOS[dow], h, t, v.n("cent"), if (t > 0) kotlin.math.ceil(t * 5.0 / max).toInt().coerceIn(1, 5) else 0)
                }
            }
            val conVentas = filas.flatMap { it.second }.filter { it.tickets > 0 }.sortedBy { it.tickets }
            return Calor(horas, filas, conVentas.take(3), conVentas.takeLast(3).reversed())
        }

        private fun reparto(
            mapa: Map<String, Map<String, Any?>>,
            etiqueta: (String, Map<String, Any?>) -> Pair<String, String>,
        ): List<Reparto> {
            val lista = mapa.filterValues { it.n("cent") > 0 }.toList().sortedByDescending { it.second.n("cent") }
            val total = lista.sumOf { it.second.n("cent") }.coerceAtLeast(1)
            return lista.map { (id, v) ->
                val (nombre, detalle) = etiqueta(id, v)
                Reparto(nombre, v.n("cent"), detalle, v.n("cent").toDouble() / total)
            }
        }
    }
}
