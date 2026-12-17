package com.blacklabs.cantera.admin.data

import java.time.LocalDate
import java.time.temporal.ChronoUnit

// Compras a proveedores y cuentas por pagar (`pos_proveedores`, `pos_compras`, `pos_pagos_proveedor`).
// Ver POS.md → «Compras y proveedores». Importes en centavos. Las formas de pago son las de los gastos
// (PagoGasto): un pago "del cajón" va ligado a un turno abierto y se resta en su corte.

data class Proveedor(
    val id: String = "",
    val nombre: String = "",
    val rfc: String = "",
    val contacto: String = "",
    val telefono: String = "",
    /** 0 = normalmente de contado. */
    val diasCredito: Int = 0,
    val nota: String = "",
    val activo: Boolean = true,
) {
    fun toMap() = mapOf(
        "nombre" to nombre.trim(), "rfc" to rfc.trim().uppercase(), "contacto" to contacto.trim(), "telefono" to telefono.trim(),
        "diasCredito" to diasCredito, "nota" to nota.trim(), "activo" to activo,
    )
}

fun proveedorFrom(id: String, d: Map<String, Any?>) = Proveedor(
    id = id,
    nombre = d["nombre"] as? String ?: "",
    rfc = d["rfc"] as? String ?: "",
    contacto = d["contacto"] as? String ?: "",
    telefono = d["telefono"] as? String ?: "",
    diasCredito = (d["diasCredito"] as? Number)?.toInt() ?: 0,
    nota = d["nota"] as? String ?: "",
    activo = d["activo"] as? Boolean ?: true,
)

/** Renglón de una compra: [costoCent] es el costo por pieza. */
data class ItemCompra(val productoId: String, val nombre: String, val cantidad: Long, val costoCent: Long) {
    val subtotalCent get() = cantidad * costoCent
    fun toMap() = mapOf("productoId" to productoId, "nombre" to nombre, "cantidad" to cantidad, "costoCent" to costoCent)
}

enum class EstadoCompra(val value: String) {
    Pendiente("pendiente"), Pagada("pagada"), Cancelada("cancelada");

    companion object {
        fun de(v: String?) = entries.firstOrNull { it.value == v } ?: Pendiente
    }
}

data class Compra(
    val id: String,
    val proveedorId: String,
    val proveedorNombre: String,
    val proveedorRfc: String = "",
    val folio: String = "",
    val nota: String = "",
    val items: List<ItemCompra>,
    val totalCent: Long,
    val dia: String,
    val fechaLocal: String = "",
    val credito: Boolean,
    val vence: String,
    val pagadoCent: Long,
    val estado: EstadoCompra,
    val registradoNombre: String = "",
    val motivoCancelacion: String = "",
    /** Punto de venta al que entró la mercancía; null en las compras de antes de los puntos = principal. */
    val puntoId: String? = null,
    val puntoNombre: String = "",
) {
    val saldoCent get() = ComprasCalc.saldo(totalCent, pagadoCent, estado)
    val piezas get() = items.sumOf { it.cantidad }
}

private fun Any?.aLongC() = (this as? Number)?.toLong() ?: 0L

fun compraFrom(id: String, d: Map<String, Any?>) = Compra(
    id = id,
    proveedorId = d["proveedorId"] as? String ?: "",
    proveedorNombre = d["proveedorNombre"] as? String ?: "",
    proveedorRfc = d["proveedorRfc"] as? String ?: "",
    folio = d["folio"] as? String ?: "",
    nota = d["nota"] as? String ?: "",
    items = (d["items"] as? List<*>).orEmpty().mapNotNull { it as? Map<*, *> }.map {
        ItemCompra(it["productoId"] as? String ?: "", it["nombre"] as? String ?: "", it["cantidad"].aLongC(), it["costoCent"].aLongC())
    },
    totalCent = d["totalCent"].aLongC(),
    dia = d["dia"] as? String ?: "",
    fechaLocal = d["fechaLocal"] as? String ?: "",
    credito = d["credito"] as? Boolean ?: false,
    vence = d["vence"] as? String ?: "",
    pagadoCent = d["pagadoCent"].aLongC(),
    estado = EstadoCompra.de(d["estado"] as? String),
    registradoNombre = d["registradoNombre"] as? String ?: "",
    motivoCancelacion = d["motivoCancelacion"] as? String ?: "",
    puntoId = d["puntoId"] as? String,
    puntoNombre = d["puntoNombre"] as? String ?: "",
)

