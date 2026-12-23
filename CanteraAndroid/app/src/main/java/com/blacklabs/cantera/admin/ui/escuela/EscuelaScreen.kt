package com.blacklabs.cantera.admin.ui.escuela

import com.blacklabs.cantera.admin.domain.Padel
import com.blacklabs.cantera.admin.domain.Recordatorios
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
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.PersonAdd
import androidx.compose.material.icons.filled.School
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material.icons.filled.Share
import androidx.compose.material3.ElevatedCard
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.blacklabs.cantera.admin.data.Alumno
import com.blacklabs.cantera.admin.data.EstadoPago
import com.blacklabs.cantera.admin.data.SituacionAlumno
import com.blacklabs.cantera.admin.data.Usuario
import com.blacklabs.cantera.admin.data.dinero
import com.blacklabs.cantera.admin.ui.components.AccountMenu
import com.blacklabs.cantera.admin.ui.components.EmptyState
import com.blacklabs.cantera.admin.ui.components.EstadoError
import com.blacklabs.cantera.admin.ui.components.LoadingBox
import com.blacklabs.cantera.admin.ui.components.MaxWidth
import com.blacklabs.cantera.admin.ui.components.Pill
import com.blacklabs.cantera.admin.ui.theme.Amber100
import com.blacklabs.cantera.admin.ui.theme.Amber900
import com.blacklabs.cantera.admin.ui.theme.Emerald100
import java.time.LocalDate
import java.time.YearMonth
import java.time.format.DateTimeFormatter
import java.util.Locale
import com.blacklabs.cantera.admin.ui.components.ChipFiltro
import com.blacklabs.cantera.admin.ui.components.BotonFlotante
import com.blacklabs.cantera.admin.ui.theme.Emerald700
import com.blacklabs.cantera.admin.ui.components.BarraSuperior
import com.blacklabs.cantera.admin.ui.components.NavegadorPeriodo
import androidx.compose.runtime.getValue
import androidx.compose.runtime.setValue

private val ES = Locale.forLanguageTag("es-MX")

