package com.blacklabs.cantera.admin.data

import com.blacklabs.cantera.admin.domain.PartidosCompactos
import com.blacklabs.cantera.admin.domain.TorneoCorto
import java.text.Normalizer
import java.time.LocalDate

/*
 * Modelos de la app. Se leen y escriben a mano desde/hacia Map<String, Any?>
 * para respetar exactamente el formato que ya usa la web en Firestore.
 */

enum class TorneoStatus(val value: String, val label: String) {
    Activo("activo", "Activo"),
    Inactivo("inactivo", "Inactivo"),
    Liguilla("liguilla", "Liguilla");

    companion object {
        fun from(value: String?) = entries.firstOrNull { it.value == value } ?: Activo
    }
}

/** Campo `tipo` en Firestore; los de liga no lo traen. Los otros dos son torneos cortos (ver domain/TorneoCorto.kt). */
enum class TipoTorneo(val value: String, val label: String) {
    Liga("liga", "Liga"),
    Directa("directa", "Eliminación directa"),
    Mundial("mundial", "Mundial");

    companion object {
        fun from(value: String?) = entries.firstOrNull { it.value == value } ?: Liga
    }
}

// ---------- Jugadores (colección jugadores) ----------

/**
 * Jugador registrado. Las estadísticas se acumulan solas:
 * partidos, goles y faltas al finalizar cada partido; torneos, campeonatos y
 * veces campeón goleador al cerrar la final de un torneo.
 */
data class Jugador(
    val id: String,
    val nombre: String,
    /** Solo el año: por privacidad no se guarda la fecha completa. */
    val anioNacimiento: Int? = null,
    val partidos: Int = 0,
    val goles: Int = 0,
    val faltas: Int = 0,
    val torneos: Int = 0,
    val campeonatos: Int = 0,
    val campeonGoleador: Int = 0,
    /** Veces elegido jugador del partido (MVP) por el árbitro. */
    val mvp: Int = 0,
    /** El documento aún trae la fecha completa (formato anterior): la app la borra al sincronizar. */
    val tieneFechaCompleta: Boolean = false,
) {
    val busqueda = normalizarNombre(nombre)

    /** Edad que cumple este año (con solo el año no se sabe si ya pasó su cumpleaños). */
    val edad: Int?
        get() = anioNacimiento?.let { LocalDate.now().year - it }

    /** Como `LIKE '%texto%'` de SQL: cada palabra buscada debe aparecer en el nombre, sin importar acentos. */
    fun coincide(texto: String): Boolean {
        val palabras = normalizarNombre(texto).split(' ').filter { it.isNotEmpty() }
        return palabras.all { it in busqueda }
    }
}

/**
 * Lo que la web pública muestra de un jugador (en `resumen/jugadores_N`, la parte que le toca según su
 * id, ver PartesJugadores). Los números van como Long, igual que los devuelve Firestore.
 */
fun Jugador.resumenWeb(): Map<String, Any?> = buildMap {
    put("nombre", nombre)
    anioNacimiento?.let { put("anioNacimiento", it.toLong()) }
    put("partidos", partidos.toLong())
    put("goles", goles.toLong())
    put("faltas", faltas.toLong())
    put("torneos", torneos.toLong())
    put("campeonatos", campeonatos.toLong())
    put("campeonGoleador", campeonGoleador.toLong())
    put("mvp", mvp.toLong())
}

/** Cuánto sumar a las estadísticas de un jugador. */
data class SumaStats(
    val partidos: Int = 0,
    val goles: Int = 0,
    val faltas: Int = 0,
    val torneos: Int = 0,
    val campeonatos: Int = 0,
    val campeonGoleador: Int = 0,
    val mvp: Int = 0,
) {
    operator fun plus(o: SumaStats) = SumaStats(
        partidos + o.partidos, goles + o.goles, faltas + o.faltas,
        torneos + o.torneos, campeonatos + o.campeonatos, campeonGoleador + o.campeonGoleador,
        mvp + o.mvp,
    )

    /** Solo los campos que cambian. */
    fun campos(): Map<String, Int> = mapOf(
        "partidos" to partidos, "goles" to goles, "faltas" to faltas,
        "torneos" to torneos, "campeonatos" to campeonatos, "campeonGoleador" to campeonGoleador, "mvp" to mvp,
    ).filterValues { it != 0 }
}

