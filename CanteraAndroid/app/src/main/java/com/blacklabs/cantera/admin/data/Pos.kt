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
    /**
     * Piezas vendidas en la caja (menos las canceladas), para poner primero los más vendidos.
     * null = el producto aún no tiene el campo (catálogo anterior a este contador).
     */
    val vendidos: Long? = null,
    /** Foto del producto (la de Open Food Facts al darlo de alta, o una que pegue el admin); vacía si no tiene. */
    val imagenUrl: String = "",
    /**
     * Piezas por punto de venta (`existencias.{puntoId}`); null = producto de antes de los puntos, con todo su
     * [stock] en el principal. Con mapa, [stock] es la suma de todos los puntos (o el de un punto en [enPunto]).
     */
    val existencias: Map<String, Long>? = null,
    /** true si en Firestore aún no tiene `existencias` (la caja escribe valores fijos la primera vez). */
    val deAntes: Boolean = existencias == null,
) {
    val stockBajo get() = stock <= stockMinimo

    /** Copia con [stock] = sus piezas en [puntoId] (para la caja y el inventario de ese punto). */
    fun enPunto(puntoId: String?) = copy(existencias = Existencias.de(this), deAntes = deAntes, stock = Existencias.en(this, puntoId))
}

/** Productos que la caja muestra al abrir: los más vendidos, sin tener que buscar. */
object MasVendidos {
    const val CUANTOS = 20

    /**
     * Los [cuantos] más vendidos (más piezas primero; empate por nombre). Si hay menos productos con
     * ventas, se completa con los demás por nombre, así la caja nunca abre casi vacía.
     */
    fun de(productos: List<Producto>, cuantos: Int = CUANTOS): List<Producto> {
        val (conVentas, sinVentas) = productos.partition { (it.vendidos ?: 0) > 0 }
        return (conVentas.sortedWith(compareByDescending<Producto> { it.vendidos }.thenBy { it.nombre.lowercase() }) +
            sinVentas.sortedBy { it.nombre.lowercase() }).take(cuantos)
    }

    /** Piezas por producto en los resúmenes mensuales (`productos.{id}.unidades`), para llenar el contador la primera vez. */
    fun unidadesDeResumenes(resumenes: List<Map<String, Any?>>): Map<String, Long> = buildMap {
        for (r in resumenes) {
            (r["productos"] as? Map<*, *>).orEmpty().forEach { (id, v) ->
                val unidades = ((v as? Map<*, *>)?.get("unidades") as? Number)?.toLong() ?: return@forEach
                val clave = id as? String ?: return@forEach
                put(clave, (get(clave) ?: 0L) + unidades)
            }
        }
    }.filterValues { it > 0 }
}

const val SIN_CATEGORIA = "Sin categoría"

fun productoFrom(id: String, d: Map<String, Any?>) = Producto(
    id = id,
    nombre = d["nombre"] as? String ?: "",
    codigo = d["codigo"] as? String ?: "",
    categoria = (d["categoria"] as? String)?.takeIf { it.isNotBlank() } ?: SIN_CATEGORIA,
    precioCent = (d["precioCent"] as? Number)?.toLong() ?: 0,
    costoCent = (d["costoCent"] as? Number)?.toLong() ?: 0,
    stock = existenciasFrom(d["existencias"])?.values?.sum() ?: (d["stock"] as? Number)?.toLong() ?: 0,
    existencias = existenciasFrom(d["existencias"]),
    stockMinimo = (d["stockMinimo"] as? Number)?.toLong() ?: 0,
    activo = d["activo"] as? Boolean ?: true,
    vendidos = (d["vendidos"] as? Number)?.toLong(),
    imagenUrl = d["imagenUrl"] as? String ?: "",
)

/** `existencias` de Firestore → { puntoId: piezas }; null si el producto no tiene el mapa. */
private fun existenciasFrom(v: Any?): Map<String, Long>? = (v as? Map<*, *>)?.entries
    ?.mapNotNull { (k, n) -> (k as? String)?.let { it to ((n as? Number)?.toLong() ?: 0L) } }?.toMap()

