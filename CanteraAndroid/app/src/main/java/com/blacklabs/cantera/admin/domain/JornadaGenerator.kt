package com.blacklabs.cantera.admin.domain

import com.blacklabs.cantera.admin.data.Cancha
import com.blacklabs.cantera.admin.data.Canchas
import com.blacklabs.cantera.admin.data.Horarios
import com.blacklabs.cantera.admin.data.PartidoSemana
import com.blacklabs.cantera.admin.data.Torneo
import com.blacklabs.cantera.admin.data.TorneoStatus

/**
 * Autogenerador de la jornada semanal. Reglas, en orden de importancia:
 * 1. Los partidos que ya están en el tablero (puestos a mano) no se tocan.
 * 2. Solo se cruzan equipos del mismo torneo.
 * 3. Cada torneo solo usa sus horarios permitidos.
 * 4. Los equipos con menos partidos jugados tienen prioridad.
 * 5. Se prefieren los cruces que menos se han repetido: si alcanzan los horarios se usa una jornada del
 *    calendario "todos contra todos" (con 12 equipos, 11 jornadas sin repetir rival).
 * 6. Que jueguen la mayor cantidad de equipos, de preferencia una sola vez por semana.
 * 7. Si un equipo se quedaría sin jugar (número impar de equipos), se le da un partido extra contra
 *    un rival que ya juega, siempre que sobre horario. Nadie juega más de 2 veces por semana.
 * 8. Un equipo nunca juega a la hora en que alguno de sus jugadores juega en otra cancha ([ocupadosEquipo],
 *    ver [Empalmes]). Si un cruce no cabe por eso, se vuelve a intentar con los que quedaron libres.
 * 9. No se usan los horarios que ya pasaron (`pasados`).
 * 10. Con `llenar`, los horarios que sobran se llenan con segundos partidos, nunca en liguilla (ver [RellenoJornada]).
 * 11. No crea, mueve ni completa partidos de torneos cortos (tienen su propio calendario, ver [TorneoCorto]) ni usa los
 *     horarios que se les enciman.
 *
 * En liguilla solo se programan los cruces pendientes de la ronda actual, aunque el equipo ya haya jugado una vez esa semana.
 */
object JornadaGenerator {

    data class Resultado(
        val partidos: Map<String, PartidoSemana>,
        val agregados: Int,
        /** Equipos que se quedaron sin partido por falta de horarios o de rival. */
        val sinPartido: List<String>,
        /** Horarios que tenían un solo equipo y se completaron con rival (sin mover al equipo). */
        val completados: List<String> = emptyList(),
        /** Cuántos de los agregados son segundos partidos para llenar horarios (regla 10). */
        val segundos: Int = 0,
        /** Cruces de liguilla ("A vs B") que no tuvieron lugar esta semana. */
        val liguillaPendiente: List<String> = emptyList(),
    )

    /** Un equipo se identifica por su torneo, por si dos torneos repiten nombre. */
    internal data class EquipoId(val torneoId: String, val nombre: String)

    /** Un partido por colocar: en liguilla ya trae los equipos, en temporada regular se definen después. */
    private data class Hueco(val torneo: Torneo, val cruce: Pair<String, String>?, val extra: Boolean = false)

    /** Nombre normalizado para comparar equipos ("Tigres " = "tigres"). */
    internal fun clave(nombre: String) = nombre.trim().lowercase()

    /** Máximo de partidos por equipo en una semana (el segundo solo para que nadie se quede sin jugar). */
    internal const val MAX_POR_SEMANA = 2

    /** Posición de cada horario de la cancha en la semana; los que no existen en la cancha se ignoran. */
    private fun ordenSlots(cancha: Cancha): Map<String, Int> = Horarios.dias
        .flatMap { dia -> cancha.esquema[dia].orEmpty().map { Horarios.slotKey(dia, it) } }
        .withIndex()
        .associate { (i, key) -> key to i }

    /**
     * Regla 3 también para los partidos puestos a mano: un torneo solo puede ir en sus horarios
     * permitidos. Un partido que ya estaba fuera de horario (de antes de esta regla) se puede dejar
     * donde está, pero no moverlo a otro horario no permitido.
     */
    fun horarioPermitido(torneo: Torneo, slot: String, actual: PartidoSemana? = null, origen: String? = null): Boolean =
        slot in torneo.horariosPermitidos || (actual != null && actual.torneoId == torneo.id && slot == origen)