/** Mayúsculas, sin acentos y con un solo espacio entre palabras ("José  pérez" → "JOSE PEREZ"). */
fun normalizarNombre(texto: String): String =
    Normalizer.normalize(texto.trim().uppercase(), Normalizer.Form.NFD)
        .replace(Regex("\\p{M}"), "")
        .replace(Regex("\\s+"), " ")

/** Jugador dentro de la plantilla de un equipo. Las plantillas viejas solo traen el nombre (sin [jugadorId]). */
data class JugadorEquipo(val nombre: String, val jugadorId: String? = null) {
    fun toMap(): Map<String, Any?> = buildMap {
        put("nombre", nombre)
        if (jugadorId != null) put("jugadorId", jugadorId)
    }
}

data class Equipo(
    val nombre: String,
    val jugadores: List<JugadorEquipo> = emptyList(),
) {
    fun toMap(): Map<String, Any?> = mapOf("nombre" to nombre, "jugadores" to jugadores.map { it.toMap() })
}

data class Torneo(
    val id: String,
    val nombre: String,
    val status: TorneoStatus,
    val equipos: List<Equipo>,
    val horariosPermitidos: List<String>,
    val games: List<Game>,
    val configLiguilla: ConfigLiguilla?,
    /** Campo `cancha` en Firestore; los torneos viejos no lo traen y son de fútbol rápido. */
    val canchaId: String = Cancha.RAPIDO,
    /** Inscripción y arbitraje por partido (campo `cuotas`; ver COBROS.md). */
    val cuotas: CuotasTorneo = CuotasTorneo(),
    /** Último día ("2026-12-01") para agregar jugadores a las plantillas; null = sin límite. */
    val limiteRefuerzos: String? = null,
    val tipo: TipoTorneo = TipoTorneo.Liga,
    /** Sorteo, horarios propios y calendario; solo en torneos cortos. */
    val corto: Corto? = null,
) {
    val cancha get() = Canchas.de(canchaId)
}

// ---------- Torneos cortos (torneos/{id}.corto) ----------

/** Partido del calendario de un torneo corto. [dia]: orden de la ronda. Sin equipo todavía, [deLocal]/[deVisitante] dicen de dónde sale. */
data class PartidoCorto(
    val id: String,
    val ronda: String,
    val dia: Int,
    val grupo: String? = null,
    val local: String? = null,
    val visitante: String? = null,
    val deLocal: String? = null,
    val deVisitante: String? = null,
    val fecha: String = "",
    val hora: String = "",
) {
    /** "2027-01-15 10:00". */
    val horario get() = "$fecha $hora"
    fun en(horario: String) = copy(fecha = horario.take(10), hora = horario.drop(11))

    fun toMap(): Map<String, Any?> = buildMap {
        put("id", id); put("ronda", ronda); put("dia", dia)
        if (grupo != null) put("grupo", grupo)
        put("local", local); put("visitante", visitante)
        if (deLocal != null) put("deLocal", deLocal)
        if (deVisitante != null) put("deVisitante", deVisitante)
        put("fecha", fecha); put("hora", hora)
    }
}

data class Corto(
    val sorteo: List<String> = emptyList(),
    val tercerLugar: Boolean = false,
    /** "2027-01-15 10:00", en orden. */
    val horarios: List<String> = emptyList(),
    val partidos: List<PartidoCorto> = emptyList(),
    val publicado: Boolean = false,
    /** Semanas ("2027-W3") en cuyas jornadas está publicado. */
    val semanas: List<String> = emptyList(),
) {
    fun toMap(): Map<String, Any?> = mapOf(
        "sorteo" to sorteo, "tercerLugar" to tercerLugar, "horarios" to horarios,
        "partidos" to partidos.map { it.toMap() }, "publicado" to publicado, "semanas" to semanas,
    )
}

// ---------- Partidos jugados (torneos/{id}.games) ----------

/** [rojas]: 1 si lo expulsaron (ver domain/Suspensiones.kt); los partidos viejos no traen el campo. */
data class GamePlayer(
    val nombre: String,
    val goles: Int = 0,
    val faltas: Int = 0,
    val jugadorId: String? = null,
    val rojas: Int = 0,
) {
    fun toMap(): Map<String, Any?> = buildMap {
        put("nombre", nombre)
        if (goles > 0) put("goles", goles)
        if (faltas > 0) put("faltas", faltas)
        if (rojas > 0) put("rojas", rojas)
        if (jugadorId != null) put("jugadorId", jugadorId)
    }
}

