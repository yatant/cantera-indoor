package com.blacklabs.cantera.admin.data

// Promociones y descuentos de la caja: funciones puras. Espejo de public/js/admin/tienda/promociones-calc.js
// (mismos casos en PromocionesTest.kt y scripts/promociones.test.mjs): si cambias uno, cambia el otro.
// Ver POS.md → «Promociones y descuentos».
//
// - Promoción (la crea el admin en Catálogo): se aplica sola en la caja, por renglón. Si a un producto le tocan
//   varias, se usa la que más descuenta; no se suman.
// - Descuento manual (lo autoriza un admin con su PIN): sobre lo que queda después de las promociones. Se reparte
//   entre los renglones para que cuadren los totales por producto y categoría.
// El precio de lista no cambia: lo que se descuenta va aparte en `descuentoCent` de cada renglón de la venta.

enum class TipoPromocion(val value: String, val label: String) { NxM("nxm", "Lleva y paga"), Porcentaje("porcentaje", "Porcentaje") }

enum class AplicaPromocion(val value: String, val label: String) { Todo("todo", "Todo"), Categoria("categoria", "Categoría"), Producto("producto", "Producto") }

/** Una promoción de `pos_config/promociones.lista`. Los números en null son los que no se pudieron leer del formulario. */
data class Promocion(
    val id: String = "",
    val nombre: String = "",
    val tipo: TipoPromocion = TipoPromocion.NxM,
    val lleva: Int? = 0,
    val paga: Int? = 0,
    val porcentaje: Int? = 0,
    val aplica: AplicaPromocion = AplicaPromocion.Todo,
    /** Categoría o id del producto, según [aplica]. */
    val valor: String = "",
    /** 0 = domingo … 6 = sábado; vacío = todos los días. */
    val dias: List<Int> = emptyList(),
    val activo: Boolean = true,
) {
    /** Error de la promoción; null si está bien. Una promoción con error nunca se aplica en la caja. */
    fun error(): String? = when {
        nombre.isBlank() -> "Escribe el nombre de la promoción."
        tipo == TipoPromocion.Porcentaje && (porcentaje == null || porcentaje !in 1..100) -> "El porcentaje va de 1 a 100."
        tipo == TipoPromocion.NxM && (lleva == null || lleva !in 2..20) -> "Las piezas que lleva van de 2 a 20."
        tipo == TipoPromocion.NxM && (paga == null || paga < 1 || paga >= lleva!!) -> "Las piezas que paga deben ser menos que las que lleva."
        aplica == AplicaPromocion.Categoria && valor.isEmpty() -> "Elige la categoría."
        aplica == AplicaPromocion.Producto && valor.isEmpty() -> "Elige el producto."
        else -> null
    }

    /** "2×1 · Bebidas · Vie, Sáb". [nombreProducto] cuando aplica a un producto. */
    fun describir(nombreProducto: String = ""): String {
        val que = if (tipo == TipoPromocion.Porcentaje) "${porcentaje ?: ""} %" else "${lleva ?: ""}×${paga ?: ""}"
        val donde = when (aplica) {
            AplicaPromocion.Categoria -> valor
            AplicaPromocion.Producto -> nombreProducto.ifEmpty { "Un producto" }
            AplicaPromocion.Todo -> "Toda la tienda"
        }
        val cuando = if (dias.isEmpty() || dias.size == 7) "Todos los días" else dias.sorted().joinToString(", ") { DIAS[it] }
        return "$que · $donde · $cuando"
    }

    /** true si vale para [producto] el día [diaSemana] (0 = domingo). */
    fun aplicaA(producto: Producto, diaSemana: Int): Boolean = activo && error() == null && (dias.isEmpty() || diaSemana in dias) &&
        when (aplica) {
            AplicaPromocion.Todo -> true
            AplicaPromocion.Categoria -> valor == producto.categoria
            AplicaPromocion.Producto -> valor == producto.id
        }

    /** Lo que descuenta de [cantidad] piezas a [precioCent] (solo si [error] es null). */
    fun descuento(precioCent: Long, cantidad: Long): Long =
        if (tipo == TipoPromocion.Porcentaje) Descuentos.porcentajeDe(precioCent * cantidad, porcentaje ?: 0)
        else cantidad / lleva!! * (lleva - paga!!) * precioCent

    fun toMap(): Map<String, Any> = mapOf(
        "id" to id, "nombre" to nombre, "tipo" to tipo.value, "lleva" to (lleva ?: 0), "paga" to (paga ?: 0), "porcentaje" to (porcentaje ?: 0),
        "aplica" to aplica.value, "valor" to valor, "dias" to dias, "activo" to activo,
    )

    companion object {
        const val MAXIMO = 50
        val DIAS = listOf("Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb")

        /** Documento de `pos_config/promociones.lista` → promoción (lo que falte toma su valor normal). */
        fun de(d: Map<*, *>) = Promocion(
            id = d["id"] as? String ?: "",
            nombre = d["nombre"] as? String ?: "",
            tipo = TipoPromocion.entries.firstOrNull { it.value == d["tipo"] } ?: TipoPromocion.NxM,
            lleva = (d["lleva"] as? Number)?.toInt() ?: 0,
            paga = (d["paga"] as? Number)?.toInt() ?: 0,
            porcentaje = (d["porcentaje"] as? Number)?.toInt() ?: 0,
            aplica = AplicaPromocion.entries.firstOrNull { it.value == d["aplica"] } ?: AplicaPromocion.Todo,
            valor = d["valor"] as? String ?: "",
            dias = (d["dias"] as? List<*>).orEmpty().mapNotNull { (it as? Number)?.toInt() }.filter { it in 0..6 },
            activo = d["activo"] != false,
        )
    }
}

