package com.blacklabs.cantera.admin.ui.escuela

import com.blacklabs.cantera.admin.data.ErrorCampo
import com.blacklabs.cantera.admin.data.validarAlumno
import com.blacklabs.cantera.admin.data.validarPago
import com.blacklabs.cantera.admin.data.validarCuota
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.blacklabs.cantera.admin.data.Alumno
import com.blacklabs.cantera.admin.data.Cobranza
import com.blacklabs.cantera.admin.data.ConfigEscuela
import com.blacklabs.cantera.admin.data.EscuelaRepository
import com.blacklabs.cantera.admin.data.EstadoPago
import com.blacklabs.cantera.admin.data.PagoMes
import com.blacklabs.cantera.admin.data.SituacionAlumno
import com.blacklabs.cantera.admin.data.Usuario
import com.blacklabs.cantera.admin.data.mensajeDeError
import com.blacklabs.cantera.admin.data.normalizarNombre
import com.blacklabs.cantera.admin.ui.cuenta.Operacion
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asSharedFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.catch
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import java.time.LocalDate
import java.time.YearMonth

enum class FiltroEscuela(val label: String) { Faltan("Faltan"), Pagados("Pagaron"), Todos("Todos"), Bajas("Bajas") }

data class EscuelaUiState(
    val cargando: Boolean = true,
    /** Si no se pudo leer la lista de alumnos: se dice en pantalla (no se muestra «0 alumnos»). */
    val errorCarga: String? = null,
    val alumnos: List<Alumno> = emptyList(),
    val config: ConfigEscuela = ConfigEscuela(),
    val mes: YearMonth = YearMonth.now(),
    /** Pagos de los últimos 12 meses (para los adeudos): mes → (alumnoId → pago). */
    val pagosVentana: Map<String, Map<String, PagoMes>> = emptyMap(),
    /** Pagos del mes elegido si queda fuera de esos 12 meses. */
    val pagosFuera: Map<String, PagoMes>? = null,
    val op: Operacion = Operacion(),
) {
    val hoy: LocalDate get() = LocalDate.now()
    val pagosMes get() = pagosFuera ?: pagosVentana[mes.toString()].orEmpty()
    val situaciones: List<SituacionAlumno>
        get() = Cobranza.situaciones(alumnos, mes, pagosMes, pagosVentana, hoy, config.diaLimite)

    /** Los que cuentan este mes (activos y dados de alta). */
    val inscritos get() = situaciones.filter { it.estado != EstadoPago.NoAplica }
    val pagaron get() = inscritos.count { it.estado == EstadoPago.Pagado }
    val faltan get() = inscritos.filter { it.estado != EstadoPago.Pagado }
    val recaudadoCent get() = pagosMes.values.sumOf { it.montoCent }
    val porCobrarCent get() = faltan.size * config.cuotaCent
    val vencido get() = Cobranza.vencido(mes, hoy, config.diaLimite)

    /** Inscritos del mes por año de nacimiento (igual que categoriasEscuela del panel). */
    val categorias get() = Cobranza.categorias(situaciones)

    /** [categoria]: año de nacimiento, o 0 para todas. */
    fun filtrar(f: FiltroEscuela, texto: String, categoria: Int = 0): List<SituacionAlumno> {
        val q = normalizarNombre(texto)
        val base = when (f) {
            FiltroEscuela.Faltan -> faltan.sortedWith(compareByDescending<SituacionAlumno> { it.mesesQueDebe.size }.thenBy { normalizarNombre(it.alumno.nombre) })
            FiltroEscuela.Pagados -> inscritos.filter { it.estado == EstadoPago.Pagado }
            FiltroEscuela.Todos -> inscritos
            FiltroEscuela.Bajas -> situaciones.filter { !it.alumno.activo }
        }
        return base.filter { categoria == 0 || it.alumno.anioNacimiento == categoria }
            .filter { q.isEmpty() || normalizarNombre(it.alumno.nombre).contains(q) || normalizarNombre(it.alumno.tutor).contains(q) }
    }
}