data class GameTeam(val nombre: String, val jugadores: List<GamePlayer>) {
    val goles get() = jugadores.sumOf { it.goles }
    fun toMap(): Map<String, Any?> = mapOf("nombre" to nombre, "jugadores" to jugadores.map { it.toMap() })
}

/** Jugador del partido (MVP) que elige el árbitro al finalizar. */
data class GameMvp(val nombre: String, val equipo: String, val jugadorId: String? = null) {
    fun toMap(): Map<String, Any?> = buildMap {
        put("nombre", nombre)
        put("equipo", equipo)
        if (jugadorId != null) put("jugadorId", jugadorId)
    }
}

data class Game(
    val local: GameTeam,
    val visitor: GameTeam,
    val ganadorShootouts: String? = null,
    val timestamp: String? = null,
    val mvp: GameMvp? = null,
    /**
     * Empataron y siguieron empatados después del desempate (shootouts o penales): 2 puntos para cada
     * equipo (campo `empateDesempate`). Sin el campo, un empate sin ganador de desempate es de datos viejos.
     */
    val empateDesempate: Boolean = false,
    /** Id del partido en el calendario de su torneo corto ("GA1", "C2", "F"). */
    val corto: String? = null,
) {
    /** Ganador por goles o, si hubo empate, por el desempate de la cancha (shootouts o penales). */
    val ganador: String?
        get() = when {
            local.goles > visitor.goles -> local.nombre
            visitor.goles > local.goles -> visitor.nombre
            else -> ganadorShootouts
        }

    fun involucra(a: String, b: String) =
        (local.nombre == a && visitor.nombre == b) || (local.nombre == b && visitor.nombre == a)

    fun toMap(): Map<String, Any?> = buildMap {
        put("timestamp", timestamp)
        put("local", local.toMap())
        put("visitor", visitor.toMap())
        if (ganadorShootouts != null) put("ganadorShootouts", ganadorShootouts)
        if (mvp != null) put("mvp", mvp.toMap())
        if (empateDesempate) put("empateDesempate", true)
        if (corto != null) put("corto", corto)
    }
}

// ---------- Liguilla (torneos/{id}.configLiguilla) ----------

data class Cruce(val local: String, val visitante: String, val ganador: String? = null) {
    fun toMap(): Map<String, Any?> = mapOf("local" to local, "visitante" to visitante, "ganador" to ganador)
}

/** Una ronda es una lista de cruces, o equipos esperando (bye) a que termine la ronda anterior. */
data class Ronda(val partidos: List<Cruce> = emptyList(), val equiposEsperando: List<String> = emptyList()) {
    fun toFirestore(): Any =
        if (equiposEsperando.isEmpty()) partidos.map { it.toMap() }
        else mapOf("equiposEsperando" to equiposEsperando, "partidos" to partidos.map { it.toMap() })
}

data class ConfigLiguilla(
    val rondaActual: String,
    val equiposEnJuego: List<String>,
    val equiposClasificados: List<String>,
    val rondas: Map<String, Ronda>,
    val fechaInicio: String? = null,
    /** Se llena al cerrar la final. */
    val campeon: String? = null,
    /** Partido por el tercer lugar; solo en torneos cortos que lo juegan. */
    val tercerLugar: Cruce? = null,
) {
    fun toMap(): Map<String, Any?> = mapOf(
        "rondaActual" to rondaActual,
        "equiposEnJuego" to equiposEnJuego,
        "equiposClasificados" to equiposClasificados,
        "rondas" to rondas.mapValues { it.value.toFirestore() },
        "fechaInicio" to fechaInicio,
        "campeon" to campeon,
    ) + (tercerLugar?.let { mapOf("tercerLugar" to it.toMap()) } ?: emptyMap())
}

// ---------- Jornada semanal (jornadas_semanales/{semana}.partidos) ----------

