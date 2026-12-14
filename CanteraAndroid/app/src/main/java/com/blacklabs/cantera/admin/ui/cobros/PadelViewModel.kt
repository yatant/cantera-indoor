package com.blacklabs.cantera.admin.ui.cobros

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.blacklabs.cantera.admin.data.Cobro
import com.blacklabs.cantera.admin.data.CobrosRepository
import com.blacklabs.cantera.admin.data.PadelRepository
import com.blacklabs.cantera.admin.data.TipoCobro
import com.blacklabs.cantera.admin.data.Usuario
import com.blacklabs.cantera.admin.data.mensajeDeError
import com.blacklabs.cantera.admin.domain.ApartadoPadel
import com.blacklabs.cantera.admin.domain.CanchaPadel
import com.blacklabs.cantera.admin.domain.ConfigPadel
import com.blacklabs.cantera.admin.domain.DiaPadel
import com.blacklabs.cantera.admin.domain.HorarioDiaPadel
import com.blacklabs.cantera.admin.domain.Padel
import com.blacklabs.cantera.admin.domain.RenglonPadel
import com.blacklabs.cantera.admin.ui.cuenta.Operacion
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asSharedFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.catch
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import java.time.LocalDate
import java.time.LocalTime

data class PadelUiState(
    val fecha: LocalDate = LocalDate.now(),
    val config: ConfigPadel? = null,
    val apartados: List<ApartadoPadel>? = null,
    /** Cobros de pádel del mes (por la fecha del apartado, no del pago). */
    val cobros: List<Cobro> = emptyList(),
    val op: Operacion = Operacion(),
) {
    /** Pagado de cada apartado (id → centavos). */
    val pagado: Map<String, Long> get() = Padel.pagadoPorApartado(apartados.orEmpty(), cobros)

    val tabla: List<RenglonPadel>
        get() = if (config != null && apartados != null) Padel.tablaDelDia(config, apartados, fecha.toString()) else emptyList()

    /** La hora ya empezó (no se aparta en el pasado). */
    fun pasada(hora: String): Boolean {
        val hoy = LocalDate.now()
        if (fecha != hoy) return fecha.isBefore(hoy)
        val ahora = LocalTime.now().let { it.hour * 60 + it.minute }
        return (Padel.minutos(hora) ?: 0) < ahora
    }
}

/** Cobros → Pádel (solo admin): rentas de 1 hora en las canchas Negra y Azul. Igual que admin/cobros/padel.js. */
@OptIn(ExperimentalCoroutinesApi::class)
class PadelViewModel(
    private val usuario: Usuario,
    private val repo: PadelRepository = PadelRepository.instance,
    private val cobrosRepo: CobrosRepository = CobrosRepository.instance,
) : ViewModel() {
    private val _state = MutableStateFlow(PadelUiState())
    val state = _state.asStateFlow()
    private val _mensajes = MutableSharedFlow<String>(extraBufferCapacity = 4)
    val mensajes = _mensajes.asSharedFlow()

    init {
        viewModelScope.launch {
            repo.config()
                .catch { e -> _mensajes.emit("No se pudo leer el horario: ${mensajeDeError(e)}"); _state.update { it.copy(config = ConfigPadel()) } }
                .collect { c -> _state.update { it.copy(config = c) } }
        }
        viewModelScope.launch {
            _state.map { Padel.mesDe(it.fecha.toString()) }.distinctUntilChanged()
                .flatMapLatest { mes -> _state.update { it.copy(apartados = null) }; repo.apartados(mes) }
                .catch { e -> _mensajes.emit("No se pudieron cargar los apartados: ${mensajeDeError(e)}"); _state.update { it.copy(apartados = emptyList()) } }
                .collect { l -> _state.update { it.copy(apartados = l) } }
        }
        viewModelScope.launch {
            _state.map { Padel.mesDe(it.fecha.toString()) }.distinctUntilChanged()
                .flatMapLatest { mes -> cobrosRepo.cobrosDeRentas("$mes-01", "$mes-31") }
                .map { l -> l.filter { it.tipo == TipoCobro.Padel } }
                .catch { e -> _mensajes.emit("No se pudieron cargar los cobros del pádel: ${mensajeDeError(e)}") }
                .collect { l -> _state.update { it.copy(cobros = l) } }
        }
    }

    fun moverDia(paso: Long) = _state.update { it.copy(fecha = it.fecha.plusDays(paso)) }
    fun irA(dia: LocalDate) = _state.update { it.copy(fecha = dia) }
    fun limpiarError() = _state.update { it.copy(op = it.op.copy(error = null)) }

    private fun fallo(msg: String) = _state.update { it.copy(op = Operacion(error = msg)) }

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

    fun apartar(cancha: CanchaPadel, fecha: String, inicio: String, nombre: String, telefono: String, precioCent: Long?, onDone: () -> Unit) {
        Padel.errorApartado(nombre, telefono)?.let { e -> return _state.update { it.copy(op = Operacion(error = e, campo = Padel.campoApartado(nombre, telefono))) } }
        if (precioCent == null || precioCent < 0) return _state.update { it.copy(op = Operacion(error = "El precio no es válido.", campo = "precio")) }
        ejecutar("Apartado: ${cancha.nombre} a las $inicio", onDone) {
            repo.apartar(cancha, fecha, inicio, nombre, telefono, precioCent, usuario)
        }
    }

    fun cancelar(a: ApartadoPadel, motivo: String, onDone: () -> Unit) =
        ejecutar("Hora liberada", onDone) { repo.cancelar(a, motivo, usuario) }

    fun guardarConfig(precioHoraCent: Long?, horario: Map<DiaPadel, HorarioDiaPadel>, onDone: () -> Unit) {
        if (precioHoraCent == null || precioHoraCent < 0) return fallo("El precio no es válido.")
        Padel.errorHorario(horario)?.let { return fallo(it) }
        ejecutar("Horario y precio guardados", onDone) { repo.guardarConfig(ConfigPadel(precioHoraCent, horario, true)) }
    }
}
