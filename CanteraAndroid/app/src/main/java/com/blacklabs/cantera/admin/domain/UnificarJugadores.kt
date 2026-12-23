package com.blacklabs.cantera.admin.domain

import com.blacklabs.cantera.admin.data.normalizarNombre

/**
 * Unificar dos jugadores que son la misma persona: [queda] se conserva y [quita] desaparece. Trabaja sobre
 * los datos tal como vienen de Firestore (no se pierden campos que la app no conoce).
 * Espejo de public/js/admin/jugadores/unificar-calc.js (mismos casos en UnificarJugadoresTest.kt ↔ scripts/unificar.test.mjs).
 */
object UnificarJugadores {
    data class Quien(val id: String, val nombre: String)

    val CAMPOS_STATS = listOf("partidos", "goles", "faltas", "torneos", "campeonatos", "campeonGoleador", "mvp")

    private fun num(m: Map<*, *>?, k: String) = (m?.get(k) as? Number)?.toLong() ?: 0L

    /** Estadísticas sumadas; el año es el de [queda] o, si no tiene, el de [quita]. */
    fun sumarFichas(queda: Map<*, *>?, quita: Map<*, *>?): Map<String, Any?> {
        val r = linkedMapOf<String, Any?>()
        CAMPOS_STATS.forEach { r[it] = num(queda, it) + num(quita, it) }
        r["anioNacimiento"] = (queda?.get("anioNacimiento") as? Number)?.toLong()?.takeIf { it > 0 }
            ?: (quita?.get("anioNacimiento") as? Number)?.toLong()?.takeIf { it > 0 }
        return r
    }

    data class EnTorneo(val equipos: List<Any?>, val games: List<Any?>, val cambio: Boolean)

    /** Cambia a [quita] por [queda] en plantillas y partidos; junta repetidos (suma goles, faltas y rojas). */
    fun enTorneo(equipos: Any?, games: Any?, quita: Quien, queda: Quien): EnTorneo {
        val listaEquipos = (equipos as? List<*>).orEmpty()
        val suyos = listaEquipos.mapNotNull { e ->
            val m = e as? Map<*, *> ?: return@mapNotNull null
            val esta = (m["jugadores"] as? List<*>).orEmpty().any { (it as? Map<*, *>)?.get("jugadorId") == quita.id }
            if (esta) normalizarNombre(m["nombre"] as? String ?: "") else null
        }.toSet()
        val nombreQuita = normalizarNombre(quita.nombre)
        var cambio = false

        fun esQuita(j: Any?, enSuEquipo: Boolean): Boolean = when (j) {
            is Map<*, *> -> (j["jugadorId"] as? String)?.let { it == quita.id } ?: (enSuEquipo && normalizarNombre(j["nombre"] as? String ?: "") == nombreQuita)
            is String -> enSuEquipo && normalizarNombre(j) == nombreQuita
            else -> false
        }
        fun cambiar(j: Any?): Map<Any?, Any?> {
            cambio = true
            val base: Map<Any?, Any?> = (j as? Map<*, *>)?.let { LinkedHashMap<Any?, Any?>(it) } ?: linkedMapOf()
            return LinkedHashMap(base).apply { put("nombre", queda.nombre); put("jugadorId", queda.id) }
        }
        fun juntar(lista: List<Any?>): List<Any?> {
            val r = mutableListOf<Any?>()
            for (j in lista) {
                val jm = j as? Map<*, *>
                val previo = if (jm?.get("jugadorId") == queda.id) r.indexOfFirst { (it as? Map<*, *>)?.get("jugadorId") == queda.id } else -1
                if (previo < 0) { r += j; continue }
                cambio = true
                @Suppress("UNCHECKED_CAST")
                val p = LinkedHashMap(r[previo] as Map<Any?, Any?>)
                for (k in listOf("goles", "faltas", "rojas")) {
                    val v = num(jm, k)
                    if (v != 0L) p[k] = num(p, k) + v
                }
                r[previo] = p
            }
            return r
        }

        val nuevosEquipos = listaEquipos.map { e ->
            val m = e as? Map<*, *> ?: return@map e
            val jugadores = m["jugadores"] as? List<*> ?: return@map e
            @Suppress("UNCHECKED_CAST")
            LinkedHashMap(m as Map<Any?, Any?>).apply {
                put("jugadores", juntar(jugadores.map { j -> if ((j as? Map<*, *>)?.get("jugadorId") == quita.id) cambiar(j) else j }))
            }
        }
        val nuevosGames = (games as? List<*>).orEmpty().map { g ->
            val gm = g as? Map<*, *> ?: return@map g
            @Suppress("UNCHECKED_CAST")
            val r = LinkedHashMap(gm as Map<Any?, Any?>)
            for (lado in listOf("local", "visitor")) {
                val lm = gm[lado] as? Map<*, *> ?: continue
                val jugadores = lm["jugadores"] as? List<*> ?: continue
                val en = normalizarNombre(lm["nombre"] as? String ?: "") in suyos
                @Suppress("UNCHECKED_CAST")
                r[lado] = LinkedHashMap(lm as Map<Any?, Any?>).apply {
                    put("jugadores", juntar(jugadores.map { j -> if (esQuita(j, en)) cambiar(j) else j }))
                }
            }
            val mvp = gm["mvp"] as? Map<*, *>
            if (mvp != null && esQuita(mvp, normalizarNombre(mvp["equipo"] as? String ?: "") in suyos)) r["mvp"] = cambiar(mvp)
            r
        }
        return EnTorneo(nuevosEquipos, nuevosGames, cambio)
    }

