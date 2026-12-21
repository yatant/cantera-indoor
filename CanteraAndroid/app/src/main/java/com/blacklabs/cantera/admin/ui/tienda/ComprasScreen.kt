package com.blacklabs.cantera.admin.ui.tienda

import com.blacklabs.cantera.admin.ui.components.FormularioVista
import com.blacklabs.cantera.admin.ui.components.TarjetaPrevia
import com.blacklabs.cantera.admin.ui.components.ChipsPrevia
import androidx.compose.material.icons.filled.Payments
import com.blacklabs.cantera.admin.ui.components.rememberErrorCampo
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.AutoAwesome
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Block
import androidx.compose.material.icons.filled.LocalShipping
import androidx.compose.material3.AlertDialog
import com.blacklabs.cantera.admin.ui.components.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ElevatedCard
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.blacklabs.cantera.admin.data.Compra
import com.blacklabs.cantera.admin.data.EstadoCompra
import com.blacklabs.cantera.admin.data.PagoGasto
import com.blacklabs.cantera.admin.data.PagoProveedor
import com.blacklabs.cantera.admin.data.Turno
import com.blacklabs.cantera.admin.data.Usuario
import com.blacklabs.cantera.admin.data.dinero
import com.blacklabs.cantera.admin.data.parseCentavos
import com.blacklabs.cantera.admin.ui.components.BotonFlotante
import com.blacklabs.cantera.admin.ui.components.ChipFiltro
import com.blacklabs.cantera.admin.ui.components.EmptyState
import com.blacklabs.cantera.admin.ui.components.LoadingBox
import com.blacklabs.cantera.admin.ui.components.NavegadorPeriodo
import com.blacklabs.cantera.admin.ui.components.Pill
import com.blacklabs.cantera.admin.ui.components.SectionCard
import com.blacklabs.cantera.admin.ui.theme.Amber500
import com.blacklabs.cantera.admin.ui.theme.Emerald500
import java.time.format.DateTimeFormatter
import java.util.Locale

private val ES = Locale.forLanguageTag("es-MX")