enum class MetodoPago(val value: String, val label: String) {
    Efectivo("efectivo", "Efectivo"),
    Tarjeta("tarjeta", "Tarjeta"),
    Transferencia("transferencia", "Transferencia"),
    ;

    companion object {
        /** "efectivo" → "Efectivo", "cortesia" → "Cortesía" (igual que etiquetaMetodo en la web). */
        fun etiqueta(value: String) = entries.firstOrNull { it.value == value }?.label ?: if (value == METODO_CORTESIA) "Cortesía" else value
    }
}

/** Lo que necesitan los resúmenes de una venta, sea nueva (por cobrar) o ya guardada (al cancelarla). */
interface DatosVenta {
    val items: List<ItemVenta>
    val metodoValue: String
    val cajeroId: String
    val cajeroNombre: String
    val dia: String
    val hora: Int
    val diaSemana: Int
    val totalCent: Long
    val costoCent: Long
    val unidades: Long
    /** Punto de venta donde se cobró; null en las ventas de antes de los puntos. */
    val puntoId: String?
    val puntoNombre: String
    /** Solo en cortesías: el admin que la autorizó con su PIN. */
    val autorizoId: String? get() = null
    val autorizoNombre: String get() = ""
    val esCortesia get() = metodoValue == METODO_CORTESIA
}

/** Renglón del ticket. Guarda nombre, precio y costo del momento de la venta (pueden cambiar después). */
data class ItemVenta(
    val productoId: String,
    val nombre: String,
    val categoria: String,
    val cantidad: Long,
    val precioCent: Long,
    val costoCent: Long,
    /** Lo que se le descontó en total: su promoción más su parte del descuento con PIN. 0 en las ventas de antes. */
    val descuentoCent: Long = 0,
    /** De [descuentoCent], lo que es de la promoción [promo] (nombre). */
    val promoCent: Long = 0,
    val promo: String = "",
) {
    /** A precio de lista, sin descuentos. */
    val listaCent get() = cantidad * precioCent
    /** Importe cobrado (importeItem en la web). */
    val subtotalCent get() = listaCent - descuentoCent
    val costoTotalCent get() = cantidad * costoCent

    /** Sin descuento no lleva los campos nuevos (igual que itemsDeCuenta en la web). */
    fun toMap(): Map<String, Any> = mapOf(
        "productoId" to productoId, "nombre" to nombre, "categoria" to categoria,
        "cantidad" to cantidad, "precioCent" to precioCent, "costoCent" to costoCent,
    ) + (if (descuentoCent > 0) mapOf("descuentoCent" to descuentoCent) else emptyMap()) +
        (if (promoCent > 0) mapOf("promoCent" to promoCent, "promo" to promo) else emptyMap())
}