    /** Junta dos historial_jugadores: torneos de los dos; en el mismo torneo, partidos sin repetir. */
    fun historiales(queda: Map<*, *>?, quita: Map<*, *>?): Map<String, Any?> {
        val r = linkedMapOf<String, Any?>()
        (queda?.get("torneos") as? Map<*, *>).orEmpty().forEach { (k, v) -> r[k as String] = v }
        (quita?.get("torneos") as? Map<*, *>).orEmpty().forEach { (k, v) ->
            val id = k as String
            val a = r[id] as? Map<*, *>
            val e = v as? Map<*, *>
            if (a == null || e == null) { if (a == null) r[id] = v; return@forEach }
            fun clave(p: Any?) = (p as? Map<*, *>).let { "${it?.get("ts")}|${it?.get("rv")}" }
            val pa = (a["p"] as? List<*>).orEmpty()
            val vistos = pa.map(::clave).toSet()
            val juntos = (pa + (e["p"] as? List<*>).orEmpty().filter { clave(it) !in vistos })
                .sortedBy { ((it as? Map<*, *>)?.get("ts") as? String).orEmpty() }
            @Suppress("UNCHECKED_CAST")
            r[id] = LinkedHashMap(a as Map<Any?, Any?>).apply {
                put("eq", a["eq"] ?: e["eq"])
                put("camp", a["camp"] == true || e["camp"] == true)
                put("gol", a["gol"] == true || e["gol"] == true)
                put("p", juntos)
            }
        }
        return mapOf("torneos" to r)
    }

    data class Salon(val torneos: Map<String, Any?>, val cambio: Boolean)

    /** Cambia a [quita] por [queda] en resumen/salon (goleadores, récord y hat-tricks; los hat-tricks se suman). */
    fun salon(torneos: Map<*, *>?, quita: Quien, queda: Quien): Salon {
        var cambio = false
        val r = linkedMapOf<String, Any?>()
        torneos.orEmpty().forEach { (k, v) ->
            val id = k as String
            val e = v as? Map<*, *>
            val gol = (e?.get("gol") as? List<*>).orEmpty()
            val ht = (e?.get("ht") as? List<*>).orEmpty()
            val mj = e?.get("mj") as? Map<*, *>
            val aparece = gol.any { (it as? Map<*, *>)?.get("id") == quita.id } || mj?.get("id") == quita.id ||
                ht.any { (it as? Map<*, *>)?.get("id") == quita.id }
            if (e == null || !aparece) { r[id] = v; return@forEach }
            cambio = true
            fun conQueda(m: Map<*, *>): Map<Any?, Any?> {
                @Suppress("UNCHECKED_CAST")
                return LinkedHashMap(m as Map<Any?, Any?>).apply { put("id", queda.id); put("n", queda.nombre) }
            }
            @Suppress("UNCHECKED_CAST")
            val n = LinkedHashMap(e as Map<Any?, Any?>)
            if (e.containsKey("gol")) n["gol"] = gol.map { g -> (g as? Map<*, *>)?.takeIf { it["id"] == quita.id }?.let(::conQueda) ?: g }
            if (mj?.get("id") == quita.id) n["mj"] = conQueda(mj)
            if (e.containsKey("ht")) {
                val juntos = mutableListOf<MutableMap<Any?, Any?>>()
                for (h in ht) {
                    val hm = h as? Map<*, *> ?: continue
                    @Suppress("UNCHECKED_CAST")
                    val x: MutableMap<Any?, Any?> = if (hm["id"] == quita.id) LinkedHashMap(conQueda(hm)).apply { put("k", queda.id) } else LinkedHashMap(hm as Map<Any?, Any?>)
                    val previo = juntos.firstOrNull { it["k"] == x["k"] }
                    if (previo != null) previo["x"] = num(previo, "x") + num(x, "x") else juntos += x
                }
                n["ht"] = juntos
            }
            r[id] = n
        }
        return Salon(r, cambio)
    }
}
