package com.blacklabs.cantera.admin.ui.torneos

import com.blacklabs.cantera.admin.domain.ResumenesTorneo
import com.blacklabs.cantera.admin.domain.Interaccion
import com.blacklabs.cantera.admin.data.Cancha
import com.blacklabs.cantera.admin.data.Canchas
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.blacklabs.cantera.admin.data.CanteraRepository
import com.blacklabs.cantera.admin.data.ConfigLiguilla
import com.blacklabs.cantera.admin.data.Equipo
import com.blacklabs.cantera.admin.data.Jugador
import com.blacklabs.cantera.admin.data.JugadorEquipo
import com.blacklabs.cantera.admin.data.Torneo
import com.blacklabs.cantera.admin.data.TorneoStatus
import com.blacklabs.cantera.admin.data.AccionBitacora
import com.blacklabs.cantera.admin.data.CobrosRepository
import com.blacklabs.cantera.admin.data.CuotasTorneo
import com.blacklabs.cantera.admin.data.Usuario
import com.blacklabs.cantera.admin.data.dinero
import com.blacklabs.cantera.admin.domain.Elegibilidad
import java.time.LocalDate
import com.blacklabs.cantera.admin.domain.EstadisticasTorneo
import com.blacklabs.cantera.admin.domain.Liguilla
import com.blacklabs.cantera.admin.domain.RenombrarEquipos
import com.blacklabs.cantera.admin.domain.TamanoTorneo
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asSharedFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.catch
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

/** Borrador editable de un torneo. `id == null` significa torneo nuevo. */
data class TorneoDraft(
    val id: String? = null,
    val nombre: String = "",
    val status: TorneoStatus = TorneoStatus.Activo,
    val equipos: List<Equipo> = emptyList(),
    val horarios: Set<String> = emptySet(),
    /** Se fija al crear el torneo y no cambia: sus horarios y jornadas son de esa cancha. */
    val canchaId: String = Cancha.RAPIDO,
    /**
     * Equipos guardados que se renombraron en este borrador: nombre guardado → nombre nuevo.
     * Al guardar, el nombre se cambia también en partidos, liguilla y jornada (ver RenombrarEquipos).
     */
    val renombres: Map<String, String> = emptyMap(),
    /** Inscripción y arbitraje por partido (ver COBROS.md). */
    val cuotas: CuotasTorneo = CuotasTorneo(),
    /** "2026-12-01": después de ese día ya no se agregan jugadores (salvo que el admin lo autorice). */
    val limiteRefuerzos: String? = null,
) {
    val esNuevo get() = id == null
    val cancha get() = Canchas.de(canchaId)

    companion object {
        fun from(t: Torneo) = TorneoDraft(
            t.id, t.nombre, t.status, t.equipos, t.horariosPermitidos.toSet(), t.canchaId,
            cuotas = t.cuotas, limiteRefuerzos = t.limiteRefuerzos,
        )
    }
}

/** Jugador que no cumple la elegibilidad, esperando a que el admin lo autorice o no. */
data class PendienteForzar(
    val equipoIndex: Int,
    val jugador: Jugador,
    val motivos: List<Elegibilidad.Motivo>,
    /** null = agregar; si no, posición del jugador viejo que se vincula. */
    val vincularIndex: Int? = null,
) {
    val texto get() = Elegibilidad.texto(jugador.nombre, motivos)
}