data class PagoProveedor(
    val id: String,
    val compraId: String,
    val proveedorNombre: String,
    val folio: String = "",
    val montoCent: Long,
    val pago: PagoGasto,
    val dia: String,
    val fechaLocal: String = "",
    val turnoId: String? = null,
    val cajeroId: String? = null,
    val registradoNombre: String = "",
    val cancelado: Boolean = false,
    val motivoCancelacion: String = "",
)

fun pagoProveedorFrom(id: String, d: Map<String, Any?>) = PagoProveedor(
    id = id,
    compraId = d["compraId"] as? String ?: "",
    proveedorNombre = d["proveedorNombre"] as? String ?: "",
    folio = d["folio"] as? String ?: "",
    montoCent = d["montoCent"].aLongC(),
    pago = PagoGasto.de(d["pago"] as? String ?: ""),
    dia = d["dia"] as? String ?: "",
    fechaLocal = d["fechaLocal"] as? String ?: "",
    turnoId = d["turnoId"] as? String,
    cajeroId = d["cajeroId"] as? String,
    registradoNombre = d["registradoNombre"] as? String ?: "",
    cancelado = d["estado"] != "ok",
    motivoCancelacion = d["motivoCancelacion"] as? String ?: "",
)

/** Compra por registrar (la valida [ComprasCalc.errorCompra]). [turno] solo si se pagó de contado del cajón. */
data class CompraNueva(
    val proveedor: Proveedor?,
    val folio: String,
    val nota: String,
    val dia: LocalDate,
    val items: List<ItemCompra>,
    val credito: Boolean,
    val vence: LocalDate?,
    val pago: PagoGasto,
    val turno: Turno? = null,
    /** Punto de venta al que entra la mercancía (sube su stock). */
    val punto: PuntoVenta = PuntoVenta(PuntosVenta.PRINCIPAL, PuntosVenta.NOMBRE_PRINCIPAL),
)

/**
 * Cálculos puros de compras y cuentas por pagar. Los mismos que public/js/admin/tienda/compras-calc.js
 * (pruebas en ComprasCalcTest y scripts/compras.test.mjs, mismos casos): si cambias uno, cambia el otro.
 */
object ComprasCalc {
    /** Días de crédito que se sugieren si el proveedor no tiene. */
    const val DIAS_CREDITO_DEFAULT = 7

    private val RFC = Regex("^[A-ZÑ&]{3,4}[0-9]{6}[A-Z0-9]{3}$")

    /** RFC de 12 (empresa) o 13 (persona física) caracteres. Vacío también se acepta. */
    fun rfcValido(rfc: String) = rfc.isEmpty() || RFC.matches(rfc)

    /** Pasos del formulario de proveedor (más de 5 campos). Espejo: PASOS_PROVEEDOR de compras-calc.js. */
    val PASOS_PROVEEDOR = listOf("Proveedor", "Contacto")

    /** Primer error del proveedor (null si está bien); [dias] es el texto de días de crédito (vacío = contado). Espejo: errorProveedor. */
    fun errorProveedor(nombre: String, rfc: String, dias: String): String? {
        val d = if (dias.isBlank()) 0 else dias.trim().toIntOrNull()
        return when {
            nombre.isBlank() -> "Escribe el nombre del proveedor."
            !rfcValido(rfc.trim().uppercase()) -> "El RFC no tiene el formato correcto (12 o 13 caracteres)."
            d == null || d !in 0..365 -> "Los días de crédito deben ser un número entero entre 0 y 365."
            else -> null
        }
    }

