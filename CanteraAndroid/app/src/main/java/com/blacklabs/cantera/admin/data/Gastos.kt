package com.blacklabs.cantera.admin.data

import java.time.LocalDate
import java.time.LocalDateTime

// Gastos del negocio y sueldos (`pos_gastos`, `pos_personal`). Importes en centavos, como el resto del POS.
// Un gasto pagado "del cajón" va ligado al turno de caja abierto y se resta en su corte.

/** [soloAdmin]: el cajero no puede registrarla como salida de caja (para que nadie se pague a sí mismo). */
enum class CategoriaGasto(val value: String, val label: String, val soloAdmin: Boolean = false) {
    Insumos("insumos", "Insumos"),
    Arbitraje("arbitraje", "Arbitraje"),
    Limpieza("limpieza", "Limpieza"),
    Mantenimiento("mantenimiento", "Mantenimiento"),
    Servicios("servicios", "Luz, agua e internet"),
    Sueldos("sueldos", "Sueldos", soloAdmin = true),
    Renta("renta", "Renta", soloAdmin = true),
    Otros("otros", "Otros"),
    ;

    companion object {
        fun de(value: String) = entries.firstOrNull { it.value == value } ?: Otros
    }
}

enum class PagoGasto(val value: String, val label: String) {
    Transferencia("transferencia", "Transferencia"),
    Efectivo("efectivo", "Efectivo aparte"),
    Tarjeta("tarjeta", "Tarjeta"),
    /** Salió del efectivo de la caja: se resta en el corte del turno. */
    Caja("caja", "Del cajón"),
    ;

    companion object {
        fun de(value: String) = entries.firstOrNull { it.value == value } ?: Efectivo
    }
}

/** Gasto por registrar. [cajeroId] y [turnoId] solo si se pagó del cajón (el turno es de ese cajero). */
data class GastoNuevo(
    val dia: LocalDate,
    val montoCent: Long,
    val categoria: CategoriaGasto,
    val descripcion: String,
    val pago: PagoGasto,
    val registradoPor: String,
    val registradoNombre: String,
    val momento: LocalDateTime,
    val turnoId: String? = null,
    val cajeroId: String? = null,
    val personalId: String? = null,
    val personalNombre: String? = null,
    /** Qué cubre un sueldo, p. ej. "Semana 2–7 nov". */
    val periodo: String = "",
    /** Datos de la factura, opcionales (para el contador): RFC de quien factura y folio fiscal (UUID). */
    val rfc: String = "",
    val folioFiscal: String = "",
) {
    /** Documento `pos_gastos/{id}` (sin `fecha`, que pone el servidor). */
    fun toMap(): Map<String, Any?> = buildMap {
        put("fechaLocal", momento.withNano(0).toString())
        put("dia", dia.toString())
        put("mes", dia.toString().take(7))
        put("montoCent", montoCent)
        put("categoria", categoria.value)
        put("descripcion", descripcion.trim())
        put("pago", pago.value)
        put("registradoPor", registradoPor)
        put("registradoNombre", registradoNombre)
        put("estado", "ok")
        if (pago == PagoGasto.Caja) {
            put("turnoId", turnoId)
            put("cajeroId", cajeroId)
        }
        personalId?.let { put("personalId", it) }
        personalNombre?.let { put("personalNombre", it) }
        if (periodo.isNotBlank()) put("periodo", periodo.trim())
        if (rfc.isNotBlank()) put("rfc", rfc)
        if (folioFiscal.isNotBlank()) put("folioFiscal", folioFiscal)
    }
}

data class Gasto(
    val id: String,
    val dia: String,
    val montoCent: Long,
    val categoria: CategoriaGasto,
    val descripcion: String,
    val pago: PagoGasto,
    val turnoId: String? = null,
    val cajeroId: String? = null,
    val personalId: String? = null,
    val personalNombre: String? = null,
    val periodo: String = "",
    val registradoNombre: String = "",
    val estado: String = "ok",
    val fechaLocal: String = "",
    val motivoCancelacion: String = "",
    val rfc: String = "",
    val folioFiscal: String = "",
) {
    val cancelado get() = estado != "ok"
    val hora get() = fechaLocal.substringAfter('T', "").take(5)
}