/** Venta por registrar. [momento] es la hora del dispositivo: define el día, la hora y el mes de las estadísticas. */
data class VentaNueva(
    override val items: List<ItemVenta>,
    val metodo: MetodoPago,
    override val cajeroId: String,
    override val cajeroNombre: String,
    val momento: LocalDateTime,
    /** Con cuánto pagó el cliente (solo efectivo). */
    val pagoConCent: Long? = null,
    /** Turno de caja en que se cobró (`pos_turnos/{id}`), para el corte. */
    val turnoId: String? = null,
    override val puntoId: String? = null,
    override val puntoNombre: String = "",
    /** Cortesía: sale sin cobrarse con el PIN de [Autorizacion.autorizoId]; total $0 ([metodo] se ignora). */
    val cortesia: Autorizacion? = null,
    /** Descuento al ticket autorizado con PIN; ya viene repartido en [items]. */
    val descuento: DescuentoAutorizado? = null,
) : DatosVenta {
    override val metodoValue get() = if (cortesia != null) METODO_CORTESIA else metodo.value
    private val autorizacion get() = cortesia ?: descuento?.autorizacion
    override val autorizoId get() = autorizacion?.autorizoId
    override val autorizoNombre get() = autorizacion?.autorizoNombre.orEmpty()
    /** Lo que se descontó con PIN (sin las promociones). */
    val descuentoManualCent get() = if (descuento == null) 0L else items.sumOf { it.descuentoCent - it.promoCent }
    override val totalCent get() = if (cortesia != null) 0L else items.sumOf { it.subtotalCent }
    /** Lo que valen los productos a precio de lista (en una cortesía, lo que se regaló). */
    val valorCent get() = items.sumOf { it.listaCent }
    override val costoCent get() = items.sumOf { it.costoTotalCent }
    override val unidades get() = items.sumOf { it.cantidad }
    val cambioCent get() = pagoConCent?.let { (it - totalCent).coerceAtLeast(0) }

    /** "2026-11-06": id del resumen diario. */
    override val dia: String get() = momento.format(DateTimeFormatter.ISO_LOCAL_DATE)

    /** "2026-11": id del resumen mensual. */
    val mes: String get() = dia.substring(0, 7)
    override val hora get() = momento.hour

    /** 0 = domingo … 6 = sábado (igual que `Date.getDay()` en la web). */
    override val diaSemana get() = momento.dayOfWeek.value % 7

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
        put("metodo", metodoValue)
        put("cajeroId", cajeroId)
        put("cajeroNombre", cajeroNombre)
        put("estado", "ok")
        turnoId?.let { put("turnoId", it) }
        puntoId?.let {
            put("puntoId", it)
            put("puntoNombre", puntoNombre.ifBlank { it })
        }
        if (cortesia == null) {
            pagoConCent?.let {
                put("pagoConCent", it)
                put("cambioCent", cambioCent)
            }
        }
        autorizacion?.let {
            put("autorizoId", it.autorizoId)
            put("autorizoNombre", it.autorizoNombre)
            put("motivo", it.motivo.trim())
        }
        if (descuento != null) put("descuentoManualCent", descuentoManualCent)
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

    fun diario(v: DatosVenta, signo: Int = 1): Map<String, Any> = if (v.esCortesia) cortesia(v, signo) else comunes(v, signo)

    fun mensual(v: DatosVenta, signo: Int = 1): Map<String, Any> {
        if (v.esCortesia) return cortesia(v, signo)
        val s = signo.toLong()
        val par = mapOf("cent" to s * v.totalCent, "tickets" to s)
        return comunes(v, signo) + mapOf(
            "dias" to mapOf(v.dia.substring(8, 10) to par),
            "diasSemana" to mapOf("${v.diaSemana}" to par),
            "diaHora" to mapOf("${v.diaSemana}_${v.hora}" to par),
        )
    }

    /**
     * Una cortesía no es venta: no suma tickets, ventas ni piezas vendidas. Solo cuenta aparte lo regalado (a costo y a
     * precio de lista) y quién lo autorizó (`cortesiasPor.{uid}.cent` es el costo). Igual que deltasVenta en la web.
     */
    private fun cortesia(v: DatosVenta, signo: Int): Map<String, Any> {
        val s = signo.toLong()
        return mapOf(
            "cortesias" to mapOf(
                "tickets" to s, "unidades" to s * v.unidades, "costoCent" to s * v.costoCent,
                "valorCent" to s * v.items.sumOf { it.listaCent },
            ),
            "cortesiasPor" to mapOf(
                v.autorizoId.orEmpty() to mapOf("nombre" to v.autorizoNombre, "tickets" to s, "unidades" to s * v.unidades, "cent" to s * v.costoCent),
            ),
        )
    }

    /** Lo que suma cancelar además de restar lo de la venta: cuenta en `cancelaciones` (las cortesías no). */
    fun cancelacion(v: DatosVenta): Map<String, Any> =
        if (v.esCortesia) emptyMap() else mapOf("cancelaciones" to mapOf("tickets" to 1L, "cent" to v.totalCent))

    private fun comunes(v: DatosVenta, signo: Int): Map<String, Any> {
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
        // Desglose por punto de venta (las ventas de antes de los puntos no lo llevan). Igual que deltasVenta en la web.
        val puntos = v.puntoId?.let { mapOf("puntos" to mapOf(it to mapOf("nombre" to v.puntoNombre.ifBlank { it }) + par)) }.orEmpty()
        // Promociones y descuentos: cuántos tickets los llevaron y cuánto se dejó de cobrar
        val descuento = v.items.sumOf { it.descuentoCent }
        val descuentos = if (descuento > 0) mapOf("descuentos" to mapOf("tickets" to s, "cent" to s * descuento)) else emptyMap()
        return puntos + descuentos + mapOf(
            "numTickets" to s,
            "ventasCent" to s * v.totalCent,
            "costoCent" to s * v.costoCent,
            "unidades" to s * v.unidades,
            "metodos" to mapOf(v.metodoValue to par),
            "horas" to mapOf("${v.hora}" to par),
            "productos" to productos,
            "categorias" to categorias,
            "cajeros" to mapOf(v.cajeroId to mapOf("nombre" to v.cajeroNombre) + par),
        )
    }
}