    private val UUID_CFDI = Regex("^[0-9A-F]{8}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{12}$")

    /** Folio fiscal (UUID del CFDI): 36 caracteres, p. ej. 6F9619FF-8B86-D011-B42D-00C04FC964FF. Vacío también se acepta. */
    fun folioFiscalValido(uuid: String) = uuid.isEmpty() || UUID_CFDI.matches(uuid)

    /** Pasos del formulario de gasto (más de 5 campos). Espejo: PASOS_GASTO de compras-calc.js. */
    val PASOS_GASTO = listOf("Gasto", "Pago", "Factura")
    /** En qué paso está cada campo del gasto. Espejo: pasoDeCampoGasto. */
    fun pasoDeCampoGasto(c: String?) = when (c) { "turno" -> 2; "rfc", "folioFiscal" -> 3; else -> 1 }

    /**
     * Primer error del gasto y el campo al que va (null si está bien). Espejo: errorGasto de compras-calc.js.
     * Campos: monto, dia, persona, descripcion, turno, rfc, folioFiscal.
     */
    fun errorGasto(
        montoCent: Long?, fechaFutura: Boolean, sueldo: Boolean, hayPersona: Boolean, descripcion: String,
        pagoCaja: Boolean, hayTurno: Boolean, rfc: String, folioFiscal: String,
    ): Pair<String, String>? = when {
        montoCent == null || montoCent <= 0 -> "Escribe el monto." to "monto"
        fechaFutura -> "Elige una fecha que no sea futura." to "dia"
        sueldo && !hayPersona -> "Elige a quién se le paga el sueldo." to "persona"
        !sueldo && descripcion.isBlank() -> "Escribe en qué se gastó." to "descripcion"
        pagoCaja && !hayTurno -> "Elige de qué caja (turno abierto) salió el dinero." to "turno"
        !rfcValido(rfc.trim().uppercase()) -> "El RFC no tiene el formato correcto (12 o 13 caracteres)." to "rfc"
        !folioFiscalValido(folioFiscal.trim().uppercase()) -> "El folio fiscal debe tener 36 caracteres con guiones (está en la factura)." to "folioFiscal"
        else -> null
    }

    fun total(items: List<ItemCompra>) = items.sumOf { it.subtotalCent }

    fun saldo(totalCent: Long, pagadoCent: Long, estado: EstadoCompra) =
        if (estado == EstadoCompra.Cancelada) 0L else (totalCent - pagadoCent).coerceAtLeast(0)

    fun estadoConPagado(totalCent: Long, pagadoCent: Long) = if (pagadoCent >= totalCent) EstadoCompra.Pagada else EstadoCompra.Pendiente

    fun venceSugerido(dia: LocalDate, diasCredito: Int): LocalDate = dia.plusDays((if (diasCredito > 0) diasCredito else DIAS_CREDITO_DEFAULT).toLong())

    /** Días que faltan para [vence] (negativo = ya venció). */
    fun diasParaVencer(vence: String, hoy: LocalDate): Long =
        runCatching { ChronoUnit.DAYS.between(hoy, LocalDate.parse(vence)) }.getOrDefault(0)

    /** Mensaje de error o null si la compra está bien. */
    fun errorCompra(c: CompraNueva, hoy: LocalDate): String? = when {
        c.proveedor == null -> "Elige el proveedor."
        c.dia.isAfter(hoy) -> "Elige una fecha que no sea futura."
        c.items.isEmpty() -> "Agrega al menos un producto."
        c.items.any { it.cantidad <= 0 } -> "Cada producto necesita una cantidad entera mayor que cero."
        c.items.any { it.costoCent < 0 } -> "Revisa el costo de cada producto."
        c.items.map { it.productoId }.toSet().size != c.items.size -> "Hay un producto repetido; junta las piezas en un solo renglón."
        total(c.items) <= 0 -> "La compra no puede ser de \$0."
        c.credito && (c.vence == null || c.vence.isBefore(c.dia)) -> "La fecha de pago no puede ser antes de la compra."
        !c.credito && c.pago == PagoGasto.Caja && c.turno == null -> "Elige de qué caja (turno abierto) salió el dinero."
        else -> null
    }

