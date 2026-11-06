package com.blacklabs.cantera.admin.data

import java.time.LocalTime

// Rentas de cancha por hora (`rentas/{id}`): fecha exacta, hora de inicio y duración. Se cobran con
// `cobros` (anticipo y resto). El precio por hora de cada cancha está en `rentas_config/general`.
// Ver COBROS.md en la raíz del repo.

data class Renta(
    val id: String,
    val canchaId: String,
    /** "2026-11-14". */
    val fecha: String,
    /** "18:00". */
    val inicio: String,
    val minutos: Int,
    val cliente: String,
    val telefono: String = "",
    val precioCent: Long = 0,
    val nota: String = "",
    val estado: String = "apartada",
    val creadoNombre: String = "",
    val motivoCancelacion: String = "",
) {
    val cancelada get() = estado == "cancelada"
    val cancha get() = Canchas.de(canchaId)
    val inicioMin get() = minutosDe(inicio)
    val finMin get() = inicioMin + minutos
    val fin: String get() = textoHora(finMin)

    fun toMap(): Map<String, Any?> = mapOf(
        "canchaId" to canchaId,
        "fecha" to fecha,
        "inicio" to inicio,
        "minutos" to minutos,
        "cliente" to cliente.trim().take(60),
        "telefono" to telefono.trim().take(20),
        "precioCent" to precioCent,
        "nota" to nota.trim().take(200),
        "estado" to estado,
    )
}

fun rentaFrom(id: String, d: Map<String, Any?>) = Renta(
    id = id,
    canchaId = Canchas.de(d["canchaId"] as? String).id,
    fecha = d["fecha"] as? String ?: "",
    inicio = d["inicio"] as? String ?: "00:00",
    minutos = (d["minutos"] as? Number)?.toInt() ?: 60,
    cliente = d["cliente"] as? String ?: "",
    telefono = d["telefono"] as? String ?: "",
    precioCent = (d["precioCent"] as? Number)?.toLong() ?: 0,
    nota = d["nota"] as? String ?: "",
    estado = d["estado"] as? String ?: "apartada",
    creadoNombre = d["creadoNombre"] as? String ?: "",
    motivoCancelacion = d["motivoCancelacion"] as? String ?: "",
)

/** Precio por hora de cada cancha (centavos), para sugerir el precio de una renta. */
data class ConfigRentas(val precioHoraCent: Map<String, Long> = emptyMap()) {
    fun precioHora(canchaId: String) = precioHoraCent[canchaId] ?: 0L

    /** Precio sugerido para [minutos] (proporcional a la hora). */
    fun precio(canchaId: String, minutos: Int) = precioHora(canchaId) * minutos / 60
}

fun configRentasFrom(d: Map<String, Any?>?) = ConfigRentas(
    (d?.get("precioHoraCent") as? Map<*, *>).orEmpty().mapNotNull { (k, v) ->
        val id = k as? String ?: return@mapNotNull null
        id to ((v as? Number)?.toLong() ?: return@mapNotNull null)
    }.toMap(),
)

/** "18:30" → 1110. */
fun minutosDe(hora: String): Int = runCatching { LocalTime.parse(hora).let { it.hour * 60 + it.minute } }.getOrDefault(0)

/** 1110 → "18:30" (puede pasar de 24:00 si la renta termina después de medianoche). */
fun textoHora(min: Int): String = "%02d:%02d".format(min / 60, min % 60)
