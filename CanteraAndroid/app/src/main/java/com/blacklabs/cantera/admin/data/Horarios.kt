package com.blacklabs.cantera.admin.data

import java.time.DayOfWeek
import java.time.ZonedDateTime
import java.time.temporal.ChronoUnit

/** Días y horarios de la cancha. Edita aquí para cambiar los slots disponibles. */
object Horarios {
    val dias = listOf("Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado")

    /** No está en [dias]: solo tiene partidos si un torneo corto juega ese día. Es el primer día de la semana. */
    const val DOMINGO = "Domingo"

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

    fun diaDeFecha(fecha: java.time.LocalDate): String =
        if (fecha.dayOfWeek == DayOfWeek.SUNDAY) DOMINGO else dias[fecha.dayOfWeek.value - 1]

    /**
     * Fecha de [dia] en la semana de [now] (la semana va de domingo a sábado, como el id de semana).
     * Igual que fechasDeLaSemana() de la web (public-index/utils.js).
     */
    fun fechaDe(dia: String, now: ZonedDateTime = ZonedDateTime.now()): java.time.LocalDate {
        val hoy = now.toLocalDate()
        val domingo = hoy.minusDays((hoy.dayOfWeek.value % 7).toLong())
        return domingo.plusDays(dias.indexOf(dia).toLong() + 1)
    }

    /** "10 dic": fecha corta de [dia] en esta semana, como fechaDia() en la Jornada del panel web. */
    fun fechaCorta(dia: String, now: ZonedDateTime = ZonedDateTime.now()): String =
        fechaDe(dia, now).format(java.time.format.DateTimeFormatter.ofPattern("d MMM", java.util.Locale.forLanguageTag("es-MX"))).replace(".", "")

    /** Horarios de esta semana (domingo a sábado) que ya empezaron a la hora [now]. Igual que horariosPasados() del panel web. */
    fun pasados(now: ZonedDateTime = ZonedDateTime.now()): Set<String> {
        val hoy = now.dayOfWeek.value % 7 - 1 // domingo = -1: no ha pasado ninguno
        val hora = "%02d:%02d".format(java.util.Locale.ROOT, now.hour, now.minute)
        return dias.flatMapIndexed { i, d -> esquema.getValue(d).filter { i < hoy || (i == hoy && it <= hora) }.map { slotKey(d, it) } }.toSet()
    }

    /** Día de hoy en la lista de [dias] (domingo cae en lunes, igual que la web). */
    fun diaDeHoy(now: ZonedDateTime = ZonedDateTime.now()): String =
        if (now.dayOfWeek == DayOfWeek.SUNDAY) dias.first() else dias[now.dayOfWeek.value - 1]

    /**
     * Día que se abre primero: hoy; en domingo, el lunes, salvo que ese domingo haya partidos (torneos cortos).
     * [claves]: horarios con partido de la jornada. Igual que diaDeJuego de la web.
     */
    fun diaDeJuego(claves: Collection<String>, now: ZonedDateTime = ZonedDateTime.now()): String =
        if (now.dayOfWeek == DayOfWeek.SUNDAY && claves.any { diaDe(it) == DOMINGO }) DOMINGO else diaDeHoy(now)

    /**
     * Réplica exacta de obtenerIdSemana() de la web, p. ej. "2026-W45".
     *
     * Se calcula a partir del domingo con que empieza la semana (domingo a sábado), así toda la
     * semana tiene el mismo id aunque cruce el Año Nuevo: dom 27/12/2026 a sáb 2/1/2027 es
     * 2026-W53 completa y el año siguiente empieza en W2. Las demás semanas conservan su id de siempre.
     */
    /**
     * Número para ordenar semanas: los ids no llevan ceros ("2026-W5" < "2026-W45" como texto es
     * falso), así que no sirven para comparar ni para rangos de Firestore. null si no es un id válido.
     */
    fun ordenSemana(semanaId: String): Int? {
        val m = Regex("^(\\d{4})-W(\\d{1,2})$").find(semanaId) ?: return null
        return m.groupValues[1].toInt() * 100 + m.groupValues[2].toInt()
    }

    /** Semana de un documento de `jornadas_semanales` si es de [cancha] ("2026-W45_f7" → "2026-W45"). */
    fun semanaDeJornada(docId: String, cancha: Cancha): String? {
        val semana = docId.substringBefore('_')
        return semana.takeIf { ordenSemana(it) != null && cancha.jornadaId(it) == docId }
    }

    fun semanaId(now: ZonedDateTime = ZonedDateTime.now()): String {
        val hoy = now.toLocalDate()
        val domingo = hoy.minusDays((hoy.dayOfWeek.value % 7).toLong()) // domingo = 0, como JS
        val primeroDeEnero = domingo.withDayOfYear(1)
        val diasPasados = ChronoUnit.DAYS.between(primeroDeEnero, domingo)
        val diaSemanaEnero = primeroDeEnero.dayOfWeek.value % 7
        val semana = Math.floorDiv(diasPasados + diaSemanaEnero, 7L) + 1
        return "${domingo.year}-W$semana"
    }
}