    /**
     * A mano sí se puede poner un partido de cualquier torneo en cualquier horario libre (el autogenerador no:
     * él solo usa los horarios permitidos). Para el editor: todos los torneos, primero los que tienen [slot].
     * Igual que torneosParaHorarioManual de generador.js en el panel web.
     */
    fun torneosParaHorarioManual(torneos: List<Torneo>, slot: String, actual: PartidoSemana? = null, origen: String? = null): List<Torneo> {
        val (si, no) = torneos.partition { horarioPermitido(it, slot, actual, origen) }
        return si + no
    }

    /** Un horario libre para asignarle partido a un equipo; [permitido] si es de los horarios de su torneo. */
    data class HorarioParaEquipo(val clave: String, val permitido: Boolean)

    /**
     * Desde la lista de Equipos: los horarios libres donde se le puede asignar partido a un equipo de [torneo].
     * [claves] son todos los horarios de la semana en orden; [ocupados] los que ya tienen partido.
     * Primero los permitidos del torneo y luego los demás (a mano se puede cualquiera; se avisa).
     * Igual que horariosParaEquipo de generador.js en el panel web.
     */
    fun horariosParaEquipo(torneo: Torneo?, claves: List<String>, ocupados: Set<String>): List<HorarioParaEquipo> {
        val libres = claves.filter { it !in ocupados }
        val (si, no) = libres.partition { torneo != null && horarioPermitido(torneo, it) }
        return si.map { HorarioParaEquipo(it, true) } + no.map { HorarioParaEquipo(it, false) }
    }

    /** [torneos] deben ser todos de [cancha]: cada cancha tiene su propia jornada. */
    fun generar(
        torneos: List<Torneo>,
        actuales: Map<String, PartidoSemana>,
        cancha: Cancha = Canchas.rapido,
        /** Horarios que no se pueden usar (p. ej. tienen una renta apartada). */
        bloqueados: Set<String> = emptySet(),
        /** Horario → nombres normalizados de equipos que no pueden jugar ahí (regla 8). */
        ocupadosEquipo: Map<String, Set<String>> = emptyMap(),
        /** Horarios que ya pasaron (regla 9). */
        pasados: Set<String> = emptySet(),
        /** Segundos partidos en los horarios que sobren (regla 10). */
        llenar: Boolean = false,
    ): Resultado {
        val torneos = torneos.filter { !TorneoCorto.esCorto(it) }
        val bloqueados = bloqueados + pasados + TorneoCorto.bloqueadosPorCortos(actuales, ordenSlots(cancha).keys).keys
        // Primero: los horarios con un solo equipo se completan con un rival ahí mismo (el equipo no se mueve)
        val (completos, completados) = completarSinRival(torneos, actuales, cancha, ocupadosEquipo, pasados)
        val actuales = completos
        var r = generarUnaVez(torneos, actuales, cancha, bloqueados, ocupadosEquipo)
        // Regla 8: si algún cruce no cupo, los equipos que quedaron libres se vuelven a cruzar entre sí
        var intentos = 0
        while (ocupadosEquipo.isNotEmpty() && r.agregados > 0 && r.sinPartido.isNotEmpty() && intentos++ < 3) {
            val otra = generarUnaVez(torneos, r.partidos, cancha, bloqueados, ocupadosEquipo)
            if (otra.agregados == 0) break
            r = otra
        }
        val (partidos, segundos) = RellenoJornada.rellenar(torneos, r.partidos, ordenSlots(cancha).keys.toList(), bloqueados, ocupadosEquipo, llenar)
        val activos = torneos.filter { it.status != TorneoStatus.Inactivo }
        return Resultado(
            partidos = partidos,
            agregados = partidos.size - actuales.size,
            sinPartido = equiposSinPartido(activos, contarTablero(activos, partidos.values)),
            completados = completados,
            segundos = segundos,
            liguillaPendiente = activos.filter(::esLiguilla).flatMap { t ->
                Liguilla.crucesPendientes(t).filter { !cruceEnTablero(t, it.local, it.visitante, partidos.values) }.map { "${it.local} vs ${it.visitante}" }
            },
        )
    }