fun gastoFrom(id: String, d: Map<String, Any?>) = Gasto(
    id = id,
    dia = d["dia"] as? String ?: "",
    montoCent = (d["montoCent"] as? Number)?.toLong() ?: 0,
    categoria = CategoriaGasto.de(d["categoria"] as? String ?: ""),
    descripcion = d["descripcion"] as? String ?: "",
    pago = PagoGasto.de(d["pago"] as? String ?: ""),
    turnoId = d["turnoId"] as? String,
    cajeroId = d["cajeroId"] as? String,
    personalId = d["personalId"] as? String,
    personalNombre = d["personalNombre"] as? String,
    periodo = d["periodo"] as? String ?: "",
    registradoNombre = d["registradoNombre"] as? String ?: "",
    estado = d["estado"] as? String ?: "ok",
    fechaLocal = d["fechaLocal"] as? String ?: "",
    motivoCancelacion = d["motivoCancelacion"] as? String ?: "",
    rfc = d["rfc"] as? String ?: "",
    folioFiscal = d["folioFiscal"] as? String ?: "",
)

enum class Periodicidad(val value: String, val label: String) {
    Semanal("semanal", "Semanal"),
    Quincenal("quincenal", "Quincenal"),
    Mensual("mensual", "Mensual"),
    PorJornada("jornada", "Por jornada"),
    ;

    companion object {
        fun de(value: String) = entries.firstOrNull { it.value == value } ?: Semanal
    }
}

/** Persona a la que se le paga sueldo (`pos_personal/{id}`). [sueldoCent] es la referencia que se sugiere al pagar. */
data class Personal(
    val id: String,
    val nombre: String,
    val puesto: String = "",
    val sueldoCent: Long = 0,
    val periodicidad: Periodicidad = Periodicidad.Semanal,
    val activo: Boolean = true,
) {
    fun toMap() = mapOf(
        "nombre" to nombre.trim(), "puesto" to puesto.trim(), "sueldoCent" to sueldoCent,
        "periodicidad" to periodicidad.value, "activo" to activo,
    )
}

fun personalFrom(id: String, d: Map<String, Any?>) = Personal(
    id = id,
    nombre = d["nombre"] as? String ?: "",
    puesto = d["puesto"] as? String ?: "",
    sueldoCent = (d["sueldoCent"] as? Number)?.toLong() ?: 0,
    periodicidad = Periodicidad.de(d["periodicidad"] as? String ?: ""),
    activo = d["activo"] as? Boolean ?: true,
)

/** Totales de un grupo de gastos (los cancelados no cuentan). */
object ResumenGastos {

    data class PorPersona(val nombre: String, val cent: Long, val pagos: Int)

    data class Resumen(
        val totalCent: Long,
        val porCategoria: List<Pair<CategoriaGasto, Long>>,
        val porPersona: List<PorPersona>,
        val delCajonCent: Long,
    )

    fun de(gastos: List<Gasto>): Resumen {
        val ok = gastos.filterNot { it.cancelado }
        return Resumen(
            totalCent = ok.sumOf { it.montoCent },
            porCategoria = ok.groupBy { it.categoria }.map { (c, g) -> c to g.sumOf { it.montoCent } }.sortedByDescending { it.second },
            porPersona = ok.filter { it.categoria == CategoriaGasto.Sueldos }
                .groupBy { it.personalId ?: "n:${it.personalNombre.orEmpty()}" }
                .map { (_, g) -> PorPersona(g.first().personalNombre ?: "Sin nombre", g.sumOf { it.montoCent }, g.size) }
                .sortedByDescending { it.cent },
            delCajonCent = ok.filter { it.pago == PagoGasto.Caja }.sumOf { it.montoCent },
        )
    }

    /** Ganancia real: ventas − costo de lo vendido − gastos. */
    fun gananciaNeta(ventasCent: Long, costoCent: Long, gastosCent: Long) = ventasCent - costoCent - gastosCent
}
