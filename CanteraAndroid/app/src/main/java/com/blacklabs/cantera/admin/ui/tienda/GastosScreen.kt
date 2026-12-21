package com.blacklabs.cantera.admin.ui.tienda

import com.blacklabs.cantera.admin.ui.components.FormularioVista
import com.blacklabs.cantera.admin.ui.components.TarjetaPrevia
import com.blacklabs.cantera.admin.ui.components.ChipsPrevia
import com.blacklabs.cantera.admin.ui.components.rememberErrorCampo
import com.blacklabs.cantera.admin.domain.PasosFormulario
import com.blacklabs.cantera.admin.data.ComprasCalc
import androidx.compose.material.icons.automirrored.filled.ReceiptLong
import androidx.compose.material.icons.filled.Badge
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
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Block
import androidx.compose.material.icons.filled.Group
import androidx.compose.material.icons.filled.Payments
import androidx.compose.material3.AlertDialog
import com.blacklabs.cantera.admin.ui.components.Button
import androidx.compose.material3.Checkbox
import androidx.compose.material3.DatePicker
import androidx.compose.material3.DatePickerDialog
import androidx.compose.material3.ElevatedCard
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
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
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.blacklabs.cantera.admin.data.CategoriaGasto
import com.blacklabs.cantera.admin.data.Gasto
import com.blacklabs.cantera.admin.data.PagoGasto
import com.blacklabs.cantera.admin.data.Periodicidad
import com.blacklabs.cantera.admin.data.Personal
import com.blacklabs.cantera.admin.data.Turno
import com.blacklabs.cantera.admin.data.Usuario
import com.blacklabs.cantera.admin.data.dinero
import com.blacklabs.cantera.admin.data.parseCentavos
import com.blacklabs.cantera.admin.ui.components.EmptyState
import com.blacklabs.cantera.admin.ui.components.LoadingBox
import com.blacklabs.cantera.admin.ui.components.Pill
import com.blacklabs.cantera.admin.ui.components.SectionCard
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneOffset
import java.time.format.DateTimeFormatter
import java.util.Locale
import com.blacklabs.cantera.admin.ui.components.ChipFiltro
import com.blacklabs.cantera.admin.ui.components.BotonFlotante
import com.blacklabs.cantera.admin.ui.components.NavegadorPeriodo
import com.blacklabs.cantera.admin.ui.components.ControlSegmentado
import androidx.compose.runtime.getValue
import androidx.compose.runtime.setValue

private val ES = Locale.forLanguageTag("es-MX")

