package com.blacklabs.cantera.admin.ui.tienda

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.blacklabs.cantera.admin.data.AplicaPromocion
import com.blacklabs.cantera.admin.data.Promocion
import com.blacklabs.cantera.admin.data.Movimiento
import com.blacklabs.cantera.admin.data.ResumenGastos
import com.blacklabs.cantera.admin.data.PosRepository
import com.blacklabs.cantera.admin.data.Producto
import com.blacklabs.cantera.admin.data.Categorias
import com.blacklabs.cantera.admin.data.Existencias
import com.blacklabs.cantera.admin.data.PuntoVenta
import com.blacklabs.cantera.admin.data.PuntosVenta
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
                        // Las cortesías (a costo) también salen de la ganancia, igual que en la web
                        gananciaNetaCent = ResumenGastos.gananciaNeta(n("ventasCent"), n("costoCent"), gastos?.totalCent ?: 0) -
                            (((total["cortesias"] as? Map<*, *>)?.get("costoCent") as? Number)?.toLong() ?: 0L),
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
    /** Tickets cobrados del día (sin canceladas ni cortesías). */
    val ticketsDia get() = ventas.count { !it.cancelada && !it.esCortesia }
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
                    _mensajes.emit(if (v.esCortesia) "Cortesía cancelada; el stock se regresó" else "Venta de ${dinero(v.totalCent)} cancelada; el stock se regresó")
                }
                .onFailure { e -> _state.update { it.copy(cancelar = Operacion(error = mensajeDeError(e))) } }
        }
    }
}

// ---------- Catálogo, inventario, categorías y puntos de venta ----------

data class CatalogoUiState(
    val cargando: Boolean = true,
    val productos: List<Producto> = emptyList(),
    val op: Operacion = Operacion(),
    /** Puntos de venta guardados (también inactivos). */
    val puntosGuardados: List<PuntoVenta> = emptyList(),
    /** Lista de `pos_config/categorias`; null si aún no existe (se usan las base). */
    val categoriasGuardadas: List<String>? = null,
    val promociones: List<Promocion> = emptyList(),
    /** Punto cuyo stock se ve en Inventario. */
    val puntoId: String = PuntosVenta.PRINCIPAL,
) {
    val activos get() = productos.filter { it.activo }
    /** Catálogo de categorías para elegir al dar de alta un producto. */
    val categorias get() = Categorias.unir(categoriasGuardadas, productos)
    val puntos get() = PuntosVenta.disponibles(puntosGuardados)
    val puntosTodos get() = PuntosVenta.disponibles(puntosGuardados, inactivos = true)
    val variosPuntos get() = puntosTodos.size > 1
    val punto get() = puntosTodos.firstOrNull { it.id == puntoId } ?: puntos.first()
    /** Productos activos con el stock del punto elegido en Inventario. */
    val enPunto get() = activos.map { it.enPunto(punto.id) }
    val stockBajo get() = enPunto.count { it.stockBajo }
    val valorInventario get() = enPunto.sumOf { it.stock.coerceAtLeast(0) * it.costoCent }
}

