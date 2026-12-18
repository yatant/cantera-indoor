package com.blacklabs.cantera.admin.domain

import com.blacklabs.cantera.admin.data.Game
import com.blacklabs.cantera.admin.data.GameTeam
import com.blacklabs.cantera.admin.data.Torneo
import com.blacklabs.cantera.admin.data.normalizarNombre

/**
 * Resúmenes de un torneo cerrado, para que la web pública no descargue torneos archivados:
 * - [entradaSalon] → `resumen/salon.torneos.{id}` (Salón de la fama y buscador: 1 lectura).
 * - [historiales] → `historial_jugadores/{jugadorId}.torneos.{id}` (ficha y comparar: 1 lectura por jugador).
 * Se guardan al cerrar la final y con «Recalcular resúmenes» (Torneos). Mismo formato y mismos casos que
 * public/js/public-index/resumenes-torneo.js (ResumenesTorneoTest.kt ↔ scripts/resumenes-torneo.test.mjs).
 */
object ResumenesTorneo {
    /** Bytes a partir de los que se avisa que resumen/salon se acerca a 1 MiB (~1,400 torneos típicos). */
    const val AVISO_SALON_BYTES = 900 * 1024

    /** Arriba de esto ya no se agrega el torneo a resumen/salon (el límite de Firestore es 1 MiB por documento). */
    const val LIMITE_SALON_BYTES = 1000 * 1024

    private fun norm(s: String?) = normalizarNombre(s.orEmpty())
    private fun golesDe(e: GameTeam) = e.jugadores.sumOf { it.goles }

    /** "G", "GS", "ES", "PS" o "P" desde el punto de vista de [equipo] (resultadoPara de stats-engine.js). */
    fun resultadoPara(g: Game, equipo: String): String {
        val esLocal = norm(g.local.nombre) == norm(equipo)
        val pro = golesDe(if (esLocal) g.local else g.visitor)
        val contra = golesDe(if (esLocal) g.visitor else g.local)
        return when {
            pro > contra -> "G"
            pro < contra -> "P"
            g.ganadorShootouts != null && norm(g.ganadorShootouts) == norm(equipo) -> "GS"
            g.empateDesempate -> "ES"
            else -> "PS"
        }
    }

    private fun idPorNombre(t: Torneo): Map<String, String> = buildMap {
        t.equipos.forEach { eq -> eq.jugadores.forEach { j -> j.jugadorId?.let { put(norm(j.nombre), it) } } }
    }

    private data class Goleador(val key: String, val jugadorId: String?, val nombre: String, var goles: Int)

    /** Goleadores del torneo como procesarEstadisticas (partidos por fecha; mismo desempate por nombre). */
    private fun topGoleadores(t: Torneo): List<Goleador> {
        val ids = idPorNombre(t)
        val m = linkedMapOf<String, Goleador>()
        t.games.sortedBy { it.timestamp.orEmpty() }.forEach { g ->
            listOf(g.local, g.visitor).forEach { lado ->
                lado.jugadores.filter { it.goles > 0 }.forEach { j ->
                    val id = j.jugadorId ?: ids[norm(j.nombre)]
                    val key = id ?: "n:${norm(j.nombre)}"
                    m.getOrPut(key) { Goleador(key, id, j.nombre, 0) }.goles += j.goles
                }
            }
        }
        return m.values.sortedWith(compareByDescending<Goleador> { it.goles }.thenBy { norm(it.nombre) })
    }

    private fun subcampeon(t: Torneo): String? {
        val c = t.configLiguilla ?: return null
        val campeon = c.campeon ?: return null
        val final = c.rondas["Final"]?.partidos?.firstOrNull() ?: return null
        if (final.local.isBlank() || final.visitante.isBlank()) return null
        return when {
            norm(final.local) == norm(campeon) -> final.visitante
            norm(final.visitante) == norm(campeon) -> final.local
            else -> null
        }
    }

    private fun corto(g: Game): MutableMap<String, Any?> = linkedMapOf(
        "ts" to g.timestamp, "l" to golesDe(g.local), "v" to golesDe(g.visitor), "ln" to g.local.nombre, "vn" to g.visitor.nombre,
    )

