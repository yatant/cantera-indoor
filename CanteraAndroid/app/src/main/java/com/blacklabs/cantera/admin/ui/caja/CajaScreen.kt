package com.blacklabs.cantera.admin.ui.caja

import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.layout.heightIn
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import com.blacklabs.cantera.admin.data.estadoCobro
import com.blacklabs.cantera.admin.data.EstadoCobro
import com.blacklabs.cantera.admin.ui.theme.Emerald500
import androidx.compose.material3.CardDefaults
import androidx.compose.ui.draw.clip
import androidx.compose.foundation.combinedClickable
import kotlinx.coroutines.launch
import com.blacklabs.cantera.admin.ui.components.avisarConDeshacer
import com.blacklabs.cantera.admin.ui.components.Vibracion
import com.blacklabs.cantera.admin.ui.components.rememberVibrar
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Star
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Inventory2
import androidx.compose.material.icons.filled.QrCodeScanner
import androidx.compose.material.icons.filled.Remove
import androidx.compose.material.icons.filled.ShoppingCart
import androidx.compose.material.icons.outlined.DeleteSweep
import androidx.compose.material3.AlertDialog
import com.blacklabs.cantera.admin.ui.components.Button
import androidx.compose.material3.ElevatedCard
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilledTonalIconButton
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.VerticalDivider
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.blacklabs.cantera.admin.data.MetodoPago
import com.blacklabs.cantera.admin.data.Producto
import com.blacklabs.cantera.admin.ui.components.ImagenProducto
import com.blacklabs.cantera.admin.ui.components.BotonCamara
import com.blacklabs.cantera.admin.data.Usuario
import com.blacklabs.cantera.admin.data.dinero
import com.blacklabs.cantera.admin.data.parseCentavos
import com.blacklabs.cantera.admin.ui.components.EmptyState
import com.blacklabs.cantera.admin.ui.components.LoadingBox
import com.blacklabs.cantera.admin.ui.components.WidthClass
import com.blacklabs.cantera.admin.ui.components.widthClassOf
import com.blacklabs.cantera.admin.ui.components.ChipFiltro
import com.blacklabs.cantera.admin.ui.components.AltoBotonGrande
import com.blacklabs.cantera.admin.ui.components.ControlSegmentado
import androidx.compose.runtime.getValue
import androidx.compose.runtime.setValue

