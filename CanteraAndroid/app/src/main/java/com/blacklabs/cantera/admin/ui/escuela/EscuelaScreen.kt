package com.blacklabs.cantera.admin.ui.escuela

import android.content.Intent
import android.net.Uri
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Call
import androidx.compose.material.icons.filled.ChevronLeft
import androidx.compose.material.icons.filled.ChevronRight
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Edit
import androidx.compose.material.icons.filled.PersonAdd
import androidx.compose.material.icons.filled.School
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material.icons.filled.Share
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.Checkbox
import androidx.compose.material3.ElevatedCard
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ExtendedFloatingActionButton
import androidx.compose.material3.FilledTonalIconButton
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SegmentedButton
import androidx.compose.material3.SegmentedButtonDefaults
import androidx.compose.material3.SingleChoiceSegmentedButtonRow
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.blacklabs.cantera.admin.data.Alumno
import com.blacklabs.cantera.admin.data.EstadoPago
import com.blacklabs.cantera.admin.data.MetodoPago
import com.blacklabs.cantera.admin.data.SituacionAlumno
import com.blacklabs.cantera.admin.data.Usuario
import com.blacklabs.cantera.admin.data.dinero
import com.blacklabs.cantera.admin.data.parseCentavos
import com.blacklabs.cantera.admin.ui.components.AccountMenu
import com.blacklabs.cantera.admin.ui.components.EmptyState
import com.blacklabs.cantera.admin.ui.components.LoadingBox
import com.blacklabs.cantera.admin.ui.components.MaxWidth
import com.blacklabs.cantera.admin.ui.components.Pill
import com.blacklabs.cantera.admin.ui.theme.Amber100
import com.blacklabs.cantera.admin.ui.theme.Amber900
import com.blacklabs.cantera.admin.ui.theme.Emerald100
import com.blacklabs.cantera.admin.ui.theme.TeamNameStyle
import java.time.LocalDate
import java.time.YearMonth
import java.time.format.DateTimeFormatter
import java.util.Locale

private val ES = Locale.forLanguageTag("es-MX")

/** "noviembre 2026". */
fun nombreMes(m: YearMonth): String = m.format(DateTimeFormatter.ofPattern("MMMM yyyy", ES))
private fun mesCorto(id: String) = runCatching { YearMonth.parse(id).format(DateTimeFormatter.ofPattern("MMM yy", ES)) }.getOrDefault(id)