    /** Texto de lo que hizo distinto el autogenerador: segundos partidos, liguilla sin lugar y horarios pasados. Igual que avisoAutogenerar de generador.js. */
    fun avisoAutogenerar(r: Resultado, pasadosLibres: Int): String {
        val segundos = when (r.segundos) {
            0 -> ""
            1 -> " 1 es un segundo partido para llenar horarios."
            else -> " ${r.segundos} son segundos partidos para llenar horarios."
        }
        val l = r.liguillaPendiente
        val liguilla = if (l.isEmpty()) "" else
            (if (l.size == 1) " 1 cruce de liguilla quedó" else " ${l.size} cruces de liguilla quedaron") +
                " sin lugar (falta horario o un equipo ya juega 2 veces esta semana): " +
                l.take(3).joinToString(", ") + (if (l.size > 3) " y ${l.size - 3} más" else "") + "."
        val pasados = when (pasadosLibres) {
            0 -> ""
            1 -> " No se usó 1 horario que ya pasó."
            else -> " No se usaron $pasadosLibres horarios que ya pasaron."
        }
        return segundos + liguilla + pasados
    }

    private fun esLiguilla(t: Torneo) = t.status == TorneoStatus.Liguilla && t.configLiguilla != null

    /**
     * Partidos de la semana por equipo. Los nombres se comparan sin mayúsculas ni espacios de más, y si el partido no trae
     * un torneo conocido (datos viejos o torneo recreado) se cuenta en el torneo que tenga a esos equipos.
     */
    internal fun contarTablero(activos: List<Torneo>, partidos: Collection<PartidoSemana>): MutableMap<EquipoId, Int> {
        val veces = mutableMapOf<EquipoId, Int>()
        for (p in partidos) {
            if (p.corto != null) continue // de un torneo corto: no cuenta para la liga aunque se repitan nombres de equipos
            val nombres = listOfNotNull(p.local, p.visitor).map(::clave)
            val torneosDelPartido = activos.filter { it.id == p.torneoId }.ifEmpty {
                activos.filter { t -> t.equipos.map { clave(it.nombre) }.containsAll(nombres) }
            }
            for (t in torneosDelPartido) for (n in nombres) veces.merge(EquipoId(t.id, n), 1, Int::plus)
        }
        return veces
    }

    /** Equipos sin ningún partido en la semana (en liguilla, solo los que tienen cruce pendiente). */
    private fun equiposSinPartido(activos: List<Torneo>, veces: Map<EquipoId, Int>): List<String> = activos.flatMap { t ->
        val enLiguilla = if (esLiguilla(t)) Liguilla.crucesPendientes(t).flatMap { listOf(it.local, it.visitante) }.toSet() else null
        t.equipos.map { it.nombre }.filter { (enLiguilla == null || it in enLiguilla) && EquipoId(t.id, clave(it)) !in veces }
    }

    /** El cruce ya está programado sin jugar (o uno de sus equipos espera rival en un horario). */
    private fun cruceEnTablero(t: Torneo, local: String, visitante: String, partidos: Collection<PartidoSemana>): Boolean {
        val par = listOf(clave(local), clave(visitante))
        return partidos.any { p ->
            p.torneoId == t.id && !p.finalizado && clave(p.local) in par && (p.visitor == null || clave(p.visitor) in par)
        }
    }

