package com.blacklabs.cantera.admin.ui.partidos

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.blacklabs.cantera.admin.data.Cancha
import com.blacklabs.cantera.admin.data.CanteraRepository
import com.blacklabs.cantera.admin.data.EnVivoRepository
import com.blacklabs.cantera.admin.domain.Suspensiones
import com.blacklabs.cantera.admin.domain.TamanoTorneo
import com.blacklabs.cantera.admin.data.Canchas
import com.blacklabs.cantera.admin.data.Game
import com.blacklabs.cantera.admin.data.GameMvp
import com.blacklabs.cantera.admin.data.GamePlayer
import com.blacklabs.cantera.admin.data.GameTeam
import com.blacklabs.cantera.admin.data.Horarios
import com.blacklabs.cantera.admin.data.Jugador
import com.blacklabs.cantera.admin.data.JugadorEquipo
import com.blacklabs.cantera.admin.data.LivePlayer
import com.blacklabs.cantera.admin.data.PartidoSemana
import com.blacklabs.cantera.admin.data.SumaStats
import com.blacklabs.cantera.admin.data.Torneo
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asSharedFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.withTimeoutOrNull
import com.blacklabs.cantera.admin.data.Conexion
import java.time.Instant

enum class Lado { Local, Visitor }
enum class Stat { Goles, Faltas }
enum class Tarjeta { Amarilla, Roja }

data class JugadorPartido(
    val nombre: String,
    val goles: Int = 0,
    val faltas: Int = 0,
    val amarillas: Int = 0,
    val rojas: Int = 0,
    val asistencia: Boolean = true,
    /** Agregado durante el partido; se guarda en la plantilla al finalizar. */
    val refuerzo: Boolean = false,
    /** Registro en la colección `jugadores`; null en plantillas viejas (no acumula estadísticas). */
    val jugadorId: String? = null,
    /** Expulsado en el partido anterior de su equipo (ver domain/Suspensiones.kt): no puede jugar este. */
    val suspension: String? = null,
) {
    val suspendido get() = suspension != null
    fun toLive() = LivePlayer(nombre, goles, faltas, amarillas, rojas, jugadorId)
}

data class MatchUiState(
    val partidoKey: String? = null,
    /** Cancha del partido: define su jornada, su TV y si el empate se decide por shootouts o penales. */
    val cancha: Cancha = Canchas.rapido,
    val cargando: Boolean = true,
    val partido: PartidoSemana? = null,
    val local: List<JugadorPartido> = emptyList(),
    val visitor: List<JugadorPartido> = emptyList(),
    val enVivo: Boolean = false,
    val guardando: Boolean = false,
    val mostrarShootout: Boolean = false,
    /** Último paso antes de guardar: elegir al jugador del partido (MVP) y confirmar. */
    val elegirMvp: Boolean = false,
    /** Ganador del desempate ya elegido, mientras se escoge el MVP. */
    val ganadorDesempate: String? = null,
    /** Siguieron empatados después del desempate: 2 puntos a cada equipo (no se permite en liguilla). */
    val empateDesempate: Boolean = false,
    /** El torneo está en liguilla: el desempate tiene que dar un ganador. */
    val enLiguilla: Boolean = false,
    val terminado: Boolean = false,
    /** El resultado no se pudo guardar por falta de internet: se reintenta solo al volver (igual que el panel web). */
    val pendienteSinConexion: Boolean = false,
    val error: String? = null,
    val puedeDeshacer: Boolean = false,
    /** Plantillas de todo el torneo y fecha límite de refuerzos, para revisar la elegibilidad. */
    val equiposTorneo: List<com.blacklabs.cantera.admin.data.Equipo> = emptyList(),
    val nombreTorneo: String = "",
    val torneoId: String = "",
    val limiteRefuerzos: String? = null,
    /** Refuerzo que no cumple la elegibilidad, esperando a que el admin lo autorice. */
    val refuerzoBloqueado: RefuerzoBloqueado? = null,
    /** Suspendido que intentaron marcar como presente, esperando a que el admin lo autorice. */
    val suspendidoBloqueado: SuspendidoBloqueado? = null,
) {
    val golesLocal get() = local.sumOf { it.goles }
    val golesVisitor get() = visitor.sumOf { it.goles }
    val hayDatos get() = (local + visitor).any { it.goles > 0 || it.faltas > 0 || it.amarillas > 0 || it.rojas > 0 || it.refuerzo || it.asistencia }
    fun jugadores(lado: Lado) = if (lado == Lado.Local) local else visitor
    fun faltasEquipo(lado: Lado) = jugadores(lado).sumOf { it.faltas }
}

