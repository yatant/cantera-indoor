package com.blacklabs.cantera.admin.domain

/**
 * Partidos compactos de un torneo (`torneos/{id}.games`). Espejo de public-index/partidos-compactos.js
 * (mismos casos en PartidosCompactosTest.kt y scripts/partidos-compactos.test.mjs).
 *
 * Para que el documento del torneo pese menos sin gastar lecturas: un jugador con jugadorId que está en la
 * plantilla del mismo torneo con el mismo nombre se guarda como el texto "id:goles:faltas:rojas" (sin los
 * ceros del final) en `j` de su lado, y su nombre sale de esa plantilla. Los demás (sin id, fuera de la
 * plantilla o con otros campos) siguen completos en `jugadores`. El MVP que se puede deducir queda como su
 * jugadorId (texto). Los partidos viejos no cambian: [expandirPartido] acepta los dos formatos.
 *
 * Regla: se lee con expandir (torneoFrom) y se escribe con compactar. Si cambian las plantillas, los
 * partidos se reescriben con [recompactar]: así quien sale de una plantilla vuelve a guardarse con su nombre.
 * Trabaja sobre los datos tal cual vienen de Firestore (los números como Long).
 */
object PartidosCompactos {

    private const val SEP = ':'
    private val ID_VALIDO = Regex("^[A-Za-z0-9_-]+$")
    private val CAMPOS_JUGADOR = setOf("nombre", "goles", "faltas", "rojas", "jugadorId")
    private val CAMPOS_MVP = setOf("nombre", "equipo", "jugadorId")
    private val LADOS = listOf("local", "visitor")

    /** Nombre de un jugador compacto que ya no está en ninguna plantilla (no debería pasar, ver [recompactar]). */
    const val SIN_NOMBRE = "(sin nombre)"

    /** jugadorId → nombre de todas las plantillas del torneo (equipos[].jugadores[]). */
    fun nombresPlantilla(equipos: Any?): Map<String, String> {
        val m = LinkedHashMap<String, String>()
        (equipos as? List<*>).orEmpty().forEach { e ->
            ((e as? Map<*, *>)?.get("jugadores") as? List<*>).orEmpty().forEach { j ->
                val jm = j as? Map<*, *> ?: return@forEach
                val id = jm["jugadorId"] as? String ?: return@forEach
                val nombre = jm["nombre"] as? String ?: return@forEach
                m.putIfAbsent(id, nombre)
            }
        }
        return m
    }

    private fun conteo(v: Any?) = v == null || ((v is Int || v is Long) && (v as Number).toLong() >= 0)

    private fun sePuedeCompactar(j: Any?, nombres: Map<String, String>): Boolean {
        val m = j as? Map<*, *> ?: return false
        val id = m["jugadorId"] as? String ?: return false
        return m.keys.all { it in CAMPOS_JUGADOR } && ID_VALIDO.matches(id) && nombres[id] == m["nombre"] &&
            conteo(m["goles"]) && conteo(m["faltas"]) && conteo(m["rojas"])
    }

    private fun numero(v: Any?) = (v as? Number)?.toLong() ?: 0L

    /** { nombre, goles: 2, jugadorId: "abc" } → "abc:2". */
    fun codificarJugador(j: Map<*, *>): String {
        val p = mutableListOf(
            j["jugadorId"] as String,
            numero(j["goles"]).takeIf { it > 0 }?.toString().orEmpty(),
            numero(j["faltas"]).takeIf { it > 0 }?.toString().orEmpty(),
            numero(j["rojas"]).takeIf { it > 0 }?.toString().orEmpty(),
        )
        while (p.size > 1 && p.last().isEmpty()) p.removeAt(p.lastIndex)
        return p.joinToString(SEP.toString())
    }

    /** "abc:2::1" → { nombre, goles: 2, rojas: 1, jugadorId: "abc" } (mismo orden de campos que al guardar). */
    fun decodificarJugador(texto: String, nombres: Map<String, String>): Map<String, Any?> {
        val p = texto.split(SEP)
        val id = p[0]
        fun n(i: Int) = p.getOrNull(i)?.toLongOrNull() ?: 0L
        return buildMap {
            put("nombre", nombres[id] ?: SIN_NOMBRE)
            if (n(1) > 0) put("goles", n(1))
            if (n(2) > 0) put("faltas", n(2))
            if (n(3) > 0) put("rojas", n(3))
            put("jugadorId", id)
        }
    }

