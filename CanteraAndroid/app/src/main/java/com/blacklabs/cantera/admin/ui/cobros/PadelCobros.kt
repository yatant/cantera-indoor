package com.blacklabs.cantera.admin.ui.cobros

import androidx.compose.ui.draw.drawBehind
import android.content.Intent
import android.net.Uri
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.CalendarMonth
import androidx.compose.material.icons.filled.DoorFront
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material3.AlertDialog
import com.blacklabs.cantera.admin.ui.components.Button
import androidx.compose.material3.Checkbox
import androidx.compose.material3.DatePicker
import androidx.compose.material3.DatePickerDialog
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberDatePickerState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.blacklabs.cantera.admin.data.ConceptoCobro
import com.blacklabs.cantera.admin.data.Pagador
import com.blacklabs.cantera.admin.data.Usuario
import com.blacklabs.cantera.admin.data.dinero
import com.blacklabs.cantera.admin.data.parseCentavos
import com.blacklabs.cantera.admin.domain.ApartadoPadel
import com.blacklabs.cantera.admin.domain.CanchaPadel
import com.blacklabs.cantera.admin.domain.ConfigPadel
import com.blacklabs.cantera.admin.domain.DiaPadel
import com.blacklabs.cantera.admin.domain.HorarioDiaPadel
import com.blacklabs.cantera.admin.domain.Padel
import com.blacklabs.cantera.admin.ui.components.EmptyState
import com.blacklabs.cantera.admin.ui.components.LoadingBox
import com.blacklabs.cantera.admin.ui.components.NavegadorPeriodo
import com.blacklabs.cantera.admin.ui.components.rememberErrorCampo
import com.blacklabs.cantera.admin.ui.torneos.textoMonto
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneOffset

/** Color de cada cancha de pádel (son las canchas físicas: una negra y una azul). */
private fun colorCancha(c: CanchaPadel) = when (c) {
    CanchaPadel.Negra -> Color(0xFF111111)
    CanchaPadel.Azul -> Color(0xFF2563EB)
}

private data class Hueco(val cancha: CanchaPadel, val fecha: String, val inicio: String)

