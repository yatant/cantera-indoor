package com.blacklabs.cantera.admin.domain

import com.blacklabs.cantera.admin.data.ConfigLiguilla
import com.blacklabs.cantera.admin.data.Corto
import com.blacklabs.cantera.admin.data.Cruce
import com.blacklabs.cantera.admin.data.Game
import com.blacklabs.cantera.admin.data.Horarios
import com.blacklabs.cantera.admin.data.PartidoCorto
import com.blacklabs.cantera.admin.data.PartidoSemana
import com.blacklabs.cantera.admin.data.Ronda
import com.blacklabs.cantera.admin.data.TipoTorneo
import com.blacklabs.cantera.admin.data.Torneo
import com.blacklabs.cantera.admin.data.TorneoStatus
import com.blacklabs.cantera.admin.data.normalizarNombre
import java.text.Collator
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.time.temporal.ChronoUnit
import java.util.Locale
import kotlin.math.abs

/**
 * Torneos cortos (a lo mucho una semana): eliminación directa (4 a 8 equipos) y Mundial (4 a 12, grupos y luego
 * eliminatorias). Tienen sus propios horarios («2027-01-15 10:00», cualquier día y hora) y su propio calendario: el
 * autogenerador de Jornada no los crea ni los mueve, solo los respeta. Lógica pura, espejo de
 * public-index/torneo-corto.js (mismos casos en TorneoCortoTest.kt y scripts/torneo-corto.test.mjs).
 *
 * Un lado sin equipo todavía lleva `local = null` y de dónde sale en `deLocal`: '1A' (1º del grupo A), 'G:C1' (ganador
 * de C1), 'P:S1' (perdedor), 'T1'/'T2' (mejores terceros) o 'M1'…'M4' (semifinales con 3 grupos de 3).
 * Cada partido jugado guarda su id en games[].corto. La llave no se guarda: se calcula de los resultados ([conLlave]).
 */
object TorneoCorto {

    const val DURACION_MIN = 50

    /** Horas y minutos que se pueden elegir para un horario propio: de 10 en 10 minutos. */
    val HORAS_ELEGIR = (0..23).map { it.toString().padStart(2, '0') }
    val MINUTOS_ELEGIR = listOf("00", "10", "20", "30", "40", "50")
    private const val LETRAS = "ABC"
    private const val FINAL = "Final"
    private const val SEMIS = "Semifinales"
    private const val CUARTOS = "Cuartos de Final"
    private const val TERCERO = "Tercer lugar"
    private val RE_FECHA = Regex("^\\d{4}-\\d{2}-\\d{2}$")
    private val RE_HORA = Regex("^([01]\\d|2[0-3]):[0-5]\\d$")
    private val RE_LUGAR = Regex("^[1-4]([ABC])$")

    fun esCorto(t: Torneo) = t.tipo != TipoTorneo.Liga
    fun limites(tipo: TipoTorneo): IntRange? = when (tipo) {
        TipoTorneo.Liga -> null
        TipoTorneo.Directa -> 4..8
        TipoTorneo.Mundial -> 4..12
    }

    private fun clave(n: String?) = normalizarNombre(n.orEmpty())
    private fun mismo(a: String?, b: String?) = !a.isNullOrEmpty() && !b.isNullOrEmpty() && clave(a) == clave(b)
    fun minutos(h: String): Int = h.split(':').let { it[0].toInt() * 60 + it[1].toInt() }

    /** "2027-01-15" → "Viernes". */
    fun diaDeFecha(iso: String): String = Horarios.diaDeFecha(LocalDate.parse(iso))

    /** Clave del horario en la jornada: "Viernes-10:00". */
    fun claveJornada(fecha: String, hora: String) = Horarios.slotKey(diaDeFecha(fecha), hora)
    fun semanaDeFecha(iso: String): String = Horarios.semanaId(LocalDate.parse(iso).atTime(12, 0).atZone(ZoneId.systemDefault()))

    /** Dos partidos chocan si empiezan con menos de 50 minutos de diferencia. */
    fun chocanHoras(a: String, b: String) = abs(minutos(a) - minutos(b)) < DURACION_MIN

    // ---------- Formato ----------

    /** Mensaje si [n] equipos no caben en ese tipo; null si sí. */
    fun errorEquipos(tipo: TipoTorneo, n: Int): String? {
        val l = limites(tipo) ?: return null
        return if (n in l) null else "${tipo.label} es para ${l.first} a ${l.last} equipos (hay $n)."
    }

