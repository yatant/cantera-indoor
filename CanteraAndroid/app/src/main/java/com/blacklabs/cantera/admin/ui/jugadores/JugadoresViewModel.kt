package com.blacklabs.cantera.admin.ui.jugadores

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.blacklabs.cantera.admin.data.CanteraRepository
import com.blacklabs.cantera.admin.data.Jugador
import com.blacklabs.cantera.admin.data.Usuario
import com.blacklabs.cantera.admin.data.normalizarNombre
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asSharedFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.catch
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

data class JugadoresUiState(
    val cargando: Boolean = true,
    val jugadores: List<Jugador> = emptyList(),
    val creando: Boolean = false,
) {
    /** Búsqueda tipo `LIKE '%texto%'`. Sin texto devuelve todos. */
    fun buscar(texto: String): List<Jugador> =
        if (texto.isBlank()) jugadores else jugadores.filter { it.coincide(texto) }

    fun porId(id: String?) = id?.let { i -> jugadores.firstOrNull { it.id == i } }
}

/**
 * Colección de jugadores. Se usa a nivel de actividad (pestaña Jugadores, editor de equipos
 * y marcador comparten la misma instancia), así la lista se descarga una sola vez.
 */
class JugadoresViewModel(private val repo: CanteraRepository = CanteraRepository.instance) : ViewModel() {

    private val _state = MutableStateFlow(JugadoresUiState())
    val state = _state.asStateFlow()

    private val _mensajes = MutableSharedFlow<String>(extraBufferCapacity = 4)
    val mensajes = _mensajes.asSharedFlow()

    init {
        viewModelScope.launch {
            repo.jugadores()
                .catch { e ->
                    _state.update { it.copy(cargando = false) }
                    _mensajes.emit("Error al cargar jugadores: ${e.message}")
                }
                .collect { l ->
                    _state.update { it.copy(cargando = false, jugadores = l.jugadores) }
                    // Solo con datos del servidor: la copia local podría traer una marca de revisión vieja
                    if (!resumenRevisado && l.delServidor) {
                        resumenRevisado = true
                        viewModelScope.launch {
                            runCatching { repo.revisarResumenSiToca(l) }
                                .onFailure { e -> android.util.Log.w("Jugadores", "No se pudo revisar el resumen de jugadores", e) }
                        }
                    }
                }
        }
    }

    /** Se revisa a lo más una vez por sesión de la app (y solo si toca, ver revisarResumenSiToca). */
    private var resumenRevisado = false

    /** Guarda nombre y año de [jugador]; [onListo] se llama solo si se guardó. */
    fun editar(jugador: Jugador, nombre: String, anioNacimiento: Int, usuario: Usuario?, onListo: () -> Unit) {
        if (_state.value.creando) return
        viewModelScope.launch {
            _state.update { it.copy(creando = true) }
            runCatching { repo.editarJugador(jugador, nombre, anioNacimiento, _state.value.jugadores, usuario) }
                .onSuccess {
                    _state.update { it.copy(creando = false) }
                    onListo()
                    _mensajes.emit("Jugador actualizado")
                }
                .onFailure { e ->
                    _state.update { it.copy(creando = false) }
                    _mensajes.emit(if (e is CanteraRepository.JugadorDuplicado) e.message.orEmpty() else "No se pudo guardar: ${e.message}")
                }
        }
    }

    /** Junta [quita] en [queda] (ver CanteraRepository.unificarJugadores); [onListo] se llama solo si se unificó. */
    fun unificar(queda: Jugador, quita: Jugador, usuario: Usuario?, onListo: () -> Unit) {
        if (_state.value.creando) return
        viewModelScope.launch {
            _state.update { it.copy(creando = true) }
            runCatching { repo.unificarJugadores(queda.id, quita.id, usuario) }
                .onSuccess { n ->
                    _state.update { it.copy(creando = false) }
                    onListo()
                    val torneos = if (n == 0) "" else " ($n ${if (n == 1) "torneo actualizado" else "torneos actualizados"})"
                    _mensajes.emit("${quita.nombre} quedó unificado en ${queda.nombre}$torneos")
                }
                .onFailure { e ->
                    _state.update { it.copy(creando = false) }
                    _mensajes.emit("No se pudo unificar: ${e.message}")
                }
        }
    }

    /**
     * Crea el jugador y lo entrega en [onCreado]. Si ya existe uno con el mismo nombre
     * y año de nacimiento, entrega ese en lugar de duplicarlo.
     */
    fun crear(nombre: String, anioNacimiento: Int, onCreado: (Jugador) -> Unit) {
        val limpio = nombre.trim().replace(Regex("\\s+"), " ").uppercase()
        if (limpio.isEmpty() || _state.value.creando) return
        _state.value.jugadores
            .firstOrNull { it.busqueda == normalizarNombre(limpio) && it.anioNacimiento == anioNacimiento }
            ?.let { return onCreado(it) }
        viewModelScope.launch {
            _state.update { it.copy(creando = true) }
            runCatching { repo.crearJugador(limpio, anioNacimiento) }
                .onSuccess { jugador ->
                    _state.update { it.copy(creando = false) }
                    onCreado(jugador)
                }
                .onFailure { e ->
                    _state.update { it.copy(creando = false) }
                    _mensajes.emit("No se pudo crear el jugador: ${e.message}")
                }
        }
    }
}