@OptIn(ExperimentalCoroutinesApi::class)
class EscuelaViewModel(
    private val usuario: Usuario,
    private val repo: EscuelaRepository = EscuelaRepository.instance,
) : ViewModel() {
    private val _state = MutableStateFlow(EscuelaUiState())
    val state = _state.asStateFlow()
    private val _mensajes = MutableSharedFlow<String>(extraBufferCapacity = 4)
    val mensajes = _mensajes.asSharedFlow()
    private val mes = MutableStateFlow(YearMonth.now())

    private var escuchaAlumnos: kotlinx.coroutines.Job? = null

    private fun escucharAlumnos() {
        escuchaAlumnos?.cancel()
        escuchaAlumnos = viewModelScope.launch {
            repo.alumnos()
                .catch { e -> _state.update { it.copy(cargando = false, errorCarga = mensajeDeError(e)) } }
                .collect { l -> _state.update { it.copy(alumnos = l, cargando = false, errorCarga = null) } }
        }
    }

    /** Vuelve a abrir la escucha de alumnos después de un error de carga. */
    fun reintentar() {
        _state.update { it.copy(cargando = true, errorCarga = null) }
        escucharAlumnos()
    }

    init {
        val ventana = Cobranza.ventana(LocalDate.now())
        escucharAlumnos()
        viewModelScope.launch {
            repo.config().catch { e -> aviso(e) }.collect { c -> _state.update { it.copy(config = c) } }
        }
        viewModelScope.launch {
            repo.pagos(ventana.first(), ventana.last()).catch { e -> aviso(e) }.collect { p -> _state.update { it.copy(pagosVentana = p) } }
        }
        // El mes elegido ya viene en los 12 meses; si no, se escucha aparte (1 lectura)
        viewModelScope.launch {
            mes.flatMapLatest { m -> if (m in ventana) flowOf(null) else repo.pagos(m, m) }
                .catch { e -> aviso(e) }
                .collect { p -> _state.update { it.copy(pagosFuera = p?.get(_state.value.mes.toString()) ?: p?.let { emptyMap() }) } }
        }
    }

    private suspend fun aviso(e: Throwable) {
        _state.update { it.copy(cargando = false) }
        _mensajes.emit("No se pudo cargar la escuelita: ${mensajeDeError(e)}")
    }

    fun moverMes(paso: Long) {
        val nuevo = _state.value.mes.plusMonths(paso)
        _state.update { it.copy(mes = nuevo, pagosFuera = null) }
        mes.value = nuevo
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

    private fun fallo(msg: String) = _state.update { it.copy(op = Operacion(error = msg)) }
    private fun fallo(e: ErrorCampo) = _state.update { it.copy(op = Operacion(error = e.error, campo = e.campo)) }

    fun guardarAlumno(a: Alumno, onDone: () -> Unit) {
        validarAlumno(a.nombre, a.anioNacimiento, LocalDate.now().year)?.let { return fallo(it) }
        ejecutar(if (a.id.isEmpty()) "${a.nombre.trim()} inscrito" else "Cambios guardados", onDone) { repo.guardarAlumno(a) }
    }

    fun registrarPago(a: Alumno, mes: YearMonth, montoCent: Long?, metodo: String, nota: String, onDone: () -> Unit) {
        validarPago(montoCent)?.let { return fallo(it) }
        val monto = montoCent ?: return
        val pago = PagoMes(monto, metodo, LocalDate.now().toString(), nota.trim(), usuario.nombreVisible)
        ejecutar("Pago de ${a.nombre} registrado (${nombreMes(mes)})", onDone) { repo.registrarPago(mes, a.id, pago) }
    }

    fun quitarPago(a: Alumno, mes: YearMonth) =
        ejecutar("Se quitó el pago de ${a.nombre} (${nombreMes(mes)})", {}) { repo.quitarPago(mes, a, _state.value.pagosMes[a.id], usuario) }

    fun guardarConfig(cuotaCent: Long?, diaLimite: Int?, onDone: () -> Unit) {
        validarCuota(cuotaCent, diaLimite)?.let { return fallo(it) }
        val cuota = cuotaCent ?: return
        val dia = diaLimite ?: return
        ejecutar("Cuota guardada", onDone) { repo.guardarConfig(ConfigEscuela(cuota, dia)) }
    }
}