    /** Grupos según el orden del sorteo. 4 o 5 → uno solo; 6 → 2 de 3; 7 → 4 y 3; 8 → 2 de 4; 9 → 3 de 3; 10 → 4, 3 y 3; 11 → 4, 4 y 3; 12 → 3 de 4. */
    fun gruposDe(sorteo: List<String>): Map<String, List<String>> {
        val n = if (sorteo.size <= 5) 1 else if (sorteo.size <= 8) 2 else 3
        return (0 until n).associate { g -> LETRAS[g].toString() to sorteo.filterIndexed { i, _ -> i % n == g } }
    }

    private val VUELTA = mapOf(
        5 to listOf(listOf(1 to 4, 2 to 3), listOf(2 to 0, 3 to 4), listOf(3 to 1, 4 to 0), listOf(4 to 2, 0 to 1), listOf(0 to 3, 1 to 2)),
        4 to listOf(listOf(0 to 3, 1 to 2), listOf(0 to 2, 3 to 1), listOf(0 to 1, 2 to 3)),
        3 to listOf(listOf(0 to 1), listOf(1 to 2), listOf(2 to 0)),
    )

    /** Un lado de un partido: su equipo o de dónde sale. */
    private class Lado(val eq: String? = null, val de: String? = null)

    /** Todos los partidos del torneo, sin fecha. `dia` es el orden de la ronda (en eliminación directa, cada una en un día distinto). */
    fun armarPartidos(tipo: TipoTorneo, sorteo: List<String>, tercerLugar: Boolean = false): List<PartidoCorto> {
        if (tipo == TipoTorneo.Liga || errorEquipos(tipo, sorteo.size) != null) return emptyList()
        val r = mutableListOf<PartidoCorto>()
        fun de(x: String) = Lado(de = x)
        fun eq(x: String) = Lado(eq = x)
        fun poner(id: String, ronda: String, dia: Int, l: Lado, v: Lado, grupo: String? = null) {
            r += PartidoCorto(id, ronda, dia, grupo, l.eq, v.eq, l.de, v.de)
        }
        var dia = 0
        val semis: List<Pair<Lado, Lado>>
        if (tipo == TipoTorneo.Mundial) {
            val grupos = gruposDe(sorteo)
            while (dia < (if (sorteo.size == 5) 5 else 3)) {
                for ((g, l) in grupos) VUELTA.getValue(l.size)[dia].forEach { (a, b) ->
                    poner("G$g${r.count { it.grupo == g } + 1}", "Grupo $g", dia, eq(l[a]), eq(l[b]), g)
                }
                dia++
            }
            if (sorteo.size <= 5) {
                // Un solo grupo: 1º y 2º van directo a la final; 3º y 4º, por el tercer lugar
                if (tercerLugar) poner("T", TERCERO, dia, de("3A"), de("4A"))
                poner("F", FINAL, dia, de("1A"), de("2A"))
                return r
            }
            semis = when (sorteo.size) {
                6, 7, 8 -> listOf(de("1A") to de("2B"), de("1B") to de("2A"))
                9 -> listOf(de("M1") to de("M2"), de("M3") to de("M4"))
                else -> {
                    listOf("1A" to "T1", "2B" to "2C", "1C" to "T2", "1B" to "2A")
                        .forEachIndexed { i, (a, b) -> poner("C${i + 1}", CUARTOS, dia, de(a), de(b)) }
                    dia++
                    listOf(de("G:C1") to de("G:C2"), de("G:C3") to de("G:C4"))
                }
            }
        } else if (sorteo.size == 4) {
            semis = listOf(eq(sorteo[0]) to eq(sorteo[3]), eq(sorteo[1]) to eq(sorteo[2]))
        } else {
            // Cuadro fijo: 1º-8º, 4º-5º, 2º-7º, 3º-6º del sorteo; si falta el rival, pasa directo a semifinales
            var c = 0
            val lados = listOf(0 to 7, 3 to 4, 1 to 6, 2 to 5).map { (a, b) ->
                if (b > sorteo.lastIndex) eq(sorteo[a])
                else {
                    c++
                    poner("C$c", CUARTOS, 0, eq(sorteo[a]), eq(sorteo[b]))
                    de("G:C$c")
                }
            }
            semis = listOf(lados[0] to lados[1], lados[2] to lados[3])
            dia++
        }
        semis.forEachIndexed { i, (a, b) -> poner("S${i + 1}", SEMIS, dia, a, b) }
        dia++
        if (tercerLugar) poner("T", TERCERO, dia, de("P:S1"), de("P:S2"))
        poner("F", FINAL, dia, de("G:S1"), de("G:S2"))
        return r
    }

