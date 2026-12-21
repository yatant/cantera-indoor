package com.blacklabs.cantera.admin.domain

import com.blacklabs.cantera.admin.data.GamePlayer
import com.blacklabs.cantera.admin.data.Torneo
import com.blacklabs.cantera.admin.data.normalizarNombre

/**
 * Juego limpio de un torneo: disciplina por equipo y los jugadores con más castigo, con lo que ya guarda
 * cada partido (faltas y rojas). Sin lecturas. Igual que `admin/torneos/juego-limpio.js` del panel
 * (pruebas: JuegoLimpioTest.kt ↔ scripts/juego-limpio-torneo.test.mjs).
 *
 * Regla por jugador y partido (la del marcador): 6 o más faltas o roja guardada = roja (3 puntos);
 * 3 a 5 faltas = amarilla (1 punto).
 */
object JuegoLimpio {

    data class Equipo(val nombre: String, val pj: Int, val faltas: Int, val amarillas: Int, val rojas: Int, val puntos: Int)
    data class Jugador(val nombre: String, val equipo: String, val faltas: Int, val amarillas: Int, val rojas: Int, val puntos: Int)

    private class Acum(val nombre: String, val equipo: String = "") { var pj = 0; var faltas = 0; var amarillas = 0; var rojas = 0; var puntos = 0 }

    private fun castiga(a: Acum, j: GamePlayer) {
        val roja = j.rojas > 0 || j.faltas >= 6
        a.faltas += j.faltas
        if (roja) { a.rojas++; a.puntos += 3 } else if (j.faltas >= 3) { a.amarillas++; a.puntos += 1 }
    }

    /** Equipos que ya jugaron, de mejor a peor: menos puntos por partido, luego menos faltas por partido, luego nombre. */
    fun equipos(torneo: Torneo): List<Equipo> {
        val por = LinkedHashMap<String, Acum>()
        torneo.equipos.forEach { por[normalizarNombre(it.nombre)] = Acum(it.nombre) }
        torneo.games.forEach { g ->
            listOf(g.local, g.visitor).forEach { lado ->
                val e = por[normalizarNombre(lado.nombre)] ?: return@forEach
                e.pj++
                lado.jugadores.forEach { castiga(e, it) }
            }
        }
        val cmp = Comparator<Acum> { a, b ->
            (a.puntos.toLong() * b.pj - b.puntos.toLong() * a.pj).sign()
                .takeIf { it != 0 } ?: (a.faltas.toLong() * b.pj - b.faltas.toLong() * a.pj).sign()
                .takeIf { it != 0 } ?: normalizarNombre(a.nombre).compareTo(normalizarNombre(b.nombre))
        }
        return por.values.filter { it.pj > 0 }.sortedWith(cmp).map { Equipo(it.nombre, it.pj, it.faltas, it.amarillas, it.rojas, it.puntos) }
    }

    /** Los [n] jugadores con más puntos de castigo (luego más faltas, luego nombre); solo los que tienen alguno. */
    fun jugadores(torneo: Torneo, n: Int = 5): List<Jugador> {
        val por = LinkedHashMap<String, Acum>()
        torneo.games.forEach { g ->
            listOf(g.local, g.visitor).forEach { lado ->
                lado.jugadores.forEach { j ->
                    if (j.faltas == 0 && j.rojas == 0) return@forEach
                    val k = j.jugadorId ?: "${normalizarNombre(lado.nombre)}|${normalizarNombre(j.nombre)}"
                    castiga(por.getOrPut(k) { Acum(j.nombre, lado.nombre) }, j)
                }
            }
        }
        return por.values.filter { it.puntos > 0 }
            .sortedWith(compareByDescending<Acum> { it.puntos }.thenByDescending { it.faltas }.thenBy { normalizarNombre(it.nombre) })
            .take(n)
            .map { Jugador(it.nombre, it.equipo, it.faltas, it.amarillas, it.rojas, it.puntos) }
    }

    private fun Long.sign(): Int = if (this < 0) -1 else if (this > 0) 1 else 0
}
