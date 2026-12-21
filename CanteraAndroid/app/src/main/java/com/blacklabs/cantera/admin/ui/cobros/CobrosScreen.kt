package com.blacklabs.cantera.admin.ui.cobros

import com.blacklabs.cantera.admin.ui.components.guardarMetodo
import com.blacklabs.cantera.admin.ui.components.ultimoMetodo
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Block
import androidx.compose.material.icons.filled.EventAvailable
import androidx.compose.material.icons.filled.Groups
import androidx.compose.material.icons.filled.History
import androidx.compose.material.icons.filled.PieChart
import androidx.compose.material.icons.filled.SportsTennis
import androidx.compose.material3.AlertDialog
import com.blacklabs.cantera.admin.ui.components.Button
import androidx.compose.material3.ElevatedCard
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import com.blacklabs.cantera.admin.ui.components.PestanasPildora
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.blacklabs.cantera.admin.data.Cobro
import com.blacklabs.cantera.admin.data.ConceptoCobro
import com.blacklabs.cantera.admin.data.MetodoPago
import com.blacklabs.cantera.admin.data.Pagador
import com.blacklabs.cantera.admin.data.Usuario
import com.blacklabs.cantera.admin.data.dinero
import com.blacklabs.cantera.admin.data.parseCentavos
import com.blacklabs.cantera.admin.ui.components.AccountMenu
import com.blacklabs.cantera.admin.ui.components.Pill
import com.blacklabs.cantera.admin.ui.components.compartirRecibo
import com.blacklabs.cantera.admin.ui.components.recibo
import com.blacklabs.cantera.admin.ui.torneos.textoMonto
import java.time.LocalDate
import java.time.format.DateTimeFormatter
import java.util.Locale
import com.blacklabs.cantera.admin.ui.components.ChipFiltro
import com.blacklabs.cantera.admin.ui.components.BarraSuperior
import com.blacklabs.cantera.admin.ui.components.SeparadorBarra
import com.blacklabs.cantera.admin.ui.components.ControlSegmentado
import androidx.compose.runtime.getValue
import androidx.compose.runtime.setValue

internal val ES = Locale.forLanguageTag("es-MX")

enum class PestanaCobros(val label: String, val icon: ImageVector, val soloAdmin: Boolean = false) {
    Equipos("Equipos", Icons.Default.Groups),
    Rentas("Rentas", Icons.Default.EventAvailable),
    /** Rentas de pádel (canchas Negra y Azul): solo el admin. */
    Padel("Pádel", Icons.Default.SportsTennis, soloAdmin = true),
    /** Horas usadas de cada cancha contra su horario: solo el admin. */
    Ocupacion("Ocupación", Icons.Default.PieChart, soloAdmin = true),
    Historial("Historial", Icons.Default.History),
}

/** Cuotas de los equipos de liga, rentas de cancha, pádel (solo admin, también se cobra) e historial de cobros (cajero y admin). */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun CobrosScreen(
    usuario: Usuario,
    onLogout: () -> Unit,
    vm: CobrosViewModel = viewModel(key = "cobros-${usuario.uid}") { CobrosViewModel(usuario) },
    /** Pestaña con la que abre (desde un acceso del Inicio); null: Equipos. */
    pestanaInicial: PestanaCobros? = null,
) {
    val state by vm.state.collectAsStateWithLifecycle()
    val pestanas = PestanaCobros.entries.filter { !it.soloAdmin || usuario.esAdmin }
    var pestanaGuardada by rememberSaveable { mutableStateOf(pestanaInicial ?: PestanaCobros.Equipos) }
    // Si le cambian el rol con la app abierta, cae en una pestaña que sí puede ver
    val pestana = pestanaGuardada.takeIf { it in pestanas } ?: PestanaCobros.Equipos
    val snackbar = remember { SnackbarHostState() }
    LaunchedEffect(Unit) { vm.mensajes.collect { snackbar.showSnackbar(it) } }

    Scaffold(
        snackbarHost = { SnackbarHost(snackbar) },
        topBar = {
            Column {
                BarraSuperior(titulo = "Cobros") { AccountMenu(onLogout) }
                PestanasPildora(
                    opciones = pestanas,
                    seleccionada = pestana,
                    onSelect = { pestanaGuardada = it },
                    etiqueta = { it.label },
                    icono = { it.icon },
                )
                SeparadorBarra()
                // La ocupación no cobra nada: no aplica el aviso del turno
                if (pestana != PestanaCobros.Ocupacion) AvisoTurno(state, usuario)
            }
        },
    ) { padding ->
        val mod = Modifier.fillMaxSize().padding(padding)
        when (pestana) {
            PestanaCobros.Equipos -> EquiposContenido(state, vm, usuario, mod)
            PestanaCobros.Rentas -> RentasContenido(state, vm, usuario, mod)
            PestanaCobros.Padel -> PadelContenido(usuario, state, vm, { snackbar.showSnackbar(it) }, mod)
            PestanaCobros.Ocupacion -> OcupacionContenido(mod)
            PestanaCobros.Historial -> HistorialContenido(state, vm, usuario, mod)
        }
    }
}

