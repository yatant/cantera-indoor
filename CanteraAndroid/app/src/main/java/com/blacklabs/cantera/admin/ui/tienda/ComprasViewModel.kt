package com.blacklabs.cantera.admin.ui.tienda

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.blacklabs.cantera.admin.data.Compra
import com.blacklabs.cantera.admin.data.CompraNueva
import com.blacklabs.cantera.admin.data.ComprasCalc
import com.blacklabs.cantera.admin.data.ComprasRepository
import com.blacklabs.cantera.admin.data.PagoGasto
import com.blacklabs.cantera.admin.data.PagoProveedor
import com.blacklabs.cantera.admin.data.PosRepository
import com.blacklabs.cantera.admin.data.Producto
import com.blacklabs.cantera.admin.data.Proveedor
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
import java.time.YearMonth

data class ComprasUiState(
    val mes: YearMonth = YearMonth.now(),
    val compras: List<Compra>? = null,
    val pendientes: List<Compra> = emptyList(),
    val proveedores: List<Proveedor>? = null,
    val productos: List<Producto> = emptyList(),
    val turnosAbiertos: List<Turno> = emptyList(),
    /** Puntos de venta guardados; la compra elige a cuál entra la mercancía. */
    val puntosGuardados: List<com.blacklabs.cantera.admin.data.PuntoVenta> = emptyList(),
    /** Ventas del mes pasado y este para el pedido sugerido (null hasta que se abre la primera vez). */
    val ventasPedido: com.blacklabs.cantera.admin.data.PedidoSugerido.Ventas? = null,
    val errorPedido: String? = null,
    /** Pagos de la compra abierta en el detalle (null mientras se leen). */
    val pagosDetalle: List<PagoProveedor>? = null,
    val op: Operacion = Operacion(),
) {
    val porPagar get() = ComprasCalc.cuentasPorPagar(pendientes, LocalDate.now())
    val resumenMes get() = ComprasCalc.resumen(compras.orEmpty())
    val esMesActual get() = mes == YearMonth.now()
    val proveedoresActivos get() = proveedores.orEmpty().filter { it.activo }
    val productosActivos get() = productos.filter { it.activo }
    val puntos get() = com.blacklabs.cantera.admin.data.PuntosVenta.disponibles(puntosGuardados)

    /** La compra con sus datos más recientes (de la lista del mes o de las pendientes). */
    fun compraActual(id: String) = compras?.firstOrNull { it.id == id } ?: pendientes.firstOrNull { it.id == id }
}

