package com.blacklabs.cantera.admin.ui.cobros

import android.content.Intent
import android.net.Uri
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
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
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Block
import androidx.compose.material.icons.filled.EventAvailable
import androidx.compose.material.icons.filled.Phone
import androidx.compose.material.icons.filled.Sell
import androidx.compose.material3.AlertDialog
import com.blacklabs.cantera.admin.ui.components.Button
import androidx.compose.material3.DatePicker
import androidx.compose.material3.DatePickerDialog
import androidx.compose.material3.ElevatedCard
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberDatePickerState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.unit.dp
import com.blacklabs.cantera.admin.data.Canchas
import com.blacklabs.cantera.admin.data.ConceptoCobro
import com.blacklabs.cantera.admin.data.ConfigRentas
import com.blacklabs.cantera.admin.data.Pagador
import com.blacklabs.cantera.admin.data.Renta
import com.blacklabs.cantera.admin.data.Usuario
import com.blacklabs.cantera.admin.data.dinero
import com.blacklabs.cantera.admin.data.parseCentavos
import com.blacklabs.cantera.admin.domain.AgendaRentas
import com.blacklabs.cantera.admin.ui.components.EmptyState
import com.blacklabs.cantera.admin.ui.components.LoadingBox
import com.blacklabs.cantera.admin.ui.components.Pill
import com.blacklabs.cantera.admin.ui.torneos.textoMonto
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneOffset
import java.time.format.DateTimeFormatter
import com.blacklabs.cantera.admin.ui.components.BotonFlotante
import com.blacklabs.cantera.admin.ui.components.NavegadorPeriodo
import com.blacklabs.cantera.admin.ui.components.ControlSegmentado
import com.blacklabs.cantera.admin.ui.components.rememberErrorCampo
import androidx.compose.runtime.setValue