/** Venta ya guardada (`pos_ventas/{id}`), para la lista de ventas y para cancelarla. */
data class VentaGuardada(
    val id: String,
    override val items: List<ItemVenta>,
    override val metodoValue: String,
    override val cajeroId: String,
    override val cajeroNombre: String,
    override val dia: String,
    val mes: String,
    override val hora: Int,
    override val diaSemana: Int,
    override val totalCent: Long,
    override val costoCent: Long,
    override val unidades: Long,
    val estado: String,
    /** "13:40" (hora del dispositivo que cobró). */
    val horaTexto: String,
    val pagoConCent: Long? = null,
    val cambioCent: Long? = null,
    val motivoCancelacion: String = "",
    val turnoId: String? = null,
    override val puntoId: String? = null,
    override val puntoNombre: String = "",
    override val autorizoId: String? = null,
    override val autorizoNombre: String = "",
    val motivo: String = "",
    /** Lo que se descontó con PIN (sin las promociones). */
    val descuentoManualCent: Long = 0,
) : DatosVenta {
    val cancelada get() = estado != "ok"
}

private fun Any?.aLong() = (this as? Number)?.toLong() ?: 0L

fun ventaFrom(id: String, d: Map<String, Any?>): VentaGuardada {
    val fechaLocal = d["fechaLocal"] as? String ?: ""
    return VentaGuardada(
        id = id,
        items = (d["items"] as? List<*>).orEmpty().mapNotNull { it as? Map<*, *> }.map { m ->
            ItemVenta(
                productoId = m["productoId"] as? String ?: "",
                nombre = m["nombre"] as? String ?: "",
                categoria = (m["categoria"] as? String)?.takeIf { it.isNotBlank() } ?: SIN_CATEGORIA,
                cantidad = m["cantidad"].aLong(),
                precioCent = m["precioCent"].aLong(),
                costoCent = m["costoCent"].aLong(),
                descuentoCent = m["descuentoCent"].aLong(),
                promoCent = m["promoCent"].aLong(),
                promo = m["promo"] as? String ?: "",
            )
        },
        metodoValue = d["metodo"] as? String ?: "",
        cajeroId = d["cajeroId"] as? String ?: "",
        cajeroNombre = d["cajeroNombre"] as? String ?: "",
        dia = d["dia"] as? String ?: "",
        mes = d["mes"] as? String ?: "",
        hora = d["hora"].aLong().toInt(),
        diaSemana = d["diaSemana"].aLong().toInt(),
        totalCent = d["totalCent"].aLong(),
        costoCent = d["costoCent"].aLong(),
        unidades = d["unidades"].aLong(),
        estado = d["estado"] as? String ?: "ok",
        horaTexto = fechaLocal.substringAfter('T', "").take(5),
        pagoConCent = (d["pagoConCent"] as? Number)?.toLong(),
        cambioCent = (d["cambioCent"] as? Number)?.toLong(),
        motivoCancelacion = d["motivoCancelacion"] as? String ?: "",
        turnoId = d["turnoId"] as? String,
        puntoId = d["puntoId"] as? String,
        puntoNombre = d["puntoNombre"] as? String ?: "",
        autorizoId = d["autorizoId"] as? String,
        autorizoNombre = d["autorizoNombre"] as? String ?: "",
        motivo = d["motivo"] as? String ?: "",
        descuentoManualCent = d["descuentoManualCent"].aLong(),
    )
}

