package com.blacklabs.cantera.admin.ui.tienda

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.blacklabs.cantera.admin.data.Movimiento
import com.blacklabs.cantera.admin.data.ResumenGastos
import com.blacklabs.cantera.admin.data.PosRepository
import com.blacklabs.cantera.admin.data.Producto
import com.blacklabs.cantera.admin.data.TipoMovimiento
import com.blacklabs.cantera.admin.data.Usuario
import com.blacklabs.cantera.admin.data.VentaGuardada
import com.blacklabs.cantera.admin.data.dinero
import com.blacklabs.cantera.admin.data.mensajeDeError
import com.blacklabs.cantera.admin.domain.EstadisticasPos
import com.blacklabs.cantera.admin.domain.Periodo
import com.blacklabs.cantera.admin.domain.TipoPeriodo
import com.blacklabs.cantera.admin.domain.sumarResumenes
import com.blacklabs.cantera.admin.ui.cuenta.Operacion
import com.google.firebase.firestore.DocumentSnapshot
import kotlinx.coroutines.Job
import kotlinx.coroutines.async
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.asSharedFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.catch
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import java.time.LocalDate

// ViewModels de la sección Tienda (solo administradores). Mismas operaciones que la web /pos.

// ---------- Estadísticas ----------

data class EstadisticasUiState(
    val tipo: TipoPeriodo = TipoPeriodo.Dia,
    val fecha: LocalDate = LocalDate.now(),
    val cargando: Boolean = true,
    val error: String? = null,
    val stats: EstadisticasPos? = null,
    /** Gastos del periodo y ganancia real (ventas − costo − gastos); null si no se pudieron leer. */
    val gastos: ResumenGastos.Resumen? = null,
    val gananciaNetaCent: Long = 0,
) {
    val periodo get() = Periodo.de(tipo, fecha)
    val esActual get() = periodo.contiene(LocalDate.now())
}

class EstadisticasViewModel(private val repo: PosRepository = PosRepository.instance) : ViewModel() {
    private val _state = MutableStateFlow(EstadisticasUiState())
    val state = _state.asStateFlow()

    private var docs: List<Pair<String, Map<String, Any?>>> = emptyList()
    private var ant: List<Pair<String, Map<String, Any?>>> = emptyList()
    private var catalogo: List<Producto> = emptyList()
    private var carga: Job? = null

    init {
        cargar()
        // El catálogo da los nombres actuales y los productos sin ventas
        viewModelScope.launch {
            repo.catalogo.collect { c ->
                if (c.error != null) return@collect
                catalogo = c.productos
                recalcular()
            }
        }
    }

    fun elegirTipo(t: TipoPeriodo) {
        _state.update { it.copy(tipo = t) }
        cargar()
    }

    fun mover(paso: Long) {
        _state.update { it.copy(fecha = Periodo.mover(it.tipo, it.fecha, paso)) }
        cargar()
    }

    fun irAHoy() {
        _state.update { it.copy(fecha = LocalDate.now()) }
        cargar()
    }

    fun recargar() = cargar()

    private fun cargar() {
        val p = _state.value.periodo
        carga?.cancel()
        carga = viewModelScope.launch {
            _state.update { it.copy(cargando = true, error = null) }
            runCatching {
                val a = async { repo.leerResumenes(p.mensual, p.desde, p.hasta) }
                val b = async { repo.leerResumenes(p.mensual, p.antDesde, p.antHasta) }
                // Los gastos son pocos al mes: se leen sueltos. Si fallan, las ventas se muestran igual.
                val g = async { runCatching { repo.gastosEntre(p.mensual, p.desde, p.hasta) }.getOrNull() }
                Triple(a.await(), b.await(), g.await())
            }.onSuccess { (a, b, g) ->
                docs = a.map { it.id to it.datos }
                ant = b.map { it.id to it.datos }
                val total = sumarResumenes(docs.map { it.second })
                val n = { k: String -> (total[k] as? Number)?.toLong() ?: 0L }
                val gastos = g?.let { ResumenGastos.de(it) }
                _state.update {
                    it.copy(
                        cargando = false,
                        gastos = gastos,
                        gananciaNetaCent = ResumenGastos.gananciaNeta(n("ventasCent"), n("costoCent"), gastos?.totalCent ?: 0),
                    )
                }
                recalcular()
            }.onFailure { e ->
                _state.update { it.copy(cargando = false, error = mensajeDeError(e), stats = null) }
            }
        }
    }

    private fun recalcular() {
        if (_state.value.cargando || _state.value.error != null) return
        _state.update { it.copy(stats = EstadisticasPos.calcular(it.periodo, docs, ant, catalogo)) }
    }
}

// ---------- Ventas ----------

data class VentasUiState(
    val dia: LocalDate = LocalDate.now(),
    val ventas: List<VentaGuardada> = emptyList(),
    val cargando: Boolean = true,
    val hayMas: Boolean = false,
    val cancelar: Operacion = Operacion(),
) {
    val totalDia get() = ventas.filterNot { it.cancelada }.sumOf { it.totalCent }
}