data class TorneosUiState(
    val cancha: Cancha = Canchas.rapido,
    val cargando: Boolean = true,
    /** Torneos activos y en liguilla de [cancha] (en tiempo real). */
    val activos: List<Torneo> = emptyList(),
    /** Inactivos de [cancha]; se descargan solo al pulsar "Mostrar inactivos". */
    val inactivos: List<Torneo> = emptyList(),
    val mostrarInactivos: Boolean = false,
    val cargandoInactivos: Boolean = false,
    /** Rehaciendo resumen/salon e historial_jugadores («Recalcular resúmenes»). */
    val recalculando: Boolean = false,
    val draft: TorneoDraft? = null,
    val original: TorneoDraft? = null,
    val guardando: Boolean = false,
    val pendienteForzar: PendienteForzar? = null,
) {
    /** Solo los torneos de [cancha]: los activos y, si ya se descargaron, los inactivos. */
    val torneos: List<Torneo>
        get() = (activos + inactivos.filter { i -> activos.none { it.id == i.id } }).sortedBy { it.nombre.lowercase() }
    val visibles get() = if (mostrarInactivos) torneos else activos
    val hayCambios get() = draft != null && draft != original
    val torneoEditado get() = draft?.id?.let { id -> torneos.firstOrNull { it.id == id } }

    /** Aviso si el documento del torneo abierto se acerca al límite de Firestore (ver TamanoTorneo). */
    val avisoTamano get() = torneoEditado?.let { TamanoTorneo.aviso(it.nombre, TamanoTorneo.estimar(it)) }
}

