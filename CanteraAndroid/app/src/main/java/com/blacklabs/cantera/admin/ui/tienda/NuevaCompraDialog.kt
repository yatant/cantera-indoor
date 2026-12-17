package com.blacklabs.cantera.admin.ui.tienda

import com.blacklabs.cantera.admin.ui.components.rememberErrorCampo
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Search
import androidx.compose.material3.Button
import androidx.compose.material3.DatePicker
import androidx.compose.material3.DatePickerDialog
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ExposedDropdownMenuAnchorType
import androidx.compose.material3.ExposedDropdownMenuBox
import androidx.compose.material3.ExposedDropdownMenuDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedCard
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.SelectableDates
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberDatePickerState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import com.blacklabs.cantera.admin.data.CompraNueva
import com.blacklabs.cantera.admin.data.ComprasCalc
import com.blacklabs.cantera.admin.data.ItemCompra
import com.blacklabs.cantera.admin.data.PagoGasto
import com.blacklabs.cantera.admin.data.Producto
import com.blacklabs.cantera.admin.data.Proveedor
import com.blacklabs.cantera.admin.data.Turno
import com.blacklabs.cantera.admin.data.dinero
import com.blacklabs.cantera.admin.data.parseCentavos
import com.blacklabs.cantera.admin.ui.components.ChipFiltro
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneOffset
import java.util.Locale

/** Renglón que se está capturando: cantidad y costo como texto hasta guardar. */
private class Renglon(val producto: Producto, cantidad: String, costo: String) {
    var cantidad by mutableStateOf(cantidad)
    var costo by mutableStateOf(costo)
    val cantidadNum get() = cantidad.toLongOrNull() ?: 0L
    val costoCent get() = parseCentavos(costo.ifBlank { "0" })
}

private fun centavosTexto(c: Long) = "%.2f".format(Locale.US, c / 100.0)