/** A dónde va el dinero: al corte del turno abierto, o fuera de caja (solo admin). */
@Composable
private fun AvisoTurno(state: CobrosUiState, usuario: Usuario) {
    if (state.cargandoTurno) return
    val c = MaterialTheme.colorScheme
    val (texto, fondo) = when {
        state.turno != null -> "Lo que cobres en efectivo se suma a tu corte de caja (turno desde las ${state.turno.horaApertura})." to c.secondaryContainer
        usuario.esAdmin -> "No tienes turno de caja abierto: lo que cobres queda fuera del corte." to c.surfaceVariant
        else -> "Abre tu turno en Caja para poder cobrar." to c.errorContainer
    }
    Surface(color = fondo, modifier = Modifier.fillMaxWidth()) {
        Text(texto, style = MaterialTheme.typography.bodySmall, modifier = Modifier.padding(horizontal = 16.dp, vertical = 8.dp))
    }
}

/**
 * Formulario de cobro (equipo o renta). [conceptos]: los que aplican; [sugerido]: monto que se llena
 * solo (lo que debe). Al guardar ofrece el recibo.
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun CobroDialog(
    titulo: String,
    pagador: Pagador,
    conceptos: List<ConceptoCobro>,
    sugeridoCent: Long,
    saldoDespues: (Long) -> Long?,
    state: CobrosUiState,
    vm: CobrosViewModel,
    onDismiss: () -> Unit,
) {
    val context = LocalContext.current
    var concepto by remember { mutableStateOf(conceptos.first()) }
    var monto by rememberSaveable { mutableStateOf(textoMonto(sugeridoCent)) }
    var metodo by remember { mutableStateOf(ultimoMetodo(context)) }
    var nota by rememberSaveable { mutableStateOf("") }
    var guardado by remember { mutableStateOf<Cobro?>(null) }

    val g = guardado
    if (g != null) {
        val saldo = saldoDespues(g.montoCent)
        AlertDialog(
            onDismissRequest = onDismiss,
            title = { Text("Cobro registrado") },
            text = {
                Text(
                    "${dinero(g.montoCent)} de ${g.deQuien} · folio ${g.folio}." +
                        saldo?.let { if (it > 0) " Queda debiendo ${dinero(it)}." else " Queda al corriente." }.orEmpty(),
                )
            },
            confirmButton = { Button(onClick = { compartirRecibo(context, g.recibo(saldo)); onDismiss() }) { Text("Enviar recibo") } },
            dismissButton = { TextButton(onClick = onDismiss) { Text("Listo") } },
        )
        return
    }

    AlertDialog(
        onDismissRequest = { if (!state.op.guardando) onDismiss() },
        title = { Text(titulo) },
        text = {
            Column(Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                if (conceptos.size > 1) {
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        conceptos.forEach { c -> ChipFiltro(selected = concepto == c, onClick = { concepto = c }, label = { Text(c.label) }) }
                    }
                }
                val montoMal = monto.isNotBlank() && parseCentavos(monto).let { it == null || it <= 0 }
                OutlinedTextField(
                    value = monto, onValueChange = { monto = it },
                    label = { Text("Monto") }, prefix = { Text("$") }, singleLine = true,
                    isError = montoMal,
                    // El porqué va junto al campo (mismo texto que el panel: «Escribe el monto.»)
                    supportingText = when {
                        montoMal -> ({ Text("Escribe el monto.") })
                        sugeridoCent > 0 -> ({ Text("Debe ${dinero(sugeridoCent)}") })
                        else -> null
                    },
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                    modifier = Modifier.fillMaxWidth(),
                )
                Text("Forma de pago", style = MaterialTheme.typography.labelMedium)
                ControlSegmentado(MetodoPago.entries, metodo, { metodo = it }, { it.label })
                OutlinedTextField(nota, { nota = it.take(200) }, label = { Text("Nota (opcional)") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                state.op.error?.let { Text(it, color = MaterialTheme.colorScheme.error) }
            }
        },
        confirmButton = {
            Button(
                onClick = { vm.cobrar(pagador, concepto, parseCentavos(monto), metodo, nota) { guardarMetodo(context, metodo); guardado = it } },
                enabled = !state.op.guardando && vm.puedeCobrar,
            ) { Text(if (state.op.guardando) "Guardando…" else "Cobrar") }
        },
        dismissButton = { TextButton(onClick = onDismiss, enabled = !state.op.guardando) { Text("Cancelar") } },
    )
}

/** Renglón de un cobro en listas (con cancelar para el admin y recibo). */
@Composable
internal fun CobroCard(c: Cobro, esAdmin: Boolean, onCancelar: () -> Unit, mostrarDeQuien: Boolean = true) {
    val context = LocalContext.current
    val col = MaterialTheme.colorScheme
    val tenue = if (c.cancelado) col.onSurfaceVariant else col.onSurface
    ElevatedCard(Modifier.fillMaxWidth()) {
        Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Text(
                        if (mostrarDeQuien) "${c.deQuien} · ${c.concepto.label}" else c.concepto.label,
                        style = MaterialTheme.typography.titleSmall, color = tenue, maxLines = 1, overflow = TextOverflow.Ellipsis,
                    )
                    Text(
                        listOf(fechaCorta(c.dia), c.hora, MetodoPago.etiqueta(c.metodo), c.registradoNombre, "folio ${c.folio}")
                            .filter { it.isNotBlank() }.joinToString(" · "),
                        style = MaterialTheme.typography.bodySmall, color = col.onSurfaceVariant,
                    )
                }
                Text(
                    dinero(c.montoCent), style = MaterialTheme.typography.titleMedium, color = tenue,
                    textDecoration = if (c.cancelado) TextDecoration.LineThrough else null,
                )
            }
            Row(verticalAlignment = Alignment.CenterVertically) {
                if (c.nota.isNotBlank()) Text(c.nota, style = MaterialTheme.typography.bodySmall, color = col.onSurfaceVariant, modifier = Modifier.weight(1f))
                else androidx.compose.foundation.layout.Spacer(Modifier.weight(1f))
                if (c.cancelado) {
                    Pill("Cancelado", col.errorContainer, col.onErrorContainer)
                } else {
                    TextButton(onClick = { compartirRecibo(context, c.recibo()) }) { Text("Recibo") }
                    if (esAdmin) TextButton(onClick = onCancelar) { Text("Cancelar", color = col.error) }
                }
            }
            if (c.cancelado && c.motivoCancelacion.isNotBlank()) {
                Text("Motivo: ${c.motivoCancelacion}", style = MaterialTheme.typography.bodySmall, color = col.onSurfaceVariant)
            }
        }
    }
}