/** Torneos de una cancha; hay una instancia por cancha. */
class TorneosViewModel(
    cancha: Cancha = Canchas.rapido,
    /** Quien edita: para la bitácora (autorizaciones, cuotas, torneos eliminados). */
    private val usuario: Usuario? = null,
    private val repo: CanteraRepository = CanteraRepository.instance,
    private val cobrosRepo: CobrosRepository = CobrosRepository.instance,
) : ViewModel() {

    private val _state = MutableStateFlow(TorneosUiState(cancha = cancha))
    val state = _state.asStateFlow()

    /** Mensajes cortos para mostrar en un Snackbar. */
    private val _mensajes = MutableSharedFlow<String>(extraBufferCapacity = 4)
    val mensajes = _mensajes.asSharedFlow()

    init {
        viewModelScope.launch {
            repo.torneos()
                .catch { e ->
                    _state.update { it.copy(cargando = false) }
                    _mensajes.emit("Error al cargar torneos: ${e.message}")
                }
                .collect { lista ->
                    _state.update { it.copy(cargando = false, activos = lista.filter { t -> t.canchaId == cancha.id }) }
                }
        }
    }

    fun toggleInactivos() {
        val mostrar = !_state.value.mostrarInactivos
        _state.update { it.copy(mostrarInactivos = mostrar) }
        if (mostrar) cargarInactivos()
    }

    /** Vuelve a leer los inactivos (al mostrarlos, o al guardar un torneo mientras se ven). */
    private fun cargarInactivos() {
        viewModelScope.launch {
            _state.update { it.copy(cargandoInactivos = true) }
            runCatching { repo.torneosInactivos(_state.value.cancha) }
                .onSuccess { l -> _state.update { it.copy(inactivos = l, cargandoInactivos = false) } }
                .onFailure { e ->
                    _state.update { it.copy(cargandoInactivos = false) }
                    _mensajes.emit("No se pudieron cargar los inactivos: ${e.message}")
                }
        }
    }

    // ---------- Abrir / cerrar editor ----------

    fun abrir(id: String) {
        val torneo = _state.value.torneos.firstOrNull { it.id == id }
        val draft = torneo?.let(TorneoDraft::from) ?: TorneoDraft(canchaId = _state.value.cancha.id)
        _state.update { it.copy(draft = draft, original = draft) }
    }

    fun nuevo() {
        val draft = TorneoDraft(canchaId = _state.value.cancha.id)
        _state.update { it.copy(draft = draft, original = draft) }
    }

    fun cerrar() = _state.update { it.copy(draft = null, original = null) }

    // ---------- Edición del borrador ----------

    private fun editar(block: (TorneoDraft) -> TorneoDraft) =
        _state.update { s -> s.copy(draft = s.draft?.let(block)) }

    fun setNombre(nombre: String) = editar { it.copy(nombre = nombre) }
    fun setCuotas(cuotas: CuotasTorneo) = editar { it.copy(cuotas = cuotas) }
    fun setLimiteRefuerzos(dia: String?) = editar { it.copy(limiteRefuerzos = dia) }
    fun setStatus(status: TorneoStatus) = editar { it.copy(status = status) }

    fun toggleHorario(slotKey: String) = editar {
        it.copy(horarios = if (slotKey in it.horarios) it.horarios - slotKey else it.horarios + slotKey)
    }

    fun setHorariosDia(slots: List<String>, seleccionar: Boolean) = editar {
        it.copy(horarios = if (seleccionar) it.horarios + slots else it.horarios - slots.toSet())
    }

    fun agregarEquipo(nombre: String): Boolean {
        val limpio = nombre.trim().uppercase()
        val draft = _state.value.draft ?: return false
        if (limpio.isEmpty()) return false
        // Sin importar acentos ni espacios ("ATLÉTICO" = "ATLETICO"), igual que el panel (Interaccion.repetidos)
        if (Interaccion.repetidos(listOf(limpio), draft.equipos.map { it.nombre }).isNotEmpty()) {
            _mensajes.tryEmit("Ya existe un equipo llamado $limpio")
            return false
        }
        editar { it.copy(equipos = it.equipos + Equipo(limpio)) }
        return true
    }

    /** Agrega varios equipos de una lista pegada (uno por línea o separados por coma). Devuelve cuántos entraron. */
    fun agregarEquipos(texto: String): Int {
        val draft = _state.value.draft ?: return 0
        val existentes = draft.equipos.map { it.nombre }
        val todos = separarNombres(texto)
        val nuevos = mutableListOf<String>()
        for (n in todos) if (Interaccion.repetidos(listOf(n), existentes + nuevos).isEmpty()) nuevos.add(n)
        if (nuevos.isNotEmpty()) editar { it.copy(equipos = it.equipos + nuevos.map(::Equipo)) }
        val omitidos = todos.size - nuevos.size
        if (omitidos > 0) _mensajes.tryEmit("$omitidos ya estaban")
        return nuevos.size
    }

    fun renombrarEquipo(index: Int, nombre: String): Boolean {
        val limpio = nombre.trim().uppercase()
        val draft = _state.value.draft ?: return false
        if (limpio.isEmpty()) return false
        if (Interaccion.repetidos(listOf(limpio), draft.equipos.filterIndexed { i, _ -> i != index }.map { it.nombre }).isNotEmpty()) {
            _mensajes.tryEmit("Ya existe un equipo llamado $limpio")
            return false
        }
        editar { d ->
            val actual = d.equipos.getOrNull(index)?.nombre ?: return@editar d
            d.copy(
                equipos = d.equipos.mapIndexed { i, eq -> if (i == index) eq.copy(nombre = limpio) else eq },
                renombres = registrarRenombre(d, actual, limpio),
            )
        }
        return true
    }

    private fun registrarRenombre(d: TorneoDraft, actual: String, nuevo: String): Map<String, String> =
        RenombrarEquipos.registrar(
            renombres = d.renombres,
            guardados = _state.value.original?.equipos.orEmpty().map { it.nombre }.toSet(),
            actual = actual,
            nuevo = nuevo,
        )

    /** Reemplaza los horarios (atajos como "Toda la semana" o copiar de otro torneo). */
    fun setHorarios(horarios: Set<String>) = editar { it.copy(horarios = horarios) }

    fun copiarHorariosDe(torneoId: String) {
        val origen = _state.value.torneos.firstOrNull { it.id == torneoId } ?: return
        setHorarios(origen.horariosPermitidos.toSet())
        _mensajes.tryEmit("Horarios copiados de ${origen.nombre}")
    }

    fun descartar() = _state.update { it.copy(draft = it.original) }

    fun eliminarEquipo(index: Int) = editar { d ->
        val nombre = d.equipos.getOrNull(index)?.nombre
        d.copy(
            equipos = d.equipos.filterIndexed { i, _ -> i != index },
            renombres = d.renombres.filterValues { it != nombre },
        )
    }

    fun moverEquipo(index: Int, delta: Int) = editar { d ->
        val destino = index + delta
        if (destino !in d.equipos.indices) return@editar d
        val lista = d.equipos.toMutableList()
        lista.add(destino, lista.removeAt(index))
        d.copy(equipos = lista)
    }

    /** Equipo del borrador donde ya está inscrito el jugador, si hay uno. */
    fun equipoDe(jugadorId: String): String? =
        _state.value.draft?.equipos?.firstOrNull { eq -> eq.jugadores.any { it.jugadorId == jugadorId } }?.nombre

    /**
     * Motivos por los que [jugador] no puede entrar a ese equipo (ver Elegibilidad). Si hay alguno, no se
     * agrega: queda pendiente para que el admin lo autorice (o no) en un diálogo.
     */
    private fun bloqueado(equipoIndex: Int, jugador: Jugador, vincularIndex: Int? = null): Boolean {
        val d = _state.value.draft ?: return true
        val destino = d.equipos.getOrNull(equipoIndex)?.nombre ?: return true
        if (d.equipos[equipoIndex].jugadores.any { it.jugadorId == jugador.id }) {
            _mensajes.tryEmit("${jugador.nombre} ya está en $destino")
            return true
        }
        // Al vincular, el jugador viejo (solo nombre) ya está en este equipo: no cuenta como refuerzo nuevo
        val equipos = if (vincularIndex == null) d.equipos else d.equipos.mapIndexed { i, eq ->
            if (i == equipoIndex) eq.copy(jugadores = eq.jugadores.filterIndexed { j, _ -> j != vincularIndex }) else eq
        }
        val motivos = Elegibilidad.revisar(
            equipos, destino, jugador.id, jugador.nombre,
            d.limiteRefuerzos.takeIf { vincularIndex == null && !d.esNuevo }, LocalDate.now(),
        )
        if (motivos.isEmpty()) return false
        _state.update { it.copy(pendienteForzar = PendienteForzar(equipoIndex, jugador, motivos, vincularIndex)) }
        return true
    }

    fun descartarForzar() = _state.update { it.copy(pendienteForzar = null) }

    /** El admin autoriza al jugador pese a la regla; queda en la bitácora. */
    fun forzar() {
        val p = _state.value.pendienteForzar ?: return
        val d = _state.value.draft ?: return
        _state.update { it.copy(pendienteForzar = null) }
        if (p.vincularIndex == null) agregarSinRevisar(p.equipoIndex, p.jugador)
        else vincularSinRevisar(p.equipoIndex, p.vincularIndex, p.jugador)
        val equipo = d.equipos.getOrNull(p.equipoIndex)?.nombre.orEmpty()
        val u = usuario ?: return
        viewModelScope.launch {
            runCatching {
                cobrosRepo.registrarEnBitacora(u, AccionBitacora.ElegibilidadForzada, "${d.nombre} · $equipo: ${p.texto}", d.id?.let { "torneos/$it" }.orEmpty())
            }
        }
    }

    /** Agrega a la plantilla un jugador de la colección, si cumple la elegibilidad (ver [bloqueado]). */
    fun agregarJugador(equipoIndex: Int, jugador: Jugador): Boolean {
        if (bloqueado(equipoIndex, jugador)) return false
        agregarSinRevisar(equipoIndex, jugador)
        return true
    }

    private fun agregarSinRevisar(equipoIndex: Int, jugador: Jugador) {
        editar { d ->
            d.copy(equipos = d.equipos.mapIndexed { i, eq ->
                if (i == equipoIndex) eq.copy(jugadores = eq.jugadores + JugadorEquipo(jugador.nombre, jugador.id)) else eq
            })
        }
    }

    /** Liga un jugador viejo (solo nombre) con su registro en la colección para que acumule estadísticas. */
    fun vincularJugador(equipoIndex: Int, jugadorIndex: Int, jugador: Jugador): Boolean {
        if (bloqueado(equipoIndex, jugador, jugadorIndex)) return false
        vincularSinRevisar(equipoIndex, jugadorIndex, jugador)
        return true
    }

    private fun vincularSinRevisar(equipoIndex: Int, jugadorIndex: Int, jugador: Jugador) {
        editar { d ->
            d.copy(equipos = d.equipos.mapIndexed { i, eq ->
                if (i != equipoIndex) eq
                else eq.copy(jugadores = eq.jugadores.mapIndexed { j, je ->
                    if (j == jugadorIndex) JugadorEquipo(jugador.nombre, jugador.id) else je
                })
            })
        }
    }

    /** Lista pegada: uno por renglón o separados por coma; quita números y viñetas (Interaccion.nombresPegados). */
    private fun separarNombres(texto: String) = Interaccion.nombresPegados(texto).map { it.uppercase() }.distinct()

    fun eliminarJugador(equipoIndex: Int, jugadorIndex: Int) = editar { d ->
        d.copy(equipos = d.equipos.mapIndexed { i, eq ->
            if (i == equipoIndex) eq.copy(jugadores = eq.jugadores.filterIndexed { j, _ -> j != jugadorIndex }) else eq
        })
    }

    // ---------- Persistencia ----------

    /** Guarda el borrador. Devuelve el id del torneo (nuevo o existente) vía [onSaved]. */
    fun guardar(onSaved: (String) -> Unit = {}) {
        val d = _state.value.draft ?: return
        if (d.nombre.isBlank()) {
            _mensajes.tryEmit("El torneo necesita un nombre")
            return
        }
        val base = _state.value.original?.equipos.orEmpty()
        val cuotasAntes = _state.value.original?.cuotas
        viewModelScope.launch {
            _state.update { it.copy(guardando = true) }
            runCatching {
                val horarios = d.horarios.sorted()
                if (d.id == null) {
                    val id = repo.crearTorneo(d.nombre.trim(), d.status, d.equipos, horarios, d.cancha, d.cuotas, d.limiteRefuerzos)
                    id to CanteraRepository.TorneoGuardado(d.equipos, 0)
                } else {
                    // Los equipos guardados pueden traer refuerzos agregados mientras se editaba
                    d.id to repo.actualizarTorneo(d.id, d.nombre.trim(), d.status, base, d.equipos, horarios, d.renombres, d.cuotas, d.limiteRefuerzos)
                }.also {
                    // Cambiar las cuotas cambia lo que deben todos los equipos: que quede registrado
                    if (d.id != null && cuotasAntes != null && cuotasAntes != d.cuotas && usuario != null) {
                        runCatching {
                            cobrosRepo.registrarEnBitacora(
                                usuario, AccionBitacora.CuotasCambiadas,
                                "${d.nombre.trim()}: inscripción ${dinero(cuotasAntes.inscripcionCent)} → ${dinero(d.cuotas.inscripcionCent)}, " +
                                    "arbitraje ${dinero(cuotasAntes.arbitrajeCent)} → ${dinero(d.cuotas.arbitrajeCent)}",
                                "torneos/${d.id}",
                            )
                        }
                    }
                }
            }.onSuccess { (id, resultado) ->
                val guardado = d.copy(id = id, equipos = resultado.equipos, renombres = emptyMap())
                _state.update { it.copy(guardando = false, draft = guardado, original = guardado) }
                // Pudo pasar de activo a inactivo o al revés: la lista de inactivos no es en tiempo real
                if (_state.value.mostrarInactivos || d.status == TorneoStatus.Inactivo) cargarInactivos()
                val aviso = TamanoTorneo.aviso(guardado.nombre.trim(), resultado.bytes)
                _mensajes.emit(aviso?.let { "Cambios guardados. $it" } ?: "Cambios guardados")
                onSaved(id)
            }.onFailure { e ->
                _state.update { it.copy(guardando = false) }
                _mensajes.emit("No se pudo guardar: ${e.message}")
            }
        }
    }

    fun eliminar(id: String, onDone: () -> Unit) {
        viewModelScope.launch {
            val nombre = _state.value.torneos.firstOrNull { it.id == id }?.nombre.orEmpty()
            runCatching { repo.eliminarTorneo(id, nombre, usuario) }
                .onSuccess { cerrar(); _mensajes.emit("Torneo eliminado"); onDone() }
                .onFailure { _mensajes.emit("No se pudo eliminar: ${it.message}") }
        }
    }

    // ---------- Liguilla ----------

    fun iniciarLiguilla(torneo: Torneo, cantidad: Int) {
        val config = Liguilla.iniciar(torneo, cantidad).getOrElse {
            _mensajes.tryEmit(it.message ?: "No se pudo iniciar la liguilla")
            return
        }
        viewModelScope.launch {
            runCatching { repo.iniciarLiguilla(torneo.id, config) }
                .onSuccess {
                    editar { it.copy(status = TorneoStatus.Liguilla) }
                    _state.update { it.copy(original = it.original?.copy(status = TorneoStatus.Liguilla)) }
                    _mensajes.emit("Liguilla iniciada 🏆")
                }
                .onFailure { _mensajes.emit("Error: ${it.message}") }
        }
    }

    /** Calcula la siguiente ronda; si todo está listo devuelve la acción a confirmar. */
    fun prepararAvance(torneo: Torneo): Liguilla.Avance = Liguilla.avanzar(torneo)

    /** Guarda la ronda. Si es el cierre de la final, también suma las estadísticas del torneo a los jugadores. */
    fun confirmarAvance(torneo: Torneo, config: ConfigLiguilla, exito: String) {
        // Un doble toque en "Confirmar" no debe guardar la ronda (ni sumar estadísticas) dos veces
        if (avanzando) return
        avanzando = true
        viewModelScope.launch {
            runCatching {
                val campeon = config.campeon
                if (campeon == null) {
                    repo.actualizarLiguilla(torneo.id, config)
                    exito
                } else {
                    val cierre = EstadisticasTorneo.alCerrar(torneo, campeon)
                    avisoSalon(repo.cerrarLiguilla(torneo.id, config, cierre.stats))
                    if (cierre.goleadores.isEmpty()) exito
                    else "$exito · Goleador: ${cierre.goleadores.joinToString(", ")} (${cierre.golesGoleador})"
                }
            }
                .onSuccess { _mensajes.emit(it) }
                .onFailure {
                    if (it is CanteraRepository.LiguillaYaCerrada) _mensajes.emit(it.message.orEmpty())
                    else _mensajes.emit("Error: ${it.message}")
                }
            avanzando = false
        }
    }

    private var avanzando = false

    /** Avisa si resumen/salon (Salón de la fama de la web) se acerca a 1 MiB o ya no cupo el torneo (como el panel). */
    private fun avisoSalon(r: CanteraRepository.TamanoSalon) {
        val kb = r.bytes / 1024
        if (!r.cabe) _mensajes.tryEmit("El Salón de la fama ya está lleno ($kb KB): este torneo no se agregó. Usa «Recalcular resúmenes» para dejar los más recientes.")
        else if (r.bytes > ResumenesTorneo.AVISO_SALON_BYTES) _mensajes.tryEmit("El Salón de la fama ocupa $kb KB de 1,024: se acerca al límite.")
    }

    /** Rehace los resúmenes de la web desde los torneos con campeón (1 lectura por torneo). Espejo de recalcularResumenes del panel. */
    fun recalcularResumenes() {
        if (_state.value.recalculando) return
        _state.update { it.copy(recalculando = true) }
        viewModelScope.launch {
            runCatching { repo.recalcularResumenes() }
                .onSuccess { r ->
                    _mensajes.emit("Resúmenes listos: ${r.torneos} torneos y ${r.jugadores} jugadores (${r.bytes / 1024} KB)" +
                        if (r.omitidos > 0) " · ${r.omitidos} torneos viejos no cupieron" else "")
                }
                .onFailure { _mensajes.emit("No se pudieron recalcular: ${it.message}") }
            _state.update { it.copy(recalculando = false) }
        }
    }

    /** Archiva un torneo con campeón (ver CanteraRepository.archivarTorneo) y cierra el editor. */
    fun archivar(torneo: Torneo) {
        if (avanzando) return
        avanzando = true
        viewModelScope.launch {
            runCatching { repo.archivarTorneo(torneo.id, usuario) }
                .onSuccess { jornadas ->
                    cerrar()
                    if (_state.value.mostrarInactivos) cargarInactivos()
                    _mensajes.emit(
                        if (jornadas > 0) "${torneo.nombre} archivado · $jornadas jornadas viejas borradas"
                        else "${torneo.nombre} archivado"
                    )
                }
                .onFailure { _mensajes.emit("No se pudo archivar: ${it.message}") }
            avanzando = false
        }
    }

    fun mensaje(texto: String) {
        _mensajes.tryEmit(texto)
    }
}