/** Escuelita de fútbol: alumnos inscritos y quién pagó (o falta de pagar) cada mes. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun EscuelaScreen(
    usuario: Usuario,
    onLogout: () -> Unit,
    vm: EscuelaViewModel = viewModel(key = "escuela-${usuario.uid}") { EscuelaViewModel(usuario) },
) {
    val state by vm.state.collectAsStateWithLifecycle()
    val snackbar = remember { SnackbarHostState() }
    val context = LocalContext.current
    var filtro by rememberSaveable { mutableStateOf(FiltroEscuela.Faltan) }
    var texto by rememberSaveable { mutableStateOf("") }
    var editar by remember { mutableStateOf<Alumno?>(null) }
    var abiertoId by rememberSaveable { mutableStateOf<String?>(null) }
    var pagar by remember { mutableStateOf<Pair<Alumno, YearMonth>?>(null) }
    var config by remember { mutableStateOf(false) }
    val lista = state.filtrar(filtro, texto)
    val abierto = abiertoId?.let { id -> state.situaciones.firstOrNull { it.alumno.id == id } }

    LaunchedEffect(Unit) { vm.mensajes.collect { snackbar.showSnackbar(it) } }

    fun compartirPendientes() {
        val faltan = state.filtrar(FiltroEscuela.Faltan, "")
        val texto = buildString {
            append("Escuelita · Faltan de pagar ${nombreMes(state.mes)} (${faltan.size} de ${state.inscritos.size})\n")
            faltan.forEach { s ->
                append("• ${s.alumno.nombre} (${s.alumno.anioNacimiento})")
                if (s.mesesQueDebe.size > 1) append(" — debe ${s.mesesQueDebe.size} meses")
                append('\n')
            }
        }
        context.startActivity(Intent.createChooser(Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, texto), "Compartir pendientes"))
    }

    Scaffold(
        snackbarHost = { SnackbarHost(snackbar) },
        topBar = {
            TopAppBar(
                title = { Text("ESCUELA", style = MaterialTheme.typography.titleLarge.merge(TeamNameStyle)) },
                actions = {
                    IconButton(onClick = ::compartirPendientes, enabled = state.faltan.isNotEmpty()) { Icon(Icons.Default.Share, "Compartir lista de pendientes") }
                    IconButton(onClick = { vm.limpiarError(); config = true }) { Icon(Icons.Default.Settings, "Cuota y día límite") }
                    AccountMenu(onLogout)
                },
            )
        },
        floatingActionButton = {
            ExtendedFloatingActionButton(
                onClick = { vm.limpiarError(); editar = Alumno("", "", 0, YearMonth.now().toString()) },
                icon = { Icon(Icons.Default.PersonAdd, null) },
                text = { Text("Inscribir") },
            )
        },
    ) { padding ->
        MaxWidth(max = 900.dp, modifier = Modifier.padding(padding)) {
            if (state.cargando) {
                LoadingBox(message = "Cargando alumnos…")
                return@MaxWidth
            }
            LazyColumn(contentPadding = PaddingValues(bottom = 96.dp), modifier = Modifier.fillMaxSize()) {
                item {
                    Row(Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                        FilledTonalIconButton(onClick = { vm.moverMes(-1) }) { Icon(Icons.Default.ChevronLeft, "Mes anterior") }
                        Text(
                            nombreMes(state.mes).replaceFirstChar { it.uppercase() },
                            style = MaterialTheme.typography.titleMedium,
                            modifier = Modifier.weight(1f),
                            textAlign = androidx.compose.ui.text.style.TextAlign.Center,
                        )
                        FilledTonalIconButton(onClick = { vm.moverMes(1) }) { Icon(Icons.Default.ChevronRight, "Mes siguiente") }
                    }
                }
                item { Resumen(state) }
                item {
                    LazyRow(contentPadding = PaddingValues(horizontal = 16.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        items(FiltroEscuela.entries) { f ->
                            val n = when (f) {
                                FiltroEscuela.Faltan -> state.faltan.size
                                FiltroEscuela.Pagados -> state.pagaron
                                FiltroEscuela.Todos -> state.inscritos.size
                                FiltroEscuela.Bajas -> state.alumnos.count { !it.activo }
                            }
                            FilterChip(selected = filtro == f, onClick = { filtro = f }, label = { Text("${f.label} ($n)") })
                        }
                    }
                }
                item {
                    OutlinedTextField(
                        value = texto, onValueChange = { texto = it }, singleLine = true,
                        placeholder = { Text("Buscar alumno o tutor…") },
                        leadingIcon = { Icon(Icons.Default.Search, null) },
                        trailingIcon = { if (texto.isNotEmpty()) IconButton(onClick = { texto = "" }) { Icon(Icons.Default.Close, "Borrar búsqueda") } },
                        modifier = Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 8.dp),
                    )
                }
                if (lista.isEmpty()) {
                    item {
                        EmptyState(
                            Icons.Default.School,
                            when {
                                state.alumnos.isEmpty() -> "Aún no hay alumnos"
                                filtro == FiltroEscuela.Faltan && texto.isBlank() -> "¡Todos pagaron este mes!"
                                else -> "Sin coincidencias"
                            },
                            Modifier.height(260.dp),
                            subtitle = if (state.alumnos.isEmpty()) "Inscribe al primero con el botón Inscribir." else null,
                        )
                    }
                } else {
                    items(lista, key = { it.alumno.id }) { s ->
                        AlumnoFila(s, state.mes, onClick = { vm.limpiarError(); abiertoId = s.alumno.id })
                    }
                }
            }
        }
    }

    abierto?.let { s ->
        ModalBottomSheet(onDismissRequest = { abiertoId = null }) {
            DetalleAlumno(
                s = s,
                mes = state.mes,
                onPagar = { m -> pagar = s.alumno to m },
                onQuitarPago = { vm.quitarPago(s.alumno, state.mes) },
                onEditar = { abiertoId = null; editar = s.alumno },
                onLlamar = { context.startActivity(Intent(Intent.ACTION_DIAL, Uri.parse("tel:${s.alumno.telefono}"))) },
            )
        }
    }

    pagar?.let { (a, m) ->
        PagoDialog(
            alumno = a, mes = m, cuotaCent = state.config.cuotaCent, guardando = state.op.guardando, error = state.op.error,
            onGuardar = { monto, metodo, nota -> vm.registrarPago(a, m, monto, metodo, nota) { pagar = null } },
            onDismiss = { pagar = null },
        )
    }

    editar?.let { a ->
        AlumnoDialog(
            alumno = a, guardando = state.op.guardando, error = state.op.error,
            onGuardar = { vm.guardarAlumno(it) { editar = null } },
            onDismiss = { editar = null },
        )
    }

    if (config) {
        ConfigDialog(
            cuotaCent = state.config.cuotaCent, diaLimite = state.config.diaLimite, guardando = state.op.guardando, error = state.op.error,
            onGuardar = { c, d -> vm.guardarConfig(c, d) { config = false } },
            onDismiss = { config = false },
        )
    }
}

@Composable
private fun Resumen(state: EscuelaUiState) {
    val total = state.inscritos.size
    ElevatedCard(Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 4.dp)) {
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Row(verticalAlignment = Alignment.Bottom) {
                Text("${state.pagaron}", style = MaterialTheme.typography.headlineMedium)
                Text(" de $total pagaron", style = MaterialTheme.typography.titleSmall, modifier = Modifier.padding(bottom = 4.dp).weight(1f))
                Text(dinero(state.recaudadoCent), style = MaterialTheme.typography.titleMedium)
            }
            LinearProgressIndicator(
                progress = { if (total == 0) 0f else state.pagaron.toFloat() / total },
                modifier = Modifier.fillMaxWidth().height(8.dp),
                drawStopIndicator = {}, gapSize = 0.dp,
            )
            val c = MaterialTheme.colorScheme
            Text(
                buildString {
                    append(if (state.faltan.isEmpty()) "Nadie falta de pagar" else "Faltan ${state.faltan.size}")
                    if (state.config.cuotaCent > 0 && state.faltan.isNotEmpty()) append(" · por cobrar ~${dinero(state.porCobrarCent)}")
                    append(if (state.vencido) " · venció el día ${state.config.diaLimite}" else " · vence el día ${state.config.diaLimite}")
                },
                style = MaterialTheme.typography.bodySmall,
                color = if (state.vencido && state.faltan.isNotEmpty()) c.error else c.onSurfaceVariant,
            )
            if (state.config.cuotaCent == 0L) {
                Text("Configura la cuota mensual con el engrane de arriba.", style = MaterialTheme.typography.bodySmall, color = c.onSurfaceVariant)
            }
        }
    }
}

@Composable
private fun EstadoPill(estado: EstadoPago) {
    val c = MaterialTheme.colorScheme
    when (estado) {
        EstadoPago.Pagado -> Pill("Pagado", Emerald100, androidx.compose.ui.graphics.Color(0xFF047857))
        EstadoPago.Pendiente -> Pill("Pendiente", Amber100, Amber900)
        EstadoPago.Vencido -> Pill("Vencido", c.errorContainer, c.onErrorContainer)
        EstadoPago.NoAplica -> Pill("Baja", c.surfaceContainerHighest, c.onSurfaceVariant)
    }
}

@Composable
private fun AlumnoFila(s: SituacionAlumno, mes: YearMonth, onClick: () -> Unit) {
    val a = s.alumno
    ElevatedCard(onClick = onClick, modifier = Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 4.dp)) {
        Row(Modifier.padding(14.dp), verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Text(a.nombre, style = MaterialTheme.typography.titleSmall, maxLines = 1, overflow = TextOverflow.Ellipsis)
                Text(
                    listOf("${a.anioNacimiento} · ${a.edadEn(mes.year)} años", a.tutor.ifBlank { null }).filterNotNull().joinToString(" · "),
                    style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 1, overflow = TextOverflow.Ellipsis,
                )
                // Deuda de otros meses (además del elegido)
                val otros = s.mesesQueDebe.filter { it != mes.toString() }
                if (otros.isNotEmpty()) {
                    Text(
                        "Debe ${otros.size} ${if (otros.size == 1) "mes" else "meses"} más: ${otros.joinToString { mesCorto(it) }}",
                        style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.error,
                        maxLines = 1, overflow = TextOverflow.Ellipsis,
                    )
                }
            }
            Column(horizontalAlignment = Alignment.End) {
                EstadoPill(if (a.activo) s.estado else EstadoPago.NoAplica)
                s.pago?.let {
                    Text(dinero(it.montoCent), style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.padding(top = 4.dp))
                }
            }
        }
    }
}

@Composable
private fun DetalleAlumno(
    s: SituacionAlumno,
    mes: YearMonth,
    onPagar: (YearMonth) -> Unit,
    onQuitarPago: () -> Unit,
    onEditar: () -> Unit,
    onLlamar: () -> Unit,
) {
    val a = s.alumno
    var confirmarQuitar by remember { mutableStateOf(false) }
    Column(
        Modifier.fillMaxWidth().navigationBarsPadding().padding(start = 24.dp, end = 24.dp, bottom = 24.dp).verticalScroll(rememberScrollState()),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                Text(a.nombre, style = MaterialTheme.typography.titleLarge.merge(TeamNameStyle))
                Text(
                    "Nació en ${a.anioNacimiento} · inscrito desde ${mesCorto(a.mesAlta)}",
                    style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
            IconButton(onClick = onEditar) { Icon(Icons.Default.Edit, "Editar alumno") }
        }
        if (a.tutor.isNotBlank() || a.telefono.isNotBlank()) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(listOf(a.tutor, a.telefono).filter { it.isNotBlank() }.joinToString(" · "), style = MaterialTheme.typography.bodyMedium, modifier = Modifier.weight(1f))
                if (a.telefono.isNotBlank()) OutlinedButton(onClick = onLlamar) { Icon(Icons.Default.Call, null); Text("  Llamar") }
            }
        }
        HorizontalDivider()
        Text(nombreMes(mes).uppercase(), style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        when {
            !a.activo -> Text("Dado de baja: no se le cobra.", style = MaterialTheme.typography.bodyMedium)
            s.estado == EstadoPago.NoAplica -> Text("Todavía no estaba inscrito este mes.", style = MaterialTheme.typography.bodyMedium)
            s.pago != null -> {
                Text(
                    "Pagó ${dinero(s.pago.montoCent)} · ${MetodoPago.etiqueta(s.pago.metodo)} · ${s.pago.fecha}" +
                        (if (s.pago.registradoPor.isNotBlank()) " · registró ${s.pago.registradoPor}" else "") +
                        (if (s.pago.nota.isNotBlank()) "\n${s.pago.nota}" else ""),
                    style = MaterialTheme.typography.bodyMedium,
                )
                val context = androidx.compose.ui.platform.LocalContext.current
                OutlinedButton(
                    onClick = {
                        val p = s.pago
                        com.blacklabs.cantera.admin.ui.components.compartirRecibo(
                            context,
                            com.blacklabs.cantera.admin.ui.components.Recibo(
                                // Folio estable: mes + alumno (un pago por alumno y mes)
                                folio = "E${mes.toString().replace("-", "")}-${a.id.take(4).uppercase()}",
                                dia = p.fecha, hora = "",
                                deQuien = a.tutor.ifBlank { a.nombre },
                                concepto = "Escuelita · ${nombreMes(mes)}",
                                detalle = if (a.tutor.isNotBlank()) "Alumno: ${a.nombre}" else "",
                                montoCent = p.montoCent,
                                metodo = MetodoPago.etiqueta(p.metodo),
                                recibio = p.registradoPor.ifBlank { "La Cantera Indoor" },
                            ),
                        )
                    },
                    modifier = Modifier.fillMaxWidth(),
                ) { Text("Enviar recibo") }
                if (confirmarQuitar) {
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                        Text("¿Quitar este pago?", modifier = Modifier.weight(1f))
                        TextButton(onClick = { confirmarQuitar = false }) { Text("No") }
                        TextButton(onClick = { confirmarQuitar = false; onQuitarPago() }) { Text("Sí, quitar", color = MaterialTheme.colorScheme.error) }
                    }
                } else TextButton(onClick = { confirmarQuitar = true }) { Text("Quitar pago (si fue un error)", color = MaterialTheme.colorScheme.error) }
            }
            else -> Button(onClick = { onPagar(mes) }, modifier = Modifier.fillMaxWidth()) { Text("Registrar pago de ${nombreMes(mes)}") }
        }
        val otros = s.mesesQueDebe.filter { it != mes.toString() }
        if (otros.isNotEmpty()) {
            HorizontalDivider()
            Text("TAMBIÉN DEBE", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.error)
            otros.forEach { m ->
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(nombreMes(YearMonth.parse(m)).replaceFirstChar { it.uppercase() }, modifier = Modifier.weight(1f))
                    TextButton(onClick = { onPagar(YearMonth.parse(m)) }) { Text("Registrar pago") }
                }
            }
        }
    }
}

@Composable
private fun PagoDialog(
    alumno: Alumno,
    mes: YearMonth,
    cuotaCent: Long,
    guardando: Boolean,
    error: String?,
    onGuardar: (Long?, String, String) -> Unit,
    onDismiss: () -> Unit,
) {
    var monto by rememberSaveable { mutableStateOf(if (cuotaCent > 0) "%d.%02d".format(cuotaCent / 100, cuotaCent % 100) else "") }
    var metodo by rememberSaveable { mutableStateOf(MetodoPago.Efectivo) }
    var nota by rememberSaveable { mutableStateOf("") }
    AlertDialog(
        onDismissRequest = { if (!guardando) onDismiss() },
        title = { Text("Pago de ${nombreMes(mes)}") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Text(alumno.nombre, style = MaterialTheme.typography.titleSmall)
                OutlinedTextField(
                    monto, { monto = it }, label = { Text("Monto") }, prefix = { Text("$") }, singleLine = true,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal), modifier = Modifier.fillMaxWidth(),
                )
                SingleChoiceSegmentedButtonRow(Modifier.fillMaxWidth()) {
                    MetodoPago.entries.forEachIndexed { i, m ->
                        SegmentedButton(selected = m == metodo, onClick = { metodo = m }, shape = SegmentedButtonDefaults.itemShape(i, MetodoPago.entries.size)) {
                            Text(m.label, maxLines = 1)
                        }
                    }
                }
                OutlinedTextField(nota, { nota = it }, label = { Text("Nota (opcional)") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                error?.let { Text(it, color = MaterialTheme.colorScheme.error) }
            }
        },
        confirmButton = {
            TextButton(onClick = { onGuardar(parseCentavos(monto), metodo.value, nota) }, enabled = !guardando) {
                Text(if (guardando) "Guardando…" else "Registrar")
            }
        },
        dismissButton = { TextButton(onClick = onDismiss, enabled = !guardando) { Text("Cancelar") } },
    )
}

@Composable
private fun AlumnoDialog(alumno: Alumno, guardando: Boolean, error: String?, onGuardar: (Alumno) -> Unit, onDismiss: () -> Unit) {
    val nuevo = alumno.id.isEmpty()
    var nombre by rememberSaveable { mutableStateOf(alumno.nombre) }
    var anio by rememberSaveable { mutableStateOf(if (alumno.anioNacimiento > 0) alumno.anioNacimiento.toString() else "") }
    var tutor by rememberSaveable { mutableStateOf(alumno.tutor) }
    var telefono by rememberSaveable { mutableStateOf(alumno.telefono) }
    var activo by rememberSaveable { mutableStateOf(alumno.activo) }
    // Mes desde el que se cobra: el actual o el siguiente (para quien se inscribe a fin de mes)
    val actual = YearMonth.now()
    var alta by rememberSaveable { mutableStateOf(alumno.mesAlta.ifBlank { actual.toString() }) }
    AlertDialog(
        onDismissRequest = { if (!guardando) onDismiss() },
        title = { Text(if (nuevo) "Inscribir alumno" else "Editar alumno") },
        text = {
            Column(Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                OutlinedTextField(
                    nombre, { nombre = it }, label = { Text("Nombre completo") }, singleLine = true,
                    keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Words), modifier = Modifier.fillMaxWidth(),
                )
                OutlinedTextField(
                    anio, { anio = it.filter(Char::isDigit).take(4) }, label = { Text("Año de nacimiento") }, singleLine = true,
                    placeholder = { Text("2016") },
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number), modifier = Modifier.fillMaxWidth(),
                )
                OutlinedTextField(
                    tutor, { tutor = it }, label = { Text("Mamá, papá o tutor (opcional)") }, singleLine = true,
                    keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Words), modifier = Modifier.fillMaxWidth(),
                )
                OutlinedTextField(
                    telefono, { telefono = it }, label = { Text("Teléfono (opcional)") }, singleLine = true,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Phone), modifier = Modifier.fillMaxWidth(),
                )
                Text("SE LE COBRA DESDE", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                val opciones = (listOf(alta) + (-2L..1L).map { actual.plusMonths(it).toString() }).distinct().sorted()
                LazyRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    items(opciones) { m -> FilterChip(selected = alta == m, onClick = { alta = m }, label = { Text(mesCorto(m)) }) }
                }
                if (!nuevo) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Checkbox(activo, { activo = it })
                        Text("Inscrito (si se da de baja ya no se le cobra)")
                    }
                }
                error?.let { Text(it, color = MaterialTheme.colorScheme.error) }
            }
        },
        confirmButton = {
            TextButton(enabled = !guardando, onClick = {
                onGuardar(alumno.copy(nombre = nombre, anioNacimiento = anio.toIntOrNull() ?: 0, tutor = tutor, telefono = telefono, activo = activo, mesAlta = alta))
            }) { Text(if (guardando) "Guardando…" else "Guardar") }
        },
        dismissButton = { TextButton(onClick = onDismiss, enabled = !guardando) { Text("Cancelar") } },
    )
}

@Composable
private fun ConfigDialog(cuotaCent: Long, diaLimite: Int, guardando: Boolean, error: String?, onGuardar: (Long?, Int?) -> Unit, onDismiss: () -> Unit) {
    var cuota by rememberSaveable { mutableStateOf(if (cuotaCent > 0) "%d.%02d".format(cuotaCent / 100, cuotaCent % 100) else "") }
    var dia by rememberSaveable { mutableStateOf(diaLimite.toString()) }
    AlertDialog(
        onDismissRequest = { if (!guardando) onDismiss() },
        title = { Text("Cuota de la escuelita") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                OutlinedTextField(
                    cuota, { cuota = it }, label = { Text("Cuota mensual") }, prefix = { Text("$") }, singleLine = true,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal), modifier = Modifier.fillMaxWidth(),
                )
                OutlinedTextField(
                    dia, { dia = it.filter(Char::isDigit).take(2) }, label = { Text("Día límite de pago") }, singleLine = true,
                    supportingText = { Text("Después de este día, quien no ha pagado aparece como vencido.") },
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number), modifier = Modifier.fillMaxWidth(),
                )
                error?.let { Text(it, color = MaterialTheme.colorScheme.error) }
            }
        },
        confirmButton = {
            TextButton(onClick = { onGuardar(parseCentavos(cuota), dia.toIntOrNull()) }, enabled = !guardando) { Text(if (guardando) "Guardando…" else "Guardar") }
        },
        dismissButton = { TextButton(onClick = onDismiss, enabled = !guardando) { Text("Cancelar") } },
    )
}