// ---------- Turnos y corte de caja (`pos_turnos/{id}`) ----------

/**
 * Turno de un cajero: se abre con el fondo (efectivo con el que empieza la caja) y se cierra con el
 * corte, donde el cajero cuenta el efectivo y la app lo compara con lo que debería haber.
 */
data class Turno(
    val id: String,
    val cajeroId: String,
    val cajeroNombre: String,
    val fondoCent: Long,
    val abierto: Boolean,
    val apertura: java.util.Date?,
    /** "2026-11-06T14:05:00" (hora del dispositivo; sirve mientras `apertura` no llega del servidor). */
    val aperturaLocal: String = "",
    val cierre: java.util.Date? = null,
    val cierreLocal: String = "",
    val contadoCent: Long? = null,
    val esperadoEfectivoCent: Long? = null,
    val diferenciaCent: Long? = null,
    val corte: CorteCaja.Corte? = null,
    val nota: String = "",
    /** Punto de venta del turno (su stock es el que baja con las ventas); null en turnos de antes = principal. */
    val puntoId: String? = null,
    val puntoNombre: String = "",
) {
    /** Punto donde vende este turno (los de antes de los puntos venden en el principal). */
    val punto get() = puntoId ?: PuntosVenta.PRINCIPAL

    val horaApertura get() = aperturaLocal.substringAfter('T', "").take(5)
    val diaApertura get() = aperturaLocal.take(10)
    val horaCierre get() = cierreLocal.substringAfter('T', "").take(5)
}

fun turnoFrom(id: String, d: Map<String, Any?>): Turno {
    val v = d["ventas"] as? Map<*, *>
    return Turno(
        id = id,
        cajeroId = d["cajeroId"] as? String ?: "",
        cajeroNombre = d["cajeroNombre"] as? String ?: "",
        fondoCent = d["fondoCent"].aLong(),
        abierto = d["estado"] == "abierto",
        apertura = (d["apertura"] as? com.google.firebase.Timestamp)?.toDate(),
        aperturaLocal = d["aperturaLocal"] as? String ?: "",
        cierre = (d["cierre"] as? com.google.firebase.Timestamp)?.toDate(),
        cierreLocal = d["cierreLocal"] as? String ?: "",
        contadoCent = (d["contadoCent"] as? Number)?.toLong(),
        esperadoEfectivoCent = (d["esperadoEfectivoCent"] as? Number)?.toLong(),
        diferenciaCent = (d["diferenciaCent"] as? Number)?.toLong(),
        corte = v?.let {
            CorteCaja.Corte(
                fondoCent = d["fondoCent"].aLong(),
                tickets = it["tickets"].aLong().toInt(),
                ventasCent = it["ventasCent"].aLong(),
                efectivoCent = it["efectivoCent"].aLong(),
                tarjetaCent = it["tarjetaCent"].aLong(),
                transferenciaCent = it["transferenciaCent"].aLong(),
                canceladas = it["canceladas"].aLong().toInt(),
                canceladasCent = it["canceladasCent"].aLong(),
                salidas = it["salidas"].aLong().toInt(),
                salidasCent = it["salidasCent"].aLong(),
                cobros = it["cobros"].aLong().toInt(),
                cobrosCent = it["cobrosCent"].aLong(),
                cobrosEfectivoCent = it["cobrosEfectivoCent"].aLong(),
                pagosProveedor = it["pagosProveedor"].aLong().toInt(),
                pagosProveedorCent = it["pagosProveedorCent"].aLong(),
                cortesias = it["cortesias"].aLong().toInt(),
                cortesiasUnidades = it["cortesiasUnidades"].aLong(),
                cortesiasCostoCent = it["cortesiasCostoCent"].aLong(),
            )
        },
        nota = d["nota"] as? String ?: "",
        puntoId = d["puntoId"] as? String,
        puntoNombre = d["puntoNombre"] as? String ?: "",
    )
}

/** Cálculo del corte de caja a partir de las ventas, los cobros (cuotas y rentas), las salidas y los pagos a proveedores del turno. */
object CorteCaja {