/** Confirmación para cancelar un cobro (solo admin; queda en la bitácora). */
@Composable
internal fun CancelarCobroDialog(c: Cobro, state: CobrosUiState, vm: CobrosViewModel, onDismiss: () -> Unit) {
    var motivo by rememberSaveable(c.id) { mutableStateOf("") }
    AlertDialog(
        onDismissRequest = { if (!state.op.guardando) onDismiss() },
        icon = { Icon(Icons.Default.Block, null) },
        title = { Text("Cancelar cobro") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Text(
                    "${dinero(c.montoCent)} de ${c.deQuien} (${c.concepto.label}). Deja de contar en su estado de cuenta y en los resultados; queda en la bitácora." +
                        if (c.turnoId != null) " Si el turno ya hizo su corte, ese corte no cambia." else "",
                )
                OutlinedTextField(motivo, { motivo = it }, label = { Text("Motivo (opcional)") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                state.op.error?.let { Text(it, color = MaterialTheme.colorScheme.error) }
            }
        },
        confirmButton = {
            TextButton(onClick = { vm.cancelarCobro(c, motivo, onDismiss) }, enabled = !state.op.guardando) {
                Text(if (state.op.guardando) "Cancelando…" else "Cancelar cobro", color = MaterialTheme.colorScheme.error)
            }
        },
        dismissButton = { TextButton(onClick = onDismiss, enabled = !state.op.guardando) { Text("Volver") } },
    )
}

internal fun fechaCorta(dia: String) = runCatching {
    LocalDate.parse(dia).format(DateTimeFormatter.ofPattern("EEE d MMM", ES)).replace(".", "")
}.getOrDefault(dia)