/** Compras a proveedores: lo que se debe (cuentas por pagar) y las compras del mes. Ver POS.md. */
@Composable
fun ComprasContenido(
    usuario: Usuario,
    snackbar: SnackbarHostState,
    modifier: Modifier = Modifier,
    vm: ComprasViewModel = viewModel(key = "compras-${usuario.uid}") { ComprasViewModel(usuario) },
) {
    val state by vm.state.collectAsStateWithLifecycle()
    var nueva by remember { mutableStateOf(false) }
    var pedido by remember { mutableStateOf(false) }
    // Lo que manda el pedido sugerido a la nueva compra
    var dePedido by remember { mutableStateOf<Pair<com.blacklabs.cantera.admin.data.Proveedor?, List<Pair<com.blacklabs.cantera.admin.data.Producto, Long>>>?>(null) }
    var detalleId by remember { mutableStateOf<String?>(null) }
    var abonar by remember { mutableStateOf<Compra?>(null) }

    LaunchedEffect(Unit) { vm.mensajes.collect { snackbar.showSnackbar(it) } }

    Box(modifier.fillMaxSize()) {
        LazyColumn(
            contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 12.dp, bottom = 96.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            modifier = Modifier.fillMaxSize(),
        ) {
            item {
                androidx.compose.material3.OutlinedButton(
                    onClick = { vm.cargarVentasPedido(); pedido = true },
                    modifier = Modifier.widthIn(max = 720.dp).fillMaxWidth(),
                ) {
                    Icon(Icons.Default.AutoAwesome, null)
                    Text("  Pedido sugerido")
                }
            }
            item { PorPagar(state, onAbrir = { detalleId = it.id; vm.cargarPagos(it.id) }, onAbonar = { vm.limpiarError(); abonar = it }) }
            item {
                NavegadorPeriodo(
                    etiqueta = state.mes.format(DateTimeFormatter.ofPattern("MMMM yyyy", ES)).replaceFirstChar { it.uppercase() },
                    onAnterior = { vm.moverMes(-1) },
                    onSiguiente = { vm.moverMes(1) },
                    siguienteHabilitado = !state.esMesActual,
                    descripcionAnterior = "Mes anterior",
                    descripcionSiguiente = "Mes siguiente",
                    modifier = Modifier.widthIn(max = 720.dp).fillMaxWidth(),
                )
            }
            val lista = state.compras
            when {
                lista == null -> item { LoadingBox(Modifier.padding(32.dp), "Cargando compras…") }
                lista.isEmpty() -> item {
                    EmptyState(
                        Icons.Default.LocalShipping, "Sin compras este mes",
                        subtitle = if (state.proveedoresActivos.isEmpty()) "Primero da de alta a tus proveedores en la pestaña Proveedores."
                        else "Registra lo que te surten los proveedores con «Nueva compra». El stock sube solo.",
                    )
                }
                else -> {
                    item {
                        val r = state.resumenMes
                        Text(
                            "Comprado en el mes: ${dinero(r.totalCent)} · ${r.compras} ${if (r.compras == 1) "compra" else "compras"} · ${r.piezas} piezas",
                            style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant,
                            modifier = Modifier.widthIn(max = 720.dp).fillMaxWidth(),
                        )
                    }
                    items(lista, key = { it.id }) { c -> Box(Modifier.animateItem()) { CompraCard(c, onClick = { detalleId = c.id; vm.cargarPagos(c.id) }) } }
                }
            }
        }
        BotonFlotante(
            onClick = { vm.limpiarError(); dePedido = null; nueva = true },
            icon = { Icon(Icons.Default.Add, null) },
            text = { Text("Nueva compra") },
            modifier = Modifier.align(Alignment.BottomEnd).padding(16.dp),
        )
    }

    if (pedido) PedidoSugeridoDialog(
        state,
        onReintentar = { vm.cargarVentasPedido() },
        onCrear = { prov, items -> vm.limpiarError(); dePedido = prov to items; pedido = false; nueva = true },
        onDismiss = { pedido = false },
    )
    if (nueva) NuevaCompraDialog(
        state,
        onRegistrar = { vm.registrarCompra(it) { nueva = false; dePedido = null } },
        onDismiss = { nueva = false; dePedido = null },
        proveedorInicial = dePedido?.first,
        inicial = dePedido?.second.orEmpty(),
    )
    abonar?.let { c ->
        AbonoDialog(state.compraActual(c.id) ?: c, state, onAbonar = { m, p, t -> vm.abonar(c, m, p, t) { abonar = null } }, onDismiss = { abonar = null })
    }
    detalleId?.takeIf { abonar == null }?.let { id ->
        val c = state.compraActual(id)
        if (c == null) detalleId = null
        else DetalleCompraDialog(
            c, state,
            onAbonar = { vm.limpiarError(); abonar = c },
            onCancelarCompra = { motivo, listo -> vm.cancelarCompra(c, motivo) { listo(); detalleId = null } },
            onCancelarPago = { p, motivo, listo -> vm.cancelarPago(p, motivo, listo) },
            onLimpiarError = vm::limpiarError,
            onDismiss = { detalleId = null },
        )
    }
}

