package com.blacklabs.cantera.admin.ui.torneos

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
) {
    val esNuevo get() = id == null
    val cancha get() = Canchas.de(canchaId)

    companion object {
        fun from(t: Torneo) = TorneoDraft(t.id, t.nombre, t.status, t.equipos, t.horariosPermitidos.toSet(), t.canchaId)
    }
}

data class TorneosUiState(
    val cancha: Cancha = Canchas.rapido,
    val cargando: Boolean = true,
    /** Solo los torneos de [cancha]. */
    val torneos: List<Torneo> = emptyList(),
    val mostrarInactivos: Boolean = false,
    val draft: TorneoDraft? = null,
    val original: TorneoDraft? = null,
    val guardando: Boolean = false,
) {
    val visibles get() = if (mostrarInactivos) torneos else torneos.filter { it.status != TorneoStatus.Inactivo }
    val hayCambios get() = draft != null && draft != original
    val torneoEditado get() = draft?.id?.let { id -> torneos.firstOrNull { it.id == id } }

    /** Aviso si el documento del torneo abierto se acerca al límite de Firestore (ver TamanoTorneo). */
    val avisoTamano get() = torneoEditado?.let { TamanoTorneo.aviso(it.nombre, TamanoTorneo.estimar(it)) }
}

/** Torneos de una cancha; hay una instancia por cancha. */
class TorneosViewModel(
    cancha: Cancha = Canchas.rapido,
    private val repo: CanteraRepository = CanteraRepository.instance,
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
                    _state.update { it.copy(cargando = false, torneos = lista.filter { t -> t.canchaId == cancha.id }) }
                }
        }
    }

    fun toggleInactivos() = _state.update { it.copy(mostrarInactivos = !it.mostrarInactivos) }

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
        if (draft.equipos.any { it.nombre == limpio }) {
            _mensajes.tryEmit("Ya existe un equipo llamado $limpio")
            return false
        }
        editar { it.copy(equipos = it.equipos + Equipo(limpio)) }
        return true
    }

    /** Agrega varios equipos de una lista pegada (uno por línea o separados por coma). Devuelve cuántos entraron. */
    fun agregarEquipos(texto: String): Int {
        val draft = _state.value.draft ?: return 0
        val existentes = draft.equipos.map { it.nombre }.toSet()
        val nuevos = separarNombres(texto).filter { it !in existentes }
        if (nuevos.isNotEmpty()) editar { it.copy(equipos = it.equipos + nuevos.map(::Equipo)) }
        return nuevos.size
    }

    fun renombrarEquipo(index: Int, nombre: String): Boolean {
        val limpio = nombre.trim().uppercase()
        val draft = _state.value.draft ?: return false
        if (limpio.isEmpty()) return false
        if (draft.equipos.withIndex().any { (i, eq) -> i != index && eq.nombre == limpio }) {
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

    /** Agrega a la plantilla un jugador de la colección. Un jugador solo puede estar en un equipo del torneo. */
    fun agregarJugador(equipoIndex: Int, jugador: Jugador): Boolean {
        equipoDe(jugador.id)?.let {
            _mensajes.tryEmit("${jugador.nombre} ya está en $it")
            return false
        }
        editar { d ->
            d.copy(equipos = d.equipos.mapIndexed { i, eq ->
                if (i == equipoIndex) eq.copy(jugadores = eq.jugadores + JugadorEquipo(jugador.nombre, jugador.id)) else eq
            })
        }
        return true
    }

    /** Liga un jugador viejo (solo nombre) con su registro en la colección para que acumule estadísticas. */
    fun vincularJugador(equipoIndex: Int, jugadorIndex: Int, jugador: Jugador): Boolean {
        equipoDe(jugador.id)?.let {
            _mensajes.tryEmit("${jugador.nombre} ya está en $it")
            return false
        }
        editar { d ->
            d.copy(equipos = d.equipos.mapIndexed { i, eq ->
                if (i != equipoIndex) eq
                else eq.copy(jugadores = eq.jugadores.mapIndexed { j, je ->
                    if (j == jugadorIndex) JugadorEquipo(jugador.nombre, jugador.id) else je
                })
            })
        }
        return true
    }

    private fun separarNombres(texto: String) =
        texto.split('\n', ',', ';').map { it.trim().uppercase() }.filter { it.isNotEmpty() }.distinct()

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
        viewModelScope.launch {
            _state.update { it.copy(guardando = true) }
            runCatching {
                val horarios = d.horarios.sorted()
                if (d.id == null) {
                    val id = repo.crearTorneo(d.nombre.trim(), d.status, d.equipos, horarios, d.cancha)
                    id to CanteraRepository.TorneoGuardado(d.equipos, 0)
                } else {
                    // Los equipos guardados pueden traer refuerzos agregados mientras se editaba
                    d.id to repo.actualizarTorneo(d.id, d.nombre.trim(), d.status, base, d.equipos, horarios, d.renombres)
                }
            }.onSuccess { (id, resultado) ->
                val guardado = d.copy(id = id, equipos = resultado.equipos, renombres = emptyMap())
                _state.update { it.copy(guardando = false, draft = guardado, original = guardado) }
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
            runCatching { repo.eliminarTorneo(id) }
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
                    repo.cerrarLiguilla(torneo.id, config, cierre.stats)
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

    fun mensaje(texto: String) {
        _mensajes.tryEmit(texto)
    }
}
