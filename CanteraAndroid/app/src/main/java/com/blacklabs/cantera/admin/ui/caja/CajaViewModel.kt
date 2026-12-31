package com.blacklabs.cantera.admin.ui.caja

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.blacklabs.cantera.admin.data.Autorizacion
import com.blacklabs.cantera.admin.data.Codigos
import com.blacklabs.cantera.admin.data.Cuenta
import com.blacklabs.cantera.admin.data.DescuentoAutorizado
import com.blacklabs.cantera.admin.data.DescuentoManual
import com.blacklabs.cantera.admin.data.Descuentos
import com.blacklabs.cantera.admin.data.Promocion
import com.blacklabs.cantera.admin.data.IntentosPin
import com.blacklabs.cantera.admin.data.MasVendidos
import com.blacklabs.cantera.admin.data.PinAdmin
import com.blacklabs.cantera.admin.data.PinCortesia
import com.blacklabs.cantera.admin.data.CategoriaGasto
import com.blacklabs.cantera.admin.data.CorteCaja
import com.blacklabs.cantera.admin.data.Gasto
import com.blacklabs.cantera.admin.data.GastoNuevo
import com.blacklabs.cantera.admin.data.PagoGasto
import com.blacklabs.cantera.admin.data.ItemVenta
import com.blacklabs.cantera.admin.data.Turno
import com.blacklabs.cantera.admin.data.MetodoPago
import com.blacklabs.cantera.admin.data.PosRepository
import com.blacklabs.cantera.admin.data.Producto
import com.blacklabs.cantera.admin.data.PuntoVenta
import com.blacklabs.cantera.admin.data.PuntosVenta
import com.blacklabs.cantera.admin.data.TicketVenta
import com.blacklabs.cantera.admin.data.Usuario
import com.blacklabs.cantera.admin.data.ticket
import com.blacklabs.cantera.admin.data.VentaNueva
import com.blacklabs.cantera.admin.data.dinero
import com.blacklabs.cantera.admin.data.mensajeDeError
import com.blacklabs.cantera.admin.data.normalizarNombre
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asSharedFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.catch
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlinx.coroutines.Dispatchers
import java.time.LocalDateTime

/** Renglón del carrito; el precio se toma del catálogo al cobrar. */
data class LineaCarrito(val producto: Producto, val cantidad: Long) {
    val subtotalCent get() = producto.precioCent * cantidad
}