/** Refuerzo que la elegibilidad no deja agregar (ver domain/Elegibilidad.kt). */
data class RefuerzoBloqueado(
    val lado: Lado,
    val jugador: Jugador,
    val motivos: List<com.blacklabs.cantera.admin.domain.Elegibilidad.Motivo>,
) {
    val texto get() = com.blacklabs.cantera.admin.domain.Elegibilidad.texto(jugador.nombre, motivos)
}

/** Jugador suspendido por roja que intentaron marcar como presente. */
data class SuspendidoBloqueado(val lado: Lado, val index: Int, val nombre: String, val motivo: String) {
    val texto get() = "$nombre no puede jugar este partido (${motivo.removePrefix("Suspendido: ")})"
}

/** Jugador elegido como MVP: su lado y su posición en la lista de ese lado. */
data class SeleccionMvp(val lado: Lado, val index: Int)

/**
 * Lo que suma cada jugador presente al finalizar: 1 partido, sus goles y sus faltas;
 * el MVP además suma 1 en `mvp`. Solo cuentan los vinculados a la colección `jugadores`.
 */
internal fun statsDelPartido(jugadores: List<JugadorPartido>, mvpId: String?): Map<String, SumaStats> {
    val stats = jugadores
        .filter { it.asistencia && it.jugadorId != null }
        .associate { it.jugadorId!! to SumaStats(partidos = 1, goles = it.goles, faltas = it.faltas) }
        .toMutableMap()
    if (mvpId != null) stats[mvpId]?.let { stats[mvpId] = it + SumaStats(mvp = 1) }
    return stats
}

/**
 * Marcador de un partido. Reglas portadas de components/Games.js:
 * 3 faltas → amarilla, 6 faltas → roja, 2 amarillas → roja.
 */
