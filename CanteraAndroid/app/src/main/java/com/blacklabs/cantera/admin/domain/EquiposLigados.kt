package com.blacklabs.cantera.admin.domain

import com.blacklabs.cantera.admin.data.Canchas
import com.blacklabs.cantera.admin.data.GrupoLigado
import com.blacklabs.cantera.admin.data.MiembroLigado
import com.blacklabs.cantera.admin.data.PartidoSemana
import com.blacklabs.cantera.admin.data.Torneo
import com.blacklabs.cantera.admin.data.TorneoStatus
import com.blacklabs.cantera.admin.data.normalizarNombre

/**
 * Equipos ligados entre canchas: los horarios son los mismos en todas las canchas, así que un equipo
 * no puede jugar en una cancha a la misma hora que su equipo ligado juega en otra.
 * Lógica pura; igual que public/js/admin/jornada/ligados.js.
 */
object EquiposLigados {

    /**
     * [equipo] (de esta cancha) no puede jugar a esa hora porque [ligado] juega en [canchaId]: por estar
     * ligados o, si trae [jugadores], porque esos jugadores están en los dos equipos.
     */
    data class Empalme(val equipo: String, val ligado: String, val canchaId: String, val jugadores: List<String> = emptyList()) {
        val texto: String
            get() {
                val cancha = Canchas.de(canchaId).corto
                if (jugadores.isNotEmpty()) {
                    val verbo = if (jugadores.size == 1) "ya juega" else "ya juegan"
                    return "${listaNombres(jugadores)} ($equipo) $verbo en $cancha a esta hora con $ligado"
                }
                return if (clave(equipo) == clave(ligado)) "$equipo ya juega en $cancha a esta hora"
                else "$equipo ya juega en $cancha a esta hora (como $ligado)"
            }
    }

    /** «Ana», «Ana y Beto», «Ana, Beto y Caro», «Ana, Beto, Caro y 2 más». */
    fun listaNombres(nombres: List<String>): String = when {
        nombres.size <= 1 -> nombres.joinToString("")
        nombres.size <= 3 -> nombres.dropLast(1).joinToString(", ") + " y " + nombres.last()
        else -> nombres.take(3).joinToString(", ") + " y ${nombres.size - 3} más"
    }

    /**
     * Como [ocupados], pero por jugadores en común (sin necesidad de ligar los equipos): por horario, los
     * equipos de [canchaId] que comparten jugadores con un equipo que ya juega a esa hora en otra cancha.
     * [torneos]: los activos de todas las canchas.
     */
    fun ocupadosPorJugadores(
        canchaId: String,
        torneos: List<Torneo>,
        otrasJornadas: Map<String, Map<String, PartidoSemana>>,
    ): Map<String, List<Empalme>> {
        class Eq(val equipo: String, val jugadores: LinkedHashMap<String, String> = linkedMapOf())
        val porCancha = mutableMapOf<String, MutableList<Eq>>()
        for (t in torneos.filter { it.status != TorneoStatus.Inactivo }) {
            val lista = porCancha.getOrPut(t.canchaId) { mutableListOf() }
            for (e in t.equipos) {
                val eq = lista.firstOrNull { clave(it.equipo) == clave(e.nombre) } ?: Eq(e.nombre).also { lista += it }
                e.jugadores.forEach { j -> eq.jugadores[j.jugadorId ?: "n:${normalizarNombre(j.nombre)}"] = j.nombre }
            }
        }
        val aqui = porCancha[canchaId].orEmpty()
        val r = mutableMapOf<String, MutableList<Empalme>>()
        for ((c, jornada) in otrasJornadas) {
            if (c == canchaId) continue
            for ((slot, p) in jornada) {
                for (nombre in listOfNotNull(p.local, p.visitor)) {
                    val otro = porCancha[c].orEmpty().firstOrNull { clave(it.equipo) == clave(nombre) } ?: continue
                    for (a in aqui) {
                        val jugadores = a.jugadores.filterKeys { it in otro.jugadores }.values.toList()
                        if (jugadores.isNotEmpty()) r.getOrPut(slot) { mutableListOf() } += Empalme(a.equipo, otro.equipo, c, jugadores)
                    }
                }
            }
        }
        return r
    }

