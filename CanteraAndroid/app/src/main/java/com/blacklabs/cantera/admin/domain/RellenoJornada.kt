package com.blacklabs.cantera.admin.domain

import com.blacklabs.cantera.admin.data.Horarios
import com.blacklabs.cantera.admin.data.PartidoSemana
import com.blacklabs.cantera.admin.data.Torneo
import com.blacklabs.cantera.admin.data.TorneoStatus
import com.blacklabs.cantera.admin.domain.JornadaGenerator.EquipoId
import com.blacklabs.cantera.admin.domain.JornadaGenerator.MAX_POR_SEMANA
import com.blacklabs.cantera.admin.domain.JornadaGenerator.clave

/**
 * Último paso del autogenerador ([JornadaGenerator]), con los horarios que siguen libres: primero para equipos que se
 * quedaron sin partido (dos sin partido entre sí, luego uno contra alguien con 1) y, con `llenar`, segundos partidos
 * hasta que no quepan más. Nadie pasa de 2 por semana y la liguilla no entra (ahí solo se juegan los cruces). Prefiere
 * el torneo que menos ha avanzado, el cruce menos repetido, a quienes menos han jugado y no repetir equipo el mismo día.
 * Igual que rellenar() de jornada/generador.js en el panel web.
 */
internal object RellenoJornada {

    /** Lo jugado y lo programado de un torneo. */
    private class Datos(val torneo: Torneo) {
        val equipos = torneo.equipos.map { it.nombre }.distinctBy(::clave)
        val horarios = torneo.horariosPermitidos.toSet()
        val pj = mutableMapOf<String, Int>()
        val enfrentamientos = mutableMapOf<Pair<String, String>, Int>()
        val dias = mutableMapOf<String, MutableSet<String>>()
        var total = 0

        fun contar(a: String, b: String?) {
            listOfNotNull(a, b).map(::clave).forEach { pj[it] = (pj[it] ?: 0) + 1 }
            if (b == null) return
            val k = par(a, b)
            enfrentamientos[k] = (enfrentamientos[k] ?: 0) + 1
            total++
        }

        fun veces(a: String, b: String) = enfrentamientos[par(a, b)] ?: 0
        fun juegaElDia(equipo: String, dia: String) = dia in dias[clave(equipo)].orEmpty()
        fun anotarDia(equipo: String, dia: String) { dias.getOrPut(clave(equipo)) { mutableSetOf() } += dia }

        private fun par(a: String, b: String): Pair<String, String> {
            val x = clave(a)
            val y = clave(b)
            return if (x < y) x to y else y to x
        }
    }

    private class Opcion(val datos: Datos, val a: String, val b: String, val slot: String, val llave: DoubleArray)

    private fun menor(a: DoubleArray, b: DoubleArray): Boolean {
        for (i in a.indices) if (a[i] != b[i]) return a[i] < b[i]
        return false
    }

    /** Regresa el tablero y cuántos partidos se pusieron solo para llenar (segundos partidos). [orden]: horarios de la cancha en orden. */
    fun rellenar(
        torneos: List<Torneo>,
        actuales: Map<String, PartidoSemana>,
        orden: List<String>,
        bloqueados: Set<String>,
        ocupadosEquipo: Map<String, Set<String>>,
        llenar: Boolean,
    ): Pair<Map<String, PartidoSemana>, Int> {
        val activos = torneos.filter { it.status != TorneoStatus.Inactivo }
        val resultado = actuales.toMutableMap()
        val semana = JornadaGenerator.contarTablero(activos, actuales.values)
        val libres = orden.filterTo(mutableSetOf()) { it !in actuales && it !in bloqueados }
        val datos = activos.filter { it.status != TorneoStatus.Liguilla }.map { t ->
            Datos(t).also { d ->
                t.games.forEach { d.contar(it.local.nombre, it.visitor.nombre) }
                actuales.filterValues { it.torneoId == t.id }.forEach { (slot, p) ->
                    if (!p.finalizado) d.contar(p.local, p.visitor)
                    listOfNotNull(p.local, p.visitor).forEach { d.anotarDia(it, Horarios.diaDe(slot)) }
                }
            }
        }
        val demanda = orden.associateWith { k -> datos.count { k in it.horarios } }
        fun cabe(slot: String, equipo: String) = Empalmes.clave(equipo) !in ocupadosEquipo[slot].orEmpty()

        /** Mejor partido con al menos [ceros] equipos sin jugar esta semana, o null. */
        fun buscar(ceros: Int): Opcion? {
            var mejor: Opcion? = null
            datos.forEachIndexed { i, d ->
                val slots = orden.filter { it in libres && it in d.horarios }
                if (slots.isEmpty()) return@forEachIndexed
                val vez = d.equipos.map { semana[EquipoId(d.torneo.id, clave(it))] ?: 0 }
                val pj = d.equipos.map { d.pj[clave(it)] ?: 0 }
                for (x in d.equipos.indices) for (y in x + 1 until d.equipos.size) {
                    if (vez[x] >= MAX_POR_SEMANA || vez[y] >= MAX_POR_SEMANA) continue
                    if (listOf(vez[x], vez[y]).count { it == 0 } < ceros) continue
                    val a = d.equipos[x]
                    val b = d.equipos[y]
                    val avance = if (ceros > 0) 0.0 else d.total.toDouble() / d.equipos.size
                    val llave = doubleArrayOf(
                        avance, d.veces(a, b).toDouble(), maxOf(pj[x], pj[y]).toDouble(), (pj[x] + pj[y]).toDouble(),
                        i.toDouble(), x.toDouble(), y.toDouble(),
                    )
                    if (mejor?.let { menor(llave, it.llave) } == false) continue
                    val slot = slots.filter { cabe(it, a) && cabe(it, b) }.minWithOrNull(
                        compareBy({ d.juegaElDia(a, Horarios.diaDe(it)) || d.juegaElDia(b, Horarios.diaDe(it)) }, { demanda.getValue(it) }),
                    ) ?: continue
                    mejor = Opcion(d, a, b, slot, llave)
                }
            }
            return mejor
        }

        var segundos = 0
        for (ceros in if (llenar) listOf(2, 1, 0) else listOf(2, 1)) {
            while (true) {
                val m = buscar(ceros) ?: break
                val t = m.datos.torneo
                resultado[m.slot] = PartidoSemana(m.slot, m.a, m.b, t.id, t.nombre)
                libres -= m.slot
                m.datos.contar(m.a, m.b)
                for (n in listOf(m.a, m.b)) {
                    val id = EquipoId(t.id, clave(n))
                    semana[id] = (semana[id] ?: 0) + 1
                    m.datos.anotarDia(n, Horarios.diaDe(m.slot))
                }
                if (ceros == 0) segundos++
            }
        }
        return resultado to segundos
    }
}