@Composable
private fun PorPagar(state: ComprasUiState, onAbrir: (Compra) -> Unit, onAbonar: (Compra) -> Unit) {
    val r = state.porPagar
    val c = MaterialTheme.colorScheme
    SectionCard("Por pagar", Modifier.widthIn(max = 720.dp)) {
        Text(dinero(r.totalCent), style = MaterialTheme.typography.headlineMedium)
        Text(
            if (r.compras.isEmpty()) "No se le debe nada a ningún proveedor."
            else "${r.compras.size} ${if (r.compras.size == 1) "compra" else "compras"} a crédito · ${dinero(r.semanaCent)} vence en 7 días",
            style = MaterialTheme.typography.bodySmall, color = c.onSurfaceVariant,
        )
        if (r.vencidoCent > 0) Text("${dinero(r.vencidoCent)} vencido", style = MaterialTheme.typography.titleSmall, color = c.error)
        r.compras.forEach { p ->
            HorizontalDivider()
            Row(verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Text(p.compra.proveedorNombre, style = MaterialTheme.typography.titleSmall, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    val (txt, color) = textoVencimiento(p.dias)
                    Text(
                        listOf(p.compra.folio.ifBlank { "Sin folio" }, "vence ${fechaCompra(p.compra.vence)}").joinToString(" · "),
                        style = MaterialTheme.typography.bodySmall, color = c.onSurfaceVariant,
                    )
                    Text(txt, style = MaterialTheme.typography.labelMedium, color = color ?: c.onSurfaceVariant)
                }
                Column(horizontalAlignment = Alignment.End) {
                    Text(dinero(p.compra.saldoCent), style = MaterialTheme.typography.titleMedium)
                    Row {
                        TextButton(onClick = { onAbrir(p.compra) }) { Text("Ver") }
                        TextButton(onClick = { onAbonar(p.compra) }) { Text("Abonar") }
                    }
                }
            }
        }
    }
}

@Composable
private fun textoVencimiento(dias: Long): Pair<String, Color?> = when {
    dias < 0 -> "Vencida hace ${-dias} ${if (dias == -1L) "día" else "días"}" to MaterialTheme.colorScheme.error
    dias == 0L -> "Vence hoy" to MaterialTheme.colorScheme.error
    dias <= 7 -> "Vence en $dias ${if (dias == 1L) "día" else "días"}" to Amber500
    else -> "Vence en $dias días" to null
}