    /** Texto de un lado que todavía no tiene equipo: 'G:C1' → «Ganador C1». */
    fun etiquetaOrigen(o: String?): String = when {
        o.isNullOrEmpty() -> "Por definir"
        o.startsWith("G:") -> "Ganador ${o.drop(2)}"
        o.startsWith("P:") -> "Perdedor ${o.drop(2)}"
        o[0] == 'T' -> "Mejor 3º"
        o[0] == 'M' -> if (o == "M2") "Mejor 2º" else "1º de grupo"
        else -> "${o[0]}º ${o[1]}"
    }

    // ---------- Horarios propios ----------

    /** Horarios de liga de esa cancha que no se podrían usar si el torneo juega a esa [hora]. */
    fun bloqueaLiga(fecha: String, hora: String, esquema: Map<String, List<String>>): List<String> =
        esquema[diaDeFecha(fecha)].orEmpty().filter { chocanHoras(it, hora) }

    /** Lo que ya hay ese día en la cancha, en minutos. */
    data class Ocupado(val ini: Int, val fin: Int, val texto: String)

    /**
     * Motivo por el que no se puede agregar ese horario, o null. [ocupado]: partidos publicados y rentas de ese día.
     * [ahora]: "2027-01-15 09:30".
     */
    fun errorHorario(horarios: List<String>, fecha: String, hora: String, ocupado: List<Ocupado> = emptyList(), ahora: String = ""): String? {
        if (!RE_FECHA.matches(fecha)) return "Elige el día."
        if (!RE_HORA.matches(hora)) return "Escribe una hora."
        if ("$fecha $hora" <= ahora) return "Ese horario ya pasó."
        val ini = minutos(hora)
        if (ini + DURACION_MIN > 1440) return "El partido terminaría después de medianoche."
        val dia = LocalDate.parse(fecha)
        if (horarios.any { abs(ChronoUnit.DAYS.between(LocalDate.parse(it.take(10)), dia)) > 6 }) return "Estos torneos duran una semana cuando mucho."
        horarios.firstOrNull { it.startsWith(fecha) && chocanHoras(it.drop(11), hora) }
            ?.let { return "Choca con tu horario de las ${it.drop(11)}: cada juego dura $DURACION_MIN minutos." }
        return ocupado.firstOrNull { ini < it.fin && it.ini < ini + DURACION_MIN }?.let { "Choca con ${it.texto}." }
    }

    /** Equipos que podrían jugar ese partido (para no empalmar a sus jugadores mientras no se define). */
    fun posibles(partidos: List<PartidoCorto>, id: String): List<String> {
        val p = partidos.firstOrNull { it.id == id } ?: return emptyList()
        fun lado(equipo: String?, o: String?): List<String> = when {
            equipo != null -> listOf(equipo)
            o == null -> emptyList()
            o.getOrNull(1) == ':' -> posibles(partidos, o.drop(2))
            else -> {
                val g = RE_LUGAR.find(o)?.groupValues?.get(1)
                partidos.filter { it.grupo != null && (g == null || it.grupo == g) }.flatMap { listOfNotNull(it.local, it.visitante) }
            }
        }
        return (lado(p.local, p.deLocal) + lado(p.visitante, p.deVisitante)).distinct()
    }

    private fun porRonda(partidos: List<PartidoCorto>) = partidos.groupBy { it.dia }.toSortedMap().values.toList()

    /** El Mundial puede jugar varias rondas el mismo día; en eliminación directa va una ronda por día. */
    private fun esMundial(partidos: List<PartidoCorto>) = partidos.any { it.grupo != null }

    /** Lo que hace falta de horarios: "3 días con 4, 2 y 2 partidos, en ese orden" o "16 horarios en 2 días o más". */
    fun textoNecesita(partidos: List<PartidoCorto>): String {
        if (esMundial(partidos)) return "${partidos.size} horarios en 2 días o más"
        val c = porRonda(partidos).map { it.size }
        return "${c.size} días con ${c.dropLast(1).joinToString(", ")} y ${c.last()} partidos, en ese orden"
    }

    /** [seguidos]: a algún equipo le pueden tocar dos partidos sin descanso. */
    data class Programa(val partidos: List<PartidoCorto> = emptyList(), val error: String? = null, val seguidos: Boolean = false)

