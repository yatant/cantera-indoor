package com.blacklabs.cantera.admin.domain

import com.blacklabs.cantera.admin.data.Game
import com.blacklabs.cantera.admin.data.GamePlayer
import com.blacklabs.cantera.admin.data.normalizarNombre

/**
 * Sanción por tarjeta roja: el expulsado no puede jugar el siguiente partido de su equipo en el torneo.
 *
 * Basta con mirar el último partido que jugó el equipo: si ahí lo expulsaron, está suspendido;
 * en cuanto el equipo juega otro partido (con él o sin él) ya cumplió. Solo cuentan las rojas
 * (no se acumulan amarillas) y no pasan de un torneo a otro.
 *
 * Los partidos guardados antes de este cambio no traen `rojas`: para ellos cuenta como roja
 * llegar a [FALTAS_ROJA] faltas, la misma regla automática del marcador.
 *
 * El marcador bloquea la asistencia del suspendido; solo un administrador puede autorizarlo
 * y queda en la bitácora. Espejo en `public/js/admin/partidos/suspensiones.js`.
 */
object Suspensiones {

    const val FALTAS_ROJA = 6

    data class Expulsado(val nombre: String, val jugadorId: String?, val rival: String) {
        val motivo get() = "Suspendido: roja contra $rival"
    }

    fun fueExpulsado(j: GamePlayer) = j.rojas > 0 || j.faltas >= FALTAS_ROJA

    /** Jugadores de [equipo] que no pueden jugar su siguiente partido en el torneo de [games]. */
    fun pendientes(games: List<Game>, equipo: String): List<Expulsado> {
        val clave = normalizarNombre(equipo)
        val ultimo = games.lastOrNull {
            normalizarNombre(it.local.nombre) == clave || normalizarNombre(it.visitor.nombre) == clave
        } ?: return emptyList()
        val (propio, rival) =
            if (normalizarNombre(ultimo.local.nombre) == clave) ultimo.local to ultimo.visitor
            else ultimo.visitor to ultimo.local
        return propio.jugadores.filter(::fueExpulsado).map { Expulsado(it.nombre, it.jugadorId, rival.nombre) }
    }

    /** Por id si los dos lo tienen; si no (plantillas viejas), por nombre normalizado. */
    fun buscar(expulsados: List<Expulsado>, jugadorId: String?, nombre: String): Expulsado? =
        expulsados.firstOrNull { e ->
            if (jugadorId != null && e.jugadorId != null) e.jugadorId == jugadorId
            else normalizarNombre(e.nombre) == normalizarNombre(nombre)
        }
}