/** "noviembre 2026". */
fun nombreMes(m: YearMonth): String = m.format(DateTimeFormatter.ofPattern("MMMM yyyy", ES))
internal fun mesCorto(id: String) = runCatching { YearMonth.parse(id).format(DateTimeFormatter.ofPattern("MMM yy", ES)) }.getOrDefault(id)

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
    var categoria by rememberSaveable { mutableStateOf(0) }
    var editar by remember { mutableStateOf<Alumno?>(null) }
    var abiertoId by rememberSaveable { mutableStateOf<String?>(null) }
    var pagar by remember { mutableStateOf<Pair<Alumno, YearMonth>?>(null) }
    var config by remember { mutableStateOf(false) }
    val lista = state.filtrar(filtro, texto, categoria)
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
            BarraSuperior(titulo = "Escuela") {
                IconButton(onClick = ::compartirPendientes, enabled = state.faltan.isNotEmpty()) { Icon(Icons.Default.Share, "Compartir lista de pendientes") }
                IconButton(onClick = { vm.limpiarError(); config = true }) { Icon(Icons.Default.Settings, "Cuota y día límite") }
                AccountMenu(onLogout)
            }
        },
        floatingActionButton = {
            BotonFlotante(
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
            state.errorCarga?.let { e ->
                EstadoError("No se pudo cargar la escuelita", e, onReintentar = vm::reintentar)
                return@MaxWidth
            }
            LazyColumn(contentPadding = PaddingValues(bottom = 96.dp), modifier = Modifier.fillMaxSize()) {
                item {
                    NavegadorPeriodo(
                        etiqueta = nombreMes(state.mes).replaceFirstChar { it.uppercase() },
                        onAnterior = { vm.moverMes(-1) },
                        onSiguiente = { vm.moverMes(1) },
                        descripcionAnterior = "Mes anterior",
                        descripcionSiguiente = "Mes siguiente",
                        modifier = Modifier.padding(horizontal = 16.dp, vertical = 8.dp),
                    )
                }
                item { Resumen(state) }
                item {
                    LazyRow(contentPadding = PaddingValues(horizontal = 16.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        items(FiltroEscuela.entries, key = { it.name }) { f ->
                            val n = when (f) {
                                FiltroEscuela.Faltan -> state.faltan.size
                                FiltroEscuela.Pagados -> state.pagaron
                                FiltroEscuela.Todos -> state.inscritos.size
                                FiltroEscuela.Bajas -> state.alumnos.count { !it.activo }
                            }
                            ChipFiltro(selected = filtro == f, onClick = { filtro = f }, label = { Text("${f.label} ($n)") })
                        }
                    }
                }
                val categorias = state.categorias
                if (categorias.size > 1) item {
                    LazyRow(contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 8.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        item(key = "todas") { ChipFiltro(selected = categoria == 0, onClick = { categoria = 0 }, label = { Text("Todas las categorías") }) }
                        items(categorias, key = { it.anio }) { c ->
                            ChipFiltro(
                                selected = categoria == c.anio,
                                onClick = { categoria = if (categoria == c.anio) 0 else c.anio },
                                label = { Text("${c.anio} (${c.inscritos}${if (c.faltan > 0) " · ${c.faltan} sin pagar" else ""})") },
                            )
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
                    items(lista, key = { it.alumno.id }) { s -> Box(Modifier.animateItem()) {
                        AlumnoFila(s, state.mes, onClick = { vm.limpiarError(); abiertoId = s.alumno.id }, onCobrar = { pagar = s.alumno to state.mes })
                    } }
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
                onWhatsApp = {
                    // Mismo mensaje que el panel web (escuela/index.js · whatsTutor): si debe meses, los dice con el total
                    val texto = Recordatorios.mensajeEscuela(s.alumno.nombre, s.alumno.tutor, s.mesesQueDebe, state.config.cuotaCent, LocalDate.now().year)
                    val url = Recordatorios.enlaceWhatsApp(s.alumno.telefono, texto)
                        ?: "https://wa.me/${Padel.limpiarTelefono(s.alumno.telefono)}?text=${Uri.encode(texto)}"
                    context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)))
                },
            )
        }
    }

    pagar?.let { (a, m) ->
        PagoDialog(
            alumno = a, mes = m, cuotaCent = state.config.cuotaCent, guardando = state.op.guardando, error = state.op.error, campo = state.op.campo,
            onGuardar = { monto, metodo, nota -> vm.registrarPago(a, m, monto, metodo, nota) { pagar = null } },
            onDismiss = { pagar = null },
        )
    }

    editar?.let { a ->
        AlumnoDialog(
            alumno = a, guardando = state.op.guardando, error = state.op.error, campo = state.op.campo,
            onGuardar = { vm.guardarAlumno(it) { editar = null } },
            onDismiss = { editar = null },
        )
    }

    if (config) {
        ConfigDialog(
            cuotaCent = state.config.cuotaCent, diaLimite = state.config.diaLimite, guardando = state.op.guardando, error = state.op.error, campo = state.op.campo,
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
        EstadoPago.Pagado -> Pill("Pagado", Emerald100, Emerald700)
        EstadoPago.Pendiente -> Pill("Pendiente", Amber100, Amber900)
        EstadoPago.Vencido -> Pill("Vencido", c.errorContainer, c.onErrorContainer)
        EstadoPago.NoAplica -> Pill("Baja", c.surfaceContainerHighest, c.onSurfaceVariant)
    }
}

@Composable
private fun AlumnoFila(s: SituacionAlumno, mes: YearMonth, onClick: () -> Unit, onCobrar: () -> Unit = {}) {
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
                // Cobrar con un toque desde la lista (en la web, el botón Cobrar de la fila)
                if (a.activo && (s.estado == EstadoPago.Pendiente || s.estado == EstadoPago.Vencido)) {
                    androidx.compose.material3.TextButton(onClick = onCobrar) { Text("Cobrar") }
                }
                s.pago?.let {
                    Text(dinero(it.montoCent), style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.padding(top = 4.dp))
                }
            }
        }
    }
}
