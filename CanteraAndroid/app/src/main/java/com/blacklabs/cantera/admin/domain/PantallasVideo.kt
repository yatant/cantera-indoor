package com.blacklabs.cantera.admin.domain

import com.blacklabs.cantera.admin.data.Torneo

/**
 * Pantallas completas con datos del partido que se ponen encima del video desde «Controles»: las alineaciones
 * (plantillas del torneo), el resumen (goles y tarjetas que publica el árbitro en `en_vivo`) y la tabla del
 * torneo. Los torneos salen de la escucha que ya comparte toda la app: no cuestan lecturas extra.
 */
object PantallasVideo {

    /** [titulo] va en el video; [boton], más corto, en el botón del panel de controles. */
    enum class Tablero(val titulo: String, val detalle: String, val boton: String) {
        Alineaciones("Alineaciones", "Los jugadores de cada equipo", "Alineaciones"),
        Resumen("Resumen del partido", "Goles y tarjetas hasta ahora", "Resumen"),
        Tabla("Tabla del torneo", "Cómo van los equipos", "Tabla del torneo"),
    }

    /** Jugadores por equipo que caben en las alineaciones; el resto se resume en «y N más». */
    const val MAX_JUGADORES = 12

    /** Jugadores por equipo en el resumen. */
    const val MAX_RESUMEN = 6

    /** Filas de la tabla del torneo. */
    const val MAX_FILAS = 8

    private fun clave(nombre: String?) = nombre.orEmpty().trim().uppercase()

    /** El torneo del partido: por id y, si no está (datos viejos), por nombre. */
    fun torneoDe(torneos: List<Torneo>, id: String?, nombre: String): Torneo? =
        torneos.firstOrNull { id != null && it.id == id } ?: torneos.firstOrNull { clave(it.nombre) == clave(nombre) }

    data class Lista(val nombres: List<String>, val mas: Int = 0)

    /** Jugadores de [equipo] en su plantilla del torneo, en el orden de la plantilla (hasta [MAX_JUGADORES]). */
    fun alineacion(torneo: Torneo?, equipo: String): Lista {
        val todos = torneo?.equipos?.firstOrNull { clave(it.nombre) == clave(equipo) }
            ?.jugadores?.map { it.nombre.trim() }?.filter { it.isNotEmpty() }.orEmpty()
        return Lista(todos.take(MAX_JUGADORES), (todos.size - MAX_JUGADORES).coerceAtLeast(0))
    }

    data class LineaResumen(val nombre: String, val goles: Int, val amarillas: Int, val rojas: Int) {
        /** «2 goles · 1 amarilla». */
        val detalle: String
            get() = listOfNotNull(
                goles.takeIf { it > 0 }?.let { if (it == 1) "1 gol" else "$it goles" },
                amarillas.takeIf { it > 0 }?.let { if (it == 1) "1 amarilla" else "$it amarillas" },
                rojas.takeIf { it > 0 }?.let { if (it == 1) "1 roja" else "$it rojas" },
            ).joinToString(" · ")
    }

    /** Quién anotó o vio tarjeta en [equipo]: primero los que más anotaron, luego las rojas y las amarillas. */
    fun resumen(equipo: AvisosVideo.EquipoVivo?): List<LineaResumen> =
        equipo?.jugadores.orEmpty()
            .filter { it.goles > 0 || it.amarillas > 0 || it.rojas > 0 }
            .map { LineaResumen(it.nombre.trim(), it.goles, it.amarillas, it.rojas) }
            .sortedWith(
                compareByDescending<LineaResumen> { it.goles }
                    .thenByDescending { it.rojas }
                    .thenByDescending { it.amarillas }
                    .thenBy { it.nombre },
            )
            .take(MAX_RESUMEN)

    data class FilaTabla(val lugar: Int, val nombre: String, val pj: Int, val dg: Int, val pts: Int, val delPartido: Boolean)

    /**
     * Tabla del torneo con hasta [MAX_FILAS] filas: los primeros lugares y, aunque vayan más abajo, siempre los dos
     * equipos del partido (marcados con [FilaTabla.delPartido]).
     */
    fun tabla(torneo: Torneo?, local: String, visitor: String): List<FilaTabla> {
        if (torneo == null) return emptyList()
        val delPartido = setOf(clave(local), clave(visitor))
        val todas = TablaPosiciones.calcular(torneo).mapIndexed { i, f ->
            FilaTabla(i + 1, f.nombre, f.pj, f.dg, f.pts, clave(f.nombre) in delPartido)
        }
        val marcadas = todas.filter { it.delPartido }
        val resto = todas.filterNot { it.delPartido }.take((MAX_FILAS - marcadas.size).coerceAtLeast(0))
        return (resto + marcadas).sortedBy { it.lugar }
    }

    /** «+3» o «-2» o «0». */
    fun diferencia(dg: Int) = if (dg > 0) "+$dg" else "$dg"
}