    data class Corte(
        val fondoCent: Long,
        val tickets: Int,
        val ventasCent: Long,
        val efectivoCent: Long,
        val tarjetaCent: Long,
        val transferenciaCent: Long,
        val canceladas: Int,
        val canceladasCent: Long,
        /** Gastos pagados con el efectivo de la caja durante el turno. */
        val salidas: Int = 0,
        val salidasCent: Long = 0,
        /** Cuotas de equipos y rentas cobradas en el turno (todas las formas de pago). */
        val cobros: Int = 0,
        val cobrosCent: Long = 0,
        /** De esos cobros, lo que se recibió en efectivo (entra al cajón). */
        val cobrosEfectivoCent: Long = 0,
        /** Pagos a proveedores (compras) hechos con el efectivo de la caja durante el turno. */
        val pagosProveedor: Int = 0,
        val pagosProveedorCent: Long = 0,
        /** Cortesías del turno (salieron sin cobrarse con PIN de admin): no tocan el efectivo, solo se informan. */
        val cortesias: Int = 0,
        val cortesiasUnidades: Long = 0,
        val cortesiasCostoCent: Long = 0,
    ) {
        /** Lo que debe haber en el cajón: el fondo más lo cobrado en efectivo, menos lo que se pagó de ahí. */
        val esperadoEfectivoCent get() = fondoCent + efectivoCent + cobrosEfectivoCent - salidasCent - pagosProveedorCent

        /** Positivo: sobra dinero. Negativo: falta. */
        fun diferencia(contadoCent: Long) = contadoCent - esperadoEfectivoCent

        fun toMap() = mapOf(
            "tickets" to tickets, "ventasCent" to ventasCent,
            "efectivoCent" to efectivoCent, "tarjetaCent" to tarjetaCent, "transferenciaCent" to transferenciaCent,
            "canceladas" to canceladas, "canceladasCent" to canceladasCent,
            "salidas" to salidas, "salidasCent" to salidasCent,
            "cobros" to cobros, "cobrosCent" to cobrosCent, "cobrosEfectivoCent" to cobrosEfectivoCent,
            "pagosProveedor" to pagosProveedor, "pagosProveedorCent" to pagosProveedorCent,
            "cortesias" to cortesias, "cortesiasUnidades" to cortesiasUnidades, "cortesiasCostoCent" to cortesiasCostoCent,
        )
    }

    /**
     * Las ventas canceladas no cuentan (el dinero se regresó); se informan aparte.
     * [gastos]: los del turno; solo restan los pagados del cajón que no estén cancelados.
     * [cobros]: cuotas y rentas del turno; los cancelados no cuentan, los de efectivo suman al cajón.
     */
    fun calcular(
        fondoCent: Long,
        ventas: List<VentaGuardada>,
        gastos: List<Gasto> = emptyList(),
        cobros: List<Cobro> = emptyList(),
        pagosProveedor: List<PagoProveedor> = emptyList(),
    ): Corte {
        val prov = ComprasCalc.pagosDelCajon(pagosProveedor)
        val cobrosOk = cobros.filterNot { it.cancelado }
        // Las cortesías no son ventas: no suman tickets ni efectivo, se informan aparte (igual que cortesiasDelTurno en la web)
        val (cortesias, vendidas) = ventas.partition { it.esCortesia }
        val ok = vendidas.filterNot { it.cancelada }
        val salidas = gastos.filter { !it.cancelado && it.pago == PagoGasto.Caja }
        val canceladas = vendidas.filter { it.cancelada }
        val cortesiasOk = cortesias.filterNot { it.cancelada }
        fun por(m: MetodoPago) = ok.filter { it.metodoValue == m.value }.sumOf { it.totalCent }
        return Corte(
            fondoCent = fondoCent,
            tickets = ok.size,
            ventasCent = ok.sumOf { it.totalCent },
            efectivoCent = por(MetodoPago.Efectivo),
            tarjetaCent = por(MetodoPago.Tarjeta),
            transferenciaCent = por(MetodoPago.Transferencia),
            canceladas = canceladas.size,
            canceladasCent = canceladas.sumOf { it.totalCent },
            salidas = salidas.size,
            salidasCent = salidas.sumOf { it.montoCent },
            cobros = cobrosOk.size,
            cobrosCent = cobrosOk.sumOf { it.montoCent },
            cobrosEfectivoCent = cobrosOk.filter { it.metodo == MetodoPago.Efectivo.value }.sumOf { it.montoCent },
            pagosProveedor = prov.size,
            pagosProveedorCent = prov.sumOf { it.montoCent },
            cortesias = cortesiasOk.size,
            cortesiasUnidades = cortesiasOk.sumOf { it.unidades },
            cortesiasCostoCent = cortesiasOk.sumOf { it.costoCent },
        )
    }

