package com.blacklabs.cantera.admin.domain

import com.blacklabs.cantera.admin.data.normalizarNombre

/**
 * Cambia el nombre de un jugador dentro de un torneo (plantillas y partidos jugados), trabajando
 * sobre los datos tal como vienen de Firestore para no perder campos que la app no conoce.
 *
 * - Plantillas: las entradas con su `jugadorId`.
 * - Partidos (`games`): las entradas con su `jugadorId` y, en partidos viejos sin id, las que traen
 *   el nombre anterior dentro de un equipo donde está inscrito (la web los reconoce por nombre en la
 *   plantilla: si solo cambiara la plantilla, esos partidos dejarían de contarle). Igual con el MVP.
 */
class RenombrarJugador(private val jugadorId: String, viejo: String, private val nuevo: String) {
    private val viejoNorm = normalizarNombre(viejo)

    /** Equipos del torneo donde está inscrito el jugador (por su id). */
    fun equiposDelJugador(equipos: Any?): Set<String> =
        (equipos as? List<*>).orEmpty().mapNotNull { eq ->
            val m = eq as? Map<*, *> ?: return@mapNotNull null
            val esta = (m["jugadores"] as? List<*>).orEmpty().any { (it as? Map<*, *>)?.get("jugadorId") == jugadorId }
            (m["nombre"] as? String)?.takeIf { esta }
        }.toSet()

    fun equipos(equipos: Any?): List<Any?> = (equipos as? List<*>).orEmpty().map { eq ->
        val m = eq as? Map<*, *> ?: return@map eq
        val jugadores = (m["jugadores"] as? List<*>) ?: return@map eq
        m.con("jugadores", jugadores.map { j ->
            val jm = j as? Map<*, *>
            if (jm?.get("jugadorId") == jugadorId) jm.con("nombre", nuevo) else j
        })
    }

    fun games(games: Any?, equiposDelJugador: Set<String>): List<Any?> {
        val equiposNorm = equiposDelJugador.map(::normalizarNombre).toSet()
        return (games as? List<*>).orEmpty().map { g ->
            val gm = g as? Map<*, *> ?: return@map g
            var r: Map<*, *> = gm
            for (lado in listOf("local", "visitor")) {
                val lm = gm[lado] as? Map<*, *> ?: continue
                val enSuEquipo = normalizarNombre(lm["nombre"] as? String ?: "") in equiposNorm
                val jugadores = (lm["jugadores"] as? List<*>) ?: continue
                r = r.con(lado, lm.con("jugadores", jugadores.map { j -> renombrarEntrada(j, enSuEquipo) }))
            }
            val mvp = gm["mvp"] as? Map<*, *>
            if (mvp != null) {
                val enSuEquipo = normalizarNombre(mvp["equipo"] as? String ?: "") in equiposNorm
                val nuevoMvp = renombrarEntrada(mvp, enSuEquipo)
                if (nuevoMvp != mvp) r = r.con("mvp", nuevoMvp)
            }
            r
        }
    }

    /** Una entrada de jugador en un partido: un mapa { nombre, jugadorId?, … } o, en datos viejos, solo el nombre. */
    private fun renombrarEntrada(j: Any?, enSuEquipo: Boolean): Any? = when (j) {
        is String -> if (enSuEquipo && normalizarNombre(j) == viejoNorm) nuevo else j
        is Map<*, *> -> {
            val id = j["jugadorId"] as? String
            val coincide = if (id != null) id == jugadorId
            else enSuEquipo && normalizarNombre(j["nombre"] as? String ?: "") == viejoNorm
            if (coincide) j.con("nombre", nuevo) else j
        }
        else -> j
    }
}

@Suppress("UNCHECKED_CAST")
private fun Map<*, *>.con(clave: String, valor: Any?): Map<Any?, Any?> = (this as Map<Any?, Any?>) + (clave to valor)