class VentasViewModel(
    private val usuario: Usuario,
    private val repo: PosRepository = PosRepository.instance,
) : ViewModel() {
    private val _state = MutableStateFlow(VentasUiState())
    val state = _state.asStateFlow()
    private val _mensajes = MutableSharedFlow<String>(extraBufferCapacity = 4)
    val mensajes = _mensajes.asSharedFlow()
    private var ultimo: DocumentSnapshot? = null
    private var carga: Job? = null

    init {
        cargar()
    }

    fun elegirDia(d: LocalDate) {
        if (d.isAfter(LocalDate.now())) return
        _state.update { it.copy(dia = d, ventas = emptyList()) }
        cargar()
    }

    fun cargar(mas: Boolean = false) {
        if (mas && (_state.value.cargando || !_state.value.hayMas)) return
        carga?.cancel()
        val dia = _state.value.dia.toString()
        carga = viewModelScope.launch {
            _state.update { it.copy(cargando = true) }
            runCatching { repo.ventasDelDia(dia, if (mas) ultimo else null) }
                .onSuccess { p ->
                    ultimo = p.ultimo
                    _state.update { it.copy(cargando = false, hayMas = p.hayMas, ventas = if (mas) it.ventas + p.ventas else p.ventas) }
                }
                .onFailure { e ->
                    _state.update { it.copy(cargando = false) }
                    _mensajes.emit(
                        if ("index" in (e.message ?: "")) "El índice de ventas se está construyendo en Firebase; intenta en unos minutos."
                        else "No se pudieron cargar las ventas: ${mensajeDeError(e)}"
                    )
                }
        }
    }

    fun limpiarError() = _state.update { it.copy(cancelar = it.cancelar.copy(error = null)) }

    fun cancelar(v: VentaGuardada, motivo: String, onDone: () -> Unit) {
        if (_state.value.cancelar.guardando) return
        viewModelScope.launch {
            _state.update { it.copy(cancelar = Operacion(guardando = true)) }
            runCatching { repo.cancelarVenta(v.id, motivo, usuario) }
                .onSuccess {
                    _state.update { s ->
                        s.copy(
                            cancelar = Operacion(),
                            ventas = s.ventas.map { if (it.id == v.id) it.copy(estado = "cancelada", motivoCancelacion = motivo.trim()) else it },
                        )
                    }
                    onDone()
                    _mensajes.emit("Venta de ${dinero(v.totalCent)} cancelada; el stock se regresó")
                }
                .onFailure { e -> _state.update { it.copy(cancelar = Operacion(error = mensajeDeError(e))) } }
        }
    }
}

// ---------- Catálogo e inventario ----------

data class CatalogoUiState(
    val cargando: Boolean = true,
    val productos: List<Producto> = emptyList(),
    val op: Operacion = Operacion(),
) {
    val activos get() = productos.filter { it.activo }
    val categorias get() = productos.map { it.categoria }.distinct().sorted()
    val stockBajo get() = activos.count { it.stockBajo }
    val valorInventario get() = activos.sumOf { it.stock.coerceAtLeast(0) * it.costoCent }
}

class CatalogoViewModel(
    private val usuario: Usuario,
    private val repo: PosRepository = PosRepository.instance,
) : ViewModel() {
    private val _state = MutableStateFlow(CatalogoUiState())
    val state = _state.asStateFlow()
    private val _mensajes = MutableSharedFlow<String>(extraBufferCapacity = 4)
    val mensajes = _mensajes.asSharedFlow()

    /** Últimos movimientos; el listener solo vive mientras la pestaña Inventario está a la vista. */
    val movimientos = repo.movimientos()
        .map<List<Movimiento>, List<Movimiento>?> { it }
        .catch { e -> _mensajes.emit("No se pudo cargar el historial: ${mensajeDeError(e)}"); emit(emptyList()) }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), null)

    init {
        viewModelScope.launch {
            repo.catalogo.collect { c ->
                c.error?.let { e ->
                    _state.update { it.copy(cargando = false) }
                    _mensajes.emit("No se pudo cargar el catálogo: ${mensajeDeError(e)}")
                    return@collect
                }
                _state.update { it.copy(cargando = false, productos = c.productos) }
            }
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

    private fun fallo(msg: String) = _state.update { it.copy(op = Operacion(error = msg)) }

    /** [p] con id vacío = producto nuevo (con su stock inicial). */
    fun guardar(p: Producto, onDone: () -> Unit) {
        val codigo = p.codigo.trim()
        when {
            p.nombre.isBlank() -> return fallo("Escribe el nombre del producto.")
            codigo.isNotEmpty() && _state.value.productos.any { it.codigo == codigo && it.id != p.id } ->
                return fallo("Ya hay otro producto con ese código de barras.")
        }
        if (p.id.isEmpty()) ejecutar("${p.nombre.trim()} agregado al catálogo", onDone) { repo.crearProducto(p, usuario) }
        else ejecutar("Producto guardado", onDone) { repo.guardarProducto(p) }
    }

    fun mover(p: Producto, tipo: TipoMovimiento, cantidad: Long?, nota: String, costoCent: Long?, onDone: () -> Unit) {
        if (cantidad == null || cantidad < 0 || (tipo != TipoMovimiento.Ajuste && cantidad == 0L)) return fallo("Escribe una cantidad entera.")
        val exito = when (tipo) {
            TipoMovimiento.Entrada -> "Entrada registrada"
            TipoMovimiento.Merma -> "Merma registrada"
            else -> "Stock ajustado"
        }
        ejecutar(exito, onDone) { repo.moverInventario(p.id, tipo, cantidad, nota.trim(), usuario, costoCent) }
    }
}
