package com.blacklabs.cantera.admin.data

import java.text.Collator
import java.time.LocalDate
import java.time.YearMonth
import java.util.Locale
import kotlin.math.roundToLong

/**
 * Pedido sugerido al proveedor (Tienda → Compras): cuánto comprar de cada producto según lo que se vende.
 * Espejo de public/js/admin/tienda/pedido-calc.js (pruebas: PedidoSugeridoTest ↔ scripts/pedido.test.mjs).
 *
 * Cuesta 2 lecturas: los resúmenes mensuales del mes pasado y del actual (`productos.{id}.unidades`).
 * Los productos, las compras y los proveedores ya los tiene la pantalla de Compras.
 */
object PedidoSugerido {

    /** Días de venta que debe aguantar lo que se compra, si el admin no pone otro número. */
    const val DIAS_COBERTURA_DEFAULT = 14
    const val MAX_DIAS_COBERTURA = 90

    /** Un renglón sugerido. [porDiaDecimas]: piezas al día en décimas (12 = 1.2); [alcanzaDias]: null si no se vende. */
    data class Renglon(
        val productoId: String,
        val nombre: String,
        val stock: Long,
        val minimo: Long,
        val vendidas: Long,
        val porDiaDecimas: Long,
        val alcanzaDias: Long?,
        val cantidad: Long,
        val costoCent: Long,
        val proveedorId: String,
        val delProveedor: Boolean,
    ) {
        val subtotalCent get() = cantidad * costoCent
    }

    /** Piezas vendidas por producto y días de venta que cubren. */
    data class Ventas(val unidades: Map<String, Long>, val dias: Int)

    /** Meses que se leen para el pedido de [hoy]: el anterior y el actual. */
    fun meses(hoy: LocalDate): List<String> = YearMonth.from(hoy).let { listOf(it.minusMonths(1).toString(), it.toString()) }

    /**
     * Piezas vendidas por producto y días de venta de los resúmenes mensuales leídos ([id] "2026-10" →
     * mapa `productos`). El mes de [hoy] cuenta solo hasta hoy; un mes sin resumen no cuenta días.
     */
    fun ventas(resumenes: List<Pair<String, Map<String, Any?>>>, hoy: LocalDate): Ventas {
        val mesHoy = YearMonth.from(hoy).toString()
        val unidades = mutableMapOf<String, Long>()
        var dias = 0
        for ((id, productos) in resumenes) {
            val mes = runCatching { YearMonth.parse(id) }.getOrNull() ?: continue
            dias += if (id == mesHoy) hoy.dayOfMonth else mes.lengthOfMonth()
            for ((pid, p) in productos) {
                val u = ((p as? Map<*, *>)?.get("unidades") as? Number)?.toLong() ?: 0L
                if (u > 0) unidades[pid] = (unidades[pid] ?: 0L) + u
            }
        }
        return Ventas(unidades, dias)
    }

    /** Proveedor de la compra más reciente de cada producto (sin canceladas). */
    fun ultimoProveedor(compras: List<Compra>): Map<String, String> {
        val r = mutableMapOf<String, String>()
        compras.filter { it.estado != EstadoCompra.Cancelada && it.proveedorId.isNotEmpty() }
            .sortedBy { it.fechaLocal.ifEmpty { it.dia } }
            .forEach { c -> c.items.forEach { r[it.productoId] = c.proveedorId } }
        return r
    }

    /**
     * Lo que conviene comprar. Para cada producto activo:
     *   objetivo = piezas que se venden en [diasCobertura] días (redondeado hacia arriba) + stock mínimo de cada punto
     *   sugerido = objetivo − existencias de todos los puntos (si es positivo)
     * Orden: los del [proveedorId] elegido, luego los que se acaban antes, luego por nombre.
     */
    fun calcular(
        productos: List<Producto>,
        ventas: Ventas,
        diasCobertura: Int = DIAS_COBERTURA_DEFAULT,
        numPuntos: Int = 1,
        ultimoProveedor: Map<String, String> = emptyMap(),
        proveedorId: String = "",
    ): List<Renglon> {
        val cobertura = (if (diasCobertura <= 0) DIAS_COBERTURA_DEFAULT else diasCobertura).coerceIn(1, MAX_DIAS_COBERTURA).toLong()
        val puntos = numPuntos.coerceAtLeast(1)
        val dias = ventas.dias.toLong()
        val lista = productos.filter { it.activo }.mapNotNull { p ->
            val vendidas = ventas.unidades[p.id] ?: 0L
            val stock = Existencias.total(p)
            val minimo = p.stockMinimo * puntos
            // Entero hacia arriba sin decimales: igual en Kotlin y en JS
            val paraCobertura = if (dias > 0) (vendidas * cobertura + dias - 1) / dias else 0L
            val cantidad = paraCobertura + minimo - stock
            if (cantidad <= 0) return@mapNotNull null
            Renglon(
                productoId = p.id, nombre = p.nombre, stock = stock, minimo = minimo, vendidas = vendidas,
                porDiaDecimas = if (dias > 0) (vendidas * 10.0 / dias).roundToLong() else 0L,
                alcanzaDias = if (vendidas > 0) stock.coerceAtLeast(0) * dias / vendidas else null,
                cantidad = cantidad, costoCent = p.costoCent,
                proveedorId = ultimoProveedor[p.id].orEmpty(),
                delProveedor = proveedorId.isNotEmpty() && ultimoProveedor[p.id] == proveedorId,
            )
        }
        val nombres = Collator.getInstance(Locale.forLanguageTag("es"))
        return lista.sortedWith(
            compareByDescending<Renglon> { it.delProveedor }
                .thenBy { it.alcanzaDias ?: Long.MAX_VALUE }
                .thenComparator { a, b -> nombres.compare(a.nombre, b.nombre) },
        )
    }

    /** Total en centavos de los renglones elegidos. */
    /** Un renglón que no llega a [DIAS_URGENTE] días con lo que hay se marca en rojo (se acaba esta semana). */
    const val DIAS_URGENTE = 7L

    fun urgente(r: Renglon) = r.alcanzaDias != null && r.alcanzaDias < DIAS_URGENTE

    /** Cuántos renglones se acaban antes de una semana. */
    fun cuantosUrgentes(renglones: List<Renglon>) = renglones.count(::urgente)

    fun total(renglones: List<Renglon>) = renglones.sumOf { it.cantidad * it.costoCent }
}