@Composable
private fun CompraCard(c: Compra, onClick: () -> Unit) {
    val col = MaterialTheme.colorScheme
    val cancelada = c.estado == EstadoCompra.Cancelada
    ElevatedCard(onClick = onClick, modifier = Modifier.widthIn(max = 720.dp).fillMaxWidth()) {
        Row(Modifier.padding(14.dp), verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                Text(c.proveedorNombre, style = MaterialTheme.typography.titleSmall, color = if (cancelada) col.onSurfaceVariant else col.onSurface, maxLines = 1, overflow = TextOverflow.Ellipsis)
                Text(
                    listOf(fechaCompra(c.dia), c.folio.takeIf { it.isNotBlank() }, if (c.credito) "a crédito" else "contado", "${c.piezas} piezas")
                        .filterNotNull().joinToString(" · "),
                    style = MaterialTheme.typography.bodySmall, color = col.onSurfaceVariant,
                )
            }
            Column(horizontalAlignment = Alignment.End) {
                Text(dinero(c.totalCent), style = MaterialTheme.typography.titleMedium, textDecoration = if (cancelada) TextDecoration.LineThrough else null)
                when (c.estado) {
                    EstadoCompra.Cancelada -> Pill("Cancelada", col.errorContainer, col.onErrorContainer)
                    EstadoCompra.Pagada -> Text("Pagada", style = MaterialTheme.typography.labelMedium, color = Emerald500)
                    EstadoCompra.Pendiente -> Text("Debe ${dinero(c.saldoCent)}", style = MaterialTheme.typography.labelMedium, color = Amber500)
                }
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun AbonoDialog(c: Compra, state: ComprasUiState, onAbonar: (Long?, PagoGasto, Turno?) -> Unit, onDismiss: () -> Unit) {
    var monto by rememberSaveable { mutableStateOf("%.2f".format(Locale.US, c.saldoCent / 100.0)) }
    var pago by remember { mutableStateOf(PagoGasto.Transferencia) }
    var turno by remember { mutableStateOf<Turno?>(null) }
    val err = rememberErrorCampo(state.op.error, "monto", "turno", "pago")
    val m = parseCentavos(monto)?.takeIf { it > 0 }
    FormularioVista(
        titulo = "Abonar",
        onCerrar = onDismiss,
        onGuardar = { err.alEnviar(); onAbonar(parseCentavos(monto), pago, turno.takeIf { pago == PagoGasto.Caja }) },
        error = err.pie,
        enviando = state.op.guardando,
        textoGuardar = "Registrar abono",
        previa = {
            TarjetaPrevia(
                icono = Icons.Default.Payments,
                titulo = c.proveedorNombre,
                vacio = m == null,
                detalle = "Debe ${dinero(c.saldoCent)} de ${dinero(c.totalCent)}" + if (c.folio.isNotBlank()) " · ${c.folio}" else "",
                dato = m?.let { dinero(it) } ?: "$—",
                abajo = {
                    ChipsPrevia(listOfNotNull(
                        when {
                            m == null -> null
                            m == c.saldoCent -> "Liquida la compra"
                            m < c.saldoCent -> "Queda debiendo ${dinero(c.saldoCent - m)}"
                            else -> null
                        },
                        pago.label,
                    ))
                },
            )
        },
    ) {
        OutlinedTextField(
            monto, { monto = it; err.alEscribir("monto") }, label = { Text("Monto") }, singleLine = true,
            isError = err.es("monto"), supportingText = err.texto("monto"), keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal), modifier = Modifier.fillMaxWidth(),
        )
        Text("¿Cómo se pagó?", style = MaterialTheme.typography.labelMedium)
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            PagoGasto.entries.forEach { p ->
                ChipFiltro(selected = pago == p, onClick = { pago = p; err.alEscribir("turno"); if (p == PagoGasto.Caja && turno == null) turno = state.turnosAbiertos.singleOrNull() }, label = { Text(p.label) })
            }
        }
        if (pago == PagoGasto.Caja) SelectorTurno(state.turnosAbiertos, turno) { turno = it; err.alEscribir("turno") }
        if (err.es("turno")) Text(err.mensaje.orEmpty(), color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall)
    }
}

@Composable
private fun DetalleCompraDialog(
    c: Compra,
    state: ComprasUiState,
    onAbonar: () -> Unit,
    onCancelarCompra: (String, () -> Unit) -> Unit,
    onCancelarPago: (PagoProveedor, String, () -> Unit) -> Unit,
    onLimpiarError: () -> Unit,
    onDismiss: () -> Unit,
) {
    var cancelarCompra by remember { mutableStateOf(false) }
    var cancelarPago by remember { mutableStateOf<PagoProveedor?>(null) }
    val col = MaterialTheme.colorScheme

    if (cancelarCompra) {
        MotivoDialog(
            "Cancelar compra",
            "Se resta del stock lo que entró, se cancelan sus pagos y deja de contar en lo que se debe. El costo de los productos no cambia. Si un pago salió del cajón de un turno ya cortado, ese corte no cambia.",
            "Cancelar compra", state,
            previaTitulo = c.proveedorNombre, previaDetalle = "${c.piezas} piezas salen del stock", previaMonto = c.totalCent,
            onConfirmar = { m -> onCancelarCompra(m) { cancelarCompra = false } }, onDismiss = { cancelarCompra = false },
        )
        return
    }
    cancelarPago?.let { p ->
        MotivoDialog(
            "Cancelar pago",
            "La compra vuelve a deber ese monto." + if (p.pago == PagoGasto.Caja) " Si el turno ya hizo su corte, ese corte no cambia." else "",
            "Cancelar pago", state,
            previaTitulo = p.proveedorNombre, previaDetalle = "La compra vuelve a deber este monto", previaMonto = p.montoCent,
            onConfirmar = { m -> onCancelarPago(p, m) { cancelarPago = null } }, onDismiss = { cancelarPago = null },
        )
        return
    }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(c.proveedorNombre) },
        text = {
            Column(Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(
                    listOfNotNull(
                        fechaCompra(c.dia), c.folio.takeIf { it.isNotBlank() }?.let { "folio $it" }, c.proveedorRfc.takeIf { it.isNotBlank() }?.let { "RFC $it" },
                        c.puntoNombre.takeIf { it.isNotBlank() }?.let { "entró a $it" },
                        if (c.credito) "a crédito, vence ${fechaCompra(c.vence)}" else "de contado", "registró ${c.registradoNombre}",
                    ).joinToString(" · "),
                    style = MaterialTheme.typography.bodySmall, color = col.onSurfaceVariant,
                )
                if (c.nota.isNotBlank()) Text("“${c.nota}”", style = MaterialTheme.typography.bodySmall)
                if (c.estado == EstadoCompra.Cancelada) {
                    Text("Cancelada" + c.motivoCancelacion.takeIf { it.isNotBlank() }?.let { ": $it" }.orEmpty(), color = col.error)
                }
                c.items.forEach { i ->
                    Row {
                        Text("${i.cantidad} × ${i.nombre}", modifier = Modifier.weight(1f), style = MaterialTheme.typography.bodyMedium)
                        Text(dinero(i.subtotalCent), style = MaterialTheme.typography.bodyMedium)
                    }
                    Text("${dinero(i.costoCent)} c/u", style = MaterialTheme.typography.bodySmall, color = col.onSurfaceVariant)
                }
                HorizontalDivider()
                Row { Text("Total", Modifier.weight(1f), style = MaterialTheme.typography.titleSmall); Text(dinero(c.totalCent), style = MaterialTheme.typography.titleSmall) }
                Text("PAGOS", style = MaterialTheme.typography.labelSmall, color = col.onSurfaceVariant)
                val pagos = state.pagosDetalle
                when {
                    pagos == null -> CircularProgressIndicator(Modifier.padding(8.dp))
                    pagos.isEmpty() -> Text("Aún no hay pagos.", style = MaterialTheme.typography.bodySmall)
                    else -> pagos.forEach { p ->
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Column(Modifier.weight(1f)) {
                                Text(
                                    dinero(p.montoCent), style = MaterialTheme.typography.titleSmall,
                                    textDecoration = if (p.cancelado) TextDecoration.LineThrough else null,
                                )
                                Text(
                                    listOf(fechaCompra(p.dia), p.pago.label, p.registradoNombre).joinToString(" · ") + if (p.cancelado) " · cancelado" else "",
                                    style = MaterialTheme.typography.bodySmall, color = col.onSurfaceVariant,
                                )
                            }
                            if (!p.cancelado && c.credito && c.estado != EstadoCompra.Cancelada) {
                                TextButton(onClick = { onLimpiarError(); cancelarPago = p }) { Text("Cancelar", color = col.error) }
                            }
                        }
                    }
                }
                if (c.estado == EstadoCompra.Pendiente) Text("Debe ${dinero(c.saldoCent)}", style = MaterialTheme.typography.titleMedium, color = Amber500)
                if (c.estado != EstadoCompra.Cancelada) {
                    TextButton(onClick = { onLimpiarError(); cancelarCompra = true }) {
                        Icon(Icons.Default.Block, null); Text("  Cancelar compra", color = col.error)
                    }
                }
            }
        },
        confirmButton = {
            if (c.estado == EstadoCompra.Pendiente) Button(onClick = onAbonar) { Text("Abonar") }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Cerrar") } },
    )
}

/** Cancelar una compra o un pago (no se deshace): tarjeta en rojo con lo que se cancela. */
@Composable
private fun MotivoDialog(
    titulo: String, texto: String, boton: String, state: ComprasUiState,
    previaTitulo: String, previaDetalle: String, previaMonto: Long,
    onConfirmar: (String) -> Unit, onDismiss: () -> Unit,
) {
    var motivo by rememberSaveable { mutableStateOf("") }
    FormularioVista(
        titulo = titulo,
        onCerrar = onDismiss,
        onGuardar = { onConfirmar(motivo) },
        error = state.op.error,
        enviando = state.op.guardando,
        textoGuardar = boton,
        textoCancelar = "Volver",
        peligro = true,
        previa = { TarjetaPrevia(icono = Icons.Default.Block, titulo = previaTitulo, vacio = false, peligro = true, detalle = previaDetalle, dato = dinero(previaMonto)) },
    ) {
        Text(texto)
        OutlinedTextField(motivo, { motivo = it.take(120) }, label = { Text("Motivo (opcional)") }, singleLine = true, modifier = Modifier.fillMaxWidth())
    }
}
