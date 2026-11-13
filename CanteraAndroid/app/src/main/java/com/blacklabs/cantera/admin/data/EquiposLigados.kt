package com.blacklabs.cantera.admin.data

/**
 * Un equipo de una cancha dentro de un grupo de equipos ligados. Se identifica por cancha y nombre
 * (no por torneo) para que la liga siga sirviendo cuando empieza otra temporada con los mismos equipos.
 */
data class MiembroLigado(val canchaId: String, val equipo: String) {
    fun toMap(): Map<String, Any?> = mapOf("cancha" to canchaId, "equipo" to equipo)
}

/**
 * Equipos de distintas canchas que comparten jugadores (colección `equipos_ligados`): no pueden
 * jugar a la misma hora. Los liga el administrador a mano; los nombres no tienen que coincidir.
 * Igual que public/js/admin/jornada/ligados.js.
 */
data class GrupoLigado(val id: String, val nombre: String, val miembros: List<MiembroLigado>) {
    fun toMap(): Map<String, Any?> = mapOf("nombre" to nombre, "miembros" to miembros.map { it.toMap() })
}

fun grupoLigadoFrom(id: String, data: Map<String, Any?>): GrupoLigado = GrupoLigado(
    id = id,
    nombre = data["nombre"] as? String ?: "",
    miembros = (data["miembros"] as? List<*>).orEmpty().mapNotNull { m ->
        val mapa = m as? Map<*, *> ?: return@mapNotNull null
        val equipo = mapa["equipo"] as? String ?: return@mapNotNull null
        MiembroLigado(Canchas.de(mapa["cancha"] as? String).id, equipo)
    },
)