/** Rentas de la semana (todas las canchas), con lo pagado y lo que falta. */
@Composable
internal fun RentasContenido(state: CobrosUiState, vm: CobrosViewModel, usuario: Usuario, modifier: Modifier) {
    val context = LocalContext.current
    var editar by remember { mutableStateOf<Renta?>(null) }
    var cobrarRenta by remember { mutableStateOf<Renta?>(null) }
    var cancelarRenta by remember { mutableStateOf<Renta?>(null) }
    var precios by remember { mutableStateOf(false) }
    val pagado = state.pagadoPorRenta

    Box(modifier) {
        LazyColumn(
            contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 12.dp, bottom = 96.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            modifier = Modifier.fillMaxSize(),
        ) {
            item {
                Row(Modifier.widthIn(max = 720.dp).fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                    NavegadorPeriodo(
                        etiqueta = "${state.lunes.format(DateTimeFormatter.ofPattern("d MMM", ES))} – ${state.domingo.format(DateTimeFormatter.ofPattern("d MMM", ES))}",
                        onAnterior = { vm.moverSemana(-1) },
                        onSiguiente = { vm.moverSemana(1) },
                        descripcionAnterior = "Semana anterior",
                        descripcionSiguiente = "Semana siguiente",
                        modifier = Modifier.weight(1f),
                    )
                    if (usuario.esAdmin) IconButton(onClick = { vm.limpiarError(); precios = true }) { Icon(Icons.Default.Sell, "Precio por hora") }
                }
            }
            val lista = state.rentas
            when {
                lista == null -> item { LoadingBox(Modifier.padding(32.dp), "Cargando rentas…") }
                lista.isEmpty() -> item { EmptyState(Icons.Default.EventAvailable, "Sin rentas esta semana", subtitle = "Aparta una con «Apartar renta». La app avisa si choca con un partido de liga o con otra renta.") }
                else -> lista.groupBy { it.fecha }.forEach { (dia, rentas) ->
                    item(key = "d-$dia") {
                        Text(
                            fechaLarga(dia).uppercase(), style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant,
                            modifier = Modifier.widthIn(max = 720.dp).fillMaxWidth().padding(top = 6.dp),
                        )
                    }
                    items(rentas, key = { it.id }) { r -> Box(Modifier.animateItem()) {
                        RentaCard(
                            r, pagado[r.id] ?: 0, puedeCobrar = vm.puedeCobrar,
                            onCobrar = { vm.limpiarError(); cobrarRenta = r },
                            onEditar = { vm.limpiarError(); editar = r },
                            onCancelar = { vm.limpiarError(); cancelarRenta = r },
                            onLlamar = { context.startActivity(Intent(Intent.ACTION_DIAL, Uri.parse("tel:${r.telefono}"))) },
                            // Recordatorio con cancha, horario y saldo (igual que whatsRenta en el panel)
                            enlaceRecordar = com.blacklabs.cantera.admin.domain.Recordatorios.enlaceWhatsApp(
                                r.telefono,
                                com.blacklabs.cantera.admin.domain.Recordatorios.mensajeRenta(r.cliente, r.cancha.nombre, r.fecha, r.inicio, r.fin, r.precioCent, pagado[r.id] ?: 0),
                            ),
                            onRecordar = { url -> context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url))) },
                        )
                    } }
                }
            }
        }
        BotonFlotante(
            onClick = {
                vm.limpiarError()
                val hoy = LocalDate.now()
                val dia = if (hoy in state.lunes..state.domingo) hoy else state.lunes.coerceAtLeast(hoy)
                editar = Renta(id = "", canchaId = Canchas.rapido.id, fecha = dia.toString(), inicio = "18:00", minutos = 60, cliente = "")
            },
            icon = { Icon(Icons.Default.Add, null) },
            text = { Text("Apartar renta") },
            modifier = Modifier.align(Alignment.BottomEnd).padding(16.dp),
        )
    }

    editar?.let { r -> RentaDialog(r, state, vm, onDismiss = { editar = null }) }
    cobrarRenta?.let { r ->
        val falta = (r.precioCent - (pagado[r.id] ?: 0)).coerceAtLeast(0)
        CobroDialog(
            titulo = "Cobrar renta de ${r.cliente}",
            pagador = Pagador.DeRenta(r.id, r.fecha, r.cliente),
            conceptos = listOf(ConceptoCobro.Renta),
            sugeridoCent = falta,
            saldoDespues = { p -> if (r.precioCent > 0) r.precioCent - (pagado[r.id] ?: 0) - p else null },
            state = state, vm = vm,
            onDismiss = { cobrarRenta = null },
        )
    }
    cancelarRenta?.let { r -> CancelarRentaDialog(r, pagado[r.id] ?: 0, state, vm) { cancelarRenta = null } }
    if (precios) PreciosDialog(state, vm) { precios = false }
}

@Composable
private fun RentaCard(
    r: Renta, pagadoCent: Long, puedeCobrar: Boolean, onCobrar: () -> Unit, onEditar: () -> Unit, onCancelar: () -> Unit, onLlamar: () -> Unit,
    enlaceRecordar: String? = null, onRecordar: (String) -> Unit = {},
) {
    val c = MaterialTheme.colorScheme
    val falta = r.precioCent - pagadoCent
    ElevatedCard(Modifier.widthIn(max = 720.dp).fillMaxWidth()) {
        Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Text(
                        "${r.inicio}–${r.fin} · ${r.cancha.corto}", style = MaterialTheme.typography.titleMedium,
                        textDecoration = if (r.cancelada) TextDecoration.LineThrough else null,
                        color = if (r.cancelada) c.onSurfaceVariant else c.onSurface,
                    )
                    Text(r.cliente, style = MaterialTheme.typography.bodyMedium)
                    Text(
                        listOf("Precio ${dinero(r.precioCent)}", "pagado ${dinero(pagadoCent)}", r.nota, "apartó ${r.creadoNombre}").filter { it.isNotBlank() }.joinToString(" · "),
                        style = MaterialTheme.typography.bodySmall, color = c.onSurfaceVariant,
                    )
                }
                when {
                    r.cancelada -> Pill("Cancelada", c.errorContainer, c.onErrorContainer)
                    falta <= 0 && r.precioCent > 0 -> Pill("Pagada", c.secondaryContainer, c.onSecondaryContainer)
                    else -> Text("Falta ${dinero(falta.coerceAtLeast(0))}", style = MaterialTheme.typography.titleSmall, color = c.error)
                }
            }
            if (r.cancelada && r.motivoCancelacion.isNotBlank()) Text("Motivo: ${r.motivoCancelacion}", style = MaterialTheme.typography.bodySmall, color = c.onSurfaceVariant)
            if (!r.cancelada) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    if (r.telefono.isNotBlank()) IconButton(onClick = onLlamar) { Icon(Icons.Default.Phone, "Llamar") }
                    if (enlaceRecordar != null) TextButton(onClick = { onRecordar(enlaceRecordar) }) { Text("Recordar") }
                    TextButton(onClick = onEditar) { Text("Cambiar") }
                    TextButton(onClick = onCancelar) { Text("Cancelar", color = c.error) }
                    androidx.compose.foundation.layout.Spacer(Modifier.weight(1f))
                    FilledTonalButton(onClick = onCobrar, enabled = puedeCobrar) { Text("Cobrar") }
                }
            }
        }
    }
}