/** Gastos del negocio y sueldos, por mes. Las salidas de la caja también aparecen aquí. */
@Composable
fun GastosContenido(
    usuario: Usuario,
    snackbar: SnackbarHostState,
    modifier: Modifier = Modifier,
    vm: GastosViewModel = viewModel(key = "gastos-${usuario.uid}") { GastosViewModel(usuario) },
) {
    val state by vm.state.collectAsStateWithLifecycle()
    var nuevo by remember { mutableStateOf(false) }
    var verPersonal by remember { mutableStateOf(false) }
    var cancelar by remember { mutableStateOf<Gasto?>(null) }

    LaunchedEffect(Unit) { vm.mensajes.collect { snackbar.showSnackbar(it) } }

    Box(modifier.fillMaxSize()) {
        LazyColumn(
            contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 12.dp, bottom = 96.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            modifier = Modifier.fillMaxSize(),
        ) {
            item {
                Row(Modifier.widthIn(max = 720.dp).fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                    NavegadorPeriodo(
                        etiqueta = state.mes.format(DateTimeFormatter.ofPattern("MMMM yyyy", ES)).replaceFirstChar { it.uppercase() },
                        onAnterior = { vm.moverMes(-1) },
                        onSiguiente = { vm.moverMes(1) },
                        siguienteHabilitado = !state.esMesActual,
                        descripcionAnterior = "Mes anterior",
                        descripcionSiguiente = "Mes siguiente",
                        modifier = Modifier.weight(1f),
                    )
                    IconButton(onClick = { vm.limpiarError(); verPersonal = true }) { Icon(Icons.Default.Group, "Personal") }
                }
            }
            val lista = state.gastos
            when {
                lista == null -> item { LoadingBox(Modifier.padding(32.dp), "Cargando gastos…") }
                lista.isEmpty() -> item {
                    EmptyState(Icons.Default.Payments, "Sin gastos este mes", subtitle = "Registra renta, servicios, insumos o sueldos con «Nuevo gasto». La mercancía para vender va en Compras. Las salidas de la caja aparecen aquí solas.")
                }
                else -> {
                    item { ResumenMes(state) }
                    items(lista, key = { it.id }) { g -> Box(Modifier.animateItem()) { GastoCard(g, onCancelar = { vm.limpiarError(); cancelar = g }) } }
                }
            }
        }
        BotonFlotante(
            onClick = { vm.limpiarError(); nuevo = true },
            icon = { Icon(Icons.Default.Add, null) },
            text = { Text("Nuevo gasto") },
            modifier = Modifier.align(Alignment.BottomEnd).padding(16.dp),
        )
    }

    if (nuevo) GastoDialog(state, onRegistrar = { vm.registrar(it) { nuevo = false } }, onDismiss = { nuevo = false })
    if (verPersonal) PersonalDialog(state, onGuardar = vm::guardarPersonal, onDismiss = { verPersonal = false })
    cancelar?.let { g ->
        var motivo by rememberSaveable(g.id) { mutableStateOf("") }
        FormularioVista(
            titulo = "Cancelar gasto",
            onCerrar = { cancelar = null },
            onGuardar = { vm.cancelar(g, motivo) { cancelar = null } },
            error = state.op.error,
            enviando = state.op.guardando,
            textoGuardar = "Cancelar gasto",
            textoCancelar = "Volver",
            peligro = true,
            previa = {
                TarjetaPrevia(
                    icono = Icons.Default.Block, titulo = g.descripcion, vacio = false, peligro = true,
                    detalle = "${g.categoria.label} · deja de contar", dato = dinero(g.montoCent),
                )
            },
        ) {
            Text(
                "Deja de contar en los gastos y las estadísticas." + if (g.pago == PagoGasto.Caja) " Si el turno ya hizo su corte, ese corte no cambia." else "",
                style = MaterialTheme.typography.bodyMedium,
            )
            OutlinedTextField(motivo, { motivo = it }, label = { Text("Motivo (opcional)") }, singleLine = true, modifier = Modifier.fillMaxWidth())
        }
    }
}

@Composable
private fun ResumenMes(state: GastosUiState) {
    val r = state.resumen
    SectionCard("Total del mes", Modifier.widthIn(max = 720.dp)) {
        Text(dinero(r.totalCent), style = MaterialTheme.typography.headlineMedium)
        if (r.delCajonCent > 0) {
            Text("${dinero(r.delCajonCent)} salieron de la caja", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
        r.porCategoria.forEach { (c, cent) -> Renglon(c.label, dinero(cent)) }
        if (r.porPersona.isNotEmpty()) {
            HorizontalDivider()
            Text("SUELDOS POR PERSONA", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            r.porPersona.forEach { p -> Renglon("${p.nombre} · ${p.pagos} ${if (p.pagos == 1) "pago" else "pagos"}", dinero(p.cent)) }
        }
    }
}

@Composable
private fun Renglon(etiqueta: String, valor: String) {
    Row(Modifier.fillMaxWidth()) {
        Text(etiqueta, style = MaterialTheme.typography.bodyMedium, modifier = Modifier.weight(1f), maxLines = 1, overflow = TextOverflow.Ellipsis)
        Text(valor, style = MaterialTheme.typography.titleSmall)
    }
}

@Composable
private fun GastoCard(g: Gasto, onCancelar: () -> Unit) {
    val c = MaterialTheme.colorScheme
    val tenue = if (g.cancelado) c.onSurfaceVariant else c.onSurface
    ElevatedCard(Modifier.widthIn(max = 720.dp).fillMaxWidth()) {
        Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Text(g.descripcion.ifBlank { g.categoria.label }, style = MaterialTheme.typography.titleSmall, color = tenue, maxLines = 2, overflow = TextOverflow.Ellipsis)
                    Text(
                        listOfNotNull(
                            fechaCorta(g.dia), g.categoria.label, g.personalNombre?.takeIf { it.isNotBlank() },
                            g.periodo.takeIf { it.isNotBlank() }, g.pago.label,
                            g.rfc.takeIf { it.isNotBlank() }?.let { "RFC $it" }, "con factura".takeIf { g.folioFiscal.isNotBlank() },
                        ).joinToString(" · "),
                        style = MaterialTheme.typography.bodySmall, color = c.onSurfaceVariant,
                    )
                }
                Text(
                    dinero(g.montoCent), style = MaterialTheme.typography.titleMedium, color = tenue,
                    textDecoration = if (g.cancelado) TextDecoration.LineThrough else null,
                )
            }
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text("Registró ${g.registradoNombre}", style = MaterialTheme.typography.bodySmall, color = c.onSurfaceVariant, modifier = Modifier.weight(1f))
                if (g.cancelado) Pill("Cancelado", c.errorContainer, c.onErrorContainer)
                else TextButton(onClick = onCancelar) { Text("Cancelar", color = c.error) }
            }
            if (g.cancelado && g.motivoCancelacion.isNotBlank()) {
                Text("Motivo: ${g.motivoCancelacion}", style = MaterialTheme.typography.bodySmall, color = c.onSurfaceVariant)
            }
        }
    }
}