    /**
     * Pone fecha y hora a todos los partidos, cada ronda después de la anterior. Lo mejor es una ronda por día (un partido
     * por equipo al día). Si en el Mundial no hay tantos días, junta las menos rondas posibles por día, y si ni así, parte
     * una ronda entre dos días; mientras se pueda, cada equipo descansa al menos un partido entre sus juegos del mismo día.
     * [ocupados]: horario → equipos con jugadores que a esa hora juegan en otra cancha.
     */
    fun programar(partidos: List<PartidoCorto>, horarios: List<String>, ocupados: Map<String, List<String>> = emptyMap()): Programa {
        val rondas = porRonda(partidos)
        val orden = horarios.sorted()
        val dias = orden.map { it.take(10) }.distinct().size
        val nopueden = ocupados.mapValues { (_, l) -> l.map(::clave).toSet() }
        val quienes = partidos.associate { p -> p.id to posibles(partidos, p.id).map(::clave).toSet() }
        fun libre(p: PartidoCorto, h: String) = quienes.getValue(p.id).none { it in nopueden[h].orEmpty() }
        val mundial = esMundial(partidos)
        repartir(rondas, orden, 1) { p, h, _ -> libre(p, h) }?.let { return Programa(it) }
        if (mundial && dias >= 2) for (descanso in listOf(true, false)) {
            val cabe = { p: PartidoCorto, h: String, puestos: List<PartidoCorto> ->
                libre(p, h) && (!descanso || puestos.none { x ->
                    x.fecha == h.take(10) && abs(minutos(x.hora) - minutos(h.drop(11))) < 2 * DURACION_MIN &&
                        quienes.getValue(x.id).any { it in quienes.getValue(p.id) }
                })
            }
            for (porDia in 2 until rondas.size) repartir(rondas, orden, porDia, cabe)?.let { return Programa(it, seguidos = !descanso) }
            repartir(rondas, orden, 0, cabe)?.let { return Programa(it, seguidos = !descanso) }
        }
        val alcanzan = if (mundial) dias >= 2 && orden.size >= partidos.size else repartir(rondas, orden, 1) { _, _, _ -> true } != null
        return Programa(
            error = "Faltan horarios: se necesitan ${textoNecesita(partidos)}." +
                if (alcanzan) " Algunos horarios no se pueden usar porque hay jugadores que juegan en otra cancha a esa hora." else "",
        )
    }

    /** Cada ronda lo más pronto posible: completa en un día con [porDia] rondas cuando mucho, o partida entre días si es 0. */
    private fun repartir(
        rondas: List<List<PartidoCorto>>, horarios: List<String>, porDia: Int, cabe: (PartidoCorto, String, List<PartidoCorto>) -> Boolean,
    ): List<PartidoCorto>? {
        val puestos = mutableListOf<PartidoCorto>()
        val fechas = horarios.map { it.take(10) }.distinct()
        val enDia = mutableMapOf<String, Int>()
        var ultimo = ""
        for (ronda in rondas) {
            val quedan = horarios.filter { it > ultimo }
            val tramos = if (porDia > 0) fechas.filter { (enDia[it] ?: 0) < porDia }.map { f -> quedan.filter { it.startsWith(f) } } else listOf(quedan)
            val va = tramos.firstNotNullOfOrNull { libres ->
                (ronda.size..libres.size).firstNotNullOfOrNull { n -> acomodar(ronda, libres.take(n)) { p, h -> cabe(p, h, puestos) } }
            } ?: return null
            puestos += va
            ultimo = va.maxOf { it.horario }
            enDia[ultimo.take(10)] = (enDia[ultimo.take(10)] ?: 0) + 1
        }
        return puestos
    }

    private fun acomodar(ronda: List<PartidoCorto>, libres: List<String>, cabe: (PartidoCorto, String) -> Boolean): List<PartidoCorto>? {
        val dueno = mutableMapOf<String, Int>()
        fun intentar(i: Int, vis: MutableSet<String>): Boolean {
            for (h in libres) {
                if (h in vis || !cabe(ronda[i], h)) continue
                vis += h
                val d = dueno[h]
                if (d == null || intentar(d, vis)) { dueno[h] = i; return true }
            }
            return false
        }
        // De atrás para adelante: cada uno empuja a los siguientes, así el primero queda a la primera hora y la final al último
        for (i in ronda.indices.reversed()) if (!intentar(i, mutableSetOf())) return null
        val horas = dueno.entries.associate { (h, i) -> i to h }
        return ronda.mapIndexed { i, p -> p.en(horas.getValue(i)) }
    }