    /**
     * Horarios con un solo equipo (falta rival, sin jugar): se les busca rival de su torneo entre los que aún no tienen
     * partido esta semana (si no queda ninguno, uno que solo tenga 1), sin mover al equipo. En liguilla, su rival del cruce pendiente. Se prefiere el rival con el que
     * menos ha jugado y luego el que menos partidos lleva; no se usa uno con jugadores en otra cancha a esa hora.
     * Igual que completarSinRival de generador.js en el panel web.
     */
    fun completarSinRival(
        torneos: List<Torneo>,
        actuales: Map<String, PartidoSemana>,
        cancha: Cancha = Canchas.rapido,
        ocupadosEquipo: Map<String, Set<String>> = emptyMap(),
        pasados: Set<String> = emptySet(),
    ): Pair<Map<String, PartidoSemana>, List<String>> {
        val orden = ordenSlots(cancha)
        val activos = torneos.filter { it.status != TorneoStatus.Inactivo }
        val res = actuales.toMutableMap()
        val completados = mutableListOf<String>()
        val veces = actuales.values.flatMap { p -> listOfNotNull(p.local, p.visitor).map { EquipoId(p.torneoId, clave(it)) } }
            .groupingBy { it }.eachCount().toMutableMap()
        val pendientes = actuales.filter { (k, p) -> p.visitor == null && !p.finalizado && k !in pasados }.keys
            .sortedBy { orden[it] ?: Int.MAX_VALUE }
        for (k in pendientes) {
            val p = actuales.getValue(k)
            val local = p.local
            val t = activos.firstOrNull { it.id == p.torneoId } ?: continue
            val o = ocupadosEquipo[k]
            fun vez(n: String) = veces[EquipoId(t.id, clave(n))] ?: 0
            // Primero los que no tienen partido; si no queda ninguno, uno con 1 (para que el horario no se quede sin rival)
            fun libre(n: String) = clave(n) != clave(local) && vez(n) < MAX_POR_SEMANA &&
                (o == null || Empalmes.clave(n) !in o)
            val rival: String? = if (t.status == TorneoStatus.Liguilla && t.configLiguilla != null) {
                val c = Liguilla.crucesPendientes(t).firstOrNull { clave(it.local) == clave(local) || clave(it.visitante) == clave(local) }
                val otro = c?.let { if (clave(it.local) == clave(local)) it.visitante else it.local }
                otro?.takeIf { libre(it) }
            } else {
                val jugados = mutableMapOf<String, Int>()
                val contra = mutableMapOf<String, Int>()
                t.games.forEach { g ->
                    val a = g.local.nombre
                    val b = g.visitor.nombre
                    jugados[a] = (jugados[a] ?: 0) + 1
                    jugados[b] = (jugados[b] ?: 0) + 1
                    if (clave(a) == clave(local)) contra[b] = (contra[b] ?: 0) + 1
                    if (clave(b) == clave(local)) contra[a] = (contra[a] ?: 0) + 1
                }
                t.equipos.map { it.nombre }.filter(::libre).withIndex()
                    .sortedWith(compareBy({ vez(it.value) }, { contra[it.value] ?: 0 }, { jugados[it.value] ?: 0 }, { it.index }))
                    .firstOrNull()?.value
            }
            if (rival == null) continue
            res[k] = p.copy(visitor = rival)
            veces[EquipoId(t.id, clave(rival))] = (veces[EquipoId(t.id, clave(rival))] ?: 0) + 1
            completados += k
        }
        return res to completados
    }