/** Apartar o cambiar una renta. Muestra lo ocupado ese día en esa cancha y no deja guardar si choca. */
@OptIn(ExperimentalLayoutApi::class, ExperimentalMaterial3Api::class)
@Composable
private fun RentaDialog(original: Renta, state: CobrosUiState, vm: CobrosViewModel, onDismiss: () -> Unit) {
    val nueva = original.id.isEmpty()
    var canchaId by remember { mutableStateOf(original.canchaId) }
    var fecha by remember { mutableStateOf(LocalDate.parse(original.fecha)) }
    var inicio by rememberSaveable { mutableStateOf(original.inicio) }
    var minutos by remember { mutableStateOf(original.minutos) }
    var cliente by rememberSaveable { mutableStateOf(original.cliente) }
    var telefono by rememberSaveable { mutableStateOf(original.telefono) }
    var nota by rememberSaveable { mutableStateOf(original.nota) }
    var precio by rememberSaveable { mutableStateOf(textoMonto(original.precioCent)) }
    var precioTocado by remember { mutableStateOf(!nueva) }
    var calendario by remember { mutableStateOf(false) }
    var ocupado by remember { mutableStateOf<List<AgendaRentas.Ocupado>?>(null) }

    LaunchedEffect(canchaId, fecha) {
        ocupado = null
        ocupado = vm.ocupado(canchaId, fecha, original.id.takeIf { it.isNotEmpty() })
    }
    // Precio sugerido por la duración, mientras no lo escriban a mano
    LaunchedEffect(canchaId, minutos, state.configRentas) {
        if (!precioTocado) precio = textoMonto(state.configRentas.precio(canchaId, minutos))
    }
    val choques = ocupado?.let { AgendaRentas.choques(inicio, minutos, it) }.orEmpty()
    // El error va junto a su campo, como en el panel (CamposError)
    val err = rememberErrorCampo(state.op.error, "cliente", "inicio", "minutos", "precio", "fecha")

    AlertDialog(
        onDismissRequest = { if (!state.op.guardando) onDismiss() },
        title = { Text(if (nueva) "Apartar renta" else "Cambiar renta") },
        text = {
            Column(Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                ControlSegmentado(Canchas.todas, Canchas.todas.firstOrNull { it.id == canchaId }, { canchaId = it.id }, { it.corto }, estiloEquipo = true)
                OutlinedTextField(
                    value = fechaLarga(fecha.toString()), onValueChange = {}, readOnly = true, label = { Text("Fecha") },
                    isError = err.es("fecha"), supportingText = err.texto("fecha"),
                    trailingIcon = { TextButton(onClick = { calendario = true }) { Text("Cambiar") } },
                    modifier = Modifier.fillMaxWidth(),
                )
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(
                        inicio, { inicio = it.take(5); err.alEscribir("inicio") }, label = { Text("Hora") }, placeholder = { Text("18:00") }, singleLine = true,
                        isError = !Regex("^([01][0-9]|2[0-3]):[0-5][0-9]$").matches(inicio) || err.es("inicio"), supportingText = err.texto("inicio"),
                        modifier = Modifier.weight(1f),
                    )
                    OutlinedTextField(
                        precio, { precio = it; precioTocado = true; err.alEscribir("precio") }, label = { Text("Precio") }, prefix = { Text("$") }, singleLine = true,
                        isError = precio.isNotBlank() && parseCentavos(precio) == null || err.es("precio"), supportingText = err.texto("precio"),
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                        modifier = Modifier.weight(1f),
                    )
                }
                ControlSegmentado(listOf(60, 90, 120, 180), minutos, { minutos = it; err.alEscribir("minutos") }, { duracion(it) })
                if (err.es("minutos")) Text(err.mensaje.orEmpty(), color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall)
                OutlinedTextField(
                    cliente, { cliente = it.take(60); err.alEscribir("cliente") }, label = { Text("A nombre de") }, singleLine = true,
                    isError = err.es("cliente"), supportingText = err.texto("cliente"), modifier = Modifier.fillMaxWidth(),
                )
                OutlinedTextField(
                    telefono, { telefono = it.filter { ch -> ch.isDigit() || ch == ' ' || ch == '+' }.take(20) }, label = { Text("Teléfono (opcional)") },
                    singleLine = true, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Phone), modifier = Modifier.fillMaxWidth(),
                )
                OutlinedTextField(nota, { nota = it.take(200) }, label = { Text("Nota (opcional)") }, singleLine = true, modifier = Modifier.fillMaxWidth())

                Text("OCUPADO ESE DÍA EN ${Canchas.de(canchaId).corto.uppercase()}", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                val o = ocupado
                when {
                    o == null -> Text("Revisando…", style = MaterialTheme.typography.bodySmall)
                    o.isEmpty() -> Text("Libre todo el día.", style = MaterialTheme.typography.bodySmall)
                    else -> o.forEach { x ->
                        Text(
                            x.texto, style = MaterialTheme.typography.bodySmall,
                            color = if (x in choques) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.onSurface,
                        )
                    }
                }
                if (choques.isNotEmpty()) Text("Ese horario choca. Elige otra hora o duración.", color = MaterialTheme.colorScheme.error)
                err.pie?.let { Text(it, color = MaterialTheme.colorScheme.error) }
            }
        },
        confirmButton = {
            Button(
                onClick = {
                    err.alEnviar()
                    val p = if (precio.isBlank()) 0L else parseCentavos(precio) ?: return@Button vm.errorFormulario("El precio no es válido.")
                    vm.guardarRenta(
                        original.copy(canchaId = canchaId, fecha = fecha.toString(), inicio = inicio, minutos = minutos, cliente = cliente, telefono = telefono, nota = nota, precioCent = p),
                        choques, original.takeIf { !nueva }, onDismiss,
                    )
                },
                enabled = !state.op.guardando && ocupado != null && choques.isEmpty(),
            ) { Text(if (state.op.guardando) "Guardando…" else if (nueva) "Apartar" else "Guardar") }
        },
        dismissButton = { TextButton(onClick = onDismiss, enabled = !state.op.guardando) { Text("Cancelar") } },
    )

    if (calendario) {
        val dp = rememberDatePickerState(initialSelectedDateMillis = fecha.atStartOfDay().toInstant(ZoneOffset.UTC).toEpochMilli())
        DatePickerDialog(
            onDismissRequest = { calendario = false },
            confirmButton = {
                TextButton(onClick = {
                    dp.selectedDateMillis?.let { fecha = Instant.ofEpochMilli(it).atZone(ZoneOffset.UTC).toLocalDate(); err.alEscribir("fecha") }
                    calendario = false
                }) { Text("Elegir") }
            },
            dismissButton = { TextButton(onClick = { calendario = false }) { Text("Cancelar") } },
        ) { DatePicker(dp) }
    }
}