data class CajaUiState(
    val cargando: Boolean = true,
    val productos: List<Producto> = emptyList(),
    val carrito: List<LineaCarrito> = emptyList(),
    val cobrando: Boolean = false,
    /** Total y unidades de las ventas cobradas en este turno desde este dispositivo. */
    val turnoCent: Long = 0,
    val turnoTickets: Int = 0,
    /** Turno abierto del cajero; sin turno no se puede cobrar. */
    val cargandoTurno: Boolean = true,
    val turno: Turno? = null,
    val abriendoTurno: Boolean = false,
    /** Corte en curso: ventas del turno ya sumadas (null mientras se leen). */
    val corte: CorteCaja.Corte? = null,
    val calculandoCorte: Boolean = false,
    /** Si no se pudieron leer las ventas o los pagos del turno: el corte lo muestra con «Reintentar». */
    val errorCorte: String? = null,
    val cerrandoTurno: Boolean = false,
    /** Gastos pagados con el efectivo de la caja en este turno (se restan en el corte). */
    val salidas: List<Gasto> = emptyList(),
    val registrandoSalida: Boolean = false,
    /** Puntos de venta activos para abrir turno (al menos el principal). */
    val puntos: List<PuntoVenta> = PuntosVenta.disponibles(emptyList()),
    /** Todos los puntos guardados (también inactivos), para el nombre del punto del turno. */
    val puntosGuardados: List<PuntoVenta> = emptyList(),
    /** Admins con PIN de cortesías (pueden autorizar que algo salga sin cobrarse). */
    val autorizadores: List<PinAdmin> = emptyList(),
    val dandoCortesia: Boolean = false,
    /** Error de la cortesía en curso (PIN incorrecto, bloqueo…), para mostrarlo dentro del diálogo. */
    val errorCortesia: String? = null,
    val promociones: List<Promocion> = emptyList(),
    /** Descuento autorizado con PIN para el ticket de ahora; si cambia el carrito, se quita. */
    val descuento: DescuentoAutorizado? = null,
    val revisandoDescuento: Boolean = false,
    val errorDescuento: String? = null,
    /** Último ticket cobrado en este dispositivo, para reimprimirlo. */
    val ultimoTicket: TicketVenta? = null,
) {
    val costoCarritoCent get() = carrito.sumOf { it.producto.costoCent * it.cantidad }

    /** Nombre del punto donde vende el turno abierto. */
    val nombrePunto get() = turno?.let { t -> t.puntoNombre.ifBlank { PuntosVenta.nombre(puntosGuardados, t.punto) } }.orEmpty()
    val variosPuntos get() = PuntosVenta.disponibles(puntosGuardados, inactivos = true).size > 1

    val salidasCent get() = salidas.filterNot { it.cancelado }.sumOf { it.montoCent }
    /** Promociones del día y descuento autorizado, por renglón ([Descuentos], igual que la web). */
    val cuenta: Cuenta by lazy { cuentaCon(descuento?.manual) }
    val totalCent get() = cuenta.totalCent

    fun cuentaCon(manual: DescuentoManual?) =
        Descuentos.calcular(carrito.map { it.producto to it.cantidad }, promociones, LocalDateTime.now().dayOfWeek.value % 7, manual)

    val unidades get() = carrito.sumOf { it.cantidad }
    val categorias get() = productos.map { it.categoria }.distinct().sorted()

    /** Con pocos productos se muestran todos; con más, la caja abre en los más vendidos. */
    val usaMasVendidos get() = productos.size > MasVendidos.CUANTOS

    /**
     * Lo que muestra la caja. [categoria] null = más vendidos (o todos si son pocos), [TODOS] = todo el
     * catálogo, otro = esa categoría. Al escribir o escanear se busca en todo el catálogo (o en la
     * categoría elegida), por nombre sin acentos ni mayúsculas o por código de barras.
     */
    fun filtrar(texto: String, categoria: String?): List<Producto> {
        val q = normalizarNombre(texto)
        if (q.isEmpty() && categoria == null) return if (usaMasVendidos) MasVendidos.de(productos) else productos
        return productos.filter { p ->
            (categoria == null || categoria == TODOS || p.categoria == categoria) &&
                (q.isEmpty() || normalizarNombre(p.nombre).contains(q) || p.codigo.contains(texto.trim()))
        }
    }

    companion object {
        /** Valor de categoría para "Todos" (null es "Más vendidos"). */
        const val TODOS = "\u0000todos"
    }
}