data class PartidoSemana(
    val key: String,
    val local: String,
    val visitor: String?,
    val torneoId: String,
    val nombreTorneo: String,
    val status: String? = null,
    /** Id del partido en el calendario de un torneo corto: Jornada no lo cambia ni lo borra. */
    val corto: String? = null,
    /** De torneo corto y todavía sin sus dos equipos («Ganador C1»). */
    val porDefinir: Boolean = false,
) {
    val dia get() = Horarios.diaDe(key)
    val hora get() = Horarios.horaDe(key)
    val finalizado get() = status == "finalizado"

    fun toMap(): Map<String, Any?> = buildMap {
        put("local", mapOf("nombre" to local))
        put("visitor", visitor?.let { mapOf("nombre" to it) })
        put("torneoId", torneoId)
        put("nombreTorneo", nombreTorneo)
        if (corto != null) put("corto", corto)
        if (status != null) put("status", status)
        if (porDefinir) put("porDefinir", true)
    }
}

// ---------- Lectura desde Firestore ----------

@Suppress("UNCHECKED_CAST")
private fun Any?.asMap(): Map<String, Any?>? = this as? Map<String, Any?>
private fun Any?.asList(): List<Any?> = this as? List<Any?> ?: emptyList()
private fun Any?.asInt(): Int = (this as? Number)?.toInt() ?: 0

/** Los jugadores pueden venir como "NOMBRE" o como { nombre: "NOMBRE" }. */
private fun Any?.nombre(): String? = when (this) {
    is String -> this
    else -> asMap()?.get("nombre") as? String
}

private fun cortoFrom(m: Map<String, Any?>?): Corto? {
    m ?: return null
    return Corto(
        sorteo = m["sorteo"].asList().filterIsInstance<String>(),
        tercerLugar = m["tercerLugar"] == true,
        horarios = m["horarios"].asList().filterIsInstance<String>().sorted(),
        partidos = m["partidos"].asList().mapNotNull { x ->
            val p = x.asMap() ?: return@mapNotNull null
            PartidoCorto(
                id = p["id"] as? String ?: return@mapNotNull null,
                ronda = p["ronda"] as? String ?: "",
                dia = p["dia"].asInt(),
                grupo = p["grupo"] as? String,
                local = p["local"] as? String,
                visitante = p["visitante"] as? String,
                deLocal = p["deLocal"] as? String,
                deVisitante = p["deVisitante"] as? String,
                fecha = p["fecha"] as? String ?: "",
                hora = p["hora"] as? String ?: "",
            )
        },
        publicado = m["publicado"] == true,
        semanas = m["semanas"].asList().filterIsInstance<String>(),
    )
}

/** Los torneos cortos salen con su llave ya calculada de los resultados (ver TorneoCorto.conLlave). */
fun torneoFrom(id: String, data: Map<String, Any?>): Torneo = TorneoCorto.conLlave(torneoGuardado(id, data))

private fun torneoGuardado(id: String, data: Map<String, Any?>): Torneo = Torneo(
    id = id,
    nombre = data["nombre"] as? String ?: "",
    status = TorneoStatus.from(data["status"] as? String),
    equipos = data["equipos"].asList().mapNotNull { eq ->
        val m = eq.asMap() ?: return@mapNotNull null
        Equipo(
            nombre = m["nombre"] as? String ?: return@mapNotNull null,
            jugadores = m["jugadores"].asList().mapNotNull { j ->
                JugadorEquipo(j.nombre() ?: return@mapNotNull null, j.asMap()?.get("jugadorId") as? String)
            },
        )
    },
    horariosPermitidos = data["horariosPermitidos"].asList().filterIsInstance<String>(),
    // Los partidos compactos se rearman con las plantillas (ver PartidosCompactos)
    games = PartidosCompactos.expandir(data["games"], data["equipos"]).mapNotNull { gameFrom(it.asMap()) },
    configLiguilla = configLiguillaFrom(data["configLiguilla"].asMap()),
    canchaId = Canchas.de(data["cancha"] as? String).id,
    cuotas = cuotasFrom(data["cuotas"] as? Map<*, *>),
    limiteRefuerzos = (data["limiteRefuerzos"] as? String)?.takeIf { it.matches(Regex("\\d{4}-\\d{2}-\\d{2}")) },
    tipo = TipoTorneo.from(data["tipo"] as? String),
    corto = cortoFrom(data["corto"].asMap()),
)

