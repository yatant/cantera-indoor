package com.blacklabs.cantera.admin.domain

import com.blacklabs.cantera.admin.data.SumaStats
import com.blacklabs.cantera.admin.data.Torneo
import com.blacklabs.cantera.admin.data.normalizarNombre

/**
 * Estadísticas que se suman a los jugadores cuando termina la final de un torneo:
 * - Todos los jugadores de las plantillas: +1 torneo jugado.
 * - Jugadores del equipo campeón: +1 campeonato.
 * - Máximo(s) goleador(es) del torneo (temporada regular + liguilla): +1 campeón goleador.
 *
 * Solo cuentan los jugadores vinculados a la colección `jugadores`.
 */
object EstadisticasTorneo {

    data class Cierre(
        val stats: Map<String, SumaStats>,
        /** Nombres de los campeones goleadores y sus goles, para el mensaje de cierre. */
        val goleadores: List<String>,
        val golesGoleador: Int,
    )

    fun alCerrar(torneo: Torneo, campeon: String): Cierre {
        val stats = mutableMapOf<String, SumaStats>()
        fun sumar(id: String, suma: SumaStats) {
            stats[id] = (stats[id] ?: SumaStats()) + suma
        }

        val vinculados = torneo.equipos.flatMap { eq -> eq.jugadores.mapNotNull { j -> j.jugadorId?.let { eq to j } } }
        vinculados.map { it.second.jugadorId!! }.distinct().forEach { sumar(it, SumaStats(torneos = 1)) }
        vinculados
            .filter { (eq, _) -> normalizarNombre(eq.nombre) == normalizarNombre(campeon) }
            .map { it.second.jugadorId!! }.distinct()
            .forEach { sumar(it, SumaStats(campeonatos = 1)) }

        // Goles por jugador. Partidos viejos no traen jugadorId: se buscan por nombre en las plantillas.
        val idPorNombre = vinculados.associate { (_, j) -> normalizarNombre(j.nombre) to j.jugadorId!! }
        val nombrePorId = vinculados.associate { (_, j) -> j.jugadorId!! to j.nombre }
        val goles = mutableMapOf<String, Int>()
        torneo.games.flatMap { it.local.jugadores + it.visitor.jugadores }
            .filter { it.goles > 0 }
            .forEach { p ->
                val id = p.jugadorId ?: idPorNombre[normalizarNombre(p.nombre)] ?: return@forEach
                goles[id] = (goles[id] ?: 0) + p.goles
            }
        val maximo = goles.values.maxOrNull() ?: 0
        val goleadores = if (maximo > 0) goles.filterValues { it == maximo }.keys else emptySet()
        goleadores.forEach { sumar(it, SumaStats(campeonGoleador = 1)) }

        return Cierre(stats, goleadores.mapNotNull { nombrePorId[it] }, maximo)
    }
}
