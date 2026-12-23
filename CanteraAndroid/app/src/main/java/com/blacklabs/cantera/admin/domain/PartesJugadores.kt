package com.blacklabs.cantera.admin.domain

/**
 * Resumen de jugadores repartido en partes: `resumen/jugadores_0` … `resumen/jugadores_3`.
 *
 * Un documento de Firestore admite 1 MiB (unos 5,000 jugadores de ~190 bytes). Cada jugador vive en la
 * parte que dicta la primera letra de su id (los ids automáticos usan 0-9, A-Z y a-z al azar), así nadie
 * guarda ni busca en qué parte quedó, las partes crecen parejo y las reglas de Firestore calculan la
 * misma parte con expresiones regulares (firestore.rules · parteResumen).
 *
 * Espejo de public/js/public-index/partes-jugadores.js. Si cambias los tramos de letras, cambia los tres.
 */
object PartesJugadores {
    /** Cuántas partes hay. Cambiarlo obliga a repartir de nuevo (la revisión semanal lo hace sola). */
    const val PARTES = 4

    private const val ALFABETO = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz"

    /** Jugadores que caben con holgura en una parte (~190 bytes c/u → ~850 KB de 1 MiB). */
    const val JUGADORES_POR_PARTE = 4500

    /** Jugadores que caben en total. */
    const val CAPACIDAD = PARTES * JUGADORES_POR_PARTE

    /** Parte (0 a [PARTES] - 1): 0-9 y A-F → 0, G-U → 1, V-Z y a-k → 2, l-z → 3; otro carácter → 0. */
    fun parte(id: String?): Int {
        val i = ALFABETO.indexOf(id?.firstOrNull() ?: return 0)
        return if (i < 0) 0 else i * PARTES / ALFABETO.length
    }

    /** Id del documento de una parte dentro de `resumen`: "jugadores_2". */
    fun idParte(n: Int) = "jugadores_$n"

    /** Ids de los documentos de todas las partes. */
    fun idsPartes(): List<String> = (0 until PARTES).map(::idParte)

    /** Id del documento donde vive el jugador [id]. */
    fun idParteDe(id: String) = idParte(parte(id))

    /** Reparte { id: datos } en una lista con un mapa por parte (siempre [PARTES] mapas). */
    fun <V> repartir(mapa: Map<String, V>): List<Map<String, V>> {
        val partes = List(PARTES) { linkedMapOf<String, V>() }
        mapa.forEach { (id, datos) -> partes[parte(id)][id] = datos }
        return partes
    }

    /** Junta los mapas `jugadores` de las partes en uno solo. Lo que no es mapa cuenta vacío. */
    fun unir(mapas: List<Any?>): Map<String, Any?> = buildMap {
        mapas.forEach { m -> (m as? Map<*, *>)?.forEach { (k, v) -> if (k is String) put(k, v) } }
    }

    data class Ocupacion(val total: Int, val porParte: List<Int>, val porcentaje: Int, val capacidad: Int = CAPACIDAD)

    /** Cuántos jugadores hay y qué tan llena está la parte más llena (%), para el contador de Jugadores. */
    fun ocupacion(ids: Collection<String>): Ocupacion {
        val porParte = IntArray(PARTES)
        ids.forEach { porParte[parte(it)]++ }
        val mas = porParte.maxOrNull() ?: 0
        return Ocupacion(porParte.sum(), porParte.toList(), Math.round(mas * 100.0 / JUGADORES_POR_PARTE).toInt())
    }

    /** Desde qué % de la parte más llena se avisa que hay que agregar partes. */
    const val AVISO_OCUPACION = 80

    /** "Espacio usado: 7 % · caben ~18,000" (o el aviso si ya está casi lleno). */
    fun textoOcupacion(o: Ocupacion): String =
        if (o.porcentaje >= AVISO_OCUPACION) "Espacio casi lleno (${o.porcentaje} %): hay que agregar partes al resumen"
        else "Espacio usado: ${o.porcentaje} % · caben ~${String.format(java.util.Locale.US, "%,d", o.capacidad)}"
}
