package com.blacklabs.cantera.admin.domain

import com.blacklabs.cantera.admin.data.Canchas
import com.blacklabs.cantera.admin.data.PartidoSemana
import com.blacklabs.cantera.admin.data.Torneo
import com.blacklabs.cantera.admin.data.TorneoStatus
import com.blacklabs.cantera.admin.data.normalizarNombre

/**
 * Empalmes entre canchas por jugadores: un jugador no puede jugar en una cancha mientras otro equipo suyo juega en
 * otra (cada partido dura 50 minutos; los torneos cortos pueden empezar a cualquier hora). Se revisan las plantillas
 * de los torneos activos (no hay que ligar nada a mano). Lógica pura; igual que public/js/admin/jornada/empalmes.js.
 */
object Empalmes {

    /** [equipo] (de esta cancha) no puede jugar a esa hora porque [jugadores] también están en [otro], que juega en [canchaId]. */
    data class Empalme(val equipo: String, val otro: String, val canchaId: String, val jugadores: List<String>) {
        val texto: String
            get() {
                val verbo = if (jugadores.size == 1) "ya juega" else "ya juegan"
                return "${listaNombres(jugadores)} ($equipo) $verbo en ${Canchas.de(canchaId).corto} a esta hora con $otro"
            }
    }

    fun clave(nombre: String) = normalizarNombre(nombre)

    /** «Ana», «Ana y Beto», «Ana, Beto y Caro», «Ana, Beto, Caro y 2 más». */
    fun listaNombres(nombres: List<String>): String = when {
        nombres.size <= 1 -> nombres.joinToString("")
        nombres.size <= 3 -> nombres.dropLast(1).joinToString(", ") + " y " + nombres.last()
        else -> nombres.take(3).joinToString(", ") + " y ${nombres.size - 3} más"
    }

    /**
     * Por horario, los equipos de [canchaId] que comparten jugadores con un equipo que ya juega a esa hora en
     * otra cancha. [torneos]: los activos de todas las canchas. [otrasJornadas]: id de cancha → partidos de la semana.
     * [horarios]: claves de esta cancha que también se revisan contra partidos que empiezan a otra hora pero se enciman.
     * De un partido de torneo corto sin equipos definidos cuentan todos los que podrían jugarlo.
     */
    fun ocupados(
        canchaId: String,
        torneos: List<Torneo>,
        otrasJornadas: Map<String, Map<String, PartidoSemana>>,
        horarios: Collection<String> = emptyList(),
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
                val slots = listOf(slot) + horarios.filter { it != slot && TorneoCorto.clavesChocan(it, slot) }
                for (nombre in equiposDe(p, torneos)) {
                    val otro = porCancha[c].orEmpty().firstOrNull { clave(it.equipo) == clave(nombre) } ?: continue
                    for (a in aqui) {
                        val jugadores = a.jugadores.filterKeys { it in otro.jugadores }.values.toList()
                        if (jugadores.isEmpty()) continue
                        for (k in slots) {
                            val l = r.getOrPut(k) { mutableListOf() }
                            if (l.none { it.equipo == a.equipo && it.otro == otro.equipo && it.canchaId == c }) l += Empalme(a.equipo, otro.equipo, c, jugadores)
                        }
                    }
                }
            }
        }
        return r
    }

    /** Equipos de un partido; si es de un torneo corto y falta definirlos, los que podrían jugarlo. */
    private fun equiposDe(p: PartidoSemana, torneos: List<Torneo>): List<String> {
        val corto = if (p.porDefinir) torneos.firstOrNull { it.id == p.torneoId }?.corto else null
        return corto?.let { TorneoCorto.posibles(it.partidos, p.corto.orEmpty()) } ?: listOfNotNull(p.local, p.visitor)
    }

    /**
     * Para el calendario de un torneo corto ([torneo], con su cancha, equipos y corto.horarios): a qué horas no pueden
     * jugar sus equipos porque tienen jugadores en otra cancha. [jornadas]: semana → cancha → partidos.
     * Regresa '2027-01-15 10:00' → empalmes.
     */
    fun ocupadosCorto(torneo: Torneo, torneos: List<Torneo>, jornadas: Map<String, Map<String, Map<String, PartidoSemana>>>): Map<String, List<Empalme>> {
        val todos = torneos.filter { it.id != torneo.id } + torneo.copy(status = TorneoStatus.Activo)
        fun claveDe(h: String) = TorneoCorto.claveJornada(h.take(10), h.drop(11))
        return buildMap {
            for ((semana, otras) in jornadas) {
                val suyos = torneo.corto?.horarios.orEmpty().filter { TorneoCorto.semanaDeFecha(it.take(10)) == semana }
                val o = ocupados(torneo.canchaId, todos, otras, suyos.map(::claveDe))
                for (h in suyos) {
                    val l = o[claveDe(h)].orEmpty().filter { e -> torneo.equipos.any { clave(it.nombre) == clave(e.equipo) } }
                    if (l.isNotEmpty()) put(h, l)
                }
            }
        }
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

    /** Aviso al autogenerar si quedaron partidos con jugadores que también juegan en otra cancha a esa hora ("" si no). */
    fun avisoJugadores(n: Int): String = when (n) {
        0 -> ""
        1 -> " Ojo: 1 partido tiene jugadores que también juegan en otra cancha a esa hora."
        else -> " Ojo: $n partidos tienen jugadores que también juegan en otra cancha a esa hora."
    }
}