/**
 * Cobros → Pádel (solo admin): tabla del día (hora × cancha), apartar con nombre y teléfono, cobrar
 * (anticipo y resto, con recibo), liberar una hora, y horario de lunes a domingo con el precio por hora.
 * Igual que admin/cobros/padel.js en el panel web.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
internal fun PadelContenido(
    usuario: Usuario,
    cobrosState: CobrosUiState,
    cobrosVm: CobrosViewModel,
    onMensaje: suspend (String) -> Unit,
    modifier: Modifier,
    vm: PadelViewModel = viewModel(key = "padel-${usuario.uid}") { PadelViewModel(usuario) },
) {
    val state by vm.state.collectAsStateWithLifecycle()
    LaunchedEffect(Unit) { vm.mensajes.collect { onMensaje(it) } }
    var apartar by remember { mutableStateOf<Hueco?>(null) }
    var ver by remember { mutableStateOf<ApartadoPadel?>(null) }
    var cobrar by remember { mutableStateOf<ApartadoPadel?>(null) }
    var config by remember { mutableStateOf(false) }
    var calendario by remember { mutableStateOf(false) }
    val col = MaterialTheme.colorScheme

    LazyColumn(
        modifier = modifier,
        contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 12.dp, bottom = 32.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        item {
            Row(Modifier.widthIn(max = 720.dp).fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                NavegadorPeriodo(
                    etiqueta = fechaLarga(state.fecha.toString()),
                    onAnterior = { vm.moverDia(-1) },
                    onSiguiente = { vm.moverDia(1) },
                    descripcionAnterior = "Día anterior",
                    descripcionSiguiente = "Día siguiente",
                    onEtiqueta = { calendario = true },
                    iconoEtiqueta = Icons.Default.CalendarMonth,
                    modifier = Modifier.weight(1f),
                )
                IconButton(onClick = { vm.limpiarError(); config = true }) { Icon(Icons.Default.Settings, "Horario y precio") }
            }
        }
        val cfg = state.config
        if (cfg != null && !cfg.configurado) {
            item {
                Surface(color = col.secondaryContainer, shape = RoundedCornerShape(12.dp), modifier = Modifier.widthIn(max = 720.dp).fillMaxWidth()) {
                    Text(
                        "Aún no hay horario guardado: se usa de 08:00 a 22:00 todos los días. Ajústalo con el engrane (Horario y precio).",
                        style = MaterialTheme.typography.bodySmall, modifier = Modifier.padding(12.dp),
                    )
                }
            }
        }
        when {
            cfg == null || state.apartados == null -> item { LoadingBox(Modifier.padding(32.dp), "Cargando pádel…") }
            state.tabla.isEmpty() -> item { EmptyState(Icons.Default.DoorFront, "Cerrado este día", subtitle = "Cambia el horario con el engrane (Horario y precio).") }
            else -> {
                val tabla = state.tabla
                val ocupadas = tabla.sumOf { r -> r.celdas.count { it.apartado != null } }
                val libres = tabla.sumOf { r -> if (state.pasada(r.hora)) 0 else r.celdas.count { it.apartado == null } }
                val pagado = state.pagado
                val porCobrar = tabla.sumOf { r -> r.celdas.sumOf { c -> c.apartado?.let { Padel.falta(it, pagado[it.id] ?: 0) } ?: 0L } }
                item {
                    Text(
                        "$ocupadas ${if (ocupadas == 1) "hora apartada" else "horas apartadas"} · $libres ${if (libres == 1) "libre" else "libres"} · ${dinero(cfg.precioHoraCent)} la hora" +
                            if (porCobrar > 0) " · por cobrar ${dinero(porCobrar)}" else "",
                        style = MaterialTheme.typography.bodySmall, color = col.onSurfaceVariant,
                        modifier = Modifier.widthIn(max = 720.dp).fillMaxWidth(),
                    )
                }
                item {
                    Row(Modifier.widthIn(max = 720.dp).fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                        Spacer(Modifier.width(64.dp))
                        CanchaPadel.entries.forEach { c ->
                            Row(Modifier.weight(1f).padding(horizontal = 4.dp), verticalAlignment = Alignment.CenterVertically) {
                                Box(Modifier.size(10.dp).background(colorCancha(c), CircleShape).border(1.dp, col.outlineVariant, CircleShape))
                                Text(c.nombre.uppercase(), style = MaterialTheme.typography.labelMedium, color = col.onSurfaceVariant, modifier = Modifier.padding(start = 6.dp))
                            }
                        }
                    }
                }
                items(tabla, key = { it.hora }) { r ->
                    Row(Modifier.widthIn(max = 720.dp).fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.width(64.dp)) {
                            Text(r.hora, style = MaterialTheme.typography.titleSmall)
                            if (r.fuera) Text("fuera de horario", style = MaterialTheme.typography.labelSmall, color = col.onSurfaceVariant)
                        }
                        r.celdas.forEach { celda ->
                            Box(Modifier.weight(1f).padding(horizontal = 4.dp)) {
                                val a = celda.apartado
                                when {
                                    a != null -> Surface(
                                        color = col.primaryContainer, shape = RoundedCornerShape(10.dp),
                                        modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp).clickable { vm.limpiarError(); ver = a },
                                    ) {
                                        // Franja a la izquierda: del acento, o roja si debe (igual que el panel)
                                        val franja = if (Padel.falta(a, pagado[a.id] ?: 0) > 0) col.error else col.primary
                                        Column(
                                            Modifier.drawBehind { drawRect(franja, size = androidx.compose.ui.geometry.Size(3.dp.toPx(), size.height)) }
                                                .padding(horizontal = 10.dp, vertical = 6.dp),
                                            verticalArrangement = Arrangement.Center,
                                        ) {
                                            Text(a.nombre, style = MaterialTheme.typography.bodyMedium, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                            val falta = Padel.falta(a, pagado[a.id] ?: 0)
                                            Text(
                                                when {
                                                    a.precioCent == 0L -> a.telefono
                                                    falta == 0L -> "Pagado"
                                                    else -> "Debe ${dinero(falta)}"
                                                },
                                                style = MaterialTheme.typography.bodySmall,
                                                color = if (falta > 0) col.error else col.onSurfaceVariant, maxLines = 1,
                                            )
                                        }
                                    }
                                    !state.pasada(r.hora) -> OutlinedButton(
                                        onClick = { vm.limpiarError(); apartar = Hueco(celda.cancha, state.fecha.toString(), r.hora) },
                                        shape = RoundedCornerShape(10.dp), border = BorderStroke(1.dp, col.outlineVariant),
                                        modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp),
                                    ) {
                                        Icon(Icons.Default.Add, null, Modifier.size(18.dp))
                                        Text("Apartar", Modifier.padding(start = 4.dp))
                                    }
                                    else -> Text("—", color = col.onSurfaceVariant, modifier = Modifier.padding(12.dp))
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    apartar?.let { h -> ApartarPadelDialog(h, state, vm, onDismiss = { apartar = null }) }
    ver?.let { a ->
        DetallePadelDialog(
            a, state.pagado[a.id] ?: 0, state, vm, puedeCobrar = cobrosVm.puedeCobrar,
            onCobrar = { cobrosVm.limpiarError(); cobrar = a; ver = null },
            onDismiss = { ver = null },
        )
    }
    cobrar?.let { a ->
        val pagadoA = state.pagado[a.id] ?: 0
        CobroDialog(
            titulo = "Cobrar pádel de ${a.nombre}",
            pagador = Pagador.DePadel(a.id, a.clave, a.fecha, a.nombre),
            conceptos = listOf(ConceptoCobro.Padel),
            sugeridoCent = Padel.falta(a, pagadoA),
            saldoDespues = { p -> if (a.precioCent > 0) a.precioCent - pagadoA - p else null },
            state = cobrosState, vm = cobrosVm,
            onDismiss = { cobrar = null },
        )
    }
    if (config) state.config?.let { c -> ConfigPadelDialog(c, state, vm, onDismiss = { config = false }) }
    if (calendario) {
        val dp = rememberDatePickerState(initialSelectedDateMillis = state.fecha.atStartOfDay().toInstant(ZoneOffset.UTC).toEpochMilli())
        DatePickerDialog(
            onDismissRequest = { calendario = false },
            confirmButton = {
                TextButton(onClick = {
                    dp.selectedDateMillis?.let { vm.irA(Instant.ofEpochMilli(it).atZone(ZoneOffset.UTC).toLocalDate()) }
                    calendario = false
                }) { Text("Elegir") }
            },
            dismissButton = { TextButton(onClick = { vm.irA(LocalDate.now()); calendario = false }) { Text("Hoy") } },
        ) { DatePicker(dp) }
    }
}

@Composable
private fun ApartarPadelDialog(h: Hueco, state: PadelUiState, vm: PadelViewModel, onDismiss: () -> Unit) {
    var nombre by rememberSaveable { mutableStateOf("") }
    var telefono by rememberSaveable { mutableStateOf("") }
    var precio by rememberSaveable { mutableStateOf(textoMonto(state.config?.precioHoraCent ?: 0)) }
    val fin = Padel.textoHora((Padel.minutos(h.inicio) ?: 0) + Padel.DURACION_MIN)
    val campo = state.op.campo
    AlertDialog(
        onDismissRequest = { if (!state.op.guardando) onDismiss() },
        title = { Text("Apartar pádel") },
        text = {
            Column(Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Text("Cancha ${h.cancha.nombre} · ${fechaLarga(h.fecha)} · ${h.inicio}–$fin", color = MaterialTheme.colorScheme.onSurfaceVariant)
                OutlinedTextField(
                    nombre, { nombre = it.take(60) }, label = { Text("Nombre") }, singleLine = true, modifier = Modifier.fillMaxWidth(),
                    isError = campo == "nombre", supportingText = if (campo == "nombre") { { Text(state.op.error.orEmpty()) } } else null,
                )
                OutlinedTextField(
                    telefono, { telefono = it.take(20) }, label = { Text("Teléfono") }, placeholder = { Text("10 dígitos") }, singleLine = true,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Phone), modifier = Modifier.fillMaxWidth(),
                    isError = campo == "telefono", supportingText = if (campo == "telefono") { { Text(state.op.error.orEmpty()) } } else null,
                )
                OutlinedTextField(
                    precio, { precio = it }, label = { Text("Precio") }, prefix = { Text("$") }, singleLine = true,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal), modifier = Modifier.fillMaxWidth(),
                    isError = campo == "precio", supportingText = if (campo == "precio") { { Text(state.op.error.orEmpty()) } } else null,
                )
                if (campo == null) state.op.error?.let { Text(it, color = MaterialTheme.colorScheme.error) }
            }
        },
        confirmButton = {
            Button(
                onClick = { vm.apartar(h.cancha, h.fecha, h.inicio, nombre, telefono, if (precio.isBlank()) 0L else parseCentavos(precio), onDismiss) },
                enabled = !state.op.guardando,
            ) { Text(if (state.op.guardando) "Guardando…" else "Apartar") }
        },
        dismissButton = { TextButton(onClick = onDismiss, enabled = !state.op.guardando) { Text("Cancelar") } },
    )
}

@Composable
private fun DetallePadelDialog(
    a: ApartadoPadel,
    pagadoCent: Long,
    state: PadelUiState,
    vm: PadelViewModel,
    puedeCobrar: Boolean,
    onCobrar: () -> Unit,
    onDismiss: () -> Unit,
) {
    val context = LocalContext.current
    var cancelando by remember { mutableStateOf(false) }
    var motivo by rememberSaveable { mutableStateOf("") }
    AlertDialog(
        onDismissRequest = { if (!state.op.guardando) onDismiss() },
        title = { Text(a.nombre) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("Cancha ${a.nombreCancha} · ${fechaLarga(a.fecha)} · ${a.inicio}–${a.fin}", color = MaterialTheme.colorScheme.onSurfaceVariant)
                Text(
                    "Precio ${dinero(a.precioCent)} · pagado ${dinero(pagadoCent)}" + if (a.creadoNombre.isNotBlank()) " · apartó ${a.creadoNombre}" else "",
                    style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                val falta = Padel.falta(a, pagadoCent)
                if (!cancelando) {
                    Button(onClick = onCobrar, enabled = puedeCobrar, modifier = Modifier.fillMaxWidth()) {
                        Text(if (falta > 0) "Cobrar ${dinero(falta)}" else "Cobrar")
                    }
                }
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedButton(onClick = { context.startActivity(Intent(Intent.ACTION_DIAL, Uri.parse("tel:${a.telefono}"))) }) { Text("Llamar ${a.telefono}") }
                    OutlinedButton(onClick = {
                        val num = Padel.limpiarTelefono(a.telefono).let { if (it.length == 10) "52$it" else it }
                        context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse("https://wa.me/$num")))
                    }) { Text("WhatsApp") }
                }
                if (cancelando && pagadoCent > 0) {
                    Text(
                        "Ya pagó ${dinero(pagadoCent)}: si se le regresa, cancela ese cobro en Historial.",
                        style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.error,
                    )
                }
                if (cancelando) OutlinedTextField(motivo, { motivo = it.take(120) }, label = { Text("Motivo (opcional)") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                state.op.error?.let { Text(it, color = MaterialTheme.colorScheme.error) }
            }
        },
        confirmButton = {
            if (!cancelando) {
                TextButton(onClick = { cancelando = true }) { Text("Cancelar apartado", color = MaterialTheme.colorScheme.error) }
            } else {
                TextButton(onClick = { vm.cancelar(a, motivo, onDismiss) }, enabled = !state.op.guardando) {
                    Text(if (state.op.guardando) "Cancelando…" else "Liberar la hora", color = MaterialTheme.colorScheme.error)
                }
            }
        },
        dismissButton = { TextButton(onClick = onDismiss, enabled = !state.op.guardando) { Text("Cerrar") } },
    )
}

@Composable
private fun ConfigPadelDialog(c: ConfigPadel, state: PadelUiState, vm: PadelViewModel, onDismiss: () -> Unit) {
    var precio by rememberSaveable { mutableStateOf(textoMonto(c.precioHoraCent)) }
    val horario = remember { mutableStateMapOf<DiaPadel, HorarioDiaPadel>().apply { putAll(c.horario) } }
    // El error va junto al precio o bajo el horario (como en el panel)
    val err = rememberErrorCampo(state.op.error, "precio", "horario")
    AlertDialog(
        onDismissRequest = { if (!state.op.guardando) onDismiss() },
        title = { Text("Horario y precio") },
        text = {
            Column(Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("Rentas de 1 hora. La última empieza 1 hora antes de cerrar.", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                OutlinedTextField(
                    precio, { precio = it; err.alEscribir("precio") }, label = { Text("Precio por hora") }, prefix = { Text("$") }, singleLine = true,
                    isError = err.es("precio"), supportingText = err.texto("precio"),
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal), modifier = Modifier.fillMaxWidth(),
                )
                DiaPadel.entries.forEach { d ->
                    val h = horario[d] ?: HorarioDiaPadel()
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Checkbox(checked = h.abierto, onCheckedChange = { horario[d] = h.copy(abierto = it); err.alEscribir("horario") })
                        Text(d.nombre, Modifier.width(84.dp), style = MaterialTheme.typography.bodyMedium)
                        if (h.abierto) {
                            OutlinedTextField(
                                h.abre, { horario[d] = h.copy(abre = it.take(5)); err.alEscribir("horario") }, singleLine = true, placeholder = { Text("08:00") },
                                modifier = Modifier.weight(1f),
                            )
                            Text("a", Modifier.padding(horizontal = 6.dp))
                            OutlinedTextField(
                                h.cierra, { horario[d] = h.copy(cierra = it.take(5)); err.alEscribir("horario") }, singleLine = true, placeholder = { Text("22:00") },
                                modifier = Modifier.weight(1f),
                            )
                        } else {
                            Text("Cerrado", color = MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                    }
                }
                if (err.es("horario")) Text(err.mensaje.orEmpty(), color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall)
                err.pie?.let { Text(it, color = MaterialTheme.colorScheme.error) }
            }
        },
        confirmButton = {
            Button(
                onClick = {
                    err.alEnviar()
                    val p = if (precio.isBlank()) 0L else parseCentavos(precio)
                    vm.guardarConfig(p, DiaPadel.entries.associateWith { horario[it] ?: HorarioDiaPadel() }, onDismiss)
                },
                enabled = !state.op.guardando,
            ) { Text(if (state.op.guardando) "Guardando…" else "Guardar") }
        },
        dismissButton = { TextButton(onClick = onDismiss, enabled = !state.op.guardando) { Text("Cancelar") } },
    )
}
