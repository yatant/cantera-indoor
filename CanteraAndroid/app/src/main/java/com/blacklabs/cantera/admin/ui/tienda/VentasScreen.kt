package com.blacklabs.cantera.admin.ui.tienda

import com.blacklabs.cantera.admin.ui.components.FormularioVista
import com.blacklabs.cantera.admin.ui.components.TarjetaPrevia
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Block
import androidx.compose.material.icons.filled.CalendarMonth
import androidx.compose.material.icons.automirrored.filled.ReceiptLong
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.DatePicker
import androidx.compose.material3.DatePickerDialog
import androidx.compose.material3.ElevatedCard
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.SelectableDates
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberDatePickerState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.blacklabs.cantera.admin.data.MetodoPago
import com.blacklabs.cantera.admin.data.Usuario
import com.blacklabs.cantera.admin.data.VentaGuardada
import com.blacklabs.cantera.admin.data.dinero
import com.blacklabs.cantera.admin.ui.components.EmptyState
import com.blacklabs.cantera.admin.ui.components.LoadingBox
import com.blacklabs.cantera.admin.ui.components.MaxWidth
import com.blacklabs.cantera.admin.ui.components.Pill
import com.blacklabs.cantera.admin.ui.components.RefrescarAlDeslizar
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneOffset
import java.time.format.DateTimeFormatter
import java.util.Locale
import com.blacklabs.cantera.admin.ui.components.NavegadorPeriodo
import androidx.compose.runtime.getValue
import androidx.compose.runtime.setValue