    /**
     * Motivo por el que [id] no se puede mover a ese horario, o null. Cada ronda va después de la anterior
     * (en eliminación directa, en otro día). Si el horario lo tiene otro partido de la misma ronda sin jugar, se intercambian. [jugados]: ids ya jugados.
     */
    fun errorMover(partidos: List<PartidoCorto>, id: String, horario: String, jugados: Set<String> = emptySet()): String? {
        val p = partidos.firstOrNull { it.id == id } ?: return "No se encontró el partido."
        if (id in jugados) return "Ese partido ya se jugó."
        if (partidos.any { it.id != id && it.horario == horario && (it.dia != p.dia || it.id in jugados) }) return "Ese horario ya tiene partido."
        val mundial = esMundial(partidos)
        val va = if (mundial) horario else horario.take(10)
        fun de(x: PartidoCorto) = if (mundial) x.horario else x.fecha
        if (partidos.any { (it.dia < p.dia && de(it) >= va) || (it.dia > p.dia && de(it) <= va) }) return "Ahí no se puede: cada ronda va después de la anterior."
        return null
    }

    fun moverPartido(partidos: List<PartidoCorto>, id: String, horario: String): List<PartidoCorto> {
        val actual = partidos.firstOrNull { it.id == id } ?: return partidos
        return partidos.map {
            when {
                it.id == id -> it.en(horario)
                it.horario == horario -> it.en(actual.horario)
                else -> it
            }
        }
    }

    private fun mismoCruce(a: PartidoCorto, b: PartidoCorto) = a.id == b.id && clave(a.local) == clave(b.local) && clave(a.visitante) == clave(b.visitante)

    /** El sorteo con los equipos que hay ahora: conserva el orden, quita los que salieron y agrega al final los nuevos. */
    fun ajustarSorteo(sorteo: List<String>, equipos: List<String>): List<String> {
        val l = sorteo.filter { n -> equipos.any { mismo(it, n) } }
        return l + equipos.filter { e -> l.none { mismo(it, e) } }
    }

    /**
     * Lo que se guarda en torneos/{id}.corto: [nuevo] es lo editado y [servidor] lo que hay (con los equipos ya
     * renombrados). Con partidos jugados el sorteo ya no cambia y los jugados conservan su horario. Sigue publicado solo si
     * nada cambió.
     */
    fun guardarCorto(servidor: Corto?, nuevo: Corto, games: List<Game> = emptyList()): Corto {
        val jugados = games.mapNotNull { it.corto }.toSet()
        val antes = servidor?.partidos.orEmpty()
        if (jugados.isNotEmpty() && (antes.size != nuevo.partidos.size || antes.indices.any { !mismoCruce(antes[it], nuevo.partidos[it]) })) {
            error("Este torneo ya tiene partidos jugados: el sorteo y los equipos ya no se pueden cambiar.")
        }
        val partidos = nuevo.partidos.mapIndexed { i, p -> if (p.id in jugados) p.en(antes[i].horario) else p }
        val igual = partidos.size == antes.size && partidos.indices.all { mismoCruce(partidos[it], antes[it]) && partidos[it].horario == antes[it].horario }
        return nuevo.copy(partidos = partidos, publicado = servidor?.publicado == true && igual && partidos.isNotEmpty(), semanas = servidor?.semanas.orEmpty())
    }

    /** El corto con los equipos renombrados. [nombre]: nombre viejo → nuevo. */
    fun renombrarCorto(corto: Corto, nombre: (String) -> String) = corto.copy(
        sorteo = corto.sorteo.map(nombre),
        partidos = corto.partidos.map { it.copy(local = it.local?.let(nombre), visitante = it.visitante?.let(nombre)) },
    )

    // ---------- Resultados: grupos, clasificados y llave ----------

    private val porNombre: Comparator<String> = Collator.getInstance(Locale.forLanguageTag("es")).let { c -> Comparator { a, b -> c.compare(a, b) } }

    /** Tabla de un grupo con sus partidos jugados (mismos puntos y desempates que la tabla de la liga). */
    fun tablaGrupo(t: Torneo, grupo: String): List<TablaPosiciones.Fila> {
        val partidos = t.corto?.partidos.orEmpty().filter { it.grupo == grupo }
        val ids = partidos.map { it.id }.toSet()
        val filas = partidos.flatMap { listOfNotNull(it.local, it.visitante) }.distinct().map { TablaPosiciones.Fila(it) }.toMutableList()
        for (g in t.games) {
            if (g.corto !in ids) continue
            for ((lado, pro, contra) in listOf(Triple(g.local, g.local.goles, g.visitor.goles), Triple(g.visitor, g.visitor.goles, g.local.goles))) {
                val i = filas.indexOfFirst { mismo(it.nombre, lado.nombre) }
                if (i < 0) continue
                val f = filas[i]
                val pts = when {
                    pro > contra -> 3
                    pro < contra -> 0
                    mismo(g.ganadorShootouts, lado.nombre) || g.empateDesempate -> 2
                    else -> 1
                }
                filas[i] = f.copy(pj = f.pj + 1, pts = f.pts + pts, gf = f.gf + pro, gc = f.gc + contra)
            }
        }
        return filas.sortedWith(
            compareByDescending<TablaPosiciones.Fila> { it.pts }.thenByDescending { it.dg }.thenByDescending { it.gf }.thenBy(porNombre) { it.nombre },
        )
    }

