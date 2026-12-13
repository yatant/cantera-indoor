package com.blacklabs.cantera.admin.data

import java.text.Collator
import java.text.Normalizer
import java.util.Locale

// Puntos de venta, existencias por punto y catálogo de categorías: funciones puras (sin Firebase).
// Espejo de public/js/admin/tienda/puntos-calc.js, con los mismos casos en PuntosTest.kt y
// scripts/puntos.test.mjs. Si cambias uno, cambia el otro. Ver POS.md → «Puntos de venta».

/** Punto de venta (`pos_puntos/{id}`): cada uno tiene su stock y su caja (los turnos se abren en un punto). */
data class PuntoVenta(val id: String, val nombre: String, val activo: Boolean = true)

fun puntoFrom(id: String, d: Map<String, Any?>) = PuntoVenta(
    id = id,
    nombre = (d["nombre"] as? String)?.trim()?.ifEmpty { null } ?: id,
    activo = d["activo"] as? Boolean ?: true,
)

private val collatorEs: Collator = Collator.getInstance(Locale.forLanguageTag("es")).apply { strength = Collator.PRIMARY }
private val ordenEs = Comparator<String> { a, b -> synchronized(collatorEs) { collatorEs.compare(a, b) } }

/** Sin acentos, minúsculas y un solo espacio: para comparar nombres de puntos y categorías. */
private fun clave(t: String?): String =
    Normalizer.normalize(t.orEmpty(), Normalizer.Form.NFD).replace(Regex("\\p{M}"), "").lowercase().trim().replace(Regex("\\s+"), " ")

object PuntosVenta {
    /** Existe siempre (aunque no tenga documento): ahí quedó el stock de antes de los puntos. */
    const val PRINCIPAL = "principal"
    const val NOMBRE_PRINCIPAL = "Principal"
    const val MAX_NOMBRE = 40

    /** Puntos para elegir: el principal primero y luego por nombre. Si el principal no tiene documento, se agrega igual. */
    fun disponibles(lista: List<PuntoVenta>, inactivos: Boolean = false): List<PuntoVenta> {
        val todos = if (lista.any { it.id == PRINCIPAL }) lista else lista + PuntoVenta(PRINCIPAL, NOMBRE_PRINCIPAL)
        return todos.filter { inactivos || it.activo }
            .sortedWith(compareBy<PuntoVenta> { it.id != PRINCIPAL }.thenBy(ordenEs) { it.nombre })
    }

    /** Nombre del punto [id] (el id si ya no existe). */
    fun nombre(lista: List<PuntoVenta>, id: String?): String {
        val buscado = id ?: PRINCIPAL
        return disponibles(lista, inactivos = true).firstOrNull { it.id == buscado }?.nombre ?: buscado
    }

    /** Error al guardar un punto con [nombre] (null si está bien). [id] null = punto nuevo. */
    fun error(nombre: String, lista: List<PuntoVenta>, id: String? = null): String? {
        val n = nombre.trim()
        return when {
            n.isEmpty() -> "Escribe el nombre del punto de venta."
            n.length > MAX_NOMBRE -> "El nombre es muy largo (máximo $MAX_NOMBRE letras)."
            disponibles(lista, inactivos = true).any { it.id != id && clave(it.nombre) == clave(n) } -> "Ya hay un punto de venta con ese nombre."
            else -> null
        }
    }

    /** Error al desactivar el punto [id] (null si se puede): siempre debe quedar al menos uno activo. */
    fun errorDesactivar(lista: List<PuntoVenta>, id: String): String? =
        if (disponibles(lista).none { it.id != id }) "Debe quedar al menos un punto de venta activo." else null
}

/** Stock por punto de venta de cada producto (`pos_productos/{id}.existencias.{puntoId}`). */
object Existencias {

    /** Existencias por punto. Un producto de antes (sin mapa) tiene todo su `stock` en el principal. */
    fun de(p: Producto): Map<String, Long> = p.existencias ?: mapOf(PuntosVenta.PRINCIPAL to p.stock)

    /** Piezas de [p] en [puntoId] (0 si nunca ha tenido ahí). */
    fun en(p: Producto, puntoId: String?): Long = de(p)[puntoId ?: PuntosVenta.PRINCIPAL] ?: 0

    fun total(p: Producto): Long = de(p).values.sum()

    /** Existencias completas después de sumar [delta] en [puntoId] (para escribir el mapa entero en una transacción). */
    fun con(p: Producto, puntoId: String?, delta: Long): Map<String, Long> {
        val k = puntoId ?: PuntosVenta.PRINCIPAL
        return de(p) + (k to (de(p)[k] ?: 0) + delta)
    }

