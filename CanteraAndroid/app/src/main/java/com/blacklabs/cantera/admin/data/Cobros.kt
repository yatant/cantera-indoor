package com.blacklabs.cantera.admin.data

import java.time.LocalDateTime
import java.time.format.DateTimeFormatter

// Cobros que no son de la tienda: cuotas de los equipos de liga (inscripción y arbitraje), rentas de
// cancha y rentas de pádel (`cobros/{id}`). Importes en centavos. Si quien cobra tiene un turno de caja abierto, el cobro
// va ligado a ese turno y el efectivo se suma en su corte. Ver COBROS.md en la raíz del repo.

enum class TipoCobro(val value: String) {
    Equipo("equipo"),
    Renta("renta"),
    /** Renta de pádel (canchas Negra y Azul): solo el admin. */
    Padel("padel"),
    ;

    companion object {
        fun de(value: String?) = entries.firstOrNull { it.value == value } ?: Equipo
    }
}

enum class ConceptoCobro(val value: String, val label: String, val tipo: TipoCobro) {
    Inscripcion("inscripcion", "Inscripción", TipoCobro.Equipo),
    Arbitraje("arbitraje", "Arbitraje", TipoCobro.Equipo),
    /** Pago a cuenta del equipo sin concepto específico. */
    Abono("abono", "Abono", TipoCobro.Equipo),
    Renta("renta", "Renta de cancha", TipoCobro.Renta),
    Padel("padel", "Renta de pádel", TipoCobro.Padel),
    ;

    companion object {
        fun de(value: String?) = entries.firstOrNull { it.value == value } ?: Abono
        val deEquipo get() = entries.filter { it.tipo == TipoCobro.Equipo }
    }
}

/** Cuotas de un torneo (campo `cuotas` del documento del torneo). 0 = no se cobra. */
data class CuotasTorneo(val inscripcionCent: Long = 0, val arbitrajeCent: Long = 0) {
    val cobra get() = inscripcionCent > 0 || arbitrajeCent > 0
    fun toMap() = mapOf("inscripcionCent" to inscripcionCent, "arbitrajeCent" to arbitrajeCent)
}

fun cuotasFrom(m: Map<*, *>?) = CuotasTorneo(
    inscripcionCent = (m?.get("inscripcionCent") as? Number)?.toLong() ?: 0,
    arbitrajeCent = (m?.get("arbitrajeCent") as? Number)?.toLong() ?: 0,
)

/** De quién es el cobro: un equipo de un torneo, una renta o un apartado de pádel. */
sealed interface Pagador {
    data class DeEquipo(val torneoId: String, val torneoNombre: String, val equipo: String) : Pagador
    data class DeRenta(val rentaId: String, val rentaFecha: String, val cliente: String) : Pagador
    /**
     * Apartado de pádel: [padelId] es "<fecha>_<HHMM>_<cancha>" y [clave] la del apartado (distingue un
     * apartado nuevo en la misma hora de uno ya liberado). La fecha va en `rentaFecha`, como las rentas.
     */
    data class DePadel(val padelId: String, val clave: String, val fecha: String, val cliente: String) : Pagador
}

/** Cobro por registrar. [turnoId] solo si quien cobra tiene un turno de caja abierto (es suyo). */
data class CobroNuevo(
    val pagador: Pagador,
    val concepto: ConceptoCobro,
    val montoCent: Long,
    val metodo: MetodoPago,
    val registradoPor: String,
    val registradoNombre: String,
    val momento: LocalDateTime,
    val turnoId: String? = null,
    val nota: String = "",
) {
    val dia: String get() = momento.format(DateTimeFormatter.ISO_LOCAL_DATE)

    /** Documento `cobros/{id}` (sin `fecha`, que pone el servidor). */
    fun toMap(): Map<String, Any?> = buildMap {
        put("tipo", concepto.tipo.value)
        put("concepto", concepto.value)
        put("montoCent", montoCent)
        put("metodo", metodo.value)
        put("fechaLocal", momento.withNano(0).toString())
        put("dia", dia)
        put("mes", dia.take(7))
        put("registradoPor", registradoPor)
        put("registradoNombre", registradoNombre)
        put("estado", "ok")
        if (nota.isNotBlank()) put("nota", nota.trim().take(200))
        if (turnoId != null) {
            put("turnoId", turnoId)
            put("cajeroId", registradoPor)
        }
        when (val p = pagador) {
            is Pagador.DeEquipo -> {
                put("torneoId", p.torneoId); put("torneoNombre", p.torneoNombre); put("equipo", p.equipo)
            }
            is Pagador.DeRenta -> {
                put("rentaId", p.rentaId); put("rentaFecha", p.rentaFecha); put("cliente", p.cliente)
            }
            is Pagador.DePadel -> {
                put("padelId", p.padelId); put("rentaFecha", p.fecha); put("cliente", p.cliente)
                if (p.clave.isNotEmpty()) put("padelClave", p.clave)
            }
        }
    }
}

data class Cobro(
    val id: String,
    val tipo: TipoCobro,
    val concepto: ConceptoCobro,
    val montoCent: Long,
    val metodo: String,
    val dia: String,
    val fechaLocal: String,
    val registradoNombre: String,
    val estado: String = "ok",
    val turnoId: String? = null,
    val cajeroId: String? = null,
    val torneoId: String? = null,
    val torneoNombre: String = "",
    val equipo: String = "",
    val rentaId: String? = null,
    val rentaFecha: String = "",
    val cliente: String = "",
    val nota: String = "",
    val motivoCancelacion: String = "",
    val padelId: String? = null,
    val padelClave: String = "",
) {
    val cancelado get() = estado != "ok"
    val hora get() = fechaLocal.substringAfter('T', "").take(5)

    /** Quién pagó, para listas y recibos. */
    val deQuien get() = if (tipo == TipoCobro.Equipo) equipo else cliente
    val folio get() = id.take(8).uppercase()
}

fun cobroFrom(id: String, d: Map<String, Any?>) = Cobro(
    id = id,
    tipo = TipoCobro.de(d["tipo"] as? String),
    concepto = ConceptoCobro.de(d["concepto"] as? String),
    montoCent = (d["montoCent"] as? Number)?.toLong() ?: 0,
    metodo = d["metodo"] as? String ?: "",
    dia = d["dia"] as? String ?: "",
    fechaLocal = d["fechaLocal"] as? String ?: "",
    registradoNombre = d["registradoNombre"] as? String ?: "",
    estado = d["estado"] as? String ?: "ok",
    turnoId = d["turnoId"] as? String,
    cajeroId = d["cajeroId"] as? String,
    torneoId = d["torneoId"] as? String,
    torneoNombre = d["torneoNombre"] as? String ?: "",
    equipo = d["equipo"] as? String ?: "",
    rentaId = d["rentaId"] as? String,
    rentaFecha = d["rentaFecha"] as? String ?: "",
    cliente = d["cliente"] as? String ?: "",
    nota = d["nota"] as? String ?: "",
    motivoCancelacion = d["motivoCancelacion"] as? String ?: "",
    padelId = d["padelId"] as? String,
    padelClave = d["padelClave"] as? String ?: "",
)
