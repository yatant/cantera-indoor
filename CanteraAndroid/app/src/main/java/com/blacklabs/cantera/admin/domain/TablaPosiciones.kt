package com.blacklabs.cantera.admin.domain

import com.blacklabs.cantera.admin.data.Game
import com.blacklabs.cantera.admin.data.Torneo
import java.text.Collator
import java.util.Locale

/**
 * Tabla de posiciones. Espejo de procesarEstadisticas() en public/js/public-index/stats-engine.js:
 * si cambias una regla aquí, cámbiala también allá (y al revés), para que la app siembre la
 * liguilla con la misma tabla que ve el público.
 *
 * Puntos: 3 victoria, 2 victoria en desempate (shootouts/penales), 2 a cada uno si siguen empatados
 * después del desempate (`empateDesempate`), 1 derrota en desempate, 0 derrota.
 * Orden: puntos, diferencia de goles, goles a favor y nombre.
 */
object TablaPosiciones {

    data class Fila(
        val nombre: String,
        val pj: Int = 0,
        val pts: Int = 0,
        val gf: Int = 0,
        val gc: Int = 0,
    ) {
        val dg get() = gf - gc
    }

    /** Igual que norm() de la web: sin espacios en las orillas y en mayúsculas. */
    private fun clave(nombre: String?) = nombre.orEmpty().trim().uppercase()

    private val porNombre: Comparator<String> = Collator.getInstance(Locale.forLanguageTag("es")).let { c ->
        Comparator { a, b -> c.compare(a, b) }
    }

    fun calcular(torneo: Torneo, games: List<Game> = torneo.games): List<Fila> {
        val filas = LinkedHashMap<String, Fila>()
        torneo.equipos.forEach { filas[clave(it.nombre)] = Fila(it.nombre) }
        games.forEach { g ->
            val gl = g.local.goles
            val gv = g.visitor.goles
            val ganadorDesempate = clave(g.ganadorShootouts)
            fun registrar(nombre: String, pro: Int, contra: Int) {
                val k = clave(nombre)
                val f = filas[k] ?: return // equipos que ya no están en el torneo no cuentan
                val pts = when {
                    pro > contra -> 3
                    pro < contra -> 0
                    ganadorDesempate == k -> 2
                    g.empateDesempate -> 2
                    else -> 1
                }
                filas[k] = f.copy(pj = f.pj + 1, pts = f.pts + pts, gf = f.gf + pro, gc = f.gc + contra)
            }
            registrar(g.local.nombre, gl, gv)
            registrar(g.visitor.nombre, gv, gl)
        }
        return filas.values.sortedWith(
            compareByDescending<Fila> { it.pts }
                .thenByDescending { it.dg }
                .thenByDescending { it.gf }
                .thenBy(porNombre) { it.nombre }
        )
    }

    /** Nombres de los equipos del torneo del 1º al último lugar. */
    fun orden(torneo: Torneo): List<String> = calcular(torneo).map { it.nombre }
}
