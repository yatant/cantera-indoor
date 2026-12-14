package com.blacklabs.cantera.admin.domain

import com.blacklabs.cantera.admin.data.Jugador
import com.blacklabs.cantera.admin.data.resumenWeb
import java.text.Normalizer

/**
 * Jugadores en la web pública sin bajar la lista completa. Espejo de public/js/public-index/jugadores-web.js
 * (mismas reglas y mismos casos de prueba).
 *
 * - Búsqueda: cada jugador guarda `prefijos` (inicios de su nombre desde cada palabra, sin acentos y en
 *   minúsculas); la web busca al dar Enter con array-contains y trae a lo más 5.
 * - Líderes: resumen/lideres guarda los [TOP_LIDERES] de cada categoría. Al sumar estadísticas se fusionan
 *   los jugadores del partido con los guardados (las cifras solo suben); la revisión semanal lo rehace.
 */
object JugadoresWeb {
    const val MIN_LETRAS = 3
    const val MAX_PREFIJO = 30
    const val TOP_LIDERES = 10
    const val MIN_PARTIDOS_PROMEDIO = 5
    const val VERSION_BUSQUEDA = 1

    val CATEGORIAS = listOf("goles", "partidos", "campeonatos", "campeonGoleador", "mvp", "promedio")

    private val acentos = Regex("[\\u0300-\\u036f]")
    private val noAlfanum = Regex("[^a-z0-9]+")

    /** "José  Ramírez-Ñ" → "jose ramirez n". */
    fun normalizar(texto: String?): String =
        Normalizer.normalize(texto.orEmpty(), Normalizer.Form.NFD)
            .replace(acentos, "")
            .lowercase()
            .replace(noAlfanum, " ")
            .trim()

    /** Inicios del nombre desde cada palabra, de 3 a 30 letras, sin repetir (en el mismo orden que la web). */
    fun prefijos(nombre: String?): List<String> {
        val n = normalizar(nombre)
        if (n.isEmpty()) return emptyList()
        val salida = LinkedHashSet<String>()
        var inicio = 0
        while (inicio < n.length) {
            val resto = n.substring(inicio, minOf(n.length, inicio + MAX_PREFIJO)).trimEnd()
            for (largo in MIN_LETRAS..resto.length) {
                val p = resto.substring(0, largo)
                if (!p.endsWith(' ')) salida.add(p)
            }
            val espacio = n.indexOf(' ', inicio)
            if (espacio < 0) break
            inicio = espacio + 1
        }
        return salida.toList()
    }

    fun golesPorPartido(j: Jugador): Double = if (j.partidos > 0) j.goles.toDouble() / j.partidos else 0.0

    private fun valor(j: Jugador, categoria: String): Int = when (categoria) {
        "goles" -> j.goles
        "partidos" -> j.partidos
        "campeonatos" -> j.campeonatos
        "campeonGoleador" -> j.campeonGoleador
        "mvp" -> j.mvp
        else -> 0
    }

    private val porNombre = compareBy<Jugador>({ it.nombre }, { it.id })

    /** Los primeros [n] de una categoría (solo los que tienen algo). */
    fun top(jugadores: List<Jugador>, categoria: String, n: Int = TOP_LIDERES): List<Jugador> =
        if (categoria == "promedio") {
            jugadores.filter { it.partidos >= MIN_PARTIDOS_PROMEDIO && it.goles > 0 }
                .sortedWith(compareByDescending<Jugador> { golesPorPartido(it) }.thenByDescending { it.goles }.then(porNombre))
                .take(n)
        } else {
            jugadores.filter { valor(it, categoria) > 0 }
                .sortedWith(compareByDescending<Jugador> { valor(it, categoria) }.then(porNombre))
                .take(n)
        }

    data class Lideres(val listas: Map<String, List<String>>, val jugadores: Map<String, Jugador>) {
        /** Para guardar en resumen/lideres (sin `copa`, que solo calcula el panel). */
        fun aMapa(): Map<String, Any?> = mapOf(
            "listas" to listas,
            "jugadores" to jugadores.mapValues { it.value.resumenWeb() },
        )
    }

    fun lideresDesde(jugadores: List<Jugador>): Lideres {
        val listas = linkedMapOf<String, List<String>>()
        val usados = linkedMapOf<String, Jugador>()
        CATEGORIAS.forEach { c ->
            val t = top(jugadores, c)
            listas[c] = t.map { it.id }
            t.forEach { usados[it.id] = it }
        }
        return Lideres(listas, usados)
    }

    /** Fusiona [frescos] con los líderes [guardado] y quita [quitar]; vale porque las cifras solo suben. */
    fun fusionar(guardado: Lideres?, frescos: List<Jugador>, quitar: Collection<String> = emptyList()): Lideres {
        val fuera = quitar.toSet() + frescos.map { it.id }
        val base = guardado?.jugadores?.values.orEmpty().filter { it.id !in fuera }
        return lideresDesde(base + frescos.filter { it.id !in quitar })
    }

    /** Lee resumen/lideres tal cual viene de Firestore. */
    fun lideresDe(datos: Map<String, Any?>?): Lideres? {
        if (datos == null) return null
        val listas = (datos["listas"] as? Map<*, *>).orEmpty().entries.associate { (k, v) ->
            k.toString() to (v as? List<*>).orEmpty().map { it.toString() }
        }
        val jugadores = (datos["jugadores"] as? Map<*, *>).orEmpty().entries.associate { (k, v) ->
            val m = v as? Map<*, *> ?: emptyMap<String, Any?>()
            fun n(c: String) = (m[c] as? Number)?.toInt() ?: 0
            val id = k.toString()
            id to Jugador(
                id = id, nombre = m["nombre"] as? String ?: "", anioNacimiento = (m["anioNacimiento"] as? Number)?.toInt(),
                partidos = n("partidos"), goles = n("goles"), faltas = n("faltas"), torneos = n("torneos"),
                campeonatos = n("campeonatos"), campeonGoleador = n("campeonGoleador"), mvp = n("mvp"),
            )
        }
        return Lideres(listas, jugadores)
    }

    /** true si muestran lo mismo (para no reescribir de gusto). */
    fun mismos(a: Lideres?, b: Lideres?): Boolean {
        if (a == null || b == null) return false
        if (CATEGORIAS.any { a.listas[it].orEmpty() != b.listas[it].orEmpty() }) return false
        if (a.jugadores.keys != b.jugadores.keys) return false
        return a.jugadores.all { (id, x) -> b.jugadores[id]?.resumenWeb() == x.resumenWeb() }
    }
}