private fun fechaCorta(dia: String) = runCatching {
    LocalDate.parse(dia).format(DateTimeFormatter.ofPattern("EEE d MMM", ES)).replace(".", "")
}.getOrDefault(dia)

@OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)
@Composable
private fun GastoDialog(state: GastosUiState, onRegistrar: (FormGasto) -> Unit, onDismiss: () -> Unit) {
    val hoy = LocalDate.now()
    var paso by rememberSaveable { mutableStateOf(1) }
    var dia by remember { mutableStateOf(hoy) }
    var calendario by remember { mutableStateOf(false) }
    var categoria by remember { mutableStateOf(CategoriaGasto.Insumos) }
    var monto by rememberSaveable { mutableStateOf("") }
    var descripcion by rememberSaveable { mutableStateOf("") }
    var pago by remember { mutableStateOf(PagoGasto.Transferencia) }
    var turno by remember { mutableStateOf<Turno?>(null) }
    var persona by remember { mutableStateOf<Personal?>(null) }
    var periodo by rememberSaveable { mutableStateOf("") }
    var rfc by rememberSaveable { mutableStateOf("") }
    var folioFiscal by rememberSaveable { mutableStateOf("") }
    val sueldo = categoria == CategoriaGasto.Sueldos
    val activos = state.personal.filter { it.activo }
    // Error local de «Siguiente» (con su campo) o el del ViewModel al registrar
    var local by remember { mutableStateOf<Pair<String, String>?>(null) }
    var limpio by remember { mutableStateOf<String?>(null) }
    val error = local?.first ?: state.op.error
    val campo = (local?.second ?: state.op.campo)?.takeIf { it != limpio }
    fun en(c: String) = campo == c && error != null
    fun escribir(c: String) { if (campo == c) limpio = c }
    LaunchedEffect(state.op.campo) { state.op.campo?.let { paso = ComprasCalc.pasoDeCampoGasto(it); limpio = null } }
    fun revisar() = ComprasCalc.errorGasto(
        parseCentavos(monto), dia.isAfter(hoy), sueldo, persona != null, descripcion,
        pago == PagoGasto.Caja, turno != null, rfc, folioFiscal,
    )
    val pasos = ComprasCalc.PASOS_GASTO
    val montoCent = parseCentavos(monto)?.takeIf { it > 0 }
    FormularioVista(
        titulo = "Nuevo gasto",
        onCerrar = onDismiss,
        onGuardar = {
            limpio = null; local = null
            onRegistrar(FormGasto(dia, parseCentavos(monto), categoria, descripcion, pago, turno.takeIf { pago == PagoGasto.Caja }, persona.takeIf { sueldo }, periodo, rfc, folioFiscal))
        },
        pasos = pasos,
        paso = paso,
        onPaso = { paso = it },
        onSiguiente = {
            limpio = null
            val e = revisar()
            val ir = PasosFormulario.siguiente(paso, pasos.size, e?.first, e?.let { ComprasCalc.pasoDeCampoGasto(it.second) } ?: 0)
            local = if (ir > paso) null else e
            paso = ir
        },
        error = if (campo == null) error else null,
        enviando = state.op.guardando,
        textoGuardar = "Registrar",
        previa = {
            val titulo = if (sueldo) persona?.let { "Sueldo de ${it.nombre}" }.orEmpty() else descripcion.trim()
            TarjetaPrevia(
                icono = Icons.AutoMirrored.Filled.ReceiptLong,
                titulo = titulo.ifEmpty { if (sueldo) "¿A quién se le paga?" else "Descripción del gasto" },
                vacio = titulo.isEmpty(),
                detalle = listOf(categoria.label, pago.label, if (dia == hoy) "hoy" else fechaCorta(dia.toString())).joinToString(" · "),
                dato = montoCent?.let { dinero(it) } ?: "$—",
                abajo = listOfNotNull(
                    turno?.takeIf { pago == PagoGasto.Caja }?.let { etiquetaTurno(it) },
                    periodo.trim().takeIf { sueldo && it.isNotEmpty() },
                    "Con factura".takeIf { rfc.isNotBlank() || folioFiscal.isNotBlank() },
                ).takeIf { it.isNotEmpty() }?.let { chips -> { ChipsPrevia(chips) } },
            )
        },
    ) {
        when (paso) {
            1 -> {
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    CategoriaGasto.entries.forEach { c -> ChipFiltro(selected = categoria == c, onClick = { categoria = c; escribir("descripcion"); escribir("persona") }, label = { Text(c.label) }) }
                }
                if (categoria == CategoriaGasto.Insumos) {
                    Text(
                        "Insumos son cosas que se usan (hielo, vasos, servilletas, balones). La mercancía para vender (refrescos, botanas, dulces) va en la pestaña Compras: si se pone aquí, la ganancia la resta dos veces.",
                        style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
                if (sueldo) {
                    Text("¿A quién?", style = MaterialTheme.typography.labelMedium)
                    if (activos.isEmpty()) {
                        Text("Primero da de alta al personal con el botón «Personal».", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.error)
                    }
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        activos.forEach { p ->
                            ChipFiltro(
                                selected = persona?.id == p.id,
                                onClick = {
                                    persona = p; escribir("persona")
                                    if (p.sueldoCent > 0) monto = (p.sueldoCent / 100.0).let { if (it % 1.0 == 0.0) it.toLong().toString() else "%.2f".format(Locale.US, it) }
                                },
                                label = { Text(if (p.puesto.isBlank()) p.nombre else "${p.nombre} · ${p.puesto}") },
                            )
                        }
                    }
                    if (en("persona")) Text(error.orEmpty(), color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall)
                    OutlinedTextField(
                        value = periodo, onValueChange = { periodo = it.take(60) },
                        label = { Text("Periodo que cubre") }, placeholder = { Text("Ej. Semana 2–7 nov") },
                        singleLine = true, modifier = Modifier.fillMaxWidth(),
                    )
                }
                OutlinedTextField(
                    value = monto, onValueChange = { monto = it; escribir("monto") },
                    label = { Text("Monto") }, singleLine = true,
                    isError = en("monto"),
                    supportingText = if (en("monto")) { { Text(error.orEmpty()) } }
                        else persona?.takeIf { sueldo && it.sueldoCent > 0 }?.let { p -> { Text("Sueldo ${p.periodicidad.label.lowercase()} de referencia: ${dinero(p.sueldoCent)}") } },
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                    modifier = Modifier.fillMaxWidth(),
                )
                OutlinedTextField(
                    value = descripcion, onValueChange = { descripcion = it.take(200); escribir("descripcion") },
                    label = { Text(if (sueldo) "Nota (opcional)" else "Descripción") },
                    placeholder = { Text(if (sueldo) "" else "Ej. Recibo de luz de octubre") },
                    isError = en("descripcion"), supportingText = if (en("descripcion")) { { Text(error.orEmpty()) } } else null,
                    singleLine = true, modifier = Modifier.fillMaxWidth(),
                )
                Text("Fecha", style = MaterialTheme.typography.labelMedium)
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    ChipFiltro(selected = dia == hoy, onClick = { dia = hoy; escribir("dia") }, label = { Text("Hoy") })
                    ChipFiltro(selected = dia == hoy.minusDays(1), onClick = { dia = hoy.minusDays(1); escribir("dia") }, label = { Text("Ayer") })
                    ChipFiltro(
                        selected = dia != hoy && dia != hoy.minusDays(1),
                        onClick = { calendario = true },
                        label = { Text(if (dia != hoy && dia != hoy.minusDays(1)) fechaCorta(dia.toString()) else "Otra fecha…") },
                    )
                }
                if (en("dia")) Text(error.orEmpty(), color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall)
            }
            2 -> {
                Text("¿Cómo se pagó?", style = MaterialTheme.typography.labelMedium)
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    PagoGasto.entries.forEach { p ->
                        ChipFiltro(
                            selected = pago == p,
                            onClick = { pago = p; escribir("turno"); if (p == PagoGasto.Caja && turno == null) turno = state.turnosAbiertos.singleOrNull() },
                            label = { Text(p.label) },
                        )
                    }
                }
                if (pago == PagoGasto.Caja) {
                    if (state.turnosAbiertos.isEmpty()) {
                        Text("No hay ningún turno de caja abierto. Si el dinero salió de la caja, primero hay que abrir el turno.", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.error)
                    } else {
                        Text("¿De qué caja? Se restará en el corte de ese turno.", style = MaterialTheme.typography.bodySmall)
                        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            state.turnosAbiertos.forEach { t ->
                                ChipFiltro(selected = turno?.id == t.id, onClick = { turno = t; escribir("turno") }, label = { Text(etiquetaTurno(t)) })
                            }
                        }
                    }
                    if (en("turno")) Text(error.orEmpty(), color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall)
                }
            }
            else -> {
                Text("Si hay factura, anota sus datos para el contador (opcional):", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                OutlinedTextField(
                    value = rfc, onValueChange = { rfc = it.uppercase().take(13); escribir("rfc") },
                    label = { Text("RFC de quien factura") }, placeholder = { Text("Ej. CFE370814QI0") },
                    isError = en("rfc"), supportingText = if (en("rfc")) { { Text(error.orEmpty()) } } else null,
                    keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Characters),
                    singleLine = true, modifier = Modifier.fillMaxWidth(),
                )
                OutlinedTextField(
                    value = folioFiscal, onValueChange = { folioFiscal = it.uppercase().take(36); escribir("folioFiscal") },
                    label = { Text("Folio fiscal (UUID)") }, placeholder = { Text("36 caracteres con guiones") },
                    isError = en("folioFiscal"), supportingText = if (en("folioFiscal")) { { Text(error.orEmpty()) } } else null,
                    keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Characters),
                    singleLine = true, modifier = Modifier.fillMaxWidth(),
                )
            }
        }
    }

    if (calendario) {
        val dp = rememberDatePickerState(
            initialSelectedDateMillis = dia.atStartOfDay().toInstant(ZoneOffset.UTC).toEpochMilli(),
            selectableDates = object : SelectableDates {
                override fun isSelectableDate(utcTimeMillis: Long) =
                    Instant.ofEpochMilli(utcTimeMillis).atZone(ZoneOffset.UTC).toLocalDate() <= hoy
            },
        )
        DatePickerDialog(
            onDismissRequest = { calendario = false },
            confirmButton = {
                TextButton(onClick = {
                    dp.selectedDateMillis?.let { dia = Instant.ofEpochMilli(it).atZone(ZoneOffset.UTC).toLocalDate(); escribir("dia") }
                    calendario = false
                }) { Text("Elegir") }
            },
            dismissButton = { TextButton(onClick = { calendario = false }) { Text("Cancelar") } },
        ) { DatePicker(dp) }
    }
}

