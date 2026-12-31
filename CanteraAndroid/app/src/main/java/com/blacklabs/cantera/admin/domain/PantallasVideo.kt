package com.blacklabs.cantera.admin.domain

import com.blacklabs.cantera.admin.data.TipoTorneo
import com.blacklabs.cantera.admin.data.Torneo
import com.blacklabs.cantera.admin.data.normalizarNombre

/**
 * Pantallas completas con datos del partido que se ponen encima del video desde «Controles»: las alineaciones
 * (plantillas del torneo), el resumen (goles y tarjetas que publica el árbitro en `en_vivo`), la tabla del
 * torneo y sus goleadores. Los torneos salen de la escucha que ya comparte toda la app: no cuestan lecturas extra.
 */
object PantallasVideo {

    /** [titulo] va en el video; [boton], más corto, en el botón del panel de controles. */
    enum class Tablero(val titulo: String, val detalle: String, val boton: String) {
        Alineaciones("Alineaciones", "Los jugadores de cada equipo", "Alineaciones"),
        Resumen("Resumen del partido", "Goles y tarjetas hasta ahora", "Resumen"),
        Tabla("Tabla del torneo", "Cómo van los equipos", "Tabla del torneo"),
        Goleadores("Goleadores", "Los que más goles llevan en el torneo", "Goleadores"),
    }

    /** Jugadores por equipo que caben en las alineaciones; el resto se resume en «y N más». */
    const val MAX_JUGADORES = 12

    /** Jugadores por equipo en el resumen. */
    const val MAX_RESUMEN = 6

    /** Filas de la tabla del torneo. */
    const val MAX_FILAS = 8

    /** Goleadores en pantalla: menos que la tabla para que abajo quepan el mensaje y la cinta de resultados. */
    const val MAX_GOLEADORES = 6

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

    /** [grupo]: «A», «B»… cuando se ven los de dos grupos de un Mundial; vacío si es una sola tabla. */
    data class FilaTabla(
        val lugar: Int, val nombre: String, val pj: Int, val dg: Int, val pts: Int, val delPartido: Boolean, val grupo: String = "",
    )

    /** Los de eliminación directa no llevan tabla. */
    fun conTabla(torneo: Torneo?) = torneo?.tipo != TipoTorneo.Directa

    /**
     * Tabla del torneo con hasta [MAX_FILAS] filas: los primeros lugares y, aunque vayan más abajo, siempre los dos
     * equipos del partido (marcados con [FilaTabla.delPartido]). En un Mundial, la de su grupo (o las de los dos grupos, si
     * son de distinto) y solo con los partidos de grupos.
     */
    fun tabla(torneo: Torneo?, local: String, visitor: String): List<FilaTabla> {
        if (torneo == null || !conTabla(torneo)) return emptyList()
        val delPartido = setOf(clave(local), clave(visitor))
        if (torneo.tipo == TipoTorneo.Mundial) {
            val suyos = TorneoCorto.tablasGrupos(torneo).filter { g -> g.tabla.any { clave(it.nombre) in delPartido } }
            return suyos.flatMap { g ->
                g.tabla.mapIndexed { i, f ->
                    FilaTabla(i + 1, f.nombre, f.pj, f.dg, f.pts, clave(f.nombre) in delPartido, if (suyos.size > 1) g.grupo else "")
                }
            }
        }
        val todas = TablaPosiciones.calcular(torneo).mapIndexed { i, f ->
            FilaTabla(i + 1, f.nombre, f.pj, f.dg, f.pts, clave(f.nombre) in delPartido)
        }
        val marcadas = todas.filter { it.delPartido }
        val resto = todas.filterNot { it.delPartido }.take((MAX_FILAS - marcadas.size).coerceAtLeast(0))
        return (resto + marcadas).sortedBy { it.lugar }
    }

    data class Goleador(val lugar: Int, val nombre: String, val equipo: String, val goles: Int, val delPartido: Boolean)

    /**
     * Los que más goles llevan en los partidos ya jugados del torneo (hasta [MAX_GOLEADORES]). Un jugador se junta por
     * su id o, en datos viejos, por su nombre en el mismo equipo. Empatados en goles comparten lugar. Los de los
     * dos equipos del partido van marcados con [Goleador.delPartido].
     */
    fun goleadores(torneo: Torneo?, local: String, visitor: String): List<Goleador> {
        if (torneo == null) return emptyList()
        data class Suma(val nombre: String, val equipo: String, val goles: Int)
        val sumas = LinkedHashMap<String, Suma>()
        torneo.games.forEach { g ->
            listOf(g.local, g.visitor).forEach { lado ->
                lado.jugadores.filter { it.goles > 0 && it.nombre.isNotBlank() }.forEach { j ->
                    val k = j.jugadorId ?: "${normalizarNombre(j.nombre)}|${clave(lado.nombre)}"
                    val antes = sumas[k]
                    sumas[k] = Suma(antes?.nombre ?: j.nombre.trim(), lado.nombre, (antes?.goles ?: 0) + j.goles)
                }
            }
        }
        val orden = sumas.values.sortedWith(compareByDescending<Suma> { it.goles }.thenBy { normalizarNombre(it.nombre) })
        val delPartido = setOf(clave(local), clave(visitor))
        return orden.take(MAX_GOLEADORES).map { s ->
            Goleador(1 + orden.count { it.goles > s.goles }, s.nombre, s.equipo, s.goles, clave(s.equipo) in delPartido)
        }
    }

    /** «+3» o «-2» o «0». */
    fun diferencia(dg: Int) = if (dg > 0) "+$dg" else "$dg"
}
