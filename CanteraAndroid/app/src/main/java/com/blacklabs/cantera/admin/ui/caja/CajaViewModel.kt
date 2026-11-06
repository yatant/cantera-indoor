package com.blacklabs.cantera.admin.ui.caja

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.blacklabs.cantera.admin.data.ItemVenta
import com.blacklabs.cantera.admin.data.MetodoPago
import com.blacklabs.cantera.admin.data.PosRepository
import com.blacklabs.cantera.admin.data.Producto
import com.blacklabs.cantera.admin.data.Usuario
import com.blacklabs.cantera.admin.data.VentaNueva
import com.blacklabs.cantera.admin.data.dinero
import com.blacklabs.cantera.admin.data.mensajeDeError
import com.blacklabs.cantera.admin.data.normalizarNombre
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asSharedFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.catch
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import java.time.LocalDateTime

/** Renglón del carrito; el precio se toma del catálogo al cobrar. */
data class LineaCarrito(val producto: Producto, val cantidad: Long) {
    val subtotalCent get() = producto.precioCent * cantidad
}

data class CajaUiState(
    val cargando: Boolean = true,
    val sinConexion: Boolean = false,
    val productos: List<Producto> = emptyList(),
    val carrito: List<LineaCarrito> = emptyList(),
    val cobrando: Boolean = false,
    /** Total y unidades de las ventas cobradas desde que se abrió la caja en este dispositivo. */
    val turnoCent: Long = 0,
    val turnoTickets: Int = 0,
) {
    val totalCent get() = carrito.sumOf { it.subtotalCent }
    val unidades get() = carrito.sumOf { it.cantidad }
    val categorias get() = productos.map { it.categoria }.distinct().sorted()

    /** Búsqueda por nombre (sin acentos ni mayúsculas) o por código de barras. */
    fun filtrar(texto: String, categoria: String?): List<Producto> {
        val q = normalizarNombre(texto)
        return productos.filter { p ->
            (categoria == null || p.categoria == categoria) &&
                (q.isEmpty() || normalizarNombre(p.nombre).contains(q) || p.codigo.contains(texto.trim()))
        }
    }
}

class CajaViewModel(
    private val usuario: Usuario,
    private val repo: PosRepository = PosRepository.instance,
) : ViewModel() {
    private val _state = MutableStateFlow(CajaUiState())
    val state = _state.asStateFlow()

    private val _mensajes = MutableSharedFlow<String>(extraBufferCapacity = 4)
    val mensajes = _mensajes.asSharedFlow()

    init {
        viewModelScope.launch {
            repo.catalogo
                .catch { e ->
                    _state.update { it.copy(cargando = false) }
                    _mensajes.emit("No se pudo cargar el catálogo: ${mensajeDeError(e)}")
                }
                .collect { cat ->
                    _state.update { s ->
                        // Si cambia un precio en la web, el carrito usa el nuevo; si se desactiva un producto, sale del carrito
                        val activos = cat.productos.filter { it.activo }
                        val porId = activos.associateBy { it.id }
                        s.copy(
                            cargando = false,
                            sinConexion = !cat.delServidor,
                            productos = activos,
                            carrito = s.carrito.mapNotNull { l -> porId[l.producto.id]?.let { l.copy(producto = it) } },
                        )
                    }
                }
        }
    }

    fun agregar(p: Producto) = _state.update { s ->
        val existe = s.carrito.any { it.producto.id == p.id }
        s.copy(
            carrito = if (existe) s.carrito.map { if (it.producto.id == p.id) it.copy(cantidad = it.cantidad + 1) else it }
            else s.carrito + LineaCarrito(p, 1),
        )
    }

    fun cambiarCantidad(productoId: String, cantidad: Long) = _state.update { s ->
        s.copy(
            carrito = if (cantidad <= 0) s.carrito.filterNot { it.producto.id == productoId }
            else s.carrito.map { if (it.producto.id == productoId) it.copy(cantidad = cantidad) else it },
        )
    }

    fun vaciar() = _state.update { it.copy(carrito = emptyList()) }

    /**
     * Enter en el buscador. Un lector de código de barras USB o Bluetooth "escribe" el código y manda
     * Enter, así que esto ya sirve con cualquier lector que funcione como teclado.
     * Devuelve true si agregó un producto (para limpiar el buscador).
     */
    fun enter(texto: String, categoria: String?): Boolean {
        val codigo = texto.trim()
        if (codigo.isEmpty()) return false
        val s = _state.value
        val porCodigo = s.productos.firstOrNull { it.codigo.isNotEmpty() && it.codigo == codigo }
        val producto = porCodigo ?: s.filtrar(texto, categoria).singleOrNull()
        if (producto == null) {
            _mensajes.tryEmit(if (codigo.all { it.isDigit() }) "No hay ningún producto con el código $codigo" else "Elige el producto de la lista")
            return false
        }
        agregar(producto)
        return true
    }

    fun cobrar(metodo: MetodoPago, pagoConCent: Long?, onDone: () -> Unit) {
        val s = _state.value
        if (s.cobrando || s.carrito.isEmpty()) return
        if (pagoConCent != null && pagoConCent < s.totalCent) {
            _mensajes.tryEmit("El pago es menor que el total")
            return
        }
        val venta = VentaNueva(
            items = s.carrito.map {
                ItemVenta(it.producto.id, it.producto.nombre, it.producto.categoria, it.cantidad, it.producto.precioCent, it.producto.costoCent)
            },
            metodo = metodo,
            cajeroId = usuario.uid,
            cajeroNombre = usuario.nombreVisible,
            momento = LocalDateTime.now(),
            pagoConCent = pagoConCent.takeIf { metodo == MetodoPago.Efectivo },
        )
        viewModelScope.launch {
            _state.update { it.copy(cobrando = true) }
            runCatching {
                repo.registrarVenta(venta) { e ->
                    _mensajes.tryEmit("Una venta guardada sin conexión fue rechazada: ${mensajeDeError(e)}")
                }
            }.onSuccess { confirmada ->
                _state.update {
                    it.copy(cobrando = false, carrito = emptyList(), turnoCent = it.turnoCent + venta.totalCent, turnoTickets = it.turnoTickets + 1)
                }
                onDone()
                val cambio = venta.cambioCent?.takeIf { it > 0 }?.let { " · Cambio ${dinero(it)}" }.orEmpty()
                _mensajes.emit(
                    if (confirmada) "Venta de ${dinero(venta.totalCent)} registrada$cambio"
                    else "Venta de ${dinero(venta.totalCent)} guardada sin conexión; se subirá sola$cambio"
                )
                // TODO(ticket): imprimir el ticket cuando se elija la impresora (ESC/POS por Bluetooth/USB o SDK del equipo).
            }.onFailure { e ->
                _state.update { it.copy(cobrando = false) }
                _mensajes.emit("No se pudo registrar la venta: ${mensajeDeError(e)}")
            }
        }
    }
}
