package com.blacklabs.cantera.admin.domain

import com.blacklabs.cantera.admin.data.Torneo
import java.time.Instant
import java.time.ZoneId

/**
 * Tiras que van encima del video (solo Android): el mensaje libre y el nombre del narrador (abajo a la izquierda) y
 * la cinta de resultados de hoy (abajo, de lado a lado, corriendo). Los resultados salen de los torneos que ya
 * escucha toda la app: no cuestan lecturas extra.
 */
object TirasVideo {

    const val MAX_MENSAJE = 70
    const val MAX_NARRADOR = 40

    /** Segundos que se queda el nombre del narrador. */
    const val DURACION_NARRADOR = 10

    /** Resultados que caben en la cinta: los más recientes. */
    const val MAX_RESULTADOS = 10

    /** Velocidad de la cinta, en píxeles por segundo de un video de 1280 de ancho. */
    const val VELOCIDAD_CINTA = 110f

    /** Sin espacios de más y cortado a [maximo] letras. */
    fun limpiar(texto: String, maximo: Int): String =
        texto.trim().replace(Regex("\\s+"), " ").take(maximo).trim()

    data class Resultado(
        val torneo: String,
        val local: String,
        val golesLocal: Int,
        val visitor: String,
        val golesVisitor: Int,
        /** Quién ganó el desempate si empataron; null si no hubo. */
        val desempate: String?,
    ) {
        /** «AMAYA 3 - 1 FERRO FC» o «AMAYA 2 - 2 FERRO FC (GANA AMAYA EN DESEMPATE)». */
        val texto: String
            get() = buildString {
                append("${local.uppercase()} $golesLocal - $golesVisitor ${visitor.uppercase()}")
                if (desempate != null) append(" (GANA ${desempate.uppercase()} EN DESEMPATE)")
            }
    }

    /**
     * Partidos ya terminados hoy ([ahora] en [zona]) en todos los torneos, del más viejo al más nuevo (hasta
     * [MAX_RESULTADOS], los últimos). Sin el partido que se transmite ([local] contra [visitor]): ese va en el marcador.
     */
    fun resultadosDeHoy(torneos: List<Torneo>, ahora: Instant, zona: ZoneId, local: String?, visitor: String?): List<Resultado> {
        val hoy = ahora.atZone(zona).toLocalDate()
        return torneos.flatMap { t ->
            t.games.mapNotNull { g ->
                val cuando = g.timestamp?.let { runCatching { Instant.parse(it) }.getOrNull() } ?: return@mapNotNull null
                if (cuando.atZone(zona).toLocalDate() != hoy) return@mapNotNull null
                if (local != null && visitor != null && g.involucra(local, visitor)) return@mapNotNull null
                val empate = g.local.goles == g.visitor.goles
                cuando to Resultado(
                    t.nombre, g.local.nombre, g.local.goles, g.visitor.nombre, g.visitor.goles,
                    g.ganadorShootouts?.takeIf { empate },
                )
            }
        }.sortedBy { it.first }.map { it.second }.takeLast(MAX_RESULTADOS)
    }

    /**
     * Cuánto se ha corrido la cinta (en % del video) a los [ms] de empezar: vuelve a empezar cada [vuelta] (el
     * ancho de la cinta en %), así parece que no se acaba. [velocidad] en % por segundo.
     */
    fun desplazamiento(ms: Long, vuelta: Float, velocidad: Float): Float {
        if (vuelta <= 0f || ms <= 0) return 0f
        return (ms / 1000f * velocidad) % vuelta
    }

    /** [VELOCIDAD_CINTA] en % del ancho del video por segundo. */
    val velocidadPorcentaje: Float get() = VELOCIDAD_CINTA / 1280f * 100f
}
