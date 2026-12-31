package com.blacklabs.cantera.admin.domain

import com.blacklabs.cantera.admin.data.normalizarNombre

/**
 * Renombrado de equipos en cascada.
 *
 * Los partidos, la liguilla y la jornada se relacionan con los equipos por nombre (así lo leen la web
 * y la TV). Para que renombrar un equipo no le haga perder su historial, al guardar el torneo se
 * reemplaza el nombre viejo por el nuevo en todas esas referencias.
 *
 * Trabaja sobre los mapas crudos de Firestore para conservar cualquier otro campo tal cual.
 * Los nombres se comparan sin importar mayúsculas, acentos ni espacios extra. Todos los cambios se
 * aplican a la vez, así que intercambiar dos nombres (A→B y B→A) funciona.
 */
class RenombrarEquipos(renombres: Map<String, String>) {

    /** Nombre normalizado viejo → nombre nuevo. */
    private val porNombre: Map<String, String> =
        renombres.filter { (viejo, nuevo) -> viejo != nuevo }.mapKeys { normalizarNombre(it.key) }

    val vacio get() = porNombre.isEmpty()

    /** Nombre nuevo si [nombre] se renombró; si no, el mismo. */
    fun nombre(nombre: String): String = porNombre[normalizarNombre(nombre)] ?: nombre

    private fun valor(v: Any?): Any? = (v as? String)?.let(::nombre) ?: v
    private fun lista(v: Any?): Any? = (v as? List<*>)?.map(::valor) ?: v

    /** Equipo como `{ nombre, ... }` o como texto (formatos viejos). */
    private fun equipo(v: Any?): Any? = when (v) {
        is String -> nombre(v)
        is Map<*, *> -> v.conCampo("nombre", ::valor)
        else -> v
    }

    // ---------- torneos/{id} ----------

    /** `games`: nombres de local, visitante y ganador por shootouts. */
    fun games(games: Any?): Any? = (games as? List<*>)?.map { g ->
        (g as? Map<*, *>)
            ?.conCampo("local", ::equipo)
            ?.conCampo("visitor", ::equipo)
            ?.conCampo("ganadorShootouts", ::valor)
            ?: g
    } ?: games

    /** `configLiguilla`: equipos en juego y clasificados, cruces de cada ronda, equipos en espera y campeón. */
    fun configLiguilla(config: Any?): Any? {
        val m = config as? Map<*, *> ?: return config
        return m.conCampo("equiposEnJuego", ::lista)
            .conCampo("equiposClasificados", ::lista)
            .conCampo("campeon", ::valor)
            .conCampo("tercerLugar", ::cruce)
            .conCampo("rondas") { rondas ->
                (rondas as? Map<*, *>)?.mapValues { (_, ronda) -> ronda(ronda) } ?: rondas
            }
    }

    /** Una ronda es una lista de cruces o `{ partidos: [cruces], equiposEsperando: [...] }`. */
    private fun ronda(r: Any?): Any? = when (r) {
        is List<*> -> r.map(::cruce)
        is Map<*, *> -> r.conCampo("partidos") { p -> (p as? List<*>)?.map(::cruce) ?: p }
            .conCampo("equiposEsperando", ::lista)
        else -> r
    }

    private fun cruce(c: Any?): Any? = (c as? Map<*, *>)
        ?.conCampo("local", ::valor)
        ?.conCampo("visitante", ::valor)
        ?.conCampo("ganador", ::valor)
        ?: c

    // ---------- jornadas_semanales/{semana} ----------

    /** `partidos` de la jornada: solo los del torneo [torneoId]. */
    fun partidosJornada(partidos: Any?, torneoId: String): Any? =
        (partidos as? Map<*, *>)?.mapValues { (_, p) ->
            val m = p as? Map<*, *> ?: return@mapValues p
            if (m["torneoId"] != torneoId) m
            else m.conCampo("local", ::equipo).conCampo("visitor", ::equipo)
        } ?: partidos

    companion object {
        /**
         * Anota en [renombres] (nombre guardado → nombre nuevo) que el equipo llamado [actual] en el
         * borrador pasa a llamarse [nuevo]. [guardados] son los nombres de los equipos tal como están en Firestore.
         * - Renombrar dos veces (A→B→C) deja A→C; volver al nombre original (A→B→A) lo olvida.
         * - Los equipos nuevos (que no estaban guardados) no se anotan: no tienen historial.
         * - Si un equipo nuevo toma el nombre de uno guardado que ya se renombró, tampoco se anota.
         */
        fun registrar(renombres: Map<String, String>, guardados: Set<String>, actual: String, nuevo: String): Map<String, String> {
            val guardado = renombres.entries.firstOrNull { it.value == actual }?.key
                ?: actual.takeIf { it in guardados && it !in renombres }
                ?: return renombres
            val sinEste = renombres - guardado
            return if (guardado == nuevo) sinEste else sinEste + (guardado to nuevo)
        }

        /** Copia del mapa con [campo] transformado (si existe). */
        private fun Map<*, *>.conCampo(campo: String, f: (Any?) -> Any?): Map<*, *> =
            if (campo in this) toMutableMap().also { it[campo] = f(this[campo]) } else this
    }
}
