package com.blacklabs.cantera.admin.ui

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.blacklabs.cantera.admin.data.CuentasRepository
import com.blacklabs.cantera.admin.data.ReintentoPerfil
import com.blacklabs.cantera.admin.data.Usuario
import com.blacklabs.cantera.admin.data.mensajeDeError
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.catch
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.flow.onEach
import kotlinx.coroutines.flow.retryWhen
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.flow.transformLatest

/** En qué punto está la sesión: decide entre login, panel o pantalla de "sin acceso". */
sealed interface Sesion {
    data object Cargando : Sesion
    data object SinSesion : Sesion
    data class Activa(val usuario: Usuario) : Sesion
    data class SinAcceso(val email: String, val motivo: String) : Sesion
}

/**
 * Sigue la sesión de Firebase y el perfil del usuario (`usuarios/{uid}`).
 * Si el usuario no tiene perfil y todavía no hay administrador, lo registra como el primero.
 * Si Firestore rechaza la escucha del perfil, renueva el token y la vuelve a abrir antes de mostrar «Sin acceso».
 */
@OptIn(ExperimentalCoroutinesApi::class)
class SesionViewModel(private val repo: CuentasRepository = CuentasRepository.instance) : ViewModel() {

    /** Para reintentar después de un error (p. ej. sin conexión al reclamar la administración). */
    private val reintentos = MutableStateFlow(0)

    val sesion = reintentos.flatMapLatest { repo.usuario }
        .flatMapLatest { user ->
            if (user == null) return@flatMapLatest flowOf<Sesion>(Sesion.SinSesion)
            val email = user.email.orEmpty()
            // Un rechazo pasajero corta la escucha: se renueva el token y se vuelve a escuchar (ReintentoPerfil)
            var fallos = 0
            repo.perfil(user.uid)
                .retryWhen { e, _ ->
                    if (!ReintentoPerfil.debeReintentar(ReintentoPerfil.codigo(e), fallos)) return@retryWhen false
                    val ms = ReintentoPerfil.espera(fallos++)
                    repo.renovarToken()
                    delay(ms)
                    true
                }
                .onEach { fallos = 0 }
                .transformLatest<Usuario?, Sesion> { perfil ->
                    when {
                        perfil == null -> {
                            emit(Sesion.Cargando)
                            if (repo.sistemaInicializado()) {
                                emit(Sesion.SinAcceso(email, "Tu cuenta no tiene un rol asignado. Pide a un administrador que te dé acceso."))
                            } else {
                                // Primer usuario: se vuelve administrador; el perfil llega por el listener
                                repo.reclamarAdministracion()
                            }
                        }
                        !perfil.activo -> emit(Sesion.SinAcceso(email, "Tu cuenta está desactivada. Habla con un administrador."))
                        else -> emit(Sesion.Activa(perfil))
                    }
                }
                .catch { e -> emit(Sesion.SinAcceso(email, "No se pudo cargar tu cuenta: ${mensajeDeError(e)}")) }
        }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), Sesion.Cargando)

    fun reintentar() {
        reintentos.value++
    }

    fun cerrarSesion() = repo.cerrarSesion()
}