/** Lista del personal y alta o edición de cada persona. */
@Composable
private fun PersonalDialog(state: GastosUiState, onGuardar: (Personal, () -> Unit) -> Unit, onDismiss: () -> Unit) {
    var editar by remember { mutableStateOf<Personal?>(null) }
    val e = editar
    if (e != null) {
        PersonaDialog(e, state, onGuardar = { onGuardar(it) { editar = null } }, onDismiss = { editar = null })
        return
    }
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Personal") },
        text = {
            Column(Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(
                    "Personas a las que se les paga sueldo. El sueldo de referencia se sugiere al registrar el pago.",
                    style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                if (state.personal.isEmpty()) Text("Aún no hay nadie dado de alta.", style = MaterialTheme.typography.bodyMedium)
                state.personal.forEach { p ->
                    ElevatedCard(onClick = { editar = p }, modifier = Modifier.fillMaxWidth()) {
                        Row(Modifier.padding(12.dp), verticalAlignment = Alignment.CenterVertically) {
                            Column(Modifier.weight(1f)) {
                                Text(p.nombre, style = MaterialTheme.typography.titleSmall, color = if (p.activo) MaterialTheme.colorScheme.onSurface else MaterialTheme.colorScheme.onSurfaceVariant)
                                Text(
                                    listOf(p.puesto, if (p.activo) "" else "inactivo").filter { it.isNotBlank() }.joinToString(" · "),
                                    style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant,
                                )
                            }
                            if (p.sueldoCent > 0) Text("${dinero(p.sueldoCent)} ${p.periodicidad.label.lowercase()}", style = MaterialTheme.typography.bodySmall)
                        }
                    }
                }
            }
        },
        confirmButton = { OutlinedButton(onClick = { editar = Personal(id = "", nombre = "") }) { Text("Agregar persona") } },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Cerrar") } },
    )
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun PersonaDialog(p: Personal, state: GastosUiState, onGuardar: (Personal) -> Unit, onDismiss: () -> Unit) {
    var nombre by rememberSaveable { mutableStateOf(p.nombre) }
    var puesto by rememberSaveable { mutableStateOf(p.puesto) }
    var sueldo by rememberSaveable { mutableStateOf(if (p.sueldoCent > 0) (p.sueldoCent / 100).toString() else "") }
    var periodicidad by remember { mutableStateOf(p.periodicidad) }
    var activo by rememberSaveable { mutableStateOf(p.activo) }
    val sueldoCent = if (sueldo.isBlank()) 0L else parseCentavos(sueldo)
    var errorLocal by remember { mutableStateOf<String?>(null) }
    val err = rememberErrorCampo(errorLocal ?: state.op.error, "nombre", "sueldo")
    FormularioVista(
        titulo = if (p.id.isEmpty()) "Agregar persona" else "Editar persona",
        onCerrar = onDismiss,
        onGuardar = {
            err.alEnviar()
            // Mismo orden que el panel (guardarPersona)
            errorLocal = when {
                nombre.isBlank() -> "Escribe el nombre."
                sueldoCent == null -> "El sueldo no es válido."
                else -> null
            }
            if (errorLocal == null) onGuardar(p.copy(nombre = nombre, puesto = puesto, sueldoCent = sueldoCent!!, periodicidad = periodicidad, activo = activo))
        },
        error = err.pie,
        enviando = state.op.guardando,
        textoCancelar = "Volver",
        previa = {
            TarjetaPrevia(
                icono = Icons.Default.Badge,
                titulo = nombre.trim().ifEmpty { "Nombre" },
                vacio = nombre.isBlank(),
                detalle = listOf(puesto.trim().ifEmpty { "Sin puesto" }, if (activo) "" else "inactivo").filter { it.isNotEmpty() }.joinToString(" · "),
                dato = sueldoCent?.takeIf { it > 0 }?.let { dinero(it) },
                abajo = sueldoCent?.takeIf { it > 0 }?.let { { ChipsPrevia(listOf(periodicidad.label)) } },
            )
        },
    ) {
        OutlinedTextField(
            nombre, { nombre = it.take(60); err.alEscribir("nombre") }, label = { Text("Nombre") }, singleLine = true,
            isError = err.es("nombre"), supportingText = err.texto("nombre"), modifier = Modifier.fillMaxWidth(),
        )
        OutlinedTextField(puesto, { puesto = it.take(40) }, label = { Text("Puesto") }, placeholder = { Text("Ej. Cajero, Árbitro, Mantenimiento") }, singleLine = true, modifier = Modifier.fillMaxWidth())
        OutlinedTextField(
            sueldo, { sueldo = it; err.alEscribir("sueldo") }, label = { Text("Sueldo de referencia (opcional)") }, singleLine = true,
            isError = err.es("sueldo"), supportingText = err.texto("sueldo"),
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal), modifier = Modifier.fillMaxWidth(),
        )
        ControlSegmentado(Periodicidad.entries, periodicidad, { periodicidad = it }, { it.label })
        Row(verticalAlignment = Alignment.CenterVertically) {
            Checkbox(checked = activo, onCheckedChange = { activo = it })
            Text("Activo (aparece al pagar sueldos)")
        }
    }
}
