package com.blacklabs.cantera.admin.domain

import com.blacklabs.cantera.admin.data.Jugador
import com.blacklabs.cantera.admin.data.normalizarNombre

/**
 * Jugadores · Por edad: resumen por año de nacimiento y por rango de edad. Sale de la lista que ya
 * se descargó (resumen/jugadores): no cuesta lecturas extra.
 * Espejo de public/js/admin/jugadores/edades-calc.js (mismos casos en EdadesJugadoresTest.kt y scripts/jugadores.test.mjs).
 */
object EdadesJugadores {
    /** Rango de edad (la edad es la que cumple este año: año actual − año de nacimiento). */
    data class Rango(val id: String, val nombre: String, val desde: Int, val hasta: Int)

    val RANGOS = listOf(
        Rango("infantil", "Hasta 12", 0, 12),
        Rango("juvenil", "13 a 17", 13, 17),
        Rango("libre", "18 a 29", 18, 29),
        Rango("adulto", "30 a 39", 30, 39),
        Rango("veterano", "40 o más", 40, 200),
    )

    data class Goleador(val id: String, val nombre: String, val goles: Int)

    /** Totales de un año o de un rango. */
    data class Grupo(
        val jugadores: Int = 0,
        val conPartidos: Int = 0,
        val partidos: Int = 0,
        val goles: Int = 0,
        val faltas: Int = 0,
        val mvp: Int = 0,
        val campeonatos: Int = 0,
        val goleador: Goleador? = null,
    ) {
        val golesPorPartido get() = golesPorPartido(goles, partidos)

        fun mas(j: Jugador): Grupo {
            val g = goleador
            val nuevo = j.goles > 0 && (g == null || j.goles > g.goles ||
                (j.goles == g.goles && normalizarNombre(j.nombre) < normalizarNombre(g.nombre)))
            return copy(
                jugadores = jugadores + 1,
                conPartidos = conPartidos + if (j.partidos > 0) 1 else 0,
                partidos = partidos + j.partidos,
                goles = goles + j.goles,
                faltas = faltas + j.faltas,
                mvp = mvp + j.mvp,
                campeonatos = campeonatos + j.campeonatos,
                goleador = if (nuevo) Goleador(j.id, j.nombre, j.goles) else g,
            )
        }
    }

    data class PorAnio(val anio: Int, val edad: Int, val grupo: Grupo)
    data class PorRango(val rango: Rango, val grupo: Grupo)

    data class Resumen(
        /** Del más joven al más grande. */
        val anios: List<PorAnio>,
        val rangos: List<PorRango>,
        val sinAnio: Int,
        val conAnio: Int,
        val edadPromedio: Double?,
    )

    /** Goles por partido con 2 decimales (0 sin partidos). */
    fun golesPorPartido(goles: Int, partidos: Int): Double =
        if (partidos > 0) Math.round(goles * 100.0 / partidos) / 100.0 else 0.0

    /** Los años fuera de 1930…[anioActual] cuentan como «sin año». */
    fun resumen(jugadores: List<Jugador>, anioActual: Int): Resumen {
        val porAnio = linkedMapOf<Int, Grupo>()
        val rangos = RANGOS.associateWith { Grupo() }.toMutableMap()
        var sinAnio = 0
        var sumaEdades = 0
        var conAnio = 0
        for (j in jugadores) {
            val anio = j.anioNacimiento
            if (anio == null || anio < 1930 || anio > anioActual) { sinAnio++; continue }
            val edad = anioActual - anio
            porAnio[anio] = (porAnio[anio] ?: Grupo()).mas(j)
            RANGOS.firstOrNull { edad in it.desde..it.hasta }?.let { rangos[it] = rangos.getValue(it).mas(j) }
            sumaEdades += edad
            conAnio++
        }
        return Resumen(
            anios = porAnio.entries.sortedByDescending { it.key }.map { PorAnio(it.key, anioActual - it.key, it.value) },
            rangos = RANGOS.map { PorRango(it, rangos.getValue(it)) },
            sinAnio = sinAnio,
            conAnio = conAnio,
            edadPromedio = if (conAnio > 0) Math.round(sumaEdades * 10.0 / conAnio) / 10.0 else null,
        )
    }
}