/** Tickets de un día: detalle y cancelación. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun VentasContenido(
    usuario: Usuario,
    snackbar: SnackbarHostState,
    modifier: Modifier = Modifier,
    vm: VentasViewModel = viewModel(key = "ventas-${usuario.uid}") { VentasViewModel(usuario) },
) {
    val state by vm.state.collectAsStateWithLifecycle()
    var abierta by rememberSaveable { mutableStateOf<String?>(null) }
    var cancelar by remember { mutableStateOf<VentaGuardada?>(null) }
    var calendario by remember { mutableStateOf(false) }
    val hoy = LocalDate.now()

    LaunchedEffect(Unit) { vm.mensajes.collect { snackbar.showSnackbar(it) } }

    MaxWidth(max = 900.dp, modifier = modifier) {
        Column(Modifier.fillMaxSize()) {
            NavegadorPeriodo(
                etiqueta = state.dia.format(DateTimeFormatter.ofPattern("EEE d 'de' MMMM", Locale.forLanguageTag("es-MX"))).replaceFirstChar { it.uppercase() },
                onAnterior = { vm.elegirDia(state.dia.minusDays(1)) },
                onSiguiente = { vm.elegirDia(state.dia.plusDays(1)) },
                siguienteHabilitado = state.dia < hoy,
                descripcionAnterior = "Día anterior",
                descripcionSiguiente = "Día siguiente",
                onEtiqueta = { calendario = true },
                iconoEtiqueta = Icons.Default.CalendarMonth,
                modifier = Modifier.padding(horizontal = 16.dp, vertical = 8.dp),
            )
            if (state.ventas.isNotEmpty()) {
                Text(
                    "${state.ticketsDia} TICKETS${if (state.hayMas) "+" else ""} · ${dinero(state.totalDia)}",
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    modifier = Modifier.padding(horizontal = 20.dp),
                )
            }
            RefrescarAlDeslizar(state.cargando, { vm.cargar() }, Modifier.fillMaxSize()) {
                when {
                    state.cargando && state.ventas.isEmpty() -> LoadingBox(message = "Cargando ventas…")
                    // Desplazable para que también aquí se pueda deslizar para refrescar
                    state.ventas.isEmpty() -> Box(Modifier.fillMaxSize().verticalScroll(rememberScrollState())) {
                        EmptyState(Icons.AutoMirrored.Filled.ReceiptLong, "Sin ventas este día")
                    }
                    else -> LazyColumn(
                        contentPadding = PaddingValues(16.dp),
                        verticalArrangement = Arrangement.spacedBy(8.dp),
                        modifier = Modifier.fillMaxSize(),
                    ) {
                        items(state.ventas, key = { it.id }) { v -> Box(Modifier.animateItem()) {
                            VentaCard(
                                v, abierta = abierta == v.id,
                                onClick = { abierta = if (abierta == v.id) null else v.id },
                                onCancelar = { vm.limpiarError(); cancelar = v },
                            )
                        } }
                        if (state.hayMas) item {
                            OutlinedButton(onClick = { vm.cargar(mas = true) }, enabled = !state.cargando, modifier = Modifier.fillMaxWidth()) {
                                Text(if (state.cargando) "Cargando…" else "Cargar más")
                            }
                        }
                        if (state.cargando) item { LinearProgressIndicator(Modifier.fillMaxWidth()) }
                    }
                }
            }
        }
    }

    if (calendario) {
        val dp = rememberDatePickerState(
            initialSelectedDateMillis = state.dia.atStartOfDay().toInstant(ZoneOffset.UTC).toEpochMilli(),
            selectableDates = object : SelectableDates {
                override fun isSelectableDate(utcTimeMillis: Long) =
                    Instant.ofEpochMilli(utcTimeMillis).atZone(ZoneOffset.UTC).toLocalDate() <= hoy
            },
        )
        DatePickerDialog(
            onDismissRequest = { calendario = false },
            confirmButton = {
                TextButton(onClick = {
                    dp.selectedDateMillis?.let { vm.elegirDia(Instant.ofEpochMilli(it).atZone(ZoneOffset.UTC).toLocalDate()) }
                    calendario = false
                }) { Text("Ver") }
            },
            dismissButton = { TextButton(onClick = { calendario = false }) { Text("Cancelar") } },
        ) { DatePicker(dp) }
    }

    cancelar?.let { v ->
        var motivo by rememberSaveable(v.id) { mutableStateOf("") }
        FormularioVista(
            titulo = "Cancelar venta",
            onCerrar = { if (!state.cancelar.guardando) cancelar = null },
            onGuardar = { vm.cancelar(v, motivo) { cancelar = null } },
            error = state.cancelar.error,
            enviando = state.cancelar.guardando,
            textoGuardar = "Cancelar venta",
            textoCancelar = "Volver",
            peligro = true,
            previa = {
                TarjetaPrevia(
                    icono = Icons.Default.Block, titulo = "Venta de las ${v.horaTexto}", vacio = false, peligro = true,
                    detalle = "Los productos regresan al stock",
                    dato = if (v.esCortesia) "Cortesía" else dinero(v.totalCent),
                )
            },
        ) {
            Text("Se resta de las estadísticas y los productos regresan al stock. El ticket queda marcado como cancelado.")
            OutlinedTextField(motivo, { motivo = it.take(120) }, label = { Text("Motivo (opcional)") }, singleLine = true, modifier = Modifier.fillMaxWidth())
        }
    }
}

@Composable
private fun VentaCard(v: VentaGuardada, abierta: Boolean, onClick: () -> Unit, onCancelar: () -> Unit) {
    val c = MaterialTheme.colorScheme
    val tenue = if (v.cancelada) c.onSurfaceVariant else c.onSurface
    ElevatedCard(onClick = onClick, modifier = Modifier.fillMaxWidth()) {
        Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(v.horaTexto, style = MaterialTheme.typography.titleSmall, color = tenue)
                Text(
                    "  " + v.items.joinToString { "${it.cantidad} ${it.nombre}" },
                    style = MaterialTheme.typography.bodyMedium, color = tenue,
                    maxLines = if (abierta) 3 else 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f),
                )
                Text(
                    dinero(v.totalCent), style = MaterialTheme.typography.titleMedium, color = tenue,
                    textDecoration = if (v.cancelada) TextDecoration.LineThrough else null,
                )
            }
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                Text(
                    listOfNotNull(
                        MetodoPago.etiqueta(v.metodoValue), v.autorizoNombre.ifBlank { null }?.let { "autorizó $it" },
                        v.cajeroNombre, v.puntoNombre.ifBlank { null },
                    ).joinToString(" · "),
                    style = MaterialTheme.typography.bodySmall, color = c.onSurfaceVariant, modifier = Modifier.weight(1f),
                )
                if (v.cancelada) Pill("Cancelada", c.errorContainer, c.onErrorContainer)
            }
            if (abierta) {
                HorizontalDivider()
                v.items.forEach { it ->
                    Row {
                        Text("${it.cantidad} × ${it.nombre} (${dinero(it.precioCent)})", style = MaterialTheme.typography.bodySmall, modifier = Modifier.weight(1f))
                        Text(dinero(it.listaCent), style = MaterialTheme.typography.bodySmall)
                    }
                }
                v.items.filter { it.promoCent > 0 }.forEach { RenglonDescuento("${it.promo} (${it.nombre})", it.promoCent) }
                if (v.descuentoManualCent > 0) RenglonDescuento(
                    "Descuento · autorizó ${v.autorizoNombre}" + v.motivo.ifBlank { null }?.let { " · $it" }.orEmpty(), v.descuentoManualCent,
                )
                if (v.esCortesia) {
                    Text(
                        "Cortesía sin cobrar · costo ${dinero(v.costoCent)}" + v.motivo.ifBlank { null }?.let { " · $it" }.orEmpty(),
                        style = MaterialTheme.typography.bodySmall, color = c.onSurfaceVariant,
                    )
                }
                if (v.pagoConCent != null) {
                    Text("Pagó con ${dinero(v.pagoConCent)} · cambio ${dinero(v.cambioCent ?: 0)}", style = MaterialTheme.typography.bodySmall, color = c.onSurfaceVariant)
                }
                Text("Ticket ${v.id.take(8)}", style = MaterialTheme.typography.bodySmall, color = c.onSurfaceVariant)
                if (v.cancelada) {
                    if (v.motivoCancelacion.isNotBlank()) Text("Motivo: ${v.motivoCancelacion}", style = MaterialTheme.typography.bodySmall, color = c.onSurfaceVariant)
                } else {
                    TextButton(onClick = onCancelar, modifier = Modifier.align(Alignment.End)) {
                        Icon(Icons.Default.Block, null, tint = c.error)
                        Text("  Cancelar venta", color = c.error)
                    }
                }
            }
        }
    }
}

/** Lo que se descontó en una venta: promoción o descuento con PIN. */
@Composable
private fun RenglonDescuento(texto: String, cent: Long) {
    Row {
        Text(texto, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.weight(1f))
        Text("−${dinero(cent)}", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
    }
}
