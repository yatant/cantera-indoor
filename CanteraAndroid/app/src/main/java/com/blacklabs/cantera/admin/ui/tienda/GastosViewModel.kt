package com.blacklabs.cantera.admin.ui.tienda

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.blacklabs.cantera.admin.data.CategoriaGasto
import com.blacklabs.cantera.admin.data.Gasto
import com.blacklabs.cantera.admin.data.ComprasCalc
import com.blacklabs.cantera.admin.data.GastoNuevo
import com.blacklabs.cantera.admin.data.PagoGasto
import com.blacklabs.cantera.admin.data.Personal
import com.blacklabs.cantera.admin.data.PosRepository
import com.blacklabs.cantera.admin.data.ResumenGastos
import com.blacklabs.cantera.admin.data.Turno
import com.blacklabs.cantera.admin.data.Usuario
import com.blacklabs.cantera.admin.data.dinero
import com.blacklabs.cantera.admin.data.mensajeDeError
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
import java.time.LocalDateTime
import java.time.YearMonth

data class GastosUiState(
    val mes: YearMonth = YearMonth.now(),
    val gastos: List<Gasto>? = null,
    val personal: List<Personal> = emptyList(),
    val turnosAbiertos: List<Turno> = emptyList(),
    val op: Operacion = Operacion(),
) {
    val resumen get() = ResumenGastos.de(gastos.orEmpty())
    val esMesActual get() = mes == YearMonth.now()
}

/** Datos del formulario de un gasto nuevo (los valida [GastosViewModel.registrar]). */
data class FormGasto(
    val dia: LocalDate,
    val montoCent: Long?,
    val categoria: CategoriaGasto,
    val descripcion: String,
    val pago: PagoGasto,
    val turno: Turno? = null,
    val persona: Personal? = null,
    val periodo: String = "",
    val rfc: String = "",
    val folioFiscal: String = "",
)

@OptIn(ExperimentalCoroutinesApi::class)
class GastosViewModel(
    private val usuario: Usuario,
    private val repo: PosRepository = PosRepository.instance,
) : ViewModel() {
    private val _state = MutableStateFlow(GastosUiState())
    val state = _state.asStateFlow()
    private val _mensajes = MutableSharedFlow<String>(extraBufferCapacity = 4)
    val mensajes = _mensajes.asSharedFlow()

    init {
        viewModelScope.launch {
            _state.map { it.mes }.distinctUntilChanged()
                .flatMapLatest { repo.gastosDelMes(it.toString()) }
                .catch { e -> _mensajes.emit("No se pudieron cargar los gastos: ${mensajeDeError(e)}"); _state.update { it.copy(gastos = emptyList()) } }
                .collect { lista -> _state.update { it.copy(gastos = lista) } }
        }
        viewModelScope.launch {
            repo.personal().catch { e -> _mensajes.emit("No se pudo cargar el personal: ${mensajeDeError(e)}") }
                .collect { lista -> _state.update { it.copy(personal = lista) } }
        }
        viewModelScope.launch {
            repo.turnosAbiertos().catch { }.collect { lista -> _state.update { it.copy(turnosAbiertos = lista) } }
        }
    }

    fun moverMes(paso: Long) = _state.update {
        val nuevo = it.mes.plusMonths(paso)
        if (nuevo.isAfter(YearMonth.now())) it else it.copy(mes = nuevo, gastos = null)
    }

    fun limpiarError() = _state.update { it.copy(op = it.op.copy(error = null)) }

    private fun fallo(msg: String, campo: String? = null) = _state.update { it.copy(op = Operacion(error = msg, campo = campo)) }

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

    fun registrar(f: FormGasto, onDone: () -> Unit) {
        val monto = f.montoCent
        when {
            monto == null || monto <= 0 -> return fallo("Escribe el monto.", "monto")
            f.dia.isAfter(LocalDate.now()) -> return fallo("Elige una fecha que no sea futura.")
            f.categoria == CategoriaGasto.Sueldos && f.persona == null -> return fallo("Elige a quién se le paga el sueldo.")
            f.categoria != CategoriaGasto.Sueldos && f.descripcion.isBlank() -> return fallo("Escribe en qué se gastó.", "descripcion")
            f.pago == PagoGasto.Caja && f.turno == null -> return fallo("Elige de qué caja (turno abierto) salió el dinero.")
        }
        val rfc = f.rfc.trim().uppercase()
        val folioFiscal = f.folioFiscal.trim().uppercase()
        when {
            !ComprasCalc.rfcValido(rfc) -> return fallo("El RFC no tiene el formato correcto (12 o 13 caracteres).", "rfc")
            !ComprasCalc.folioFiscalValido(folioFiscal) -> return fallo("El folio fiscal debe tener 36 caracteres con guiones (está en la factura).", "folioFiscal")
        }
        val sueldo = f.categoria == CategoriaGasto.Sueldos
        val gasto = GastoNuevo(
            dia = f.dia,
            montoCent = monto,
            categoria = f.categoria,
            descripcion = f.descripcion.ifBlank { if (sueldo) "Sueldo ${f.persona?.nombre.orEmpty()}" else "" },
            pago = f.pago,
            registradoPor = usuario.uid,
            registradoNombre = usuario.nombreVisible,
            momento = LocalDateTime.now(),
            turnoId = f.turno?.id.takeIf { f.pago == PagoGasto.Caja },
            cajeroId = f.turno?.cajeroId.takeIf { f.pago == PagoGasto.Caja },
            personalId = f.persona?.id.takeIf { sueldo },
            personalNombre = f.persona?.nombre.takeIf { sueldo },
            periodo = if (sueldo) f.periodo else "",
            rfc = rfc,
            folioFiscal = folioFiscal,
        )
        ejecutar("Gasto de ${dinero(monto)} registrado", onDone) { repo.registrarGasto(gasto) }
    }

    fun cancelar(g: Gasto, motivo: String, onDone: () -> Unit) =
        ejecutar("Gasto cancelado", onDone) { repo.cancelarGasto(g, motivo, usuario) }

    fun guardarPersonal(p: Personal, onDone: () -> Unit) {
        if (p.nombre.isBlank()) return fallo("Escribe el nombre.")
        ejecutar(if (p.id.isEmpty()) "${p.nombre.trim()} agregado" else "Datos guardados", onDone) { repo.guardarPersonal(p) }
    }
}
