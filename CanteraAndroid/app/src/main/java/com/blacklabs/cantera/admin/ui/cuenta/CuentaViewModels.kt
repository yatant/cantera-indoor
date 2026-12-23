package com.blacklabs.cantera.admin.ui.cuenta

import com.google.firebase.auth.auth

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.blacklabs.cantera.admin.data.AccesoHuella
import com.blacklabs.cantera.admin.data.CuentasRepository
import com.blacklabs.cantera.admin.data.PASSWORD_MINIMO
import com.blacklabs.cantera.admin.data.Rol
import com.blacklabs.cantera.admin.data.Usuario
import com.blacklabs.cantera.admin.data.correoValido
import com.blacklabs.cantera.admin.data.mensajeDeError
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asSharedFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.catch
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

/** Validación de una contraseña nueva; null si está bien. */
fun errorPassword(nueva: String, confirmacion: String): String? = when {
    nueva.length < PASSWORD_MINIMO -> "La contraseña debe tener al menos $PASSWORD_MINIMO caracteres."
    nueva != confirmacion -> "Las contraseñas no coinciden."
    else -> null
}

/** Operación en curso con su posible error, para mostrarlo dentro del diálogo. */
/** [campo]: a qué campo va [error] (se pinta junto a él); null = error general al pie. */
data class Operacion(val guardando: Boolean = false, val error: String? = null, val campo: String? = null)

// ---------- Mi cuenta ----------

class CuentaViewModel(
    private val repo: CuentasRepository = CuentasRepository.instance,
    private val huella: AccesoHuella = AccesoHuella.instance,
) : ViewModel() {
    /** Correo de la cuenta que entra con huella en este teléfono. */
    val correoHuella = huella.correo

    private val _op = MutableStateFlow(Operacion())
    val op = _op.asStateFlow()

    private val _mensajes = MutableSharedFlow<String>(extraBufferCapacity = 4)
    val mensajes = _mensajes.asSharedFlow()

    fun limpiarError() = _op.update { it.copy(error = null) }

    private fun ejecutar(exito: String, onDone: () -> Unit, bloque: suspend () -> Unit) {
        if (_op.value.guardando) return
        viewModelScope.launch {
            _op.value = Operacion(guardando = true)
            runCatching { bloque() }
                .onSuccess {
                    _op.value = Operacion()
                    onDone()
                    _mensajes.emit(exito)
                }
                .onFailure { e -> _op.value = Operacion(error = mensajeDeError(e)) }
        }
    }

    fun cambiarNombre(nombre: String, onDone: () -> Unit) {
        if (nombre.isBlank()) {
            _op.value = Operacion(error = "Escribe tu nombre.")
            return
        }
        ejecutar("Nombre actualizado", onDone) { repo.cambiarMiNombre(nombre) }
    }

    fun cambiarPassword(actual: String, nueva: String, confirmacion: String, onDone: () -> Unit) {
        val error = if (actual.isBlank()) "Escribe tu contraseña actual." else errorPassword(nueva, confirmacion)
        if (error != null) {
            _op.value = Operacion(error = error)
            return
        }
        ejecutar("Contraseña actualizada", onDone) {
            huella.actualizar(repo.cambiarPassword(actual, nueva), nueva)
        }
    }

    fun activarHuella(password: String, onDone: () -> Unit) {
        if (password.isBlank()) {
            _op.value = Operacion(error = "Escribe tu contraseña.")
            return
        }
        ejecutar("Ya puedes entrar con tu huella", onDone) {
            if (!huella.guardar(repo.confirmarPassword(password), password)) error("Este teléfono no pudo activar la huella.")
        }
    }

    fun desactivarHuella() {
        viewModelScope.launch {
            huella.olvidar()
            _mensajes.emit("Ya no se entra con huella en este teléfono")
        }
    }

    fun enviarmeRestablecer(email: String) {
        viewModelScope.launch {
            runCatching { repo.enviarRestablecerPassword(email) }
                .onSuccess { _mensajes.emit("Te enviamos un correo a $email para elegir una contraseña nueva") }
                .onFailure { e -> _mensajes.emit(mensajeDeError(e)) }
        }
    }
}

// ---------- Usuarios (solo administradores) ----------

data class UsuariosUiState(
    val cargando: Boolean = true,
    val usuarios: List<Usuario> = emptyList(),
    val op: Operacion = Operacion(),
)

class UsuariosViewModel(private val repo: CuentasRepository = CuentasRepository.instance) : ViewModel() {
    private val _state = MutableStateFlow(UsuariosUiState())
    val state = _state.asStateFlow()

    private val _mensajes = MutableSharedFlow<String>(extraBufferCapacity = 4)
    val mensajes = _mensajes.asSharedFlow()

    init {
        viewModelScope.launch {
            repo.usuarios()
                .catch { e ->
                    _state.update { it.copy(cargando = false) }
                    _mensajes.emit("No se pudieron cargar los usuarios: ${mensajeDeError(e)}")
                }
                .collect { lista -> _state.update { it.copy(cargando = false, usuarios = lista) } }
        }
    }

    fun limpiarError() = _state.update { it.copy(op = it.op.copy(error = null)) }

    private fun ejecutar(exito: String, onDone: () -> Unit, bloque: suspend () -> Unit) {
        if (_state.value.op.guardando) return
        viewModelScope.launch {
            _state.update { it.copy(op = Operacion(guardando = true)) }
            runCatching { bloque() }
                .onSuccess {
                    _state.update { it.copy(op = Operacion()) }
                    onDone()
                    _mensajes.emit(exito)
                }
                .onFailure { e -> _state.update { it.copy(op = Operacion(error = mensajeDeError(e))) } }
        }
    }

    fun crear(nombre: String, email: String, password: String, rol: Rol, onDone: () -> Unit) {
        val limpio = email.trim().lowercase()
        val error = when {
            nombre.isBlank() -> "Escribe el nombre."
            !correoValido(limpio) -> "Escribe un correo válido."
            _state.value.usuarios.any { it.email == limpio } -> "Ya hay un usuario con ese correo."
            else -> errorPassword(password, password)
        }
        if (error != null) {
            _state.update { it.copy(op = Operacion(error = error)) }
            return
        }
        ejecutar("Usuario ${nombre.trim()} creado como ${rol.label.lowercase()}", onDone) {
            repo.crearUsuario(limpio, password, nombre, rol)
        }
    }

    fun guardar(u: Usuario, onDone: () -> Unit) {
        if (u.nombre.isBlank()) {
            _state.update { it.copy(op = Operacion(error = "Escribe el nombre.")) }
            return
        }
        val usuarios = _state.value.usuarios
        val actor = usuarios.firstOrNull { it.uid == com.google.firebase.Firebase.auth.currentUser?.uid }
        ejecutar("Cambios guardados", onDone) { repo.actualizarUsuario(u, usuarios.firstOrNull { it.uid == u.uid }, actor) }
    }

    fun enviarRestablecer(u: Usuario) {
        viewModelScope.launch {
            runCatching { repo.enviarRestablecerPassword(u.email) }
                .onSuccess { _mensajes.emit("Se envió a ${u.email} un correo para elegir contraseña nueva") }
                .onFailure { e -> _mensajes.emit(mensajeDeError(e)) }
        }
    }
}