    /** Junta los empalmes por equipos ligados y por jugadores; si el mismo par ya está ligado, queda el aviso de ligados. */
    fun juntarOcupados(porLigados: Map<String, List<Empalme>>, porJugadores: Map<String, List<Empalme>>): Map<String, List<Empalme>> {
        val r = porLigados.mapValues { it.value.toMutableList() }.toMutableMap()
        for ((slot, l) in porJugadores) for (e in l) {
            val lista = r.getOrPut(slot) { mutableListOf() }
            if (lista.none { it.canchaId == e.canchaId && clave(it.equipo) == clave(e.equipo) && clave(it.ligado) == clave(e.ligado) }) lista += e
        }
        return r
    }

    /** Aviso al autogenerar si quedaron partidos con jugadores que también juegan en otra cancha a esa hora ("" si no). */
    fun avisoJugadores(n: Int): String = when (n) {
        0 -> ""
        1 -> " Ojo: 1 partido tiene jugadores que también juegan en otra cancha a esa hora."
        else -> " Ojo: $n partidos tienen jugadores que también juegan en otra cancha a esa hora."
    }

    fun clave(nombre: String) = normalizarNombre(nombre)

    /**
     * Por horario, los equipos de [canchaId] que no pueden jugar ahí porque su equipo ligado ya juega
     * a esa hora en otra cancha. [otrasJornadas]: id de cancha → partidos de la semana en esa cancha.
     */
    fun ocupados(
        canchaId: String,
        grupos: List<GrupoLigado>,
        otrasJornadas: Map<String, Map<String, PartidoSemana>>,
    ): Map<String, List<Empalme>> {
        val r = mutableMapOf<String, MutableList<Empalme>>()
        for (g in grupos) {
            val aqui = g.miembros.filter { it.canchaId == canchaId }
            if (aqui.isEmpty()) continue
            for (m in g.miembros) {
                if (m.canchaId == canchaId) continue
                val jornada = otrasJornadas[m.canchaId] ?: continue
                for ((slot, p) in jornada) {
                    if (listOfNotNull(p.local, p.visitor).none { clave(it) == clave(m.equipo) }) continue
                    aqui.forEach { a -> r.getOrPut(slot) { mutableListOf() } += Empalme(a.equipo, m.equipo, m.canchaId) }
                }
            }
        }
        return r
    }

    /** Para el autogenerador: horario → nombres normalizados de los equipos que no pueden jugar ahí. */
    fun bloqueos(ocupados: Map<String, List<Empalme>>): Map<String, Set<String>> =
        ocupados.mapValues { (_, l) -> l.mapTo(mutableSetOf()) { clave(it.equipo) } }

    /** Empalmes de un partido de [local] contra [visitor] en [slot]. */
    fun empalmesDe(slot: String, local: String?, visitor: String?, ocupados: Map<String, List<Empalme>>): List<Empalme> {
        val equipos = listOfNotNull(local, visitor).map(::clave).toSet()
        return ocupados[slot].orEmpty().filter { clave(it.equipo) in equipos }
    }

    /** Partidos del tablero que se empalman con otra cancha (horario → empalmes). */
    fun choques(partidos: Map<String, PartidoSemana>, ocupados: Map<String, List<Empalme>>): Map<String, List<Empalme>> =
        partidos.mapValues { (slot, p) -> empalmesDe(slot, p.local, p.visitor, ocupados) }.filterValues { it.isNotEmpty() }

    /** Qué tiene mal el grupo, o null si se puede guardar. [otros]: los demás grupos guardados. */
    fun validar(grupo: GrupoLigado, otros: List<GrupoLigado>): String? {
        val miembros = grupo.miembros.filter { it.equipo.isNotBlank() }
        if (grupo.nombre.isBlank()) return "Ponle nombre al grupo."
        if (miembros.map { it.canchaId }.distinct().size < 2) return "Elige equipos de al menos dos canchas."
        if (miembros.size != miembros.map { it.canchaId }.distinct().size) return "Solo un equipo por cancha."
        for (m in miembros) {
            val otro = otros.firstOrNull { o -> o.id != grupo.id && o.miembros.any { igual(it, m) } } ?: continue
            return "${m.equipo} (${Canchas.de(m.canchaId).corto}) ya está ligado en «${otro.nombre}»."
        }
        return null
    }

    private fun igual(a: MiembroLigado, b: MiembroLigado) = a.canchaId == b.canchaId && clave(a.equipo) == clave(b.equipo)

