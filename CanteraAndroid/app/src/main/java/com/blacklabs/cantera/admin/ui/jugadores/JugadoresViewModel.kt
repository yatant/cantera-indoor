package com.blacklabs.cantera.admin.ui.jugadores

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.blacklabs.cantera.admin.data.CanteraRepository
import com.blacklabs.cantera.admin.data.Jugador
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
                .collect { (lista, delServidor) ->
                    _state.update { it.copy(cargando = false, jugadores = lista) }
                    // Solo con datos del servidor: la copia local podría traer estadísticas viejas
                    if (!resumenRevisado && delServidor && lista.isNotEmpty()) {
                        resumenRevisado = true
                        sincronizarResumen(lista)
                    }
                }
        }
    }

    /** Se revisa una vez por sesión de la app, con la primera lista que llega del servidor. */
    private var resumenRevisado = false

    /**
     * La web lee `resumen/jugadores` en lugar de toda la colección; aquí se corrige si se desfasó.
     * También borra la fecha de nacimiento completa de los jugadores del formato anterior.
     */
    private fun sincronizarResumen(lista: List<Jugador>) {
        viewModelScope.launch {
            runCatching { repo.sincronizarResumenJugadores(lista) }
                .onFailure { e -> android.util.Log.w("Jugadores", "No se pudo sincronizar el resumen de la web", e) }
            runCatching { repo.quitarFechasCompletas(lista) }
                .onFailure { e -> android.util.Log.w("Jugadores", "No se pudieron quitar las fechas completas", e) }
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