    /** Entrada de resumen/salon (null si el torneo aún no tiene campeón). */
    fun entradaSalon(t: Torneo): Map<String, Any?>? {
        val campeon = t.configLiguilla?.campeon ?: return null
        val top = topGoleadores(t)
        val max = top.firstOrNull()?.goles ?: 0
        val ids = idPorNombre(t)

        var mayorGoleada: Game? = null
        var dif = 0
        var alto = 0
        var masGoles: Game? = null
        var total = 0
        var masGolesJugador: Map<String, Any?>? = null
        var golesJugador = 0
        val ht = linkedMapOf<String, MutableMap<String, Any?>>()
        for (g in t.games) {
            if (g.local.nombre.isBlank() || g.visitor.nombre.isBlank()) continue
            val l = golesDe(g.local)
            val v = golesDe(g.visitor)
            val d = Math.abs(l - v)
            val a = maxOf(l, v)
            if (d > 0 && (mayorGoleada == null || d > dif || (d == dif && a > alto))) { mayorGoleada = g; dif = d; alto = a }
            if (l + v > 0 && (masGoles == null || l + v > total)) { masGoles = g; total = l + v }
            for ((lado, rival) in listOf(g.local to g.visitor, g.visitor to g.local)) {
                for (j in lado.jugadores) {
                    if (j.goles <= 0) continue
                    val id = j.jugadorId ?: ids[norm(j.nombre)]
                    if (masGolesJugador == null || j.goles > golesJugador) {
                        golesJugador = j.goles
                        masGolesJugador = corto(g).apply {
                            put("n", j.nombre); put("id", id); put("eq", lado.nombre); put("rv", rival.nombre); put("g", j.goles)
                        }
                    }
                }
            }
            // Hat-tricks: local y después visitante (como entradaSalon de la web)
            for (lado in listOf(g.local, g.visitor)) for (j in lado.jugadores) {
                if (j.goles < 3) continue
                val id = j.jugadorId ?: ids[norm(j.nombre)]
                val k = id ?: "n:${norm(j.nombre)}"
                val e = ht.getOrPut(k) { linkedMapOf("k" to k, "id" to id, "n" to j.nombre, "x" to 0) }
                e["x"] = (e["x"] as Int) + 1
            }
        }
        return linkedMapOf(
            "n" to t.nombre,
            "c" to t.canchaId,
            "camp" to campeon,
            "sub" to subcampeon(t),
            "f" to t.games.mapNotNull { it.timestamp }.filter { it.isNotEmpty() }.maxOrNull(),
            "gol" to if (max > 0) top.filter { it.goles == max }.map { linkedMapOf("n" to it.nombre, "id" to it.jugadorId, "g" to it.goles) } else emptyList(),
            "eqs" to t.equipos.map { it.nombre }.filter { it.isNotBlank() },
            "mg" to mayorGoleada?.let { corto(it) },
            "mt" to masGoles?.let { corto(it) },
            "mj" to masGolesJugador,
            "ht" to ht.values.toList(),
        )
    }

    /** Historial de cada jugador vinculado: { jugadorId: entrada } (vacío si aún no hay campeón). */
    fun historiales(t: Torneo): Map<String, Map<String, Any?>> {
        val campeon = t.configLiguilla?.campeon ?: return emptyMap()
        val ids = idPorNombre(t)
        val equipoDe = linkedMapOf<String, String>()
        t.equipos.forEach { eq -> eq.jugadores.forEach { j -> j.jugadorId?.let { equipoDe[it] = eq.nombre } } }
        val top = topGoleadores(t)
        val max = top.firstOrNull()?.goles ?: 0
        val goleadores = if (max > 0) top.filter { it.goles == max }.mapNotNull { it.jugadorId }.toSet() else emptySet()

        class Entrada(var eq: String?) { val p = mutableListOf<Map<String, Any?>>() }
        val res = linkedMapOf<String, Entrada>()
        for (g in t.games) {
            for ((lado, rival) in listOf(g.local to g.visitor, g.visitor to g.local)) {
                for (j in lado.jugadores) {
                    val id = j.jugadorId ?: ids[norm(j.nombre)] ?: continue
                    val e = res.getOrPut(id) { Entrada(equipoDe[id]) }
                    if (e.p.any { it["ts"] == g.timestamp && it["rv"] == rival.nombre }) continue
                    val mvp = g.mvp?.let { m ->
                        if (m.jugadorId != null) m.jugadorId == id
                        else norm(m.nombre) == norm(j.nombre) && norm(m.equipo) == norm(lado.nombre)
                    } ?: false
                    if (e.eq == null) e.eq = lado.nombre
                    e.p += linkedMapOf(
                        "ts" to g.timestamp, "eq" to lado.nombre, "rv" to rival.nombre,
                        "pro" to golesDe(lado), "con" to golesDe(rival), "r" to resultadoPara(g, lado.nombre),
                        "g" to j.goles, "f" to j.faltas, "mvp" to mvp,
                    )
                }
            }
        }
        equipoDe.keys.forEach { res.getOrPut(it) { Entrada(equipoDe[it]) } }
        return res.mapValues { (id, e) ->
            linkedMapOf(
                "n" to t.nombre, "c" to t.canchaId, "eq" to e.eq,
                "camp" to (e.eq != null && norm(e.eq) == norm(campeon)),
                "gol" to (id in goleadores),
                "p" to e.p.toList(),
            )
        }
    }

    /** Tamaño aproximado en bytes de un valor como lo guarda Firestore (texto de nombres y valores). */
    fun tamanoAprox(v: Any?): Int = when (v) {
        null -> 4
        is String -> v.toByteArray(Charsets.UTF_8).size + 2
        is Number, is Boolean -> 8
        is Map<*, *> -> 2 + v.entries.sumOf { (k, x) -> tamanoAprox(k?.toString()) + tamanoAprox(x) + 2 }
        is List<*> -> 2 + v.sumOf { tamanoAprox(it) + 1 }
        else -> tamanoAprox(v.toString())
    }
}