@OptIn(ExperimentalCoroutinesApi::class)
class CajaViewModel(
    private val usuario: Usuario,
    private val repo: PosRepository = PosRepository.instance,
    private val cobrosRepo: com.blacklabs.cantera.admin.data.CobrosRepository = com.blacklabs.cantera.admin.data.CobrosRepository.instance,
    private val comprasRepo: com.blacklabs.cantera.admin.data.ComprasRepository = com.blacklabs.cantera.admin.data.ComprasRepository.instance,
) : ViewModel() {
    private val _state = MutableStateFlow(CajaUiState())
    val state = _state.asStateFlow()

    private val _mensajes = MutableSharedFlow<String>(extraBufferCapacity = 4)
    val mensajes = _mensajes.asSharedFlow()

    /** Ticket recién cobrado: la pantalla lo manda a la impresora si «Imprimir al cobrar» está activo. */
    private val _imprimir = MutableSharedFlow<TicketVenta>(extraBufferCapacity = 2)
    val imprimir = _imprimir.asSharedFlow()

    // Antes del init: los colectores pueden correr de inmediato al arrancar
    private var inicializandoVendidos = false
    private var activosCatalogo: List<Producto> = emptyList()
    private var intentosPin = IntentosPin()
    /** Productos y cantidades del ticket para el que se autorizó el descuento. */
    private var carritoAutorizado: List<Pair<String, Long>> = emptyList()

    init {
        viewModelScope.launch {
            repo.turnoAbierto(usuario.uid)
                .catch { e ->
                    _state.update { it.copy(cargandoTurno = false) }
                    _mensajes.emit("No se pudo leer tu turno: ${mensajeDeError(e)}")
                }
                .distinctUntilChanged()
                .collect { t ->
                    _state.update { s ->
                        // Turno nuevo: los contadores de este dispositivo empiezan en cero
                        val mismo = s.turno?.id == t?.id
                        s.copy(
                            cargandoTurno = false, turno = t, abriendoTurno = false,
                            turnoCent = if (mismo) s.turnoCent else 0, turnoTickets = if (mismo) s.turnoTickets else 0,
                        )
                    }
                    aplicarCatalogo()
                }
        }
        // Salidas del turno abierto, en vivo
        viewModelScope.launch {
            _state.map { it.turno?.id }.distinctUntilChanged()
                .flatMapLatest { id -> if (id == null) flowOf(emptyList()) else repo.salidasDelTurno(id, usuario.uid) }
                .catch { e -> _mensajes.emit("No se pudieron leer las salidas: ${mensajeDeError(e)}") }
                .collect { lista -> _state.update { it.copy(salidas = lista) } }
        }
        viewModelScope.launch {
            repo.puntos.collect { l -> _state.update { it.copy(puntos = PuntosVenta.disponibles(l), puntosGuardados = l) } }
        }
        viewModelScope.launch {
            repo.pines().collect { l -> _state.update { it.copy(autorizadores = PinCortesia.autorizadores(l)) } }
        }
        viewModelScope.launch {
            repo.promociones().collect { l -> _state.update { it.copy(promociones = l) } }
        }
        // El admin autorizó el descuento para ese ticket: si cambian los productos o las cantidades, se quita
        viewModelScope.launch {
            _state.map { s -> s.carrito.map { it.producto.id to it.cantidad } }.distinctUntilChanged().collect { ahora ->
                if (_state.value.descuento == null || ahora == carritoAutorizado) return@collect
                _state.update { it.copy(descuento = null) }
                if (ahora.isNotEmpty()) _mensajes.emit("Cambió el ticket: el descuento se quitó. Vuelve a autorizarlo.")
            }
        }
        viewModelScope.launch {
            repo.catalogo.collect { cat ->
                    cat.error?.let { e ->
                        _state.update { it.copy(cargando = false) }
                        _mensajes.emit("No se pudo cargar el catálogo: ${mensajeDeError(e)}")
                        return@collect
                    }
                    activosCatalogo = cat.productos.filter { it.activo }
                    _state.update { s ->
                        val activos = activosCatalogo
                        // Primera vez con el contador: el admin lo llena con las ventas recientes (los resúmenes son suyos)
                        if (usuario.esAdmin && cat.delServidor && !inicializandoVendidos && activos.isNotEmpty() &&
                            activos.none { it.vendidos != null }
                        ) {
                            inicializandoVendidos = true
                            viewModelScope.launch {
                                runCatching { repo.inicializarVendidos(activos) }
                                    .onFailure { e -> _mensajes.emit("No se pudieron ordenar los más vendidos: ${mensajeDeError(e)}") }
                            }
                        }
                        s.copy(cargando = false)
                    }
                    aplicarCatalogo()
                }
        }
    }

    /**
     * Productos de la caja con el stock del punto del turno. Si cambia un precio, el carrito usa el nuevo;
     * si se desactiva un producto, sale del carrito.
     */
    private fun aplicarCatalogo() = _state.update { s ->
        val punto = s.turno?.punto ?: PuntosVenta.PRINCIPAL
        val productos = activosCatalogo.map { it.enPunto(punto) }
        val porId = productos.associateBy { it.id }
        s.copy(productos = productos, carrito = s.carrito.mapNotNull { l -> porId[l.producto.id]?.let { l.copy(producto = it) } })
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

    /** «Deshacer» de Vaciar: regresa el ticket si sigue vacío. */
    fun restaurarCarrito(antes: List<LineaCarrito>) = _state.update { if (it.carrito.isEmpty()) it.copy(carrito = antes) else it }

    /** «Deshacer» de quitar un producto: lo regresa a su lugar si no se volvió a agregar. */
    fun restaurarLinea(linea: LineaCarrito, indice: Int) = _state.update { s ->
        if (s.carrito.any { it.producto.id == linea.producto.id }) s
        else s.copy(carrito = s.carrito.toMutableList().apply { add(indice.coerceIn(0, size), linea) })
    }

    /** Cantidad escrita a mano (mantener presionado un producto); 0 lo quita. */
    fun ponerCantidad(p: Producto, cantidad: Long) {
        if (_state.value.carrito.any { it.producto.id == p.id }) cambiarCantidad(p.id, cantidad)
        else if (cantidad > 0) _state.update { it.copy(carrito = it.carrito + LineaCarrito(p, cantidad)) }
    }

    /**
     * Enter en el buscador. Un lector de código de barras USB o Bluetooth "escribe" el código y manda
     * Enter, así que esto ya sirve con cualquier lector que funcione como teclado.
     * Devuelve true si agregó un producto (para limpiar el buscador).
     */
    fun enter(texto: String, categoria: String?): Boolean {
        val codigo = texto.trim()
        if (codigo.isEmpty()) return false
        val s = _state.value
        val porCodigo = Codigos.producto(s.productos, codigo)
        val producto = porCodigo ?: s.filtrar(texto, categoria).singleOrNull()
        if (producto == null) {
            _mensajes.tryEmit(if (codigo.all { it.isDigit() }) "No hay ningún producto con el código $codigo" else "Elige el producto de la lista")
            return false
        }
        agregar(producto)
        return true
    }

    // ---------- Turno y corte de caja ----------

    fun abrirTurno(fondoCent: Long, punto: PuntoVenta) {
        if (_state.value.abriendoTurno || _state.value.turno != null) return
        _state.update { it.copy(abriendoTurno = true) }
        viewModelScope.launch {
            runCatching { repo.abrirTurno(usuario, fondoCent, LocalDateTime.now(), punto) }
                .onSuccess {
                    val donde = if (_state.value.puntos.size > 1) " en ${punto.nombre}" else ""
                    _mensajes.emit("Turno abierto$donde con ${dinero(fondoCent)} de fondo")
                }
                .onFailure { e ->
                    _state.update { it.copy(abriendoTurno = false) }
                    _mensajes.emit("No se pudo abrir el turno: ${mensajeDeError(e)}")
                }
        }
    }

    /** Lee las ventas del turno para el corte. El cajero no ve el resultado hasta que termina de contar. */
    fun prepararCorte() {
        val t = _state.value.turno ?: return
        _state.update { it.copy(corte = null, calculandoCorte = true, errorCorte = null) }
        viewModelScope.launch {
            runCatching {
                CorteCaja.calcular(
                    t.fondoCent,
                    repo.ventasDelTurno(t.id, usuario.uid),
                    repo.leerSalidasDelTurno(t.id, usuario.uid),
                    cobrosRepo.cobrosDelTurno(t.id, usuario.uid),
                    comprasRepo.pagosDelTurno(t.id, usuario.uid),
                )
            }
                .onSuccess { c -> _state.update { it.copy(corte = c, calculandoCorte = false) } }
                .onFailure { e ->
                    _state.update { it.copy(calculandoCorte = false, errorCorte = "No se pudieron leer las ventas del turno: ${mensajeDeError(e)}") }
                    _mensajes.emit("No se pudieron leer las ventas del turno: ${mensajeDeError(e)}")
                }
        }
    }

    /** Gasto pagado con el efectivo de la caja (hielo, garrafones, árbitro…). Sueldos y renta solo los registra el admin en Gastos. */
    fun registrarSalida(montoCent: Long, categoria: CategoriaGasto, descripcion: String, onDone: () -> Unit) {
        val t = _state.value.turno ?: return
        if (_state.value.registrandoSalida) return
        if (categoria.soloAdmin) {
            _mensajes.tryEmit("${categoria.label} se registra en Tienda → Gastos")
            return
        }
        if (descripcion.isBlank()) {
            _mensajes.tryEmit("Escribe en qué se gastó")
            return
        }
        val ahora = LocalDateTime.now()
        val gasto = GastoNuevo(
            dia = ahora.toLocalDate(), montoCent = montoCent, categoria = categoria, descripcion = descripcion,
            pago = PagoGasto.Caja, registradoPor = usuario.uid, registradoNombre = usuario.nombreVisible, momento = ahora,
            turnoId = t.id, cajeroId = usuario.uid,
        )
        _state.update { it.copy(registrandoSalida = true) }
        viewModelScope.launch {
            runCatching { repo.registrarGasto(gasto) }
                .onSuccess {
                    _state.update { it.copy(registrandoSalida = false) }
                    onDone()
                    _mensajes.emit("Salida de ${dinero(montoCent)} registrada; se restará en el corte")
                }
                .onFailure { e ->
                    _state.update { it.copy(registrandoSalida = false) }
                    _mensajes.emit("No se pudo registrar la salida: ${mensajeDeError(e)}")
                }
        }
    }

    fun cancelarCorte() = _state.update { it.copy(corte = null, calculandoCorte = false, errorCorte = null) }

    fun cerrarTurno(contadoCent: Long, conteo: Map<Long, Long>, nota: String, onDone: () -> Unit) {
        val s = _state.value
        val t = s.turno ?: return
        val corte = s.corte ?: return
        if (s.cerrandoTurno) return
        _state.update { it.copy(cerrandoTurno = true) }
        viewModelScope.launch {
            runCatching { repo.cerrarTurno(t, corte, contadoCent, conteo, nota, usuario, LocalDateTime.now()) }
                .onSuccess {
                    _state.update { it.copy(cerrandoTurno = false, corte = null) }
                    onDone()
                    val d = corte.diferencia(contadoCent)
                    _mensajes.emit(
                        when {
                            d == 0L -> "Turno cerrado. La caja cuadra."
                            d > 0 -> "Turno cerrado. Sobran ${dinero(d)}."
                            else -> "Turno cerrado. Faltan ${dinero(-d)}."
                        }
                    )
                }
                .onFailure { e ->
                    _state.update { it.copy(cerrandoTurno = false) }
                    _mensajes.emit("No se pudo cerrar el turno: ${mensajeDeError(e)}")
                }
        }
    }

    // ---------- Cortesía (sale sin cobrarse con el PIN de un admin; ver POS.md → «Cortesías») ----------

    /** Lo que se puede revisar sin calcular el hash: bloqueo, quién autoriza y PIN vacío. */
    private fun errorAntesDelPin(admin: PinAdmin?, pin: String): String? {
        val espera = intentosPin.segundosBloqueo(System.currentTimeMillis())
        return when {
            espera > 0 -> "Demasiados intentos. Espera $espera s."
            admin == null -> "Elige quién autoriza."
            pin.isEmpty() -> "Escribe el PIN."
            else -> null
        }
    }

    /** Revisa el PIN de [admin] y cuenta los intentos. Regresa el error para el usuario, o null si es correcto. */
    private suspend fun revisarPin(admin: PinAdmin, pin: String): String? {
        // PBKDF2 tarda un poco a propósito: fuera del hilo principal
        if (withContext(Dispatchers.Default) { PinCortesia.verificar(pin, admin) }) {
            intentosPin = IntentosPin()
            return null
        }
        intentosPin = intentosPin.fallo(System.currentTimeMillis())
        val bloqueo = intentosPin.segundosBloqueo(System.currentTimeMillis())
        return if (bloqueo > 0) "PIN incorrecto. Espera $bloqueo s para volver a intentar."
        else "PIN incorrecto. Te quedan ${PinCortesia.INTENTOS_MAX - intentosPin.fallos} intentos."
    }

    // ---------- Descuento al ticket con el PIN de un admin (ver POS.md → «Promociones y descuentos») ----------

    fun limpiarErrorDescuento() = _state.update { it.copy(errorDescuento = null) }

    fun quitarDescuento() = _state.update { it.copy(descuento = null) }

    /** [valor]: porcentaje entero o centavos; null si no se pudo leer lo escrito. */
    fun aplicarDescuento(porcentaje: Boolean, valor: Long?, admin: PinAdmin?, pin: String, motivo: String, onDone: () -> Unit) {
        val s = _state.value
        if (s.revisandoDescuento || s.carrito.isEmpty()) return
        val e = Descuentos.error(porcentaje, valor, s.cuenta.baseCent) ?: errorAntesDelPin(admin, pin)
        if (e != null || admin == null || valor == null) return _state.update { it.copy(errorDescuento = e) }
        _state.update { it.copy(revisandoDescuento = true, errorDescuento = null) }
        viewModelScope.launch {
            val msg = revisarPin(admin, pin)
            if (msg != null) {
                _state.update { it.copy(revisandoDescuento = false, errorDescuento = msg) }
                return@launch
            }
            carritoAutorizado = s.carrito.map { it.producto.id to it.cantidad }
            val autorizado = DescuentoAutorizado(DescuentoManual(porcentaje, valor), Autorizacion(admin.uid, admin.nombre, motivo.trim()))
            _state.update { it.copy(revisandoDescuento = false, descuento = autorizado) }
            onDone()
            _mensajes.emit("Descuento de ${dinero(_state.value.cuenta.manualCent)} aplicado, autorizó ${admin.nombre}")
        }
    }

    fun limpiarErrorCortesia() = _state.update { it.copy(errorCortesia = null) }

    /** Revisa el PIN de [admin] y registra el carrito como cortesía: baja del stock, total $0, no cuenta en el efectivo. */
    fun darCortesia(admin: PinAdmin?, pin: String, motivo: String, onDone: () -> Unit) {
        val s = _state.value
        if (s.dandoCortesia || s.carrito.isEmpty()) return
        val turno = s.turno ?: return _state.update { it.copy(errorCortesia = "Abre tu turno antes de dar una cortesía.") }
        errorAntesDelPin(admin, pin)?.let { e -> return _state.update { it.copy(errorCortesia = e) } }
        if (admin == null) return
        _state.update { it.copy(dandoCortesia = true, errorCortesia = null) }
        viewModelScope.launch {
            revisarPin(admin, pin)?.let { msg ->
                _state.update { it.copy(dandoCortesia = false, errorCortesia = msg) }
                return@launch
            }
            val venta = VentaNueva(
                // A precio de lista: las promociones no cuentan en lo que se regala
                items = s.carrito.map {
                    ItemVenta(it.producto.id, it.producto.nombre, it.producto.categoria, it.cantidad, it.producto.precioCent, it.producto.costoCent)
                },
                metodo = MetodoPago.Efectivo,
                cajeroId = usuario.uid,
                cajeroNombre = usuario.nombreVisible,
                momento = LocalDateTime.now(),
                turnoId = turno.id,
                puntoId = turno.punto,
                puntoNombre = s.nombrePunto,
                cortesia = Autorizacion(admin.uid, admin.nombre, motivo.trim()),
            )
            runCatching {
                repo.registrarVenta(venta, s.carrito.associate { it.producto.id to it.producto }, usuario) { e ->
                    _mensajes.tryEmit("Una cortesía guardada sin conexión fue rechazada: ${mensajeDeError(e)}")
                }
            }.onSuccess { r ->
                val confirmada = r.confirmada
                _state.update { it.copy(dandoCortesia = false, carrito = emptyList(), descuento = null) }
                onDone()
                val txt = "Cortesía registrada: ${venta.unidades} piezas (costo ${dinero(venta.costoCent)}), autorizó ${admin.nombre}"
                _mensajes.emit(if (confirmada) txt else "$txt · guardada sin conexión; se subirá sola")
            }.onFailure { e ->
                _state.update { it.copy(dandoCortesia = false, errorCortesia = "No se pudo registrar la cortesía: ${mensajeDeError(e)}") }
            }
        }
    }

    fun cobrar(metodo: MetodoPago, pagoConCent: Long?, onDone: () -> Unit) {
        val s = _state.value
        if (s.cobrando || s.carrito.isEmpty()) return
        val turno = s.turno ?: run {
            _mensajes.tryEmit("Abre tu turno antes de cobrar")
            return
        }
        if (pagoConCent != null && pagoConCent < s.totalCent) {
            _mensajes.tryEmit("El pago es menor que el total")
            return
        }
        val venta = VentaNueva(
            items = s.cuenta.lineas.map { it.item() },
            metodo = metodo,
            cajeroId = usuario.uid,
            cajeroNombre = usuario.nombreVisible,
            momento = LocalDateTime.now(),
            pagoConCent = pagoConCent.takeIf { metodo == MetodoPago.Efectivo },
            turnoId = turno.id,
            puntoId = turno.punto,
            puntoNombre = s.nombrePunto,
            descuento = s.descuento,
        )
        val productos = s.carrito.associate { it.producto.id to it.producto }
        viewModelScope.launch {
            _state.update { it.copy(cobrando = true) }
            runCatching {
                repo.registrarVenta(venta, productos, usuario) { e ->
                    _mensajes.tryEmit("Una venta guardada sin conexión fue rechazada: ${mensajeDeError(e)}")
                }
            }.onSuccess { r ->
                val confirmada = r.confirmada
                val ticket = venta.ticket(r.id, punto = if (s.variosPuntos) s.nombrePunto else "")
                _state.update {
                    it.copy(
                        cobrando = false, carrito = emptyList(), descuento = null, turnoCent = it.turnoCent + venta.totalCent, turnoTickets = it.turnoTickets + 1,
                        ultimoTicket = ticket,
                    )
                }
                _imprimir.tryEmit(ticket)
                onDone()
                val cambio = venta.cambioCent?.takeIf { it > 0 }?.let { " · Cambio ${dinero(it)}" }.orEmpty()
                _mensajes.emit(
                    if (confirmada) "Venta de ${dinero(venta.totalCent)} registrada$cambio"
                    else "Venta de ${dinero(venta.totalCent)} guardada sin conexión; se subirá sola$cambio"
                )
            }.onFailure { e ->
                _state.update { it.copy(cobrando = false) }
                _mensajes.emit("No se pudo registrar la venta: ${mensajeDeError(e)}")
            }
        }
    }
}