    private fun generarUnaVez(
        torneos: List<Torneo>,
        actuales: Map<String, PartidoSemana>,
        cancha: Cancha,
        bloqueados: Set<String>,
        ocupadosEquipo: Map<String, Set<String>>,
    ): Resultado {
        val ordenSlots = ordenSlots(cancha)
        val activos = torneos.filter { it.status != TorneoStatus.Inactivo }

        // Regla 6: quien ya está en el tablero no vuelve a jugar esta semana (salvo el partido extra de la regla 7).
        val vecesEnTablero = contarTablero(activos, actuales.values)
        fun enTablero(t: Torneo, nombre: String) = vecesEnTablero[EquipoId(t.id, clave(nombre))] ?: 0
        val libresPorTorneo = activos.associate { t ->
            t.id to t.equipos.map { it.nombre }.filter { enTablero(t, it) == 0 }
        }

        // ---- Qué partidos hacen falta ----
        val huecosLiguilla = mutableListOf<Hueco>()
        val huecosRegulares = mutableMapOf<String, MutableList<Hueco>>()
        val huecosExtra = mutableListOf<Hueco>()
        for (t in activos) {
            if (t.status == TorneoStatus.Liguilla && t.configLiguilla != null) {
                // Un equipo que ya jugó esta semana (p. ej. la última jornada regular) puede jugar su cruce, hasta el máximo
                Liguilla.crucesPendientes(t)
                    .filter { enTablero(t, it.local) < MAX_POR_SEMANA && enTablero(t, it.visitante) < MAX_POR_SEMANA }
                    .filter { !cruceEnTablero(t, it.local, it.visitante, actuales.values) }
                    .forEach { huecosLiguilla += Hueco(t, it.local to it.visitante) }
            } else {
                val libres = libresPorTorneo[t.id].orEmpty()
                huecosRegulares[t.id] = MutableList(libres.size / 2) { Hueco(t, null) }
                // Regla 7: el que sobra juega contra alguien que ya tiene partido
                if (libres.size % 2 == 1 && t.equipos.size >= 2) huecosExtra += Hueco(t, null, extra = true)
            }
        }

        // Prioridad para conseguir horario: liguilla primero; luego un partido de cada torneo por turno
        val huecos = huecosLiguilla.toMutableList()
        var ronda = 0
        while (huecosRegulares.values.any { it.size > ronda }) {
            activos.forEach { t -> huecosRegulares[t.id]?.getOrNull(ronda)?.let { huecos += it } }
            ronda++
        }
        // Los partidos extra van al final: solo toman horarios que nadie más necesita
        huecos += huecosExtra

        // ---- Reglas 3 y 6: asignar horarios maximizando partidos (emparejamiento bipartito) ----
        val opciones = huecos.map { h ->
            h.torneo.horariosPermitidos
                .filter { it in ordenSlots && it !in actuales && it !in bloqueados }
                .distinct()
                .sortedBy { ordenSlots[it] }
        }
        val duenoDelSlot = mutableMapOf<String, Int>()
        fun intentar(i: Int, visitados: MutableSet<String>): Boolean {
            for (slot in opciones[i]) {
                if (!visitados.add(slot)) continue
                val actual = duenoDelSlot[slot]
                if (actual == null || intentar(actual, visitados)) {
                    duenoDelSlot[slot] = i
                    return true
                }
            }
            return false
        }
        huecos.indices.forEach { intentar(it, mutableSetOf()) }

        val slotsPorTorneo = duenoDelSlot.entries
            .groupBy({ huecos[it.value].torneo.id }, { it.key to huecos[it.value] })
            .mapValues { (_, l) -> l.sortedBy { ordenSlots[it.first] } }

        // Regla 8: horarios que nadie tomó, por si un cruce no cabe en los suyos por un empalme
        val libresSlots = ordenSlots.keys.filterTo(mutableSetOf()) { it !in actuales && it !in bloqueados && it !in duenoDelSlot }

        // ---- Reglas 2, 4 y 5: decidir los cruces de cada torneo ----
        val resultado = actuales.toMutableMap()
        for (t in activos) {
            val asignados = slotsPorTorneo[t.id].orEmpty()
            if (asignados.isEmpty()) continue
            val esLiguilla = t.status == TorneoStatus.Liguilla && t.configLiguilla != null
            val nombreTorneo = if (esLiguilla) "${t.nombre} - ${t.configLiguilla.rondaActual}" else t.nombre

            val cruces = if (esLiguilla) {
                asignados.mapNotNull { it.second.cruce }
            } else {
                val vecesTorneo = t.equipos.associate { it.nombre to enTablero(t, it.nombre) }
                crucesRegulares(t, libresPorTorneo[t.id].orEmpty(), asignados.size, vecesTorneo)
            }
            val vecesSemana = t.equipos.associateTo(mutableMapOf()) { it.nombre to enTablero(t, it.nombre) }
            // Primero sus horarios; los libres permitidos solo se usan si hay empalme (sin empalmes, todo cabe en los suyos)
            val extra = if (ocupadosEquipo.isEmpty()) emptyList()
            else t.horariosPermitidos.distinct().filter { it in libresSlots }.sortedBy { ordenSlots[it] }
            val puestos = acomodar(asignados.map { it.first } + extra, cruces, ocupadosEquipo).sortedBy { ordenSlots[it.first] }
            val usados = puestos.mapTo(mutableSetOf()) { it.first }
            libresSlots -= extra.filter { it in usados }.toSet()
            libresSlots += asignados.map { it.first }.filter { it !in usados } // los que no usó quedan para otro torneo
            puestos.forEach { (slot, cruce) ->
                // Red de seguridad: nunca más de MAX_POR_SEMANA partidos por equipo
                val enSemana = listOf(cruce.first, cruce.second).map { vecesSemana[it] ?: 0 }
                if (enSemana.any { it >= MAX_POR_SEMANA }) return@forEach
                vecesSemana[cruce.first] = enSemana[0] + 1
                vecesSemana[cruce.second] = enSemana[1] + 1
                resultado[slot] = PartidoSemana(
                    key = slot,
                    local = cruce.first,
                    visitor = cruce.second,
                    torneoId = t.id,
                    nombreTorneo = nombreTorneo,
                )
            }
        }

        return Resultado(resultado, resultado.size - actuales.size, equiposSinPartido(activos, contarTablero(activos, resultado.values)))
    }