    /** Al renombrar equipos de un torneo de [canchaId], la liga sigue al nuevo nombre. Regresa solo los grupos que cambian. */
    fun renombrar(grupos: List<GrupoLigado>, canchaId: String, renombres: Map<String, String>): List<GrupoLigado> {
        val por = renombres.mapKeys { clave(it.key) }
        return grupos.mapNotNull { g ->
            var cambio = false
            val miembros = g.miembros.map { m ->
                val nuevo = por[clave(m.equipo)]?.takeIf { m.canchaId == canchaId }
                if (nuevo != null) { cambio = true; m.copy(equipo = nuevo) } else m
            }
            if (cambio) g.copy(miembros = miembros) else null
        }
    }

    /** Equipos que se podrían ligar: un equipo por cancha. [compartidos]: jugadores en común; [mismoNombre] si se llaman igual. */
    data class Sugerencia(val miembros: List<MiembroLigado>, val compartidos: Int, val mismoNombre: Boolean) {
        val motivo: String
            get() = listOfNotNull(
                when (compartidos) { 0 -> null; 1 -> "Comparten 1 jugador"; else -> "Comparten $compartidos jugadores" },
                "Mismo nombre".takeIf { mismoNombre },
            ).joinToString(" · ")
    }

    /** Mínimo de jugadores en común para sugerir ligar dos equipos de distinta cancha. */
    const val MIN_COMPARTIDOS = 1

    /**
     * Sugerencias para ligar: equipos de distintas canchas (de torneos activos) que comparten al menos
     * [MIN_COMPARTIDOS] jugadores o se llaman igual, y que todavía no están ligados. Nunca se ligan solos:
     * el administrador decide. Cada equipo aparece en una sola sugerencia, con a lo más uno por cancha.
     */
    fun sugerencias(torneos: List<Torneo>, grupos: List<GrupoLigado>): List<Sugerencia> {
        data class Eq(val miembro: MiembroLigado, val jugadores: Set<String>)
        val ligados = grupos.flatMap { it.miembros }
        val equipos = torneos.filter { it.status != TorneoStatus.Inactivo }
            .flatMap { t ->
                t.equipos.map { e ->
                    Eq(MiembroLigado(t.canchaId, e.nombre), e.jugadores.mapTo(mutableSetOf()) { j -> j.jugadorId ?: "n:${normalizarNombre(j.nombre)}" })
                }
            }
            .filter { e -> ligados.none { igual(it, e.miembro) } }
            .distinctBy { it.miembro.canchaId to clave(it.miembro.equipo) }

        data class Par(val a: Int, val b: Int, val compartidos: Int, val mismoNombre: Boolean)
        val pares = mutableListOf<Par>()
        for (i in equipos.indices) for (j in i + 1 until equipos.size) {
            val a = equipos[i]
            val b = equipos[j]
            if (a.miembro.canchaId == b.miembro.canchaId) continue
            val compartidos = a.jugadores.count { it in b.jugadores }
            val mismoNombre = clave(a.miembro.equipo) == clave(b.miembro.equipo)
            if (compartidos >= MIN_COMPARTIDOS || mismoNombre) pares += Par(i, j, compartidos, mismoNombre)
        }
        pares.sortWith(compareByDescending<Par> { it.compartidos }.thenByDescending { it.mismoNombre })

        // Se arman grupos: cada par se une al grupo de uno de sus equipos si la otra cancha falta ahí
        val grupoDe = mutableMapOf<Int, Int>()
        val armados = mutableListOf<MutableList<Int>>()
        val compartidos = mutableListOf<Int>()
        val mismoNombre = mutableListOf<Boolean>()
        for (p in pares) {
            val ga = grupoDe[p.a]
            val gb = grupoDe[p.b]
            val g = when {
                ga == null && gb == null -> { armados += mutableListOf(p.a, p.b); compartidos += 0; mismoNombre += true; armados.lastIndex }
                ga != null && gb == null && armados[ga].none { equipos[it].miembro.canchaId == equipos[p.b].miembro.canchaId } -> ga.also { armados[it] += p.b }
                gb != null && ga == null && armados[gb].none { equipos[it].miembro.canchaId == equipos[p.a].miembro.canchaId } -> gb.also { armados[it] += p.a }
                else -> continue
            }
            grupoDe[p.a] = g
            grupoDe[p.b] = g
            compartidos[g] = maxOf(compartidos[g], p.compartidos)
            mismoNombre[g] = mismoNombre[g] && p.mismoNombre
        }
        val ordenCancha = Canchas.todas.map { it.id }
        return armados.mapIndexed { i, l ->
            Sugerencia(l.map { equipos[it].miembro }.sortedBy { ordenCancha.indexOf(it.canchaId) }, compartidos[i], mismoNombre[i])
        }
    }
}