/** Descuento al ticket. [valor]: porcentaje entero o centavos, según [porcentaje]. */
data class DescuentoManual(val porcentaje: Boolean, val valor: Long)

/** Descuento ya autorizado con el PIN de un admin. Vale para el ticket como estaba: si cambia, se quita. */
data class DescuentoAutorizado(val manual: DescuentoManual, val autorizacion: Autorizacion)

/** Renglón del ticket con su promoción y lo que se le descuenta en total ([promoCent] más su parte del manual). */
data class LineaCuenta(val producto: Producto, val cantidad: Long, val promo: String, val promoCent: Long, val descuentoCent: Long) {
    val subtotalCent get() = producto.precioCent * cantidad

    fun item() = ItemVenta(producto.id, producto.nombre, producto.categoria, cantidad, producto.precioCent, producto.costoCent, descuentoCent, promoCent, promo)
}

/** Totales del ticket: subtotal − promociones − manual = total. */
data class Cuenta(val lineas: List<LineaCuenta>, val subtotalCent: Long, val promosCent: Long, val manualCent: Long) {
    /** Lo que queda después de las promociones: sobre esto va el descuento manual. */
    val baseCent get() = subtotalCent - promosCent
    val totalCent get() = baseCent - manualCent
}

object Descuentos {
    /** Porcentaje de [cent], al medio peso más cercano (en la caja no hay monedas de 10 ni 20 centavos). Nunca más que [cent]. */
    fun porcentajeDe(cent: Long, pct: Int): Long = minOf(cent, (cent * pct + 2500) / 5000 * 50)

    private fun cent(d: DescuentoManual, baseCent: Long) = if (d.porcentaje) porcentajeDe(baseCent, d.valor.toInt()) else minOf(d.valor, baseCent)

    /** Error del descuento manual sobre [baseCent]; null si está bien. [valor] null = no se pudo leer lo escrito. */
    fun error(porcentaje: Boolean, valor: Long?, baseCent: Long): String? {
        if (porcentaje) { if (valor == null || valor !in 1..99) return "El descuento va de 1 a 99 %." }
        else if (valor == null || valor < 1) return "Escribe de cuánto es el descuento."
        val c = cent(DescuentoManual(porcentaje, valor), baseCent)
        return when {
            c < 1 -> "El descuento es muy chico para este ticket."
            c >= baseCent -> "El descuento debe ser menor que el total. Para no cobrar nada usa Cortesía."
            else -> null
        }
    }

    /** Cuenta del [carrito] el día [diaSemana] (0 = domingo) con las [promociones] y el descuento [manual] autorizado. */
    fun calcular(carrito: List<Pair<Producto, Long>>, promociones: List<Promocion>, diaSemana: Int, manual: DescuentoManual? = null): Cuenta {
        val conPromo = carrito.map { (p, n) ->
            var promo = ""
            var promoCent = 0L
            promociones.filter { it.aplicaA(p, diaSemana) }.forEach { x ->
                val c = x.descuento(p.precioCent, n)
                if (c > promoCent) { promo = x.nombre.trim(); promoCent = c }
            }
            LineaCuenta(p, n, promo, promoCent, promoCent)
        }
        val subtotal = conPromo.sumOf { it.subtotalCent }
        val promos = conPromo.sumOf { it.promoCent }
        val base = subtotal - promos
        val manualCent = if (manual != null && base > 0) cent(manual, base) else 0L
        // Reparto proporcional: cada renglón toma la diferencia del acumulado, así la suma da exacta
        var neto = 0L
        var repartido = 0L
        val lineas = conPromo.map { l ->
            neto += l.subtotalCent - l.promoCent
            val hasta = if (manualCent > 0) manualCent * neto / base else 0L
            l.copy(descuentoCent = l.promoCent + hasta - repartido).also { repartido = hasta }
        }
        return Cuenta(lineas, subtotal, promos, manualCent)
    }

    /** Texto para la bitácora: "-$30.00 (10 %) en un ticket de $300.00 · autorizó Antonio · Motivo: …". */
    fun detalle(manualCent: Long, manual: DescuentoManual, baseCent: Long, autorizoNombre: String, motivo: String): String =
        "-${dinero(manualCent)}" + (if (manual.porcentaje) " (${manual.valor} %)" else "") + " en un ticket de ${dinero(baseCent)} · autorizó $autorizoNombre" +
            motivo.trim().takeIf { it.isNotEmpty() }?.let { " · Motivo: $it" }.orEmpty()
}