class CatalogoViewModel(
    private val usuario: Usuario,
    private val repo: PosRepository = PosRepository.instance,
) : ViewModel() {
    private val _state = MutableStateFlow(CatalogoUiState())
    val state = _state.asStateFlow()
    private val _mensajes = MutableSharedFlow<String>(extraBufferCapacity = 4)
    val mensajes = _mensajes.asSharedFlow()
    private var migrando = false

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
                // Productos de antes de los puntos de venta: su stock pasa al principal (una sola vez)
                if (c.delServidor && !migrando && c.productos.any { it.deAntes }) {
                    migrando = true
                    viewModelScope.launch {
                        runCatching { repo.migrarExistencias(c.productos) }
                            .onFailure { e -> migrando = false; _mensajes.emit("No se pudo pasar el stock al punto principal: ${mensajeDeError(e)}") }
                    }
                }
            }
        }
        viewModelScope.launch { repo.puntos.collect { l -> _state.update { it.copy(puntosGuardados = l) } } }
        viewModelScope.launch { repo.promociones().collect { l -> _state.update { it.copy(promociones = l) } } }
        viewModelScope.launch {
            repo.categorias()
                .catch { e -> _mensajes.emit("No se pudieron leer las categorías: ${mensajeDeError(e)}") }
                .collect { l -> _state.update { it.copy(categoriasGuardadas = l) } }
        }
    }

    fun elegirPunto(id: String) = _state.update { it.copy(puntoId = id) }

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

    /**
     * [p] con id vacío = producto nuevo, con su stock inicial en [puntoInicial]. La categoría se toma del catálogo
     * si ya existe (sin importar acentos ni mayúsculas); si es nueva, se guarda como categoría disponible.
     */
    fun guardar(p: Producto, puntoInicial: PuntoVenta?, onDone: () -> Unit) {
        val s = _state.value
        val codigo = p.codigo.trim()
        when {
            p.nombre.isBlank() -> return fallo("Escribe el nombre del producto.")
            codigo.isNotEmpty() && s.productos.any { it.codigo == codigo && it.id != p.id } ->
                return fallo("Ya hay otro producto con ese código de barras.")
        }
        val categoria = Categorias.paraGuardar(s.categorias, p.categoria)
        val nueva = if (Categorias.esNueva(s.categorias, categoria)) {
            (if (s.categoriasGuardadas == null) Categorias.BASE else emptyList()) + categoria
        } else null
        val listo = p.copy(categoria = categoria)
        if (p.id.isEmpty()) {
            val punto = puntoInicial ?: s.puntos.first()
            ejecutar("${p.nombre.trim()} agregado al catálogo", onDone) { repo.crearProducto(listo, punto, usuario, nueva) }
        } else ejecutar("Producto guardado", onDone) { repo.guardarProducto(listo, nueva) }
    }

    fun mover(p: Producto, tipo: TipoMovimiento, cantidad: Long?, nota: String, costoCent: Long?, onDone: () -> Unit) {
        if (cantidad == null || cantidad < 0 || (tipo != TipoMovimiento.Ajuste && cantidad == 0L)) return fallo("Escribe una cantidad entera.")
        val exito = when (tipo) {
            TipoMovimiento.Entrada -> "Entrada registrada"
            TipoMovimiento.Merma -> "Merma registrada"
            else -> "Stock ajustado"
        }
        val punto = _state.value.punto
        ejecutar(exito, onDone) { repo.moverInventario(p.id, punto, tipo, cantidad, nota.trim(), usuario, costoCent) }
    }

    /** Pasa [cantidad] piezas de [p] del punto [origen] al [destino]. */
    fun traspasar(p: Producto, origen: PuntoVenta?, destino: PuntoVenta?, cantidad: Long?, nota: String, onDone: () -> Unit) {
        val actual = _state.value.productos.firstOrNull { it.id == p.id } ?: p
        Existencias.errorTraspaso(origen?.id, destino?.id, cantidad, Existencias.en(actual, origen?.id), origen?.nombre)?.let { return fallo(it) }
        ejecutar("Traspaso de $cantidad a ${destino!!.nombre} registrado", onDone) { repo.traspasar(p.id, origen!!, destino, cantidad!!, nota, usuario) }
    }

    /** Alta o cambio de un punto de venta. [p] con id vacío = nuevo. */
    fun guardarPunto(p: PuntoVenta, onDone: () -> Unit) {
        val s = _state.value
        PuntosVenta.error(p.nombre, s.puntosGuardados, p.id.ifEmpty { null })?.let { return fallo(it) }
        val antes = s.puntosTodos.firstOrNull { it.id == p.id }
        if (antes?.activo == true && !p.activo) PuntosVenta.errorDesactivar(s.puntosGuardados, p.id)?.let { return fallo(it) }
        ejecutar(if (p.id.isEmpty()) "Punto de venta ${p.nombre.trim()} creado" else "Punto de venta guardado", onDone) { repo.guardarPunto(p) }
    }

    fun agregarCategoria(texto: String, onDone: () -> Unit) {
        val s = _state.value
        val c = Categorias.limpiar(texto)
        if (c.isEmpty()) return fallo("Escribe el nombre de la categoría.")
        if (!Categorias.esNueva(s.categorias, c)) return fallo("Esa categoría ya está en el catálogo.")
        ejecutar("Categoría $c agregada", onDone) { repo.agregarCategoria(s.categoriasGuardadas, c) }
    }

    fun quitarCategoria(c: String) {
        val s = _state.value
        if (Categorias.uso(s.productos, c) > 0) return fallo("No se puede quitar: hay productos con esa categoría.")
        ejecutar("Categoría $c quitada", {}) { repo.quitarCategoria(s.categoriasGuardadas, c) }
    }

    // ---------- Promociones (la caja las aplica sola) ----------

    private fun describir(p: Promocion) = p.describir(_state.value.productos.firstOrNull { it.id == p.valor }?.nombre.orEmpty())

    /** Alta o cambio de una promoción. [p] con id vacío = nueva. */
    fun guardarPromocion(p: Promocion, onDone: () -> Unit) {
        val guardadas = _state.value.promociones
        p.error()?.let { return fallo(it) }
        if (p.id.isEmpty() && guardadas.size >= Promocion.MAXIMO) return fallo("Solo caben ${Promocion.MAXIMO} promociones: quita una que ya no uses.")
        val nueva = p.copy(
            id = p.id.ifEmpty { java.util.UUID.randomUUID().toString() }, nombre = p.nombre.trim(),
            valor = if (p.aplica == AplicaPromocion.Todo) "" else p.valor,
        )
        val nuevas = if (p.id.isEmpty()) guardadas + nueva else guardadas.map { if (it.id == p.id) nueva else it }
        val detalle = "${if (p.id.isEmpty()) "Creó" else "Cambió"} «${nueva.nombre}»: ${describir(nueva)}" + if (nueva.activo) "" else " (apagada)"
        ejecutar("Promoción guardada", onDone) { repo.guardarPromociones(nuevas, detalle, usuario) }
    }

    fun quitarPromocion(p: Promocion, onDone: () -> Unit) {
        val nuevas = _state.value.promociones.filterNot { it.id == p.id }
        ejecutar("Promoción quitada", onDone) { repo.guardarPromociones(nuevas, "Quitó «${p.nombre}»: ${describir(p)}", usuario) }
    }
}
