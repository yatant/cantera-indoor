package com.blacklabs.cantera.admin.data

import java.time.DayOfWeek
import java.time.Duration
import java.time.ZonedDateTime
import kotlin.math.ceil

/** Días y horarios de la cancha. Edita aquí para cambiar los slots disponibles. */
object Horarios {
    val dias = listOf("Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado")

    val esquema: Map<String, List<String>> = mapOf(
        "Lunes" to listOf("15:00", "15:50", "16:40", "17:30", "18:20", "19:10", "20:00", "20:50", "21:40"),
        "Martes" to listOf("15:30", "16:45", "18:00", "18:50", "19:40", "20:30", "21:20", "22:10"),
        "Miércoles" to listOf("15:30", "16:45", "18:00", "18:50", "19:40", "20:30", "21:20", "22:10"),
        "Jueves" to listOf("15:15", "16:15", "17:10", "18:00", "18:50", "19:40", "20:30", "21:20", "22:10"),
        "Viernes" to listOf("15:00", "15:50", "16:40", "17:30", "18:20", "19:10", "20:00", "20:50", "21:40"),
        "Sábado" to listOf(
            "09:00", "10:00", "10:50", "11:40", "12:30", "13:20", "14:10",
            "15:00", "16:00", "16:50", "17:40", "18:30", "19:20", "20:20"
        ),
    )

    /** Clave de slot usada en Firestore: "Lunes-15:00". */
    fun slotKey(dia: String, hora: String) = "$dia-$hora"

    fun diaDe(slotKey: String) = slotKey.substringBefore('-')
    fun horaDe(slotKey: String) = slotKey.substringAfter('-')

    /** Día de hoy en la lista de [dias] (domingo cae en lunes, igual que la web). */
    fun diaDeHoy(now: ZonedDateTime = ZonedDateTime.now()): String =
        if (now.dayOfWeek == DayOfWeek.SUNDAY) dias.first() else dias[now.dayOfWeek.value - 1]

    /** Réplica exacta de obtenerIdSemana() de la web, p. ej. "2026-W45". */
    fun semanaId(now: ZonedDateTime = ZonedDateTime.now()): String {
        val primeroDeEnero = now.toLocalDate().withDayOfYear(1).atStartOfDay(now.zone)
        val diasPasados = Math.floorDiv(Duration.between(primeroDeEnero, now).toMillis(), 86_400_000L)
        val diaSemanaEnero = primeroDeEnero.dayOfWeek.value % 7 // domingo = 0, como JS
        val semana = ceil((diasPasados + diaSemanaEnero + 1) / 7.0).toInt()
        return "${now.year}-W$semana"
    }
}