    /** Billetes y monedas de México, en centavos, para contar el cajón. */
    val DENOMINACIONES: List<Long> = listOf(100_000, 50_000, 20_000, 10_000, 5_000, 2_000, 1_000, 500, 200, 100, 50)

    /** Total de un conteo { denominación en centavos → piezas }. */
    fun totalConteo(conteo: Map<Long, Long>): Long = conteo.entries.sumOf { (d, n) -> d * n.coerceAtLeast(0) }
}

enum class TipoMovimiento(val value: String, val label: String) {
    Entrada("entrada", "Entrada"),
    Merma("merma", "Merma"),
    Ajuste("ajuste", "Ajuste"),
    Inicial("inicial", "Inicial"),
    /** Una compra cancelada regresa el stock que había entrado. */
    CompraCancelada("compra_cancelada", "Compra cancelada"),
    /** Traspaso entre puntos de venta: sale de uno y entra a otro (dos movimientos). */
    TraspasoSalida("traspaso_salida", "Traspaso (sale)"),
    TraspasoEntrada("traspaso_entrada", "Traspaso (entra)"),
    ;

    companion object {
        fun etiqueta(value: String) = entries.firstOrNull { it.value == value }?.label ?: value
    }
}

/** Entrada, merma o ajuste de inventario (`pos_movimientos/{id}`). [cantidad] es el cambio (+/−). */
data class Movimiento(
    val id: String,
    val nombre: String,
    val tipo: String,
    val cantidad: Long,
    val stockAntes: Long,
    val stockDespues: Long,
    val nota: String,
    val usuarioNombre: String,
    val fecha: java.util.Date?,
    /** Punto de venta cuyo stock cambió (vacío en los de antes de los puntos = principal). */
    val puntoNombre: String = "",
)

fun movimientoFrom(id: String, d: Map<String, Any?>) = Movimiento(
    id = id,
    nombre = d["nombre"] as? String ?: "",
    tipo = d["tipo"] as? String ?: "",
    cantidad = d["cantidad"].aLong(),
    stockAntes = d["stockAntes"].aLong(),
    stockDespues = d["stockDespues"].aLong(),
    nota = d["nota"] as? String ?: "",
    usuarioNombre = d["usuarioNombre"] as? String ?: "",
    fecha = (d["fecha"] as? com.google.firebase.Timestamp)?.toDate(),
    puntoNombre = d["puntoNombre"] as? String ?: "",
)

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

/** Lo que muestra el cobro en efectivo. null donde no aplica; [error] va junto al campo «Pagó con». */
data class EstadoCobro(val recibidoCent: Long?, val cambioCent: Long?, val faltaCent: Long, val error: String?)

/**
 * Estado del cobro en efectivo mientras se escribe «Pagó con»: vacío = pago exacto; si no es un importe, el error
 * en palabras; si no alcanza, cuánto falta. Espejo de estadoCobro en admin/tienda/resumen.js.
 */
fun estadoCobro(totalCent: Long, texto: String): EstadoCobro {
    if (texto.isBlank()) return EstadoCobro(totalCent, 0, 0, null)
    val p = parseCentavos(texto) ?: return EstadoCobro(null, null, 0, "Escribe un monto válido, por ejemplo 200 o 150.50.")
    if (p < totalCent) return EstadoCobro(p, null, totalCent - p, "Faltan ${dinero(totalCent - p)}.")
    return EstadoCobro(p, p - totalCent, 0, null)
}