    data class Grupo(val grupo: String, val tabla: List<TablaPosiciones.Fila>, val terminado: Boolean)

    /** Las tablas de los grupos de un Mundial. */
    fun tablasGrupos(t: Torneo): List<Grupo> {
        val partidos = t.corto?.partidos.orEmpty()
        val jugados = t.games.mapNotNull { it.corto }.toSet()
        return partidos.mapNotNull { it.grupo }.distinct().sorted()
            .map { g -> Grupo(g, tablaGrupo(t, g), partidos.all { it.grupo != g || it.id in jugados }) }
    }

    /** Los de distintos grupos se comparan por partido jugado (los grupos pueden ser de 3 y de 4); si empatan, por orden de grupo. */
    private val porPartido = Comparator<Pair<String, TablaPosiciones.Fila>> { (ga, a), (gb, b) ->
        fun c(x: Int, y: Int) = y * a.pj - x * b.pj
        listOf(c(a.pts, b.pts), c(a.dg, b.dg), c(a.gf, b.gf)).firstOrNull { it != 0 } ?: ga.compareTo(gb)
    }

    /** Equipo de cada lugar ya definido: '1A' → TIGRES, 'T1' → … Los terceros y segundos, solo al terminar todos los grupos. */
    private fun lugares(t: Torneo): Map<String, String> {
        val grupos = tablasGrupos(t)
        val r = mutableMapOf<String, String>()
        for (g in grupos) if (g.terminado) g.tabla.take(4).forEachIndexed { i, f -> r["${i + 1}${g.grupo}"] = f.nombre }
        if (grupos.size != 3 || !grupos.all { it.terminado }) return r
        fun mejores(lugar: Int) = grupos.map { it.grupo to it.tabla[lugar] }.sortedWith(porPartido)
        if (t.corto?.sorteo?.size == 9) {
            // El mejor 2º va contra el 1º de A (o el de B si salió del grupo A); los otros dos primeros, entre sí
            val s = mejores(1).first()
            val rival = if (s.first == "A") "B" else "A"
            val otros = LETRAS.map { it.toString() }.filter { it != rival }
            r["M1"] = r.getValue("1$rival"); r["M2"] = s.second.nombre
            r["M3"] = r.getValue("1${otros[0]}"); r["M4"] = r.getValue("1${otros[1]}")
        } else {
            // 1ºA y 1ºC reciben a los dos mejores terceros sin repetir rival de su grupo
            val dos = mejores(2).take(2)
            val paraA = dos.firstOrNull { it.first == "C" } ?: dos.first { it.first == "B" }
            r["T1"] = paraA.second.nombre
            r["T2"] = dos.first { it !== paraA }.second.nombre
        }
        return r
    }

    /** Un partido con sus equipos ya definidos (null si falta alguno) y su resultado. [marcador]: local a visitante. */
    data class Resuelto(
        val partido: PartidoCorto,
        val local: String?,
        val visitante: String?,
        val jugado: Boolean,
        val ganador: String?,
        val marcador: Pair<Int, Int>?,
    ) {
        val id get() = partido.id
        val ronda get() = partido.ronda
        val dia get() = partido.dia
        val grupo get() = partido.grupo
        val fecha get() = partido.fecha
        val hora get() = partido.hora
        val textoLocal get() = local ?: etiquetaOrigen(partido.deLocal)
        val textoVisitante get() = visitante ?: etiquetaOrigen(partido.deVisitante)
        val definido get() = local != null && visitante != null
    }

    fun resolver(t: Torneo): List<Resuelto> {
        val juegos = t.games.filter { it.corto != null }.associateBy { it.corto }
        val lug = lugares(t)
        val hechos = mutableMapOf<String, Resuelto>()
        fun lado(equipo: String?, o: String?): String? {
            if (equipo != null || o == null) return equipo
            if (o.getOrNull(1) != ':') return lug[o]
            val d = hechos[o.drop(2)]
            val ganador = d?.ganador ?: return null
            return if (o[0] == 'G') ganador else if (mismo(ganador, d.local)) d.visitante else d.local
        }
        return t.corto?.partidos.orEmpty().map { p ->
            val local = lado(p.local, p.deLocal)
            val g = juegos[p.id]
            Resuelto(
                p, local, lado(p.visitante, p.deVisitante), g != null, g?.ganador,
                g?.let { if (mismo(it.local.nombre, local)) it.local.goles to it.visitor.goles else it.visitor.goles to it.local.goles },
            ).also { hechos[p.id] = it }
        }
    }