/**
 * Caja del punto de venta: buscar o escanear productos, armar el ticket y cobrar.
 * Tablet: catálogo y ticket lado a lado. Teléfono: catálogo con barra del ticket abajo.
 * Va dentro de la sección Tienda (que pone la barra superior y los avisos en [snackbar]).
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun CajaContenido(
    usuario: Usuario,
    snackbar: SnackbarHostState,
    modifier: Modifier = Modifier,
    vm: CajaViewModel = viewModel(key = "caja-${usuario.uid}") { CajaViewModel(usuario) },
) {
    val state by vm.state.collectAsStateWithLifecycle()
    var texto by rememberSaveable { mutableStateOf("") }
    var categoria by rememberSaveable { mutableStateOf<String?>(null) }
    var cobrar by remember { mutableStateOf(false) }
    var verCarrito by remember { mutableStateOf(false) }
    var corte by remember { mutableStateOf(false) }
    var salida by remember { mutableStateOf(false) }
    var cortesia by remember { mutableStateOf(false) }
    var impresora by remember { mutableStateOf(false) }
    var descuento by remember { mutableStateOf(false) }
    val control = rememberControlImpresora(snackbar)
    val buscador = remember { FocusRequester() }
    val scope = androidx.compose.runtime.rememberCoroutineScope()
    var cantidadDe by remember { mutableStateOf<Producto?>(null) }
    val vibrar = rememberVibrar()
    // Quitar un producto o vaciar el ticket se puede deshacer (igual que el panel)
    val cambiarCantidad: (String, Long) -> Unit = { id, n ->
        val i = state.carrito.indexOfFirst { it.producto.id == id }
        val linea = state.carrito.getOrNull(i)
        vm.cambiarCantidad(id, n)
        if (n <= 0 && linea != null) scope.launch {
            snackbar.avisarConDeshacer("${linea.producto.nombre} quitado del ticket") { vm.restaurarLinea(linea, i) }
        }
    }
    val vaciar: () -> Unit = {
        val antes = state.carrito
        vm.vaciar()
        scope.launch { snackbar.avisarConDeshacer("Ticket vacío") { vm.restaurarCarrito(antes) } }
    }

    LaunchedEffect(Unit) { vm.mensajes.collect { snackbar.showSnackbar(it) } }
    LaunchedEffect(Unit) { vm.imprimir.collect { control.alCobrar(it) } }

    BoxWithConstraints(modifier.fillMaxSize()) {
        val ancho = widthClassOf(maxWidth) != WidthClass.Compact
        val panelAncho = if (maxWidth > 1000.dp) 400.dp else 340.dp
        val catalogo = @Composable { mod: Modifier ->
            Catalogo(
                state = state,
                texto = texto,
                onTexto = { texto = it },
                categoria = categoria,
                onCategoria = { categoria = it },
                onEnter = { if (vm.enter(texto, categoria)) texto = "" },
                onAgregar = { vibrar(Vibracion.TOQUE); vm.agregar(it) },
                onCantidad = { vibrar(Vibracion.TOQUE); cantidadDe = it },
                onCorte = { corte = true },
                onSalida = { salida = true },
                onImpresora = { impresora = true },
                onCodigo = { c -> if (!vm.enter(c, null)) texto = c },
                onErrorCamara = { scope.launch { snackbar.showSnackbar(it) } },
                buscador = buscador,
                modifier = mod,
            )
        }
        when {
            state.cargando || state.cargandoTurno -> LoadingBox(message = "Cargando caja…")
            state.turno == null -> AbrirTurnoPanel(state.abriendoTurno, state.puntos, onAbrir = vm::abrirTurno)
            ancho -> Row(Modifier.fillMaxSize()) {
                catalogo(Modifier.weight(1f).fillMaxHeight())
                VerticalDivider()
                PanelCarrito(
                    state = state,
                    onCantidad = cambiarCantidad,
                    onVaciar = vaciar,
                    onCobrar = { cobrar = true },
                    onCortesia = { vm.limpiarErrorCortesia(); cortesia = true },
                    onDescuento = { vm.limpiarErrorDescuento(); descuento = true },
                    onQuitarDescuento = vm::quitarDescuento,
                    modifier = Modifier.width(panelAncho).fillMaxHeight(),
                )
            }
            else -> Column(Modifier.fillMaxSize()) {
                catalogo(Modifier.weight(1f))
                BarraCarrito(state, onVer = { verCarrito = true }, onCobrar = { cobrar = true })
            }
        }
    }

    // Deja el cursor en el buscador para que el lector de códigos escriba ahí
    LaunchedEffect(state.cargando, cobrar) {
        if (!state.cargando && !cobrar) runCatching { buscador.requestFocus() }
    }

    cantidadDe?.let { p ->
        CantidadDialog(
            p, actual = state.carrito.firstOrNull { it.producto.id == p.id }?.cantidad ?: 1L,
            onListo = { n -> cantidadDe = null; if (n <= 0) cambiarCantidad(p.id, 0) else vm.ponerCantidad(p, n) },
            onCancelar = { cantidadDe = null },
        )
    }

    if (verCarrito) {
        ModalBottomSheet(onDismissRequest = { verCarrito = false }, sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)) {
            PanelCarrito(
                state = state,
                onCantidad = cambiarCantidad,
                onVaciar = { vaciar(); verCarrito = false },
                onCobrar = { verCarrito = false; cobrar = true },
                onCortesia = { verCarrito = false; vm.limpiarErrorCortesia(); cortesia = true },
                onDescuento = { verCarrito = false; vm.limpiarErrorDescuento(); descuento = true },
                onQuitarDescuento = vm::quitarDescuento,
                modifier = Modifier.fillMaxWidth().height(520.dp).navigationBarsPadding(),
            )
        }
    }

    if (salida && state.turno != null) {
        SalidaDialog(
            state = state,
            onRegistrar = { monto, cat, desc -> vm.registrarSalida(monto, cat, desc) { salida = false } },
            onDismiss = { salida = false },
        )
    }

    if (corte && state.turno != null) {
        CorteDialog(
            state = state,
            onPreparar = vm::prepararCorte,
            onCerrar = { contado, conteo, nota -> vm.cerrarTurno(contado, conteo, nota) { corte = false } },
            onDismiss = { vm.cancelarCorte(); corte = false },
        )
    }

    if (cortesia && state.carrito.isNotEmpty()) {
        CortesiaDialog(
            unidades = state.unidades,
            valorCent = state.cuenta.subtotalCent,
            costoCent = state.costoCarritoCent,
            autorizadores = state.autorizadores,
            enviando = state.dandoCortesia,
            error = state.errorCortesia,
            onRegistrar = { admin, pin, motivo -> vm.darCortesia(admin, pin, motivo) { cortesia = false } },
            onDismiss = { cortesia = false },
        )
    }

    if (descuento && state.carrito.isNotEmpty()) {
        DescuentoDialog(
            state = state,
            onAplicar = { porcentaje, valor, admin, pin, motivo -> vm.aplicarDescuento(porcentaje, valor, admin, pin, motivo) { descuento = false } },
            onDismiss = { descuento = false },
        )
    }

    if (impresora) ImpresoraDialog(control, state.ultimoTicket, onDismiss = { impresora = false })

    if (cobrar && state.carrito.isNotEmpty()) {
        CobrarDialog(
            totalCent = state.totalCent,
            cobrando = state.cobrando,
            onCobrar = { metodo, pagoCon -> vm.cobrar(metodo, pagoCon) { cobrar = false } },
            onDismiss = { cobrar = false },
        )
    }
}

@Composable
private fun Catalogo(
    state: CajaUiState,
    texto: String,
    onTexto: (String) -> Unit,
    categoria: String?,
    onCategoria: (String?) -> Unit,
    onEnter: () -> Unit,
    onAgregar: (Producto) -> Unit,
    onCantidad: (Producto) -> Unit = {},
    onCorte: () -> Unit,
    onSalida: () -> Unit,
    onImpresora: () -> Unit,
    onCodigo: (String) -> Unit,
    onErrorCamara: (String) -> Unit,
    buscador: FocusRequester,
    modifier: Modifier = Modifier,
) {
    val lista = remember(state.productos, texto, categoria) { state.filtrar(texto, categoria) }
    Column(modifier) {
        state.turno?.let { t ->
            Row(Modifier.fillMaxWidth().padding(start = 20.dp, end = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                Text(
                    (if (state.variosPuntos) "${state.nombrePunto.uppercase()} · " else "") +
                        "TURNO DESDE ${t.horaApertura}" +
                        (if (state.turnoTickets > 0) " · ${state.turnoTickets} VENTAS · ${dinero(state.turnoCent)}" else "") +
                        (if (state.salidasCent > 0) " · SALIDAS ${dinero(state.salidasCent)}" else ""),
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    maxLines = 2,
                    modifier = Modifier.weight(1f),
                )
                TextButton(onClick = onImpresora) { Text("Impresora") }
                TextButton(onClick = onSalida) { Text("Salida") }
                TextButton(onClick = onCorte) { Text("Corte") }
            }
        }
        // Sin internet lo avisa la franja «Sin conexión» de toda la app (AvisoSinConexion), igual que el panel web
        OutlinedTextField(
            value = texto,
            onValueChange = onTexto,
            placeholder = { Text("Buscar o escanear código…") },
            leadingIcon = { Icon(Icons.Default.QrCodeScanner, null) },
            trailingIcon = {
                if (texto.isNotEmpty()) IconButton(onClick = { onTexto("") }) { Icon(Icons.Default.Close, "Borrar búsqueda") }
                else BotonCamara(onCodigo, onErrorCamara)
            },
            singleLine = true,
            keyboardOptions = KeyboardOptions(imeAction = ImeAction.Done),
            keyboardActions = KeyboardActions(onDone = { onEnter() }),
            modifier = Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 8.dp).focusRequester(buscador),
        )
        if (state.categorias.size > 1 || state.usaMasVendidos) {
            LazyRow(
                contentPadding = PaddingValues(horizontal = 16.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                if (state.usaMasVendidos) {
                    item {
                        ChipFiltro(
                            selected = categoria == null,
                            onClick = { onCategoria(null) },
                            label = { Text("Más vendidos") },
                            leadingIcon = { Icon(Icons.Default.Star, null, Modifier.size(18.dp)) },
                        )
                    }
                    item {
                        ChipFiltro(
                            selected = categoria == CajaUiState.TODOS,
                            onClick = { onCategoria(CajaUiState.TODOS) },
                            label = { Text("Todos (${state.productos.size})") },
                        )
                    }
                } else {
                    item { ChipFiltro(selected = categoria == null, onClick = { onCategoria(null) }, label = { Text("Todos") }) }
                }
                items(state.categorias, key = { it }) { c ->
                    ChipFiltro(selected = categoria == c, onClick = { onCategoria(if (categoria == c) null else c) }, label = { Text(c) })
                }
            }
        }
        when {
            state.productos.isEmpty() -> EmptyState(
                Icons.Default.Inventory2,
                "Aún no hay productos",
                subtitle = "El administrador los da de alta en la web, en la sección POS → Catálogo.",
            )
            lista.isEmpty() -> EmptyState(Icons.Default.Inventory2, "Sin coincidencias")
            else -> LazyVerticalGrid(
                columns = GridCells.Adaptive(150.dp),
                contentPadding = PaddingValues(16.dp),
                horizontalArrangement = Arrangement.spacedBy(10.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp),
                modifier = Modifier.fillMaxSize(),
            ) {
                items(lista, key = { it.id }) { p -> Box(Modifier.animateItem()) { ProductoCard(p, onClick = { onAgregar(p) }, onLargo = { onCantidad(p) }) } }
            }
        }
    }
}

@Composable
@OptIn(androidx.compose.foundation.ExperimentalFoundationApi::class)
private fun ProductoCard(p: Producto, onClick: () -> Unit, onLargo: () -> Unit = {}) {
    // Mantener presionado pide la cantidad (en el panel: mantener presionado o clic derecho)
    ElevatedCard(modifier = Modifier.fillMaxWidth().clip(CardDefaults.elevatedShape).combinedClickable(onClick = onClick, onLongClick = onLargo, onLongClickLabel = "Escribir cantidad")) {
        Column(Modifier.padding(14.dp).height(92.dp), verticalArrangement = Arrangement.SpaceBetween) {
            Row {
                Text(p.nombre, style = MaterialTheme.typography.titleSmall, maxLines = 2, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f))
                if (p.imagenUrl.isNotBlank()) ImagenProducto(p.imagenUrl, 40.dp, Modifier.padding(start = 8.dp))
            }
            Column {
                Text(dinero(p.precioCent), style = MaterialTheme.typography.titleLarge)
                val c = MaterialTheme.colorScheme
                Text(
                    when {
                        p.stock <= 0 -> "SIN STOCK"
                        else -> "STOCK ${p.stock}"
                    },
                    style = MaterialTheme.typography.labelSmall,
                    color = if (p.stockBajo) c.error else c.onSurfaceVariant,
                )
            }
        }
    }
}

@Composable
private fun PanelCarrito(
    state: CajaUiState,
    onCantidad: (String, Long) -> Unit,
    onVaciar: () -> Unit,
    onCobrar: () -> Unit,
    onCortesia: () -> Unit,
    onDescuento: () -> Unit,
    onQuitarDescuento: () -> Unit,
    modifier: Modifier = Modifier,
) {
    Column(modifier) {
        Row(Modifier.fillMaxWidth().padding(start = 20.dp, end = 8.dp, top = 12.dp), verticalAlignment = Alignment.CenterVertically) {
            Text("TICKET", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.weight(1f))
            if (state.carrito.isNotEmpty()) {
                // Con el PIN de un admin: descuento al ticket, o cortesía (sale sin cobrarse)
                if (state.descuento == null) TextButton(onClick = onDescuento, enabled = !state.cobrando, contentPadding = PaddingValues(horizontal = 8.dp)) { Text("Descuento") }
                TextButton(onClick = onCortesia, enabled = !state.cobrando && !state.dandoCortesia, contentPadding = PaddingValues(horizontal = 8.dp)) { Text("Cortesía") }
                IconButton(onClick = onVaciar) { Icon(Icons.Outlined.DeleteSweep, "Vaciar el ticket") }
            }
        }
        if (state.carrito.isEmpty()) {
            EmptyState(Icons.Default.ShoppingCart, "Ticket vacío", Modifier.weight(1f), subtitle = "Toca un producto o escanea su código.")
        } else {
            LazyColumn(Modifier.weight(1f), contentPadding = PaddingValues(vertical = 4.dp)) {
                items(state.cuenta.lineas, key = { it.producto.id }) { l -> Box(Modifier.animateItem()) {
                    Row(Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 6.dp), verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text(l.producto.nombre, style = MaterialTheme.typography.bodyLarge, maxLines = 1, overflow = TextOverflow.Ellipsis)
                            Text("${dinero(l.producto.precioCent)} c/u", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            if (l.promoCent > 0) Text("${l.promo} −${dinero(l.promoCent)}", style = MaterialTheme.typography.labelMedium, color = Emerald500)
                        }
                        FilledTonalIconButton(onClick = { onCantidad(l.producto.id, l.cantidad - 1) }, modifier = Modifier.size(48.dp)) {
                            Icon(Icons.Default.Remove, "Quitar uno")
                        }
                        Text("${l.cantidad}", style = MaterialTheme.typography.titleMedium, modifier = Modifier.width(36.dp), textAlign = androidx.compose.ui.text.style.TextAlign.Center)
                        FilledTonalIconButton(onClick = { onCantidad(l.producto.id, l.cantidad + 1) }, modifier = Modifier.size(48.dp)) {
                            Icon(Icons.Default.Add, "Agregar uno")
                        }
                        Text(
                            dinero(l.subtotalCent - l.promoCent),
                            style = MaterialTheme.typography.titleSmall,
                            textAlign = androidx.compose.ui.text.style.TextAlign.End,
                            modifier = Modifier.width(88.dp),
                        )
                    }
                } }
            }
        }
        HorizontalDivider()
        Column(Modifier.padding(20.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            state.descuento?.let { d ->
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(
                        "Descuento${if (d.manual.porcentaje) " ${d.manual.valor} %" else ""} · autorizó ${d.autorizacion.autorizoNombre}",
                        style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.weight(1f),
                    )
                    Text("−${dinero(state.cuenta.manualCent)}", style = MaterialTheme.typography.titleSmall)
                    IconButton(onClick = onQuitarDescuento, enabled = !state.cobrando) { Icon(Icons.Default.Close, "Quitar el descuento") }
                }
            }
            Row(verticalAlignment = Alignment.Bottom) {
                Text("TOTAL · ${state.unidades} PZAS", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.weight(1f))
                Text(dinero(state.totalCent), style = MaterialTheme.typography.headlineMedium)
            }
            Button(onClick = onCobrar, enabled = state.carrito.isNotEmpty() && !state.cobrando, modifier = Modifier.fillMaxWidth().height(AltoBotonGrande)) {
                Text("COBRAR", style = MaterialTheme.typography.titleMedium)
            }
        }
    }
}

@Composable
private fun BarraCarrito(state: CajaUiState, onVer: () -> Unit, onCobrar: () -> Unit) {
    Surface(tonalElevation = 3.dp, shadowElevation = 6.dp) {
        Row(Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 10.dp), verticalAlignment = Alignment.CenterVertically) {
            OutlinedButton(onClick = onVer, enabled = state.carrito.isNotEmpty(), modifier = Modifier.height(AltoBotonGrande)) {
                Icon(Icons.Default.ShoppingCart, null, Modifier.size(18.dp))
                Spacer(Modifier.width(8.dp))
                Text("${state.unidades}")
            }
            Spacer(Modifier.width(12.dp))
            // Botón grande de 56 dp con el total dentro: se toca con el pulgar y no hay que buscar cuánto es
            Button(
                onClick = onCobrar,
                enabled = state.carrito.isNotEmpty() && !state.cobrando,
                modifier = Modifier.weight(1f).height(AltoBotonGrande),
            ) { Text("Cobrar ${dinero(state.totalCent)}", style = MaterialTheme.typography.titleMedium) }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class, androidx.compose.foundation.layout.ExperimentalLayoutApi::class)
@Composable
internal fun CobrarDialog(
    totalCent: Long,
    cobrando: Boolean,
    onCobrar: (MetodoPago, Long?) -> Unit,
    onDismiss: () -> Unit,
) {
    var metodo by rememberSaveable { mutableStateOf(MetodoPago.Efectivo) }
    var pagoCon by rememberSaveable { mutableStateOf("") }
    val efectivo = metodo == MetodoPago.Efectivo
    // Total, recibido y cambio (o cuánto falta) salen de la función espejo de la web (data/Pos.kt · estadoCobro)
    val estado = estadoCobro(totalCent, pagoCon)
    val falta = efectivo && estado.faltaCent > 0
    val pagoFinal = if (efectivo) estado.recibidoCent else null

    AlertDialog(
        onDismissRequest = { if (!cobrando) onDismiss() },
        title = { Text("Cobrar") },
        text = {
            // Desplazable: en teléfonos bajos (o con letra grande) los billetes no se aplastan, se llega a ellos
            Column(Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(14.dp)) {
                ControlSegmentado(MetodoPago.entries, metodo, { metodo = it }, { it.label })
                // Lo que importa a la vista y en grande: total, lo recibido y el cambio (igual que .cobro-resumen del panel)
                ResumenCobro(totalCent, if (efectivo) estado else null)
                if (efectivo) {
                    OutlinedTextField(
                        value = pagoCon,
                        onValueChange = { pagoCon = it },
                        label = { Text("Pagó con") },
                        placeholder = { Text(dinero(totalCent)) },
                        singleLine = true,
                        isError = estado.error != null,
                        // El error va junto al campo; sin error, recuerda que vacío es pago exacto
                        supportingText = { Text(estado.error ?: "Vacío = pago exacto") },
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                        modifier = Modifier.fillMaxWidth(),
                    )
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedButton(onClick = { pagoCon = "" }, modifier = Modifier.heightIn(min = 48.dp)) { Text("Exacto") }
                        billetesSugeridos(totalCent).forEach { b ->
                            OutlinedButton(onClick = { pagoCon = (b / 100).toString() }, modifier = Modifier.heightIn(min = 48.dp)) { Text(dinero(b)) }
                        }
                    }
                }
            }
        },
        confirmButton = {
            Button(
                onClick = { onCobrar(metodo, pagoFinal) },
                enabled = !cobrando && !falta && (!efectivo || estado.error == null),
                modifier = Modifier.heightIn(min = 48.dp),
            ) { Text(if (cobrando) "Registrando…" else "Cobrar ${dinero(totalCent)}") }
        },
        dismissButton = { TextButton(onClick = onDismiss, enabled = !cobrando) { Text("Cancelar") } },
    )
}

/**
 * Total · Recibido · Cambio en una franja: el cambio grande y en verde (en rojo y con la palabra FALTA si no
 * alcanza), para leerlo de un vistazo con el cliente enfrente. Sin [estado] (tarjeta o transferencia), solo el total.
 */
