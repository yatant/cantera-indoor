package com.blacklabs.cantera.admin.domain

/**
 * Sugerencia del jugador del partido (MVP). Espejo del panel web: public/js/admin/partidos/mvp.js
 * (mismos casos en SugerenciaMvpTest.kt y scripts/mvp.test.mjs).
 */
object SugerenciaMvp {
    /** Lo que importa de un jugador para sugerirlo. */
    data class Candidato(val goles: Int, val faltas: Int = 0, val rojas: Int = 0, val asistencia: Boolean = true)

    /** Lado ("local" | "visitor") e índice del sugerido. */
    data class Sugerido(val lado: String, val index: Int)

    /**
     * El presente con más goles; si empatan, el del equipo [ganador] ("local" | "visitor" | null), luego el de menos
     * rojas y menos faltas. Sin goles no sugiere a nadie.
     */
    fun sugerir(local: List<Candidato>, visitor: List<Candidato>, ganador: String?): Sugerido? {
        val todos = listOf("local" to local, "visitor" to visitor).flatMap { (lado, l) ->
            l.mapIndexedNotNull { i, j -> if (j.asistencia) Triple(lado, i, j) else null }
        }
        if (todos.none { it.third.goles > 0 }) return null
        val mejor = todos.sortedWith(
            compareByDescending<Triple<String, Int, Candidato>> { it.third.goles }
                .thenByDescending { it.first == ganador }
                .thenBy { it.third.rojas }
                .thenBy { it.third.faltas },
        ).first()
        return Sugerido(mejor.first, mejor.second)
    }

    /** Lado ganador por goles, o el del desempate; null si empataron sin desempate. */
    fun ladoGanador(golesLocal: Int, golesVisitor: Int, ganadorDesempate: String?, nombreLocal: String): String? = when {
        golesLocal > golesVisitor -> "local"
        golesVisitor > golesLocal -> "visitor"
        ganadorDesempate == null -> null
        ganadorDesempate == nombreLocal -> "local"
        else -> "visitor"
    }
}