    /** Llave con el formato de configLiguilla (la leen la web, la TV, Inicio y el Salón), o null si aún no empieza. */
    fun llaveDe(t: Torneo): ConfigLiguilla? {
        val todos = resolver(t)
        val llave = todos.filter { it.grupo == null && it.id != "T" }
        if (llave.isEmpty() || !(t.corto?.publicado == true || todos.any { it.jugado }) || todos.any { it.grupo != null && !it.jugado }) return null
        fun cruce(p: Resuelto) = Cruce(p.textoLocal, p.textoVisitante, p.ganador)
        fun equipos(l: List<Resuelto>) = l.flatMap { listOfNotNull(it.local, it.visitante) }.distinct()
        fun deRonda(o: String?) = o?.getOrNull(1) == ':'
        val actual = (llave.firstOrNull { it.ganador == null } ?: llave.last()).ronda
        val ultimo = t.games.filter { it.corto.orEmpty().startsWith("G") }.mapNotNull { it.timestamp }.maxOrNull()
        return ConfigLiguilla(
            rondaActual = actual,
            equiposEnJuego = equipos(llave.filter { it.ronda == actual }),
            equiposClasificados = equipos(llave.filter { !deRonda(it.partido.deLocal) || !deRonda(it.partido.deVisitante) }),
            rondas = llave.groupBy { it.ronda }.mapValues { (_, l) -> Ronda(l.map(::cruce)) },
            // Los partidos de grupos no cuentan en la llave aunque se repita el cruce
            fechaInicio = ultimo?.let { runCatching { Instant.parse(it).plusMillis(1).toString() }.getOrNull() },
            tercerLugar = todos.firstOrNull { it.id == "T" }?.let(::cruce),
        )
    }

    /** Equipos que ya pasaron a las eliminatorias de un Mundial (vacío mientras no terminen los grupos). */
    fun clasificados(t: Torneo): List<String> = llaveDe(t)?.equiposClasificados.orEmpty()

    /** El torneo con su llave calculada. Los de liga, los inactivos y los que ya tienen campeón se regresan tal cual. */
    fun conLlave(t: Torneo): Torneo {
        if (!esCorto(t) || t.status == TorneoStatus.Inactivo || t.configLiguilla?.campeon != null) return t
        val llave = llaveDe(t)
        return t.copy(status = if (llave != null) TorneoStatus.Liguilla else TorneoStatus.Activo, configLiguilla = llave)
    }

    data class Cierre(val error: String? = null, val campeon: String = "", val config: ConfigLiguilla? = null, val faltaTercero: Boolean = false)

    /** Para cerrar el torneo: el error, o el campeón con su llave. */
    fun cerrar(t: Torneo): Cierre {
        t.configLiguilla?.campeon?.let { return Cierre("El torneo ya terminó. Campeón: $it") }
        val todos = resolver(t)
        val llave = llaveDe(t)
        val campeon = todos.firstOrNull { it.id == "F" }?.ganador
        if (llave == null || campeon == null) return Cierre("Falta jugar la final.")
        return Cierre(
            campeon = campeon, config = llave.copy(equiposEnJuego = listOf(campeon), campeon = campeon),
            faltaTercero = todos.any { it.id == "T" && !it.jugado },
        )
    }

    /** true si en ese partido no se permite quedar empatados tras el desempate (todo menos la fase de grupos). */
    fun exigeGanador(corto: String?) = !corto.isNullOrEmpty() && !corto.startsWith("G")

    // ---------- Jornadas semanales ----------

    private fun enJornada(t: Torneo, p: Resuelto, key: String) = PartidoSemana(
        key = key, local = p.textoLocal, visitor = p.textoVisitante, torneoId = t.id, nombreTorneo = "${t.nombre} - ${p.ronda}",
        status = if (p.jugado) "finalizado" else null, corto = p.id, porDefinir = !p.definido,
    )

    /** Sus partidos por semana: '2027-W3' → { 'Viernes-10:00' → partido }. */
    fun porSemana(t: Torneo): Map<String, Map<String, PartidoSemana>> =
        resolver(t).filter { it.fecha.isNotEmpty() }.groupBy { semanaDeFecha(it.fecha) }
            .mapValues { (_, l) -> l.associate { p -> claveJornada(p.fecha, p.hora).let { it to enJornada(t, p, it) } } }