    /**
     * Pone cada cruce en uno de los [slots] (primero los del torneo, luego libres) sin que un equipo
     * juegue donde alguno de sus jugadores ya juega en otra cancha (regla 8). Los cruces van en orden de prioridad y
     * toman el primer horario posible de la lista; sin empalmes queda igual que emparejarlos en orden.
     * Regresa los pares (horario, cruce); los cruces que no caben se quedan fuera.
     */
    private fun acomodar(
        slots: List<String>,
        cruces: List<Pair<String, String>>,
        ocupadosEquipo: Map<String, Set<String>>,
    ): List<Pair<String, Pair<String, String>>> {
        fun cabe(slot: String, c: Pair<String, String>): Boolean {
            val o = ocupadosEquipo[slot] ?: return true
            return Empalmes.clave(c.first) !in o && Empalmes.clave(c.second) !in o
        }
        val duenoDelSlot = mutableMapOf<String, Int>()
        fun intentar(i: Int, visitados: MutableSet<String>): Boolean {
            for (slot in slots) {
                if (!cabe(slot, cruces[i]) || !visitados.add(slot)) continue
                val actual = duenoDelSlot[slot]
                if (actual == null || intentar(actual, visitados)) {
                    duenoDelSlot[slot] = i
                    return true
                }
            }
            return false
        }
        cruces.indices.forEach { intentar(it, mutableSetOf()) }
        return slots.mapNotNull { s -> duenoDelSlot[s]?.let { s to cruces[it] } }
    }