    /** Lo que la caja escribe al vender: valores fijos y/o incrementos, por campo (`existencias.x`). */
    data class Cambios(val campos: Map<String, Long>, val incrementos: Map<String, Long>)

    /**
     * Lo que la caja escribe en el producto al vender [piezas] en [puntoId] (sin transacción, también sin conexión).
     * Con existencias: incremento en `existencias.{punto}` (no pisa otras ventas). Producto de antes: valores fijos
     * del principal y del punto, para que nazca el mapa con el stock que tenía.
     */
    fun cambiosVenta(p: Producto, puntoId: String?, piezas: Long): Cambios {
        val k = puntoId ?: PuntosVenta.PRINCIPAL
        if (!p.deAntes) return Cambios(emptyMap(), mapOf("existencias.$k" to -piezas))
        return Cambios(con(p, k, -piezas).mapKeys { "existencias.${it.key}" }, emptyMap())
    }

    /** Cambio de stock de un movimiento: entrada suma, merma resta, ajuste deja lo contado. */
    fun delta(tipo: TipoMovimiento, cantidad: Long, antes: Long): Long = when (tipo) {
        TipoMovimiento.Entrada, TipoMovimiento.Inicial, TipoMovimiento.TraspasoEntrada -> cantidad
        TipoMovimiento.Merma, TipoMovimiento.CompraCancelada, TipoMovimiento.TraspasoSalida -> -cantidad
        TipoMovimiento.Ajuste -> cantidad - antes
    }

    /** Error de un traspaso (null si está bien). [disponible]: piezas del producto en el punto de origen. */
    fun errorTraspaso(origen: String?, destino: String?, cantidad: Long?, disponible: Long, nombreOrigen: String?): String? = when {
        origen.isNullOrEmpty() || destino.isNullOrEmpty() -> "Elige de qué punto sale y a cuál entra."
        origen == destino -> "El punto de origen y el de destino deben ser distintos."
        cantidad == null || cantidad <= 0 -> "Escribe cuántas piezas pasan (un número entero)."
        cantidad > disponible -> "En ${nombreOrigen ?: "el origen"} solo hay $disponible ${if (disponible == 1L) "pieza" else "piezas"}."
        else -> null
    }
}

/** Catálogo de categorías de productos (`pos_config/categorias.lista`). */
object Categorias {
    const val MAX = 40

    /** Con las que empieza el catálogo mientras no exista la lista guardada. */
    val BASE = listOf("Bebidas", "Botanas", "Dulces", "Comida", "Artículos deportivos")

    /** Como se guarda: sin espacios de más y con la primera letra en mayúscula. */
    fun limpiar(t: String?): String {
        val s = t.orEmpty().trim().replace(Regex("\\s+"), " ").take(MAX)
        return s.replaceFirstChar { it.titlecase(Locale.forLanguageTag("es")) }
    }

    /**
     * Para elegir: las guardadas (o las base si aún no hay lista) más las que ya usan los productos, sin repetir
     * (sin importar acentos ni mayúsculas), en orden alfabético y sin «Sin categoría».
     */
    fun unir(guardadas: List<String>?, productos: List<Producto> = emptyList()): List<String> {
        val vistas = LinkedHashMap<String, String>()
        for (c in (guardadas ?: BASE) + productos.map { it.categoria }) {
            val limpia = limpiar(c)
            if (limpia.isEmpty() || clave(limpia) == clave(SIN_CATEGORIA) || clave(limpia) in vistas) continue
            vistas[clave(limpia)] = limpia
        }
        return vistas.values.sortedWith(ordenEs)
    }

    /** Con la que se guarda el producto: si ya hay una igual (sin acentos ni mayúsculas) se usa esa. Vacía = «Sin categoría». */
    fun paraGuardar(lista: List<String>, texto: String): String {
        val limpia = limpiar(texto)
        if (limpia.isEmpty()) return SIN_CATEGORIA
        return lista.firstOrNull { clave(it) == clave(limpia) } ?: limpia
    }

    /** true si [categoria] hay que agregarla al catálogo. */
    fun esNueva(lista: List<String>, categoria: String): Boolean =
        clave(categoria).isNotEmpty() && clave(categoria) != clave(SIN_CATEGORIA) && lista.none { clave(it) == clave(categoria) }

    /** Cuántos productos usan [categoria] (no se quita del catálogo una que está en uso). */
    fun uso(productos: List<Producto>, categoria: String): Int = productos.count { clave(it.categoria) == clave(categoria) }

    /** Las que coinciden con lo escrito en el campo (sin acentos ni mayúsculas). */
    fun filtrar(lista: List<String>, texto: String): List<String> = lista.filter { clave(it).contains(clave(texto)) }
}
