package com.blacklabs.cantera.admin.data

import java.text.NumberFormat
import java.time.LocalDateTime
import java.time.format.DateTimeFormatter
import java.util.Locale

// Punto de venta (POS). Los importes van en centavos (Long) para que las sumas no acumulen errores
// de decimales: $25.50 se guarda como 2550. La web (public/pos/) usa los mismos campos.

/** Producto del catálogo (`pos_productos/{id}`). El catálogo lo edita el admin desde la web. */
data class Producto(
    val id: String,
    val nombre: String,
    /** Código de barras; vacío si no tiene. */
    val codigo: String = "",
    val categoria: String = SIN_CATEGORIA,
    val precioCent: Long = 0,
    val costoCent: Long = 0,
    val stock: Long = 0,
    val stockMinimo: Long = 0,
    val activo: Boolean = true,
) {
    val stockBajo get() = stock <= stockMinimo
}

const val SIN_CATEGORIA = "Sin categoría"

fun productoFrom(id: String, d: Map<String, Any?>) = Producto(
    id = id,
    nombre = d["nombre"] as? String ?: "",
    codigo = d["codigo"] as? String ?: "",
    categoria = (d["categoria"] as? String)?.takeIf { it.isNotBlank() } ?: SIN_CATEGORIA,
    precioCent = (d["precioCent"] as? Number)?.toLong() ?: 0,
    costoCent = (d["costoCent"] as? Number)?.toLong() ?: 0,
    stock = (d["stock"] as? Number)?.toLong() ?: 0,
    stockMinimo = (d["stockMinimo"] as? Number)?.toLong() ?: 0,
    activo = d["activo"] as? Boolean ?: true,
)

enum class MetodoPago(val value: String, val label: String) {
    Efectivo("efectivo", "Efectivo"),
    Tarjeta("tarjeta", "Tarjeta"),
    Transferencia("transferencia", "Transferencia"),
}

/** Renglón del ticket. Guarda nombre, precio y costo del momento de la venta (pueden cambiar después). */
data class ItemVenta(
    val productoId: String,
    val nombre: String,
    val categoria: String,
    val cantidad: Long,
    val precioCent: Long,
    val costoCent: Long,
) {
    val subtotalCent get() = cantidad * precioCent
    val costoTotalCent get() = cantidad * costoCent

    fun toMap() = mapOf(
        "productoId" to productoId, "nombre" to nombre, "categoria" to categoria,
        "cantidad" to cantidad, "precioCent" to precioCent, "costoCent" to costoCent,
    )
}

/** Venta por registrar. [momento] es la hora del dispositivo: define el día, la hora y el mes de las estadísticas. */
data class VentaNueva(
    val items: List<ItemVenta>,
    val metodo: MetodoPago,
    val cajeroId: String,
    val cajeroNombre: String,
    val momento: LocalDateTime,
    /** Con cuánto pagó el cliente (solo efectivo). */
    val pagoConCent: Long? = null,
) {
    val totalCent get() = items.sumOf { it.subtotalCent }
    val costoCent get() = items.sumOf { it.costoTotalCent }
    val unidades get() = items.sumOf { it.cantidad }
    val cambioCent get() = pagoConCent?.let { (it - totalCent).coerceAtLeast(0) }

    /** "2026-11-06": id del resumen diario. */
    val dia: String get() = momento.format(DateTimeFormatter.ISO_LOCAL_DATE)

    /** "2026-11": id del resumen mensual. */
    val mes: String get() = dia.substring(0, 7)
    val hora get() = momento.hour

    /** 0 = domingo … 6 = sábado (igual que `Date.getDay()` en la web). */
    val diaSemana get() = momento.dayOfWeek.value % 7

    /** Documento `pos_ventas/{id}` (sin `fecha`, que pone el servidor). */
    fun toMap(): Map<String, Any?> = buildMap {
        put("fechaLocal", momento.withNano(0).toString())
        put("dia", dia)
        put("mes", mes)
        put("hora", hora)
        put("diaSemana", diaSemana)
        put("items", items.map { it.toMap() })
        put("totalCent", totalCent)
        put("costoCent", costoCent)
        put("unidades", unidades)
        put("metodo", metodo.value)
        put("cajeroId", cajeroId)
        put("cajeroNombre", cajeroNombre)
        put("estado", "ok")
        pagoConCent?.let {
            put("pagoConCent", it)
            put("cambioCent", cambioCent)
        }
    }
}

/**
 * Lo que una venta suma a los resúmenes (`pos_resumen_diario/{dia}` y `pos_resumen_mensual/{mes}`).
 *
 * Los números (Long) se aplican con `FieldValue.increment`; los textos (nombres) se sobrescriben.
 * Con [signo] = -1 se obtiene lo que hay que restar al cancelar (la web hace lo mismo en pos-resumen.js).
 * Todo va en un solo documento por resumen: sumar 30 contadores cuesta 1 escritura.
 */
object ResumenPos {

    fun diario(v: VentaNueva, signo: Int = 1): Map<String, Any> = comunes(v, signo)

    fun mensual(v: VentaNueva, signo: Int = 1): Map<String, Any> {
        val s = signo.toLong()
        val par = mapOf("cent" to s * v.totalCent, "tickets" to s)
        return comunes(v, signo) + mapOf(
            "dias" to mapOf(v.dia.substring(8, 10) to par),
            "diasSemana" to mapOf("${v.diaSemana}" to par),
            "diaHora" to mapOf("${v.diaSemana}_${v.hora}" to par),
        )
    }

    private fun comunes(v: VentaNueva, signo: Int): Map<String, Any> {
        val s = signo.toLong()
        val par = mapOf("cent" to s * v.totalCent, "tickets" to s)
        val productos = v.items.groupBy { it.productoId }.mapValues { (_, items) ->
            mapOf(
                "nombre" to items.first().nombre,
                "categoria" to items.first().categoria,
                "unidades" to s * items.sumOf { it.cantidad },
                "cent" to s * items.sumOf { it.subtotalCent },
                "costoCent" to s * items.sumOf { it.costoTotalCent },
            )
        }
        val categorias = v.items.groupBy { it.categoria }.mapValues { (_, items) ->
            mapOf("unidades" to s * items.sumOf { it.cantidad }, "cent" to s * items.sumOf { it.subtotalCent })
        }
        return mapOf(
            "numTickets" to s,
            "ventasCent" to s * v.totalCent,
            "costoCent" to s * v.costoCent,
            "unidades" to s * v.unidades,
            "metodos" to mapOf(v.metodo.value to par),
            "horas" to mapOf("${v.hora}" to par),
            "productos" to productos,
            "categorias" to categorias,
            "cajeros" to mapOf(v.cajeroId to mapOf("nombre" to v.cajeroNombre) + par),
        )
    }
}

private val formatoDinero: NumberFormat = NumberFormat.getCurrencyInstance(Locale.forLanguageTag("es-MX"))

/** 2550 → "$25.50". */
fun dinero(cent: Long): String = synchronized(formatoDinero) { formatoDinero.format(cent / 100.0) }

/** "25.5", "$1,200" o "30" → centavos; null si no es un importe válido. */
fun parseCentavos(texto: String): Long? {
    val limpio = texto.trim().removePrefix("$").replace(",", "").trim()
    if (limpio.isEmpty()) return null
    val valor = limpio.toBigDecimalOrNull() ?: return null
    if (valor.signum() < 0 || valor.scale() > 2) return null
    return valor.movePointRight(2).toLong()
}