@Composable
private fun CancelarRentaDialog(r: Renta, pagadoCent: Long, state: CobrosUiState, vm: CobrosViewModel, onDismiss: () -> Unit) {
    var motivo by rememberSaveable(r.id) { mutableStateOf("") }
    AlertDialog(
        onDismissRequest = { if (!state.op.guardando) onDismiss() },
        icon = { Icon(Icons.Default.Block, null) },
        title = { Text("Cancelar renta") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Text(
                    "${r.cliente} · ${r.cancha.corto} ${fechaCorta(r.fecha)} ${r.inicio}–${r.fin}. Queda en la bitácora." +
                        if (pagadoCent > 0) " Ya pagó ${dinero(pagadoCent)}: si se le regresa, el admin debe cancelar ese cobro en Historial." else "",
                )
                OutlinedTextField(motivo, { motivo = it }, label = { Text("Motivo (opcional)") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                state.op.error?.let { Text(it, color = MaterialTheme.colorScheme.error) }
            }
        },
        confirmButton = {
            TextButton(onClick = { vm.cancelarRenta(r, motivo, onDismiss) }, enabled = !state.op.guardando) {
                Text(if (state.op.guardando) "Cancelando…" else "Cancelar renta", color = MaterialTheme.colorScheme.error)
            }
        },
        dismissButton = { TextButton(onClick = onDismiss, enabled = !state.op.guardando) { Text("Volver") } },
    )
}

/** Precio por hora de cada cancha (admin): se sugiere al apartar. */
@Composable
private fun PreciosDialog(state: CobrosUiState, vm: CobrosViewModel, onDismiss: () -> Unit) {
    val textos = remember { Canchas.todas.associate { it.id to mutableStateOf(textoMonto(state.configRentas.precioHora(it.id))) } }
    // «El precio de X no es válido.» va bajo el precio de esa cancha (como en el panel)
    var canchaMala by remember { mutableStateOf<String?>(null) }
    val err = rememberErrorCampo(state.op.error, "precios")
    AlertDialog(
        onDismissRequest = { if (!state.op.guardando) onDismiss() },
        title = { Text("Precio por hora") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Canchas.todas.forEach { ch ->
                    val t = textos.getValue(ch.id)
                    OutlinedTextField(
                        t.value, { t.value = it; err.alEscribir("precios") }, label = { Text(ch.nombre) }, prefix = { Text("$") }, singleLine = true,
                        isError = t.value.isNotBlank() && parseCentavos(t.value) == null,
                        supportingText = if (canchaMala == ch.id) err.texto("precios") else null,
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal), modifier = Modifier.fillMaxWidth(),
                    )
                }
                err.pie?.let { Text(it, color = MaterialTheme.colorScheme.error) }
            }
        },
        confirmButton = {
            Button(onClick = {
                err.alEnviar()
                val mapa = textos.mapValues { (_, t) -> if (t.value.isBlank()) 0L else parseCentavos(t.value) ?: -1L }
                Canchas.todas.firstOrNull { (mapa[it.id] ?: 0L) < 0 }?.let { mala ->
                    canchaMala = mala.id
                    return@Button vm.errorFormulario("El precio de ${mala.nombre} no es válido.")
                }
                vm.guardarPrecios(ConfigRentas(mapa.filterValues { it > 0 }), onDismiss)
            }, enabled = !state.op.guardando) { Text("Guardar") }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Cancelar") } },
    )
}

private fun duracion(m: Int) = if (m % 60 == 0) "${m / 60} h" else "${m / 60} h ${m % 60}"

internal fun fechaLarga(dia: String) = runCatching {
    LocalDate.parse(dia).format(DateTimeFormatter.ofPattern("EEEE d 'de' MMMM", ES)).replaceFirstChar { it.uppercase() }
}.getOrDefault(dia)