    /**
     * Elige [cantidad] cruces entre los equipos [libres] del torneo. Si alcanzan los horarios para que
     * juegue un equipo impar, se le busca rival entre los que ya juegan (regla 7). [vecesEnTablero]
     * cuenta los partidos que cada equipo ya tiene puestos a mano esta semana.
     */
    private fun crucesRegulares(
        torneo: Torneo,
        libres: List<String>,
        cantidad: Int,
        vecesEnTablero: Map<String, Int>,
    ): List<Pair<String, String>> {
        val jugados = mutableMapOf<String, Int>()
        val enfrentamientos = mutableMapOf<Pair<String, String>, Int>()
        fun par(a: String, b: String) = if (a < b) a to b else b to a
        torneo.games.forEach { g ->
            val a = g.local.nombre
            val b = g.visitor.nombre
            jugados[a] = (jugados[a] ?: 0) + 1
            jugados[b] = (jugados[b] ?: 0) + 1
            enfrentamientos[par(a, b)] = (enfrentamientos[par(a, b)] ?: 0) + 1
        }
        fun pj(e: String) = jugados[e] ?: 0
        fun veces(a: String, b: String) = enfrentamientos[par(a, b)] ?: 0

        // Regla 4: juegan los que menos partidos llevan (empate: orden de la lista del torneo)
        val elegidos = libres.sortedBy(::pj).take(cantidad * 2).toMutableList()

        // Regla 5: armar parejas con el rival menos enfrentado (y de ritmo parecido)
        var parejas = mutableListOf<Pair<String, String>>()
        while (elegidos.size >= 2) {
            val a = elegidos.removeAt(0)
            val b = elegidos.minWith(compareBy({ veces(a, it) }, { pj(it) }))
            elegidos.remove(b)
            parejas += a to b
        }
        var sobrante = elegidos.singleOrNull()

        // Mejora: intercambiar rivales entre dos parejas si así se repiten menos cruces
        fun costo(p: Pair<String, String>) = veces(p.first, p.second)
        var mejoro = true
        while (mejoro) {
            mejoro = false
            for (i in parejas.indices) for (j in i + 1 until parejas.size) {
                val (a, b) = parejas[i]
                val (c, d) = parejas[j]
                val antes = costo(a to b) + costo(c to d)
                val opcion1 = costo(a to c) + costo(b to d)
                val opcion2 = costo(a to d) + costo(b to c)
                when {
                    opcion1 < antes && opcion1 <= opcion2 -> { parejas[i] = a to c; parejas[j] = b to d; mejoro = true }
                    opcion2 < antes -> { parejas[i] = a to d; parejas[j] = b to c; mejoro = true }
                }
            }
        }

        // Regla 5 (calendario): una jornada del "todos contra todos" evita que, al final de la vuelta,
        // queden cruces repetidos. Se usa si repite menos cruces que lo anterior (o igual).
        jornadaRoundRobin(torneo, libres, cantidad, ::veces)?.let { (rr, descansa) ->
            if (rr.sumOf { veces(it.first, it.second) } <= parejas.sumOf { costo(it) }) {
                parejas = rr.toMutableList()
                sobrante = descansa
            }
        }

        // Los que menos han jugado van primero (y así toman los primeros horarios)
        val ordenadas = parejas.sortedBy { minOf(pj(it.first), pj(it.second)) }

        // Regla 7: el que sobró juega contra el rival menos enfrentado que aún no llegue al máximo.
        // Va al último horario del torneo para que el rival descanse entre sus dos partidos.
        sobrante ?: return ordenadas
        if (ordenadas.size >= cantidad) return ordenadas
        val vecesSemana = vecesEnTablero.toMutableMap()
        ordenadas.forEach { (a, b) ->
            vecesSemana[a] = (vecesSemana[a] ?: 0) + 1
            vecesSemana[b] = (vecesSemana[b] ?: 0) + 1
        }
        val rival = torneo.equipos.map { it.nombre }
            .filter { it != sobrante && (vecesSemana[it] ?: 0) < MAX_POR_SEMANA }
            .minWithOrNull(compareBy({ vecesSemana[it] ?: 0 }, { veces(sobrante, it) }, { pj(it) }))
            ?: return ordenadas
        return ordenadas + (sobrante to rival)
    }

    /**
     * La jornada del calendario "todos contra todos" (método del círculo, sobre el orden de la lista
     * del torneo) que menos cruces repite. Con 12 equipos son 11 jornadas en que todos se enfrentan
     * una vez. Solo aplica si todos los equipos están libres y alcanzan los horarios para la jornada
     * completa; si no, devuelve null. El segundo valor es el equipo que descansa (número impar).
     */
    private fun jornadaRoundRobin(
        torneo: Torneo,
        libres: List<String>,
        cantidad: Int,
        veces: (String, String) -> Int,
    ): Pair<List<Pair<String, String>>, String?>? {
        val equipos = torneo.equipos.map { it.nombre }.distinct()
        if (equipos.size < 2 || libres.toSet() != equipos.toSet() || cantidad < equipos.size / 2) return null
        val lista: List<String?> = if (equipos.size % 2 == 0) equipos else equipos + null
        val n = lista.size
        val jornadas = (0 until n - 1).map { r ->
            // El primero se queda fijo y los demás giran r lugares
            val giro = listOf(lista[0]) + (1 until n).map { lista[1 + (it - 1 + r) % (n - 1)] }
            val cruces = (0 until n / 2).map { giro[it] to giro[n - 1 - it] }
            val parejas = cruces.mapNotNull { (a, b) -> if (a != null && b != null) a to b else null }
            val descansa = cruces.firstNotNullOfOrNull { (a, b) -> if (a == null) b else if (b == null) a else null }
            parejas to descansa
        }
        return jornadas.minBy { (parejas, _) -> parejas.sumOf { veces(it.first, it.second) } }
    }
}