private fun gameTeamFrom(m: Map<String, Any?>?): GameTeam? {
    m ?: return null
    return GameTeam(
        nombre = m["nombre"] as? String ?: return null,
        jugadores = m["jugadores"].asList().mapNotNull { j ->
            val jm = j.asMap()
            val nombre = j.nombre() ?: return@mapNotNull null
            GamePlayer(nombre, jm?.get("goles").asInt(), jm?.get("faltas").asInt(), jm?.get("jugadorId") as? String, jm?.get("rojas").asInt())
        },
    )
}

private fun gameFrom(m: Map<String, Any?>?): Game? {
    m ?: return null
    return Game(
        local = gameTeamFrom(m["local"].asMap()) ?: return null,
        visitor = gameTeamFrom(m["visitor"].asMap()) ?: return null,
        ganadorShootouts = m["ganadorShootouts"] as? String,
        timestamp = m["timestamp"] as? String,
        mvp = m["mvp"].asMap()?.let { mm ->
            val nombre = mm["nombre"] as? String ?: return@let null
            GameMvp(nombre, mm["equipo"] as? String ?: "", mm["jugadorId"] as? String)
        },
        empateDesempate = m["empateDesempate"] == true,
        corto = m["corto"] as? String,
    )
}

private fun cruceFrom(m: Map<String, Any?>?): Cruce? {
    m ?: return null
    return Cruce(
        local = m["local"] as? String ?: return null,
        visitante = m["visitante"] as? String ?: return null,
        ganador = m["ganador"] as? String,
    )
}

private fun configLiguillaFrom(m: Map<String, Any?>?): ConfigLiguilla? {
    m ?: return null
    val rondas = m["rondas"].asMap().orEmpty().mapValues { (_, v) ->
        when (v) {
            is List<*> -> Ronda(partidos = v.mapNotNull { cruceFrom(it.asMap()) })
            else -> {
                val rm = v.asMap().orEmpty()
                Ronda(
                    partidos = rm["partidos"].asList().mapNotNull { cruceFrom(it.asMap()) },
                    equiposEsperando = rm["equiposEsperando"].asList().filterIsInstance<String>(),
                )
            }
        }
    }
    return ConfigLiguilla(
        rondaActual = m["rondaActual"] as? String ?: "",
        equiposEnJuego = m["equiposEnJuego"].asList().filterIsInstance<String>(),
        equiposClasificados = m["equiposClasificados"].asList().filterIsInstance<String>(),
        rondas = rondas,
        fechaInicio = m["fechaInicio"] as? String,
        campeon = m["campeon"] as? String,
        tercerLugar = cruceFrom(m["tercerLugar"].asMap()),
    )
}

fun partidosSemanaFrom(data: Map<String, Any?>?): Map<String, PartidoSemana> =
    data?.get("partidos").asMap().orEmpty().mapNotNull { (key, value) ->
        val m = value.asMap() ?: return@mapNotNull null
        val local = m["local"].nombre() ?: return@mapNotNull null
        key to PartidoSemana(
            key = key,
            local = local,
            visitor = m["visitor"].nombre(),
            torneoId = m["torneoId"] as? String ?: "",
            nombreTorneo = m["nombreTorneo"] as? String ?: "",
            status = m["status"] as? String,
            corto = m["corto"] as? String,
            porDefinir = m["porDefinir"] == true,
        )
    }.toMap()

/** Lee `anioNacimiento`; los jugadores del formato anterior traen `fechaNacimiento` (yyyy-MM-dd). */
fun jugadorFrom(id: String, data: Map<String, Any?>): Jugador = Jugador(
    id = id,
    nombre = data["nombre"] as? String ?: "",
    anioNacimiento = (data["anioNacimiento"] as? Number)?.toInt()
        ?: (data["fechaNacimiento"] as? String)?.take(4)?.toIntOrNull(),
    tieneFechaCompleta = data["fechaNacimiento"] != null,
    partidos = data["partidos"].asInt(),
    goles = data["goles"].asInt(),
    faltas = data["faltas"].asInt(),
    torneos = data["torneos"].asInt(),
    campeonatos = data["campeonatos"].asInt(),
    campeonGoleador = data["campeonGoleador"].asInt(),
    mvp = data["mvp"].asInt(),
)
