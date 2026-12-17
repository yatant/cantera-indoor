package com.blacklabs.cantera.admin.domain

import com.blacklabs.cantera.admin.data.Torneo

/**
 * Tamaño aproximado del documento de un torneo en Firestore.
 *
 * Cada torneo guarda todos sus partidos (`games`) en un solo documento para gastar una sola lectura,
 * pero Firestore no acepta documentos de más de 1 MiB: al pasarse, ya no se podría guardar el
 * resultado de un partido. Un partido compacto (PartidosCompactos) ocupa ~0.4–0.6 KB, así que caben unos 2,000; aquí se avisa con
 * tiempo, desde [AVISO_BYTES].
 *
 * Se calcula como lo documenta Firestore: texto = bytes UTF-8 + 1, número = 8, booleano y nulo = 1,
 * mapas = nombre de cada campo + su valor, más 32 bytes por documento y su ruta.
 */
object TamanoTorneo {

    const val LIMITE_BYTES = 1_048_576
    const val AVISO_BYTES = 700 * 1024

    fun estimar(datos: Map<String, Any?>, id: String = ""): Int =
        32 + texto("torneos") + texto(id) + 16 + campos(datos)

    fun estimar(t: Torneo): Int = estimar(
        buildMap {
            put("nombre", t.nombre)
            put("status", t.status.value)
            put("cancha", t.canchaId)
            val equipos = t.equipos.map { it.toMap() }
            put("equipos", equipos)
            put("horariosPermitidos", t.horariosPermitidos)
            // Como se guardan: compactos (ver PartidosCompactos)
            put("games", PartidosCompactos.compactar(t.games.map { it.toMap() }, equipos))
            t.configLiguilla?.let { put("configLiguilla", it.toMap()) }
        },
        t.id,
    )

    /** Texto del aviso, o null si el torneo todavía tiene espacio de sobra. */
    fun aviso(nombreTorneo: String, bytes: Int): String? {
        if (bytes < AVISO_BYTES) return null
        val porcentaje = bytes * 100 / LIMITE_BYTES
        return "El torneo \"$nombreTorneo\" ya usa el $porcentaje% de su espacio (${bytes / 1024} de ${LIMITE_BYTES / 1024} KB). " +
            "Conviene cerrarlo y empezar uno nuevo antes de que no se puedan guardar más partidos."
    }

    private fun texto(s: String) = s.toByteArray(Charsets.UTF_8).size + 1

    private fun campos(m: Map<*, *>): Int = m.entries.sumOf { (k, v) -> texto(k.toString()) + valor(v) }

    private fun valor(v: Any?): Int = when (v) {
        null, is Boolean -> 1
        is String -> texto(v)
        is Number -> 8
        is Map<*, *> -> campos(v)
        is List<*> -> v.sumOf(::valor)
        else -> 8 // Timestamp, GeoPoint, FieldValue…
    }
}