@Composable
private fun ResumenCobro(totalCent: Long, estado: EstadoCobro?) {
    val falta = estado != null && estado.faltaCent > 0
    Surface(
        color = when {
            falta -> MaterialTheme.colorScheme.errorContainer
            estado != null -> Emerald500.copy(alpha = 0.14f)
            else -> MaterialTheme.colorScheme.surfaceContainerHigh
        },
        shape = MaterialTheme.shapes.medium,
        modifier = Modifier.fillMaxWidth().semantics { liveRegion = LiveRegionMode.Polite },
    ) {
        Row(Modifier.padding(horizontal = 14.dp, vertical = 12.dp), verticalAlignment = Alignment.Bottom) {
            DatoCobro("TOTAL", dinero(totalCent), Modifier.weight(1f))
            if (estado != null) {
                DatoCobro("RECIBIDO", estado.recibidoCent?.let(::dinero) ?: "—", Modifier.weight(1f))
                Column(Modifier.weight(1.3f), horizontalAlignment = Alignment.End) {
                    Text(if (falta) "FALTA" else "CAMBIO", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    Text(
                        when {
                            falta -> dinero(estado.faltaCent)
                            estado.cambioCent != null -> dinero(estado.cambioCent)
                            else -> "—"
                        },
                        style = MaterialTheme.typography.headlineMedium.copy(fontWeight = FontWeight.Black),
                        color = if (falta) MaterialTheme.colorScheme.error else Emerald500,
                        maxLines = 1,
                    )
                }
            }
        }
    }
}

@Composable
private fun DatoCobro(etiqueta: String, valor: String, modifier: Modifier = Modifier) {
    Column(modifier) {
        Text(etiqueta, style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        Text(valor, style = MaterialTheme.typography.titleLarge.copy(fontWeight = FontWeight.Bold), maxLines = 1)
    }
}

/** Billetes con los que probablemente pague: los siguientes múltiplos de 50, 100, 200 y 500 por encima del total. */
internal fun billetesSugeridos(totalCent: Long): List<Long> =
    listOf(5_000L, 10_000L, 20_000L, 50_000L)
        .map { b -> ((totalCent + b - 1) / b) * b }
        .filter { it > totalCent }
        .distinct()
        .sorted()
        .take(4)