/** Compras a proveedores, cuentas por pagar y proveedores (pestañas Compras y Proveedores de la Tienda). */
@OptIn(ExperimentalCoroutinesApi::class)
class ComprasViewModel(
    private val usuario: Usuario,
    private val repo: ComprasRepository = ComprasRepository.instance,
    private val pos: PosRepository = PosRepository.instance,
) : ViewModel() {
    private val _state = MutableStateFlow(ComprasUiState())
    val state = _state.asStateFlow()
    private val _mensajes = MutableSharedFlow<String>(extraBufferCapacity = 4)
    val mensajes = _mensajes.asSharedFlow()

    init {
        viewModelScope.launch {
            _state.map { it.mes }.distinctUntilChanged()
                .flatMapLatest { repo.comprasDelMes(it.toString()) }
                .catch { e -> _mensajes.emit("No se pudieron cargar las compras: ${mensajeDeError(e)}"); _state.update { it.copy(compras = emptyList()) } }
                .collect { l -> _state.update { it.copy(compras = l.sortedByDescending { c -> c.fechaLocal }) } }
        }
        viewModelScope.launch {
            repo.comprasPendientes().catch { e -> _mensajes.emit("No se pudo leer lo que se debe: ${mensajeDeError(e)}") }
                .collect { l -> _state.update { it.copy(pendientes = l) } }
        }
        viewModelScope.launch {
            repo.proveedores().catch { e -> _mensajes.emit("No se pudieron cargar los proveedores: ${mensajeDeError(e)}"); _state.update { it.copy(proveedores = emptyList()) } }
                .collect { l -> _state.update { it.copy(proveedores = l.sortedBy { p -> p.nombre.lowercase() }) } }
        }
        viewModelScope.launch {
            pos.catalogo.collect { c -> if (c.error == null) _state.update { it.copy(productos = c.productos) } }
        }
        viewModelScope.launch {
            pos.puntos.collect { l -> _state.update { it.copy(puntosGuardados = l) } }
        }
        viewModelScope.launch {
            pos.turnosAbiertos().catch { }.collect { l -> _state.update { it.copy(turnosAbiertos = l) } }
        }
    }

    fun moverMes(paso: Long) = _state.update {
        val nuevo = it.mes.plusMonths(paso)
        if (nuevo.isAfter(YearMonth.now())) it else it.copy(mes = nuevo, compras = null)
    }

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

    fun registrarCompra(c: CompraNueva, onDone: () -> Unit) {
        ComprasCalc.errorCompra(c, LocalDate.now())?.let { return fallo(it) }
        ejecutar("Compra de ${dinero(ComprasCalc.total(c.items))} registrada; el stock ya se actualizó", {
            onDone()
            YearMonth.from(c.dia).takeIf { it != _state.value.mes }?.let { m -> _state.update { it.copy(mes = m, compras = null) } }
        }) { repo.registrarCompra(c, usuario) }
    }

    fun abonar(compra: Compra, montoCent: Long?, pago: PagoGasto, turno: Turno?, onDone: () -> Unit) {
        ComprasCalc.errorAbono(compra, montoCent, pago, turno)?.let { return fallo(it) }
        val monto = montoCent ?: return
        val liquida = monto == compra.saldoCent
        ejecutar(if (liquida) "Compra liquidada con ${dinero(monto)}" else "Abono de ${dinero(monto)} registrado", {
            onDone(); cargarPagos(compra.id)
        }) { repo.abonar(compra, monto, pago, turno.takeIf { pago == PagoGasto.Caja }, usuario) }
    }

    /** Lee los 2 resúmenes mensuales del pedido sugerido, solo la primera vez. */
    fun cargarVentasPedido() {
        if (_state.value.ventasPedido != null) return
        _state.update { it.copy(errorPedido = null) }
        viewModelScope.launch {
            val hoy = LocalDate.now()
            val (desde, hasta) = com.blacklabs.cantera.admin.data.PedidoSugerido.meses(hoy)
            runCatching { pos.leerResumenes(mensual = true, desde = desde, hasta = hasta) }
                .onSuccess { l ->
                    @Suppress("UNCHECKED_CAST")
                    val resumenes = l.map { r -> r.id to ((r.datos["productos"] as? Map<String, Any?>) ?: emptyMap()) }
                    _state.update { it.copy(ventasPedido = com.blacklabs.cantera.admin.data.PedidoSugerido.ventas(resumenes, hoy)) }
                }
                .onFailure { e -> _state.update { it.copy(errorPedido = mensajeDeError(e)) } }
        }
    }

    fun cargarPagos(compraId: String) {
        _state.update { it.copy(pagosDetalle = null) }
        viewModelScope.launch {
            runCatching { repo.pagosDeCompra(compraId) }
                .onSuccess { l -> _state.update { it.copy(pagosDetalle = l) } }
                .onFailure { e -> _state.update { it.copy(pagosDetalle = emptyList()) }; _mensajes.emit(mensajeDeError(e)) }
        }
    }

    fun cancelarCompra(c: Compra, motivo: String, onDone: () -> Unit) =
        ejecutar("Compra cancelada; el stock regresó", onDone) { repo.cancelarCompra(c, motivo, usuario) }

    fun cancelarPago(p: PagoProveedor, motivo: String, onDone: () -> Unit) =
        ejecutar("Pago cancelado", { onDone(); cargarPagos(p.compraId) }) { repo.cancelarPago(p, motivo, usuario) }

    fun guardarProveedor(p: Proveedor, onDone: () -> Unit) {
        val rfc = p.rfc.trim().uppercase()
        when {
            p.nombre.isBlank() -> return fallo("Escribe el nombre del proveedor.")
            !ComprasCalc.rfcValido(rfc) -> return fallo("El RFC no tiene el formato correcto (12 o 13 caracteres).")
            p.diasCredito !in 0..365 -> return fallo("Los días de crédito deben ser un número entero entre 0 y 365.")
        }
        ejecutar(if (p.id.isEmpty()) "${p.nombre.trim()} agregado" else "Proveedor guardado", onDone) { repo.guardarProveedor(p.copy(rfc = rfc)) }
    }
}