class MatchViewModel(
    private val repo: CanteraRepository = CanteraRepository.instance,
    private val cobrosRepo: com.blacklabs.cantera.admin.data.CobrosRepository = com.blacklabs.cantera.admin.data.CobrosRepository.instance,
    private val enVivo: EnVivoRepository = EnVivoRepository.instance,
) : ViewModel() {

    /** Quien lleva el marcador (para autorizar refuerzos y la bitácora). Lo fija MatchScreen. */
    var usuario: com.blacklabs.cantera.admin.data.Usuario? = null

    private val _state = MutableStateFlow(MatchUiState())
    val state = _state.asStateFlow()

    private val _mensajes = MutableSharedFlow<String>(extraBufferCapacity = 4)
    val mensajes = _mensajes.asSharedFlow()

    /** Semana del partido abierto; se fija al abrirlo para que no cambie si se finaliza pasada la medianoche del sábado. */
    private var semanaId = Horarios.semanaId()

    /** Estados anteriores de las plantillas para el botón Deshacer. */
    private val historial = ArrayDeque<Pair<List<JugadorPartido>, List<JugadorPartido>>>()

    private fun recordar() {
        val s = _state.value
        historial.addLast(s.local to s.visitor)
        if (historial.size > 50) historial.removeFirst()
    }

    fun deshacer() {
        val (local, visitor) = historial.removeLastOrNull() ?: return
        _state.update { it.copy(local = local, visitor = visitor, puedeDeshacer = historial.isNotEmpty()) }
        sincronizarTV()
    }

    private companion object {
        const val TIEMPO_MAXIMO = 15_000L

        /** Cuánto se esperan más cambios antes de publicar en la TV (ver [sincronizarTV]). */
        const val ESPERA_TV_MS = 1_200L

        /** Lo que muestra la TV como "ganador" si siguieron empatados después del desempate. */
        const val EMPATE_TV = "Empate"
    }

    /** Carga el partido; si ya está cargado (p. ej. tras rotar la pantalla) no hace nada. */
    fun abrir(key: String, cancha: Cancha) {
        if (_state.value.partidoKey == key && _state.value.cancha == cancha) return
        historial.clear()
        semanaId = Horarios.semanaId()
        _state.value = MatchUiState(partidoKey = key, cancha = cancha)
        viewModelScope.launch {
            runCatching {
                val jornada = withTimeoutOrNull(TIEMPO_MAXIMO) { repo.jornada(semanaId, cancha).first() }
                    ?: error("No se pudo leer la jornada. Revisa tu conexión.")
                val partido = jornada[key] ?: error("El partido ya no existe en la jornada")
                if (partido.porDefinir) error("Este partido todavía no tiene a sus dos equipos: faltan resultados de la ronda anterior.")
                val torneo = withTimeoutOrNull(TIEMPO_MAXIMO) { buscarTorneo(partido) }
                    ?: error("No se encontró el torneo de este partido")
                // Nadie cuenta como presente hasta que se marca (o anota/comete falta).
                // Los expulsados en el partido anterior del equipo llegan suspendidos.
                fun plantilla(nombre: String?): List<JugadorPartido> {
                    val expulsados = nombre?.let { Suspensiones.pendientes(torneo.games, it) }.orEmpty()
                    return torneo.equipos.firstOrNull { mismoNombre(it.nombre, nombre) }?.jugadores.orEmpty()
                        .map {
                            JugadorPartido(
                                it.nombre, asistencia = false, jugadorId = it.jugadorId,
                                suspension = Suspensiones.buscar(expulsados, it.jugadorId, it.nombre)?.motivo,
                            )
                        }
                }
                _state.update {
                    it.copy(
                        cargando = false,
                        partido = partido,
                        local = plantilla(partido.local),
                        visitor = plantilla(partido.visitor),
                        equiposTorneo = torneo.equipos,
                        nombreTorneo = torneo.nombre,
                        torneoId = torneo.id,
                        limiteRefuerzos = torneo.limiteRefuerzos,
                        enLiguilla = if (partido.corto != null) com.blacklabs.cantera.admin.domain.TorneoCorto.exigeGanador(partido.corto)
                        else torneo.status == com.blacklabs.cantera.admin.data.TorneoStatus.Liguilla && torneo.configLiguilla != null,
                    )
                }
                // La TV (en_vivo de la cancha) se consulta aparte: si tarda o falla, el marcador ya está listo.
                launch {
                    val local = withTimeoutOrNull(5_000) { runCatching { enVivo.localEnVivo(cancha) }.getOrNull() }
                    if (local != null && mismoNombre(local, partido.local) && _state.value.partidoKey == key) {
                        _state.update { it.copy(enVivo = true) }
                    }
                }
            }.onFailure { e -> _state.update { it.copy(cargando = false, error = e.message) } }
        }
    }

    /** Por id; si el partido no lo trae (jornadas viejas), por nombre del torneo o de los equipos. */
    private suspend fun buscarTorneo(p: PartidoSemana): Torneo? {
        if (p.torneoId.isNotBlank()) repo.obtenerTorneo(p.torneoId)?.let { return it }
        val torneos = repo.torneos().first()
        return torneos.firstOrNull { mismoNombre(it.nombre, p.nombreTorneo.substringBefore(" - ")) }
            ?: torneos.firstOrNull { t ->
                t.equipos.any { mismoNombre(it.nombre, p.local) } && t.equipos.any { mismoNombre(it.nombre, p.visitor) }
            }
    }

    private fun mismoNombre(a: String?, b: String?) =
        a != null && b != null && a.trim().equals(b.trim(), ignoreCase = true)

    /** Olvida el partido actual (al salir del marcador). */
    fun cerrar() {
        historial.clear()
        _state.value = MatchUiState()
    }

    // ---------- Edición de jugadores ----------

    private fun editar(lado: Lado, index: Int, block: (JugadorPartido) -> JugadorPartido) {
        val antes = _state.value.jugadores(lado).getOrNull(index) ?: return
        if (block(antes) == antes) return
        recordar()
        _state.update { s ->
            val lista = s.jugadores(lado).mapIndexed { i, j -> if (i == index) block(j) else j }
            if (lado == Lado.Local) s.copy(local = lista, puedeDeshacer = true) else s.copy(visitor = lista, puedeDeshacer = true)
        }
        sincronizarTV()
    }

    /**
     * Un suspendido no puede marcarse como presente (ni sumando gol o falta): se pide la
     * autorización del admin. Devuelve true si se bloqueó.
     */
    private fun bloqueadoPorSuspension(lado: Lado, index: Int): Boolean {
        val j = _state.value.jugadores(lado).getOrNull(index) ?: return false
        if (j.asistencia || j.suspension == null) return false
        _state.update { it.copy(suspendidoBloqueado = SuspendidoBloqueado(lado, index, j.nombre, j.suspension)) }
        return true
    }

    fun descartarSuspendido() = _state.update { it.copy(suspendidoBloqueado = null) }

    /** Solo admin: deja jugar al suspendido (queda presente) y lo registra en la bitácora. */
    fun forzarSuspendido() {
        val b = _state.value.suspendidoBloqueado ?: return
        val u = usuario?.takeIf { it.esAdmin } ?: return descartarSuspendido()
        _state.update { it.copy(suspendidoBloqueado = null) }
        editar(b.lado, b.index) { it.copy(suspension = null, asistencia = true) }
        val s = _state.value
        val equipo = s.partido?.let { if (b.lado == Lado.Local) it.local else it.visitor }.orEmpty()
        viewModelScope.launch {
            runCatching {
                cobrosRepo.registrarEnBitacora(
                    u, com.blacklabs.cantera.admin.data.AccionBitacora.ElegibilidadForzada,
                    "${s.nombreTorneo} · $equipo: ${b.nombre} jugó suspendido (${b.motivo.removePrefix("Suspendido: ")})",
                    "torneos/${s.torneoId}",
                )
            }
        }
    }

    fun cambiarStat(lado: Lado, index: Int, stat: Stat, delta: Int) {
        if (delta > 0 && bloqueadoPorSuspension(lado, index)) return
        sumarStat(lado, index, stat, delta)
    }

    private fun sumarStat(lado: Lado, index: Int, stat: Stat, delta: Int) = editar(lado, index) { j0 ->
        var j = if (!j0.asistencia && delta > 0) j0.copy(asistencia = true) else j0
        j = when (stat) {
            Stat.Goles -> j.copy(goles = (j.goles + delta).coerceAtLeast(0))
            Stat.Faltas -> j.copy(faltas = (j.faltas + delta).coerceAtLeast(0))
        }
        if (stat == Stat.Faltas) {
            if (j.faltas == 3 && j.amarillas < 1) j = j.copy(amarillas = 1)
            if (j.faltas >= 6) j = j.copy(rojas = 1)
        }
        j
    }

    fun agregarTarjeta(lado: Lado, index: Int, tarjeta: Tarjeta) = editar(lado, index) { j ->
        when {
            !j.asistencia -> j
            tarjeta == Tarjeta.Roja -> j.copy(rojas = 1)
            j.amarillas + 1 >= 2 -> j.copy(amarillas = 0, rojas = 1)
            else -> j.copy(amarillas = j.amarillas + 1)
        }
    }

    fun quitarTarjeta(lado: Lado, index: Int, tarjeta: Tarjeta) = editar(lado, index) { j ->
        when (tarjeta) {
            Tarjeta.Amarilla -> j.copy(amarillas = (j.amarillas - 1).coerceAtLeast(0))
            Tarjeta.Roja -> j.copy(rojas = 0)
        }
    }

    fun toggleAsistencia(lado: Lado, index: Int) {
        if (bloqueadoPorSuspension(lado, index)) return
        cambiarAsistencia(lado, index)
    }

    private fun cambiarAsistencia(lado: Lado, index: Int) = editar(lado, index) { j ->
        if (j.asistencia) j.copy(asistencia = false, goles = 0, faltas = 0, amarillas = 0, rojas = 0)
        else j.copy(asistencia = true)
    }

    /** Jugadores de la colección que ya están en la cancha, con su equipo (para no elegirlos dos veces). */
    fun ocupados(): Map<String, String> {
        val s = _state.value
        val p = s.partido ?: return emptyMap()
        return Lado.entries.flatMap { lado ->
            val equipo = if (lado == Lado.Local) p.local else p.visitor.orEmpty()
            s.jugadores(lado).mapNotNull { j -> j.jugadorId?.let { it to equipo } }
        }.toMap()
    }

    fun agregarRefuerzo(lado: Lado, jugador: Jugador): Boolean {
        ocupados()[jugador.id]?.let {
            _mensajes.tryEmit("${jugador.nombre} ya juega con $it")
            return false
        }
        val s = _state.value
        val equipo = s.partido?.let { if (lado == Lado.Local) it.local else it.visitor }.orEmpty()
        val motivos = com.blacklabs.cantera.admin.domain.Elegibilidad.revisar(
            s.equiposTorneo, equipo, jugador.id, jugador.nombre, s.limiteRefuerzos, java.time.LocalDate.now(),
        ).filterNot { it is com.blacklabs.cantera.admin.domain.Elegibilidad.Motivo.EnOtroEquipo && mismoNombre(it.equipo, equipo) }
        if (motivos.isNotEmpty()) {
            _state.update { it.copy(refuerzoBloqueado = RefuerzoBloqueado(lado, jugador, motivos)) }
            return false
        }
        agregarSinRevisar(lado, jugador)
        return true
    }

    fun descartarRefuerzo() = _state.update { it.copy(refuerzoBloqueado = null) }

    /** Solo admin: agrega el refuerzo pese a la regla y lo deja en la bitácora. */
    fun forzarRefuerzo() {
        val b = _state.value.refuerzoBloqueado ?: return
        val u = usuario?.takeIf { it.esAdmin } ?: return descartarRefuerzo()
        _state.update { it.copy(refuerzoBloqueado = null) }
        agregarSinRevisar(b.lado, b.jugador)
        val s = _state.value
        val equipo = s.partido?.let { if (b.lado == Lado.Local) it.local else it.visitor }.orEmpty()
        viewModelScope.launch {
            runCatching {
                cobrosRepo.registrarEnBitacora(
                    u, com.blacklabs.cantera.admin.data.AccionBitacora.ElegibilidadForzada,
                    "${s.nombreTorneo} · $equipo (refuerzo en partido): ${b.texto}", "torneos/${s.torneoId}",
                )
            }
        }
    }

    private fun agregarSinRevisar(lado: Lado, jugador: Jugador) {
        recordar()
        _state.update { s ->
            // Llega presente: si lo agregan durante el partido es porque está jugando
            val nuevo = JugadorPartido(jugador.nombre, refuerzo = true, jugadorId = jugador.id)
            if (lado == Lado.Local) s.copy(local = s.local + nuevo, puedeDeshacer = true)
            else s.copy(visitor = s.visitor + nuevo, puedeDeshacer = true)
        }
        sincronizarTV()
    }

    // ---------- TV ----------

    fun iniciarTV() {
        _state.update { it.copy(enVivo = true) }
        sincronizarTV()
    }

    /**
     * Publicación pendiente en la TV. Cada escritura en `en_vivo` cuesta 1 lectura por cada TV y
     * visitante de la web conectado, así que los cambios seguidos (p. ej. marcar la asistencia de
     * toda la plantilla al empezar) se juntan en una sola escritura.
     */
    private var publicacionTV: Job? = null

    private fun sincronizarTV() {
        if (_state.value.partido == null || !_state.value.enVivo) return
        publicacionTV?.cancel()
        publicacionTV = viewModelScope.launch {
            delay(ESPERA_TV_MS)
            // Se lee el estado al publicar (no al pedirlo): así va lo último que marcó el árbitro
            val s = _state.value
            val p = s.partido ?: return@launch
            if (!s.enVivo || s.terminado || s.guardando) return@launch
            runCatching {
                enVivo.publicarEnVivo(
                    cancha = s.cancha,
                    partidoKey = p.key,
                    torneoId = p.torneoId,
                    torneo = p.nombreTorneo,
                    local = p.local,
                    golesLocal = s.golesLocal,
                    jugadoresLocal = s.local.filter { it.asistencia }.map { it.toLive() },
                    visitor = p.visitor.orEmpty(),
                    golesVisitor = s.golesVisitor,
                    jugadoresVisitor = s.visitor.filter { it.asistencia }.map { it.toLive() },
                )
            }.onFailure { _mensajes.emit("No se pudo actualizar la TV: ${it.message}") }
        }
    }

    // ---------- Finalizar ----------

    /** Primer paso de Finalizar: si hay empate se pide el ganador del desempate; luego el MVP. */
    fun empezarFinalizar() = _state.update {
        if (it.golesLocal == it.golesVisitor) it.copy(mostrarShootout = true, ganadorDesempate = null, empateDesempate = false)
        else it.copy(elegirMvp = true, ganadorDesempate = null, empateDesempate = false)
    }

    fun elegirGanadorDesempate(equipo: String) =
        _state.update { it.copy(mostrarShootout = false, ganadorDesempate = equipo, empateDesempate = false, elegirMvp = true) }

    /** Siguieron empatados después del desempate: 2 puntos a cada equipo. En liguilla no se permite. */
    fun empatarDesempate() = _state.update {
        if (it.enLiguilla) it else it.copy(mostrarShootout = false, ganadorDesempate = null, empateDesempate = true, elegirMvp = true)
    }

    fun cancelarFinalizar() = _state.update { it.copy(mostrarShootout = false, elegirMvp = false, ganadorDesempate = null, empateDesempate = false) }

    fun finalizar(mvpElegido: SeleccionMvp? = null) {
        val s = _state.value
        val p = s.partido ?: return
        val visitor = p.visitor ?: return
        val ganadorShootout = s.ganadorDesempate
        // Se marca antes de lanzar la corrutina para que un doble toque no guarde dos veces
        if (s.guardando || s.terminado) return
        val empate = s.empateDesempate && !s.enLiguilla && ganadorShootout == null
        if (s.golesLocal == s.golesVisitor && ganadorShootout == null && !empate) {
            _state.update { it.copy(elegirMvp = false, mostrarShootout = true) }
            return
        }
        val mvp = mvpElegido?.let { sel ->
            val j = s.jugadores(sel.lado).getOrNull(sel.index)?.takeIf { it.asistencia } ?: return@let null
            GameMvp(j.nombre, if (sel.lado == Lado.Local) p.local else visitor, j.jugadorId)
        }
        _state.update { it.copy(guardando = true, mostrarShootout = false, elegirMvp = false) }
        // Un marcador pendiente de publicar ya no debe salir después del resultado final
        publicacionTV?.cancel()
        // Sin internet la transacción no puede leer el torneo: se deja pendiente y se guarda al volver
        if (!Conexion.enLinea.value) return dejarPendiente(mvpElegido)
        viewModelScope.launch {
            runCatching {
                fun procesar(lista: List<JugadorPartido>) =
                    lista.filter { it.asistencia || it.goles > 0 }.map { GamePlayer(it.nombre, it.goles, it.faltas, it.jugadorId, it.rojas) }

                val game = Game(
                    local = GameTeam(p.local, procesar(s.local)),
                    visitor = GameTeam(visitor, procesar(s.visitor)),
                    ganadorShootouts = ganadorShootout,
                    timestamp = Instant.now().toString(),
                    mvp = mvp,
                    empateDesempate = empate,
                    corto = p.corto,
                )

                val torneo = buscarTorneo(p) ?: error("No se encontró el torneo")
                val refuerzosL = s.local.filter { it.refuerzo }.map { JugadorEquipo(it.nombre, it.jugadorId) }
                val refuerzosV = s.visitor.filter { it.refuerzo }.map { JugadorEquipo(it.nombre, it.jugadorId) }

                val stats = statsDelPartido(s.local + s.visitor, mvp?.jugadorId)

                // Los refuerzos se agregan sobre los equipos leídos dentro de la transacción,
                // para no pisar cambios hechos desde otro dispositivo
                val bytes = repo.guardarResultado(p.copy(torneoId = torneo.id), s.cancha, semanaId, game, stats) { equipos ->
                    equipos.map { eq ->
                        when {
                            mismoNombre(eq.nombre, p.local) -> eq.copy(jugadores = eq.jugadores + refuerzosL)
                            mismoNombre(eq.nombre, visitor) -> eq.copy(jugadores = eq.jugadores + refuerzosV)
                            else -> eq
                        }
                    }
                }

                if (s.enVivo) {
                    val ganador = ganadorShootout ?: when {
                        empate -> EMPATE_TV
                        s.golesLocal > s.golesVisitor -> p.local
                        else -> visitor
                    }
                    // El resultado ya quedó guardado; si la TV no responde no se bloquea la pantalla
                    withTimeoutOrNull(5_000) {
                        runCatching {
                            enVivo.finalizarEnVivo(
                                s.cancha, ganador, p.local, s.golesLocal, visitor, s.golesVisitor,
                                porDesempate = ganadorShootout != null || empate,
                                mvp = mvp,
                                empate = empate,
                            )
                        }
                    }
                }
                TamanoTorneo.aviso(torneo.nombre, bytes)
            }.onSuccess { aviso ->
                _state.update { it.copy(guardando = false, terminado = true, pendienteSinConexion = false) }
                _mensajes.emit(aviso?.let { "Resultado guardado. $it" } ?: "Resultado guardado")
            }.onFailure { e ->
                if (e is CanteraRepository.PartidoYaFinalizado) {
                    // Ya estaba guardado: se sale del marcador sin volver a sumar nada
                    _state.update { it.copy(guardando = false, terminado = true, pendienteSinConexion = false) }
                    _mensajes.emit(e.message.orEmpty())
                } else if (Conexion.esSinConexion(e)) {
                    dejarPendiente(mvpElegido)
                } else {
                    _state.update { it.copy(guardando = false) }
                    _mensajes.emit("No se pudo guardar: ${e.message}")
                }
            }
        }
    }

    private var reintento: kotlinx.coroutines.Job? = null

    /**
     * Sin internet el resultado se queda en el marcador (en memoria) y se guarda solo en cuanto regresa la
     * conexión. Igual que dejarPendiente en admin/partidos/marcador.js.
     */
    private fun dejarPendiente(mvpElegido: SeleccionMvp?) {
        _state.update { it.copy(guardando = false, pendienteSinConexion = true) }
        _mensajes.tryEmit("Sin conexión: el resultado se guardará solo en cuanto vuelva internet. No cierres el marcador.")
        reintento?.cancel()
        reintento = viewModelScope.launch {
            Conexion.enLinea.first { it }
            if (!_state.value.terminado) finalizar(mvpElegido)
        }
    }
}