/** Pantalla completa para registrar una compra: proveedor, productos con piezas y costo, y cómo se paga. */
@OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)
@Composable
internal fun NuevaCompraDialog(
    state: ComprasUiState,
    onRegistrar: (CompraNueva) -> Unit,
    onDismiss: () -> Unit,
    /** Del pedido sugerido: proveedor y productos con sus piezas ya puestos. */
    proveedorInicial: Proveedor? = null,
    inicial: List<Pair<Producto, Long>> = emptyList(),
) {
    val hoy = LocalDate.now()
    val activos = state.proveedoresActivos
    var proveedor by remember { mutableStateOf(proveedorInicial ?: activos.singleOrNull()) }
    var menuProveedor by remember { mutableStateOf(false) }
    var dia by remember { mutableStateOf(hoy) }
    var folio by rememberSaveable { mutableStateOf("") }
    var nota by rememberSaveable { mutableStateOf("") }
    var busqueda by rememberSaveable { mutableStateOf("") }
    val renglones = remember {
        mutableStateListOf<Renglon>().apply { inicial.forEach { (p, n) -> add(Renglon(p, n.toString(), centavosTexto(p.costoCent))) } }
    }
    var credito by remember { mutableStateOf(false) }
    var vence by remember { mutableStateOf<LocalDate?>(null) }
    var venceTocado by remember { mutableStateOf(false) }
    var pago by remember { mutableStateOf(PagoGasto.Transferencia) }
    var turno by remember { mutableStateOf<Turno?>(null) }
    var puntoId by rememberSaveable { mutableStateOf(state.puntos.first().id) }
    val punto = state.puntos.firstOrNull { it.id == puntoId } ?: state.puntos.first()
    var calendario by remember { mutableStateOf<String?>(null) } // "dia" | "vence"

    // La fecha de pago se recalcula con el proveedor y la fecha mientras no la cambien a mano
    LaunchedEffect(proveedor, dia, credito) {
        if (credito && !venceTocado) vence = ComprasCalc.venceSugerido(dia, proveedor?.diasCredito ?: 0)
    }

    fun agregar(p: Producto) {
        val r = renglones.firstOrNull { it.producto.id == p.id }
        if (r != null) r.cantidad = (r.cantidadNum + 1).toString()
        else renglones.add(Renglon(p, "1", centavosTexto(p.costoCent)))
        busqueda = ""
    }
    val q = busqueda.trim().lowercase()
    val ya = renglones.map { it.producto.id }.toSet()
    val sugerencias = if (q.isEmpty()) emptyList() else state.productosActivos
        .filter { it.id !in ya && (it.nombre.lowercase().contains(q) || it.codigo == busqueda.trim()) }.take(8)
    // Un lector de códigos escribe el código completo: si coincide exacto, se agrega solo
    LaunchedEffect(busqueda) {
        val cod = busqueda.trim()
        if (cod.length >= 8) state.productosActivos.firstOrNull { it.codigo == cod }?.let { agregar(it) }
    }

    val items = renglones.map { ItemCompra(it.producto.id, it.producto.nombre, it.cantidadNum, it.costoCent ?: -1) }
    val total = renglones.sumOf { it.cantidadNum * (it.costoCent ?: 0) }
    val ocupado = state.op.guardando
    val err = rememberErrorCampo(state.op.error, "proveedor", "dia", "vence")

    Dialog(onDismissRequest = { if (!ocupado) onDismiss() }, properties = DialogProperties(usePlatformDefaultWidth = false)) {
        Surface(Modifier.fillMaxSize()) {
            Column(Modifier.fillMaxSize().imePadding()) {
                Row(Modifier.fillMaxWidth().padding(horizontal = 4.dp, vertical = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                    IconButton(onClick = onDismiss, enabled = !ocupado) { Icon(Icons.Default.Close, "Cerrar") }
                    Text("Nueva compra", style = MaterialTheme.typography.titleLarge, modifier = Modifier.weight(1f))
                    Button(
                        onClick = { err.alEnviar(); onRegistrar(CompraNueva(proveedor, folio, nota, dia, items, credito, vence, pago, turno.takeIf { !credito && pago == PagoGasto.Caja }, punto)) },
                        enabled = !ocupado, modifier = Modifier.padding(end = 8.dp),
                    ) { Text(if (ocupado) "Guardando…" else "Registrar") }
                }
                HorizontalDivider()
                Column(
                    Modifier.weight(1f).verticalScroll(rememberScrollState()).padding(16.dp).widthIn(max = 720.dp).align(Alignment.CenterHorizontally),
                    verticalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    if (activos.isEmpty()) {
                        Text("No hay proveedores. Dalos de alta en la pestaña Proveedores.", color = MaterialTheme.colorScheme.error)
                    }
                    ExposedDropdownMenuBox(expanded = menuProveedor, onExpandedChange = { menuProveedor = it }) {
                        OutlinedTextField(
                            value = proveedor?.nombre ?: "", onValueChange = {}, readOnly = true,
                            label = { Text("Proveedor") }, placeholder = { Text("Elige…") },
                            isError = err.es("proveedor"), supportingText = err.texto("proveedor"),
                            trailingIcon = { ExposedDropdownMenuDefaults.TrailingIcon(menuProveedor) },
                            modifier = Modifier.fillMaxWidth().menuAnchor(ExposedDropdownMenuAnchorType.PrimaryNotEditable),
                        )
                        ExposedDropdownMenu(expanded = menuProveedor, onDismissRequest = { menuProveedor = false }) {
                            activos.forEach { p ->
                                DropdownMenuItem(text = { Text(p.nombre) }, onClick = { proveedor = p; menuProveedor = false; err.alEscribir("proveedor") })
                            }
                        }
                    }
                    Text("Fecha", style = MaterialTheme.typography.labelMedium)
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        ChipFiltro(selected = dia == hoy, onClick = { dia = hoy }, label = { Text("Hoy") })
                        ChipFiltro(selected = dia == hoy.minusDays(1), onClick = { dia = hoy.minusDays(1) }, label = { Text("Ayer") })
                        val otra = dia != hoy && dia != hoy.minusDays(1)
                        ChipFiltro(selected = otra, onClick = { calendario = "dia" }, label = { Text(if (otra) fechaCompra(dia.toString()) else "Otra fecha…") })
                    }
                    if (err.es("dia")) Text(state.op.error.orEmpty(), color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall)
                    OutlinedTextField(
                        folio, { folio = it.take(60) }, label = { Text("Folio de la nota o factura (opcional)") },
                        placeholder = { Text("Ej. A-1234 o el folio fiscal") }, singleLine = true, modifier = Modifier.fillMaxWidth(),
                    )

                    if (state.puntos.size > 1) {
                        Text("¿A qué punto de venta entra?", style = MaterialTheme.typography.labelMedium)
                        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            state.puntos.forEach { p -> ChipFiltro(selected = p.id == punto.id, onClick = { puntoId = p.id }, label = { Text(p.nombre) }) }
                        }
                    }

                    Text("Productos", style = MaterialTheme.typography.labelMedium)
                    OutlinedTextField(
                        value = busqueda, onValueChange = { busqueda = it },
                        placeholder = { Text("Buscar o escanear código…") }, leadingIcon = { Icon(Icons.Default.Search, null) },
                        singleLine = true, modifier = Modifier.fillMaxWidth(),
                        keyboardOptions = KeyboardOptions(imeAction = ImeAction.Done),
                        keyboardActions = KeyboardActions(onDone = { sugerencias.singleOrNull()?.let { agregar(it) } }),
                    )
                    if (sugerencias.isNotEmpty()) {
                        OutlinedCard(Modifier.fillMaxWidth()) {
                            sugerencias.forEachIndexed { i, p ->
                                if (i > 0) HorizontalDivider()
                                Row(Modifier.fillMaxWidth().clickable { agregar(p) }.padding(horizontal = 14.dp, vertical = 12.dp)) {
                                    Text(p.nombre, modifier = Modifier.weight(1f), maxLines = 1, overflow = TextOverflow.Ellipsis)
                                    Text("stock ${com.blacklabs.cantera.admin.data.Existencias.en(p, punto.id)} · ${dinero(p.costoCent)}", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                }
                            }
                        }
                    } else if (q.isNotEmpty() && busqueda.trim().length < 8) {
                        Text("Ningún producto coincide. Si es nuevo, dalo de alta en Catálogo.", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                    renglones.forEach { r -> RenglonCompra(r, onQuitar = { renglones.remove(r) }) }
                    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.End, verticalAlignment = Alignment.CenterVertically) {
                        Text("Total  ", style = MaterialTheme.typography.titleSmall)
                        Text(dinero(total), style = MaterialTheme.typography.headlineSmall)
                    }

                    Text("¿Cómo se paga?", style = MaterialTheme.typography.labelMedium)
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        ChipFiltro(selected = !credito, onClick = { credito = false }, label = { Text("De contado") })
                        ChipFiltro(selected = credito, onClick = { credito = true }, label = { Text("A crédito (se queda debiendo)") })
                    }
                    if (credito) {
                        ChipFiltro(selected = true, onClick = { calendario = "vence" }, label = { Text("Pagar a más tardar: ${vence?.let { fechaCompra(it.toString()) } ?: "—"}") })
                        if (err.es("vence")) Text(state.op.error.orEmpty(), color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall)
                        Text(
                            proveedor?.diasCredito?.takeIf { it > 0 }?.let { "$it días de crédito con este proveedor." } ?: "Puedes poner los días de crédito en el proveedor.",
                            style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    } else {
                        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            PagoGasto.entries.forEach { p ->
                                ChipFiltro(
                                    selected = pago == p,
                                    onClick = { pago = p; if (p == PagoGasto.Caja && turno == null) turno = state.turnosAbiertos.singleOrNull() },
                                    label = { Text(p.label) },
                                )
                            }
                        }
                        if (pago == PagoGasto.Caja) SelectorTurno(state.turnosAbiertos, turno) { turno = it }
                    }
                    OutlinedTextField(nota, { nota = it.take(200) }, label = { Text("Nota (opcional)") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                    err.pie?.let { Text(it, color = MaterialTheme.colorScheme.error) }
                }
            }
        }
    }

    calendario?.let { cual ->
        val inicial = if (cual == "dia") dia else vence ?: dia
        val dp = rememberDatePickerState(
            initialSelectedDateMillis = inicial.atStartOfDay().toInstant(ZoneOffset.UTC).toEpochMilli(),
            selectableDates = object : SelectableDates {
                override fun isSelectableDate(utcTimeMillis: Long): Boolean {
                    val f = Instant.ofEpochMilli(utcTimeMillis).atZone(ZoneOffset.UTC).toLocalDate()
                    return if (cual == "dia") f <= hoy else f >= dia
                }
            },
        )
        DatePickerDialog(
            onDismissRequest = { calendario = null },
            confirmButton = {
                TextButton(onClick = {
                    dp.selectedDateMillis?.let {
                        val f = Instant.ofEpochMilli(it).atZone(ZoneOffset.UTC).toLocalDate()
                        if (cual == "dia") { dia = f; err.alEscribir("dia") } else { vence = f; venceTocado = true; err.alEscribir("vence") }
                    }
                    calendario = null
                }) { Text("Elegir") }
            },
            dismissButton = { TextButton(onClick = { calendario = null }) { Text("Cancelar") } },
        ) { DatePicker(dp) }
    }
}

@Composable
private fun RenglonCompra(r: Renglon, onQuitar: () -> Unit) {
    val c = MaterialTheme.colorScheme
    OutlinedCard(Modifier.fillMaxWidth()) {
        Column(Modifier.padding(start = 14.dp, end = 4.dp, top = 8.dp, bottom = 12.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Text(r.producto.nombre, style = MaterialTheme.typography.titleSmall, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    val costo = r.costoCent
                    Text(
                        "stock ${r.producto.stock} → ${r.producto.stock + r.cantidadNum}" +
                            if (costo != null && costo != r.producto.costoCent) " · antes ${dinero(r.producto.costoCent)}" else "",
                        style = MaterialTheme.typography.bodySmall, color = c.onSurfaceVariant,
                    )
                }
                IconButton(onClick = onQuitar) { Icon(Icons.Default.Close, "Quitar ${r.producto.nombre}") }
            }
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically, modifier = Modifier.padding(end = 10.dp)) {
                OutlinedTextField(
                    r.cantidad, { v -> r.cantidad = v.filter { it.isDigit() }.take(5) }, label = { Text("Piezas") }, singleLine = true,
                    isError = r.cantidadNum <= 0, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number), modifier = Modifier.width(96.dp),
                )
                OutlinedTextField(
                    r.costo, { r.costo = it }, label = { Text("Costo c/u") }, singleLine = true,
                    isError = r.costoCent == null, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal), modifier = Modifier.weight(1f),
                )
                Text(dinero(r.cantidadNum * (r.costoCent ?: 0)), style = MaterialTheme.typography.titleSmall)
            }
        }
    }
}

/** Turno abierto del que sale el dinero ("del cajón"); se resta en su corte. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun SelectorTurno(turnos: List<Turno>, elegido: Turno?, onElegir: (Turno) -> Unit) {
    if (turnos.isEmpty()) {
        Text("No hay ningún turno de caja abierto.", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.error)
        return
    }
    Text("¿De qué caja? Se resta en el corte de ese turno.", style = MaterialTheme.typography.bodySmall)
    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        turnos.forEach { t -> ChipFiltro(selected = elegido?.id == t.id, onClick = { onElegir(t) }, label = { Text(etiquetaTurno(t)) }) }
    }
}

/** "Ana · Barra cancha · desde 14:05" (el punto solo si el turno lo tiene). */
internal fun etiquetaTurno(t: Turno) = listOfNotNull(t.cajeroNombre, t.puntoNombre.ifBlank { null }, "desde ${t.horaApertura}").joinToString(" · ")

internal fun fechaCompra(dia: String) = runCatching {
    LocalDate.parse(dia).format(java.time.format.DateTimeFormatter.ofPattern("EEE d MMM", Locale.forLanguageTag("es-MX"))).replace(".", "")
}.getOrDefault(dia)