    /** Mensaje de error o null si el abono está bien. */
    /** Pasos del formulario de compra (más de 5 campos). Espejo: PASOS_COMPRA de compras-calc.js. */
    val PASOS_COMPRA = listOf("Proveedor", "Productos", "Pago")
    /** Campos de la compra a los que va un error (ver CamposError). */
    val CAMPOS_COMPRA = listOf("proveedor", "dia", "productos", "vence", "turno", "pago")
    /** En qué paso está cada campo de la compra. Espejo: pasoDeCampoCompra. */
    fun pasoDeCampoCompra(c: String?) = when (c) { "productos" -> 2; "vence", "turno", "pago" -> 3; else -> 1 }

    fun errorAbono(compra: Compra, montoCent: Long?, pago: PagoGasto, turno: Turno?): String? = when {
        compra.estado != EstadoCompra.Pendiente -> "Esta compra ya no tiene saldo."
        montoCent == null || montoCent <= 0 -> "Escribe el monto."
        montoCent > compra.saldoCent -> "El abono es mayor que lo que se debe."
        pago == PagoGasto.Caja && turno == null -> "Elige de qué caja (turno abierto) salió el dinero."
        else -> null
    }

    data class PorProveedor(val proveedorId: String, val nombre: String, val saldoCent: Long, val vencidoCent: Long, val compras: Int)
    data class Pendiente(val compra: Compra, val dias: Long)
    data class CuentasPorPagar(
        val totalCent: Long,
        val vencidoCent: Long,
        /** Lo que vence en los próximos 7 días (sin lo vencido). */
        val semanaCent: Long,
        /** De la que vence primero a la última. */
        val compras: List<Pendiente>,
        /** De mayor a menor saldo. */
        val porProveedor: List<PorProveedor>,
    )

    fun cuentasPorPagar(compras: List<Compra>, hoy: LocalDate): CuentasPorPagar {
        val pendientes = compras.filter { it.estado == EstadoCompra.Pendiente && it.saldoCent > 0 }
            .sortedWith(compareBy<Compra> { it.vence }.thenBy { it.dia })
            .map { Pendiente(it, diasParaVencer(it.vence, hoy)) }
        val porProv = pendientes.groupBy { it.compra.proveedorId }.map { (id, l) ->
            PorProveedor(
                id, l.first().compra.proveedorNombre, l.sumOf { it.compra.saldoCent },
                l.filter { it.dias < 0 }.sumOf { it.compra.saldoCent }, l.size,
            )
        }.sortedByDescending { it.saldoCent }
        return CuentasPorPagar(
            totalCent = pendientes.sumOf { it.compra.saldoCent },
            vencidoCent = pendientes.filter { it.dias < 0 }.sumOf { it.compra.saldoCent },
            semanaCent = pendientes.filter { it.dias in 0..7 }.sumOf { it.compra.saldoCent },
            compras = pendientes,
            porProveedor = porProv,
        )
    }

    data class ResumenCompras(val compras: Int, val totalCent: Long, val creditoCent: Long, val piezas: Long)

    /** Totales de las compras de un periodo, sin las canceladas. */
    fun resumen(compras: List<Compra>): ResumenCompras {
        val ok = compras.filter { it.estado != EstadoCompra.Cancelada }
        return ResumenCompras(ok.size, ok.sumOf { it.totalCent }, ok.filter { it.credito }.sumOf { it.totalCent }, ok.sumOf { it.piezas })
    }

    /** Pagos a proveedores que salieron del cajón y siguen válidos: se restan en el corte. */
    fun pagosDelCajon(pagos: List<PagoProveedor>) = pagos.filter { !it.cancelado && it.pago == PagoGasto.Caja }
}