    private fun esSuyo(p: PartidoSemana, torneoId: String) = p.corto != null && p.torneoId == torneoId
    private fun texto(clave: String) = clave.replaceFirst('-', ' ')

    /** ¿«Viernes-17:00» y «Viernes-17:30» se enciman? */
    fun clavesChocan(a: String, b: String) = Horarios.diaDe(a) == Horarios.diaDe(b) && chocanHoras(Horarios.horaDe(a), Horarios.horaDe(b))

    /**
     * Revisa que los [nuevos] partidos del torneo no caigan encima de otro de la jornada publicada ([partidos]).
     * Lanza un error si alguno cae.
     */
    fun revisarEnJornada(partidos: Map<String, PartidoSemana>, nuevos: Set<String>, torneoId: String) {
        val otros = partidos.filterValues { !esSuyo(it, torneoId) }.keys
        for (k in nuevos) otros.firstOrNull { clavesChocan(it, k) }?.let { error("${texto(k)} choca con otro partido ya publicado (${texto(it)}).") }
    }

    /** La jornada publicada con los partidos del torneo cambiados por [nuevos]. Lanza un error si alguno cae encima de otro partido. */
    fun ponerEnJornada(partidos: Map<String, PartidoSemana>, nuevos: Map<String, PartidoSemana>, torneoId: String): Map<String, PartidoSemana> {
        revisarEnJornada(partidos, nuevos.keys, torneoId)
        return partidos.filterValues { !esSuyo(it, torneoId) } + nuevos
    }

    /** Partidos del tablero de Jornada cuando llega lo publicado: los de torneos cortos siempre son los del servidor. */
    fun conCortos(tablero: Map<String, PartidoSemana>, servidor: Map<String, PartidoSemana>) =
        tablero.filterValues { it.corto == null } + servidor.filterValues { it.corto != null }

    /**
     * Lo que publica Jornada: los partidos de liga del tablero y, tal como están en el servidor, los de torneos cortos
     * (Jornada nunca los cambia ni los borra). Lanza un error si uno de liga quedó encima de uno de ellos.
     */
    fun conservarCortos(tablero: Map<String, PartidoSemana>, servidor: Map<String, PartidoSemana>): Map<String, PartidoSemana> {
        val cortos = servidor.filterValues { it.corto != null }
        val liga = tablero.filterValues { it.corto == null }
        for ((k, p) in liga) {
            if (p.finalizado) continue
            val c = cortos.keys.firstOrNull { clavesChocan(it, k) } ?: continue
            error("${texto(k)} ya está apartado por ${cortos.getValue(c).nombreTorneo}. Quita ese partido y vuelve a publicar.")
        }
        return liga + cortos
    }

    /** Horarios de liga ([claves]) que no se pueden usar porque un torneo corto juega encima: clave → 'Viernes-17:00'. */
    fun bloqueadosPorCortos(partidos: Map<String, PartidoSemana>, claves: Collection<String>): Map<String, String> {
        val cortos = partidos.filterValues { it.corto != null }.keys
        return buildMap { for (k in claves) cortos.firstOrNull { clavesChocan(it, k) }?.let { put(k, it) } }
    }

    /** Tras un resultado: partidos de una jornada cuyos equipos ya se definieron (clave → partido como queda). */
    fun porActualizar(partidos: Map<String, PartidoSemana>, t: Torneo): Map<String, PartidoSemana> {
        val suyos = resolver(t).associateBy { it.id }
        return buildMap {
            for ((k, p) in partidos) {
                if (!esSuyo(p, t.id) || p.finalizado) continue
                val s = suyos[p.corto] ?: continue
                val n = p.copy(local = s.textoLocal, visitor = s.textoVisitante, porDefinir = !s.definido)
                if (n != p) put(k, n)
            }
        }
    }

    /** Días que se muestran de una semana: el domingo (primer día) solo si tiene partidos. */
    fun diasConPartidos(partidos: Map<String, PartidoSemana>, dias: List<String> = Horarios.dias): List<String> =
        if (partidos.keys.any { it.startsWith("${Horarios.DOMINGO}-") }) listOf(Horarios.DOMINGO) + dias else dias

    /** Horas de un día: las del esquema y las que solo tienen los torneos cortos, en orden. */
    fun horasDelDia(partidos: Map<String, PartidoSemana>, dia: String, esquema: Map<String, List<String>> = Horarios.esquema): List<String> =
        (esquema[dia].orEmpty() + partidos.keys.filter { Horarios.diaDe(it) == dia }.map { Horarios.horaDe(it) }).distinct().sorted()
}