    private fun esCompacto(g: Map<*, *>) = LADOS.any { (g[it] as? Map<*, *>)?.get("j") is List<*> } || g["mvp"] is String

    /** Partido en formato completo (los compactos se rearman con la plantilla; los demás se regresan tal cual). */
    fun expandirPartido(g: Any?, nombres: Map<String, String>): Any? {
        val gm = g as? Map<*, *> ?: return g
        if (!esCompacto(gm)) return g
        val r = LinkedHashMap<String, Any?>()
        gm.forEach { (k, v) -> r[k as String] = v }
        LADOS.forEach { lado ->
            val l = gm[lado] as? Map<*, *> ?: return@forEach
            val j = l["j"] as? List<*> ?: return@forEach
            val nl = LinkedHashMap<String, Any?>()
            l.forEach { (k, v) -> if (k != "j") nl[k as String] = v }
            nl["jugadores"] = j.filterIsInstance<String>().map { decodificarJugador(it, nombres) } + (l["jugadores"] as? List<*>).orEmpty()
            r[lado] = nl
        }
        (gm["mvp"] as? String)?.let { id ->
            val lado = LADOS.firstOrNull { ld -> jugadoresDe(r[ld]).any { (it as? Map<*, *>)?.get("jugadorId") == id } }
            r["mvp"] = mapOf(
                "nombre" to (nombres[id] ?: SIN_NOMBRE),
                "equipo" to (lado?.let { (r[it] as? Map<*, *>)?.get("nombre") as? String } ?: ""),
                "jugadorId" to id,
            )
        }
        return r
    }

    private fun jugadoresDe(lado: Any?) = ((lado as? Map<*, *>)?.get("jugadores") as? List<*>).orEmpty()

    /** Partido listo para guardar: lo que se puede deducir de la plantilla queda compacto. */
    fun compactarPartido(g: Any?, nombres: Map<String, String>): Any? {
        val completo = expandirPartido(g, nombres) as? Map<*, *> ?: return g
        val r = LinkedHashMap<String, Any?>()
        completo.forEach { (k, v) -> r[k as String] = v }
        LADOS.forEach { lado ->
            val l = completo[lado] as? Map<*, *> ?: return@forEach
            val lista = l["jugadores"] as? List<*> ?: return@forEach
            val (comp, resto) = lista.partition { sePuedeCompactar(it, nombres) }
            val nl = LinkedHashMap<String, Any?>()
            l.forEach { (k, v) -> if (k != "jugadores") nl[k as String] = v }
            if (comp.isNotEmpty()) nl["j"] = comp.map { codificarJugador(it as Map<*, *>) }
            if (resto.isNotEmpty() || comp.isEmpty()) nl["jugadores"] = resto
            r[lado] = nl
        }
        val m = completo["mvp"] as? Map<*, *>
        val id = m?.get("jugadorId") as? String
        if (m != null && id != null && m.keys.all { it in CAMPOS_MVP } && ID_VALIDO.matches(id) && nombres[id] == m["nombre"]) {
            // Se puede deducir solo si el jugador está en un solo lado y ese lado es su equipo
            val lados = LADOS.filter { ld -> jugadoresDe(completo[ld]).any { (it as? Map<*, *>)?.get("jugadorId") == id } }
            if (lados.size == 1 && (completo[lados[0]] as? Map<*, *>)?.get("nombre") == m["equipo"]) r["mvp"] = id
        }
        return r
    }

    fun expandir(games: Any?, equipos: Any?): List<Any?> {
        val nombres = nombresPlantilla(equipos)
        return (games as? List<*>).orEmpty().map { expandirPartido(it, nombres) }
    }

    fun compactar(games: Any?, equipos: Any?): List<Any?> {
        val nombres = nombresPlantilla(equipos)
        return (games as? List<*>).orEmpty().map { compactarPartido(it, nombres) }
    }

    fun compactarPartido(g: Any?, equipos: List<*>): Any? = compactarPartido(g, nombresPlantilla(equipos))

    /**
     * Reescribe los partidos guardados cuando cambian las plantillas: expande con [antes], aplica [cambiar]
     * (renombres, unificar…) sobre el formato completo y compacta con [despues].
     */
    fun recompactar(games: Any?, antes: Any?, despues: Any?, cambiar: (List<Any?>) -> Any? = { it }): List<Any?> =
        compactar(cambiar(expandir(games, antes)), despues)
}
