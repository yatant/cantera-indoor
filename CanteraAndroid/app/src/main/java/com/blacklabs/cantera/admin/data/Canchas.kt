package com.blacklabs.cantera.admin.data

/** Cómo se decide un partido empatado. Se guarda siempre en `games[].ganadorShootouts`; solo cambia el texto. */
enum class Desempate(val nombre: String, val pregunta: String) {
    Shootouts("shootouts", "¿Quién ganó los shootouts?"),
    Penales("penales", "¿Quién ganó los penales?"),
}

/**
 * Una cancha con sus propios torneos, horarios, jornada semanal y marcador en vivo.
 * Debe coincidir con public/js/canchas.js.
 *
 * Fútbol rápido conserva las rutas de siempre (torneos sin campo `cancha`,
 * `jornadas_semanales/{semana}` y `en_vivo/partido`), así nada de lo guardado hay que migrarlo.
 */
data class Cancha(
    val id: String,
    val nombre: String,
    /** Para botones y espacios chicos. */
    val corto: String,
    val desempate: Desempate,
    /** Horarios por día ("Lunes" → ["15:00", …]). */
    val esquema: Map<String, List<String>>,
) {
    val totalSlots get() = esquema.values.sumOf { it.size }

    /** Id del documento en `jornadas_semanales`. */
    fun jornadaId(semanaId: String) = if (id == RAPIDO) semanaId else "${semanaId}_$id"

    /** Id del documento en `en_vivo` que lee la TV de esta cancha. */
    val enVivoId get() = if (id == RAPIDO) "partido" else id

    companion object {
        const val RAPIDO = "rapido"
    }
}

object Canchas {
    val rapido = Cancha(Cancha.RAPIDO, "Fútbol rápido", "Rápido", Desempate.Shootouts, Horarios.esquema)

    // TODO: ajustar los horarios reales de cada cancha nueva (por ahora copian los de fútbol rápido).
    val mini6 = Cancha("mini6", "Minifútbol 6vs6 (SOCCA)", "6vs6 (SOCCA)", Desempate.Penales, Horarios.esquema)
    val f7 = Cancha("f7", "Fútbol 7vs7", "7 vs 7", Desempate.Penales, Horarios.esquema)

    val todas = listOf(rapido, mini6, f7)

    /** Los torneos sin cancha (todos los anteriores a esta función) son de fútbol rápido. */
    fun de(id: String?): Cancha = todas.firstOrNull { it.id == id } ?: rapido
}
