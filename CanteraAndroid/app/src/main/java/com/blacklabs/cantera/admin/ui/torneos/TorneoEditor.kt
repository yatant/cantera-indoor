package com.blacklabs.cantera.admin.ui.torneos

import com.blacklabs.cantera.admin.data.Cancha
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.expandVertically
import androidx.compose.animation.shrinkVertically
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Warning
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.Card
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.automirrored.filled.PlaylistAdd
import androidx.compose.material.icons.automirrored.filled.Undo
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.ContentCopy
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.DeleteOutline
import androidx.compose.material.icons.filled.Edit
import androidx.compose.material.icons.filled.EmojiEvents
import androidx.compose.material.icons.filled.Groups
import androidx.compose.material.icons.filled.KeyboardArrowDown
import androidx.compose.material.icons.filled.KeyboardArrowUp
import androidx.compose.material.icons.filled.KeyboardDoubleArrowRight
import androidx.compose.material.icons.filled.Link
import androidx.compose.material.icons.filled.MoreVert
import androidx.compose.material.icons.filled.PauseCircle
import androidx.compose.material.icons.filled.Person
import androidx.compose.material.icons.filled.PlayCircle
import androidx.compose.material.icons.filled.RadioButtonUnchecked
import androidx.compose.material.icons.filled.Remove
import androidx.compose.material.icons.filled.Save
import androidx.compose.material.icons.filled.Schedule
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.AssistChip
import androidx.compose.material3.Button
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.ListItem
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.blacklabs.cantera.admin.data.Horarios
import com.blacklabs.cantera.admin.data.Torneo
import com.blacklabs.cantera.admin.data.TorneoStatus
import com.blacklabs.cantera.admin.domain.Liguilla
import com.blacklabs.cantera.admin.ui.components.ConfirmDialog
import com.blacklabs.cantera.admin.ui.components.SectionCard
import com.blacklabs.cantera.admin.ui.components.StatusChip
import com.blacklabs.cantera.admin.ui.jugadores.BuscadorJugadores
import com.blacklabs.cantera.admin.ui.jugadores.JugadoresViewModel
import com.blacklabs.cantera.admin.ui.jugadores.resumenPartidos
import com.blacklabs.cantera.admin.ui.jugadores.textoNacimiento
import com.blacklabs.cantera.admin.ui.theme.TeamNameStyle
import com.blacklabs.cantera.admin.ui.theme.torneoColor

/** Color del torneo que se está editando; uno nuevo usa el color principal hasta guardarse. */
@Composable
private fun colorDe(draft: TorneoDraft): Color = draft.id?.let { torneoColor(it) } ?: MaterialTheme.colorScheme.primary

/**
 * Editor de torneo en pasos claros: nombre → estado → horarios → equipos.
 * Arriba siempre se ve qué falta para dejarlo listo, y abajo la barra para guardar.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun TorneoEditor(
    state: TorneosUiState,
    draft: TorneoDraft,
    vm: TorneosViewModel,
    mostrarAtras: Boolean,
    onBack: () -> Unit,
    onDeleted: () -> Unit,
) {
    var confirmarBorrado by remember { mutableStateOf(false) }
    var equipoAbierto by rememberSaveable { mutableStateOf<Int?>(null) }
    val otrosTorneos = state.torneos.filter { it.id != draft.id && it.horariosPermitidos.isNotEmpty() }

    Scaffold(
        topBar = {
            TopAppBar(
                navigationIcon = {
                    if (mostrarAtras) IconButton(onClick = onBack) { Icon(Icons.AutoMirrored.Filled.ArrowBack, "Atrás") }
                },
                title = {
                    Text(
                        if (draft.esNuevo) "NUEVO TORNEO" else "EDITAR TORNEO",
                        style = MaterialTheme.typography.titleLarge.merge(TeamNameStyle),
                    )
                },
                actions = {
                    if (!draft.esNuevo) {
                        IconButton(onClick = { confirmarBorrado = true }) { Icon(Icons.Default.DeleteOutline, "Eliminar torneo") }
                    }
                },
            )
        },
        bottomBar = {
            BarraGuardar(
                visible = state.hayCambios || draft.esNuevo,
                esNuevo = draft.esNuevo,
                puedeGuardar = state.hayCambios && draft.nombre.isNotBlank() && !state.guardando,
                guardando = state.guardando,
                hayCambios = state.hayCambios,
                color = colorDe(draft),
                onGuardar = { vm.guardar() },
                onDescartar = vm::descartar,
            )
        },
    ) { padding ->
        BoxWithConstraints(Modifier.fillMaxSize().padding(padding).imePadding()) {
            val ancho = maxWidth >= 720.dp
            val izquierda: @Composable () -> Unit = {
                state.avisoTamano?.let { AvisoTamano(it) }
                EncabezadoTorneo(draft, vm)
                EstadoSection(draft, vm)
                HorariosSection(draft, vm, otrosTorneos)
                state.torneoEditado?.let { LiguillaSection(it, state.hayCambios, vm) }
            }
            val derecha: @Composable () -> Unit = {
                EquiposSection(draft, vm, onOpenEquipo = { equipoAbierto = it })
            }
            if (ancho) {
                Row(
                    Modifier.fillMaxSize().padding(horizontal = 16.dp),
                    horizontalArrangement = Arrangement.spacedBy(16.dp),
                ) {
                    Column(
                        Modifier.weight(1f).verticalScroll(rememberScrollState()).padding(vertical = 16.dp),
                        verticalArrangement = Arrangement.spacedBy(16.dp),
                    ) { izquierda() }
                    Column(
                        Modifier.weight(1f).verticalScroll(rememberScrollState()).padding(vertical = 16.dp),
                        verticalArrangement = Arrangement.spacedBy(16.dp),
                    ) { derecha() }
                }
            } else {
                Column(
                    Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp),
                    verticalArrangement = Arrangement.spacedBy(16.dp),
                ) {
                    izquierda()
                    derecha()
                    Spacer(Modifier.height(24.dp))
                }
            }
        }
    }

    equipoAbierto?.let { idx ->
        if (idx in draft.equipos.indices) {
            JugadoresSheet(
                equipoIndex = idx,
                draft = draft,
                vm = vm,
                onDismiss = { equipoAbierto = null },
            )
        }
    }

    if (confirmarBorrado && draft.id != null) {
        ConfirmDialog(
            title = "¿Eliminar torneo?",
            text = "Se borrará “${draft.nombre}” con todos sus equipos y resultados. Esta acción no se puede deshacer.",
            confirmLabel = "Eliminar",
            icon = Icons.Default.Delete,
            destructive = true,
            onConfirm = { vm.eliminar(draft.id, onDeleted) },
            onDismiss = { confirmarBorrado = false },
        )
    }
}

// ---------------------------------------------------------------------------

/** Barra inferior fija con Guardar / Descartar; aparece cuando hay algo que guardar. */
@Composable
private fun BarraGuardar(
    visible: Boolean,
    esNuevo: Boolean,
    puedeGuardar: Boolean,
    guardando: Boolean,
    hayCambios: Boolean,
    color: Color,
    onGuardar: () -> Unit,
    onDescartar: () -> Unit,
) {
    AnimatedVisibility(visible = visible, enter = expandVertically(), exit = shrinkVertically()) {
        Surface(tonalElevation = 3.dp, shadowElevation = 8.dp) {
            Row(
                Modifier.fillMaxWidth().navigationBarsPadding().padding(horizontal = 16.dp, vertical = 12.dp),
                horizontalArrangement = Arrangement.spacedBy(12.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                if (!esNuevo) {
                    OutlinedButton(onClick = onDescartar, enabled = hayCambios && !guardando, modifier = Modifier.height(52.dp)) {
                        Icon(Icons.AutoMirrored.Filled.Undo, null, Modifier.size(18.dp))
                        Spacer(Modifier.width(6.dp))
                        Text("Descartar")
                    }
                }
                Button(
                    onClick = onGuardar,
                    enabled = puedeGuardar,
                    colors = androidx.compose.material3.ButtonDefaults.buttonColors(containerColor = color),
                    modifier = Modifier.weight(1f).height(52.dp),
                ) {
                    Icon(if (esNuevo) Icons.Default.Add else Icons.Default.Save, null, Modifier.size(18.dp))
                    Spacer(Modifier.width(8.dp))
                    Text(
                        when {
                            guardando -> "Guardando…"
                            esNuevo -> "Crear torneo"
                            else -> "Guardar cambios"
                        },
                    )
                }
            }
        }
    }
}

/** Nombre grande con el color del torneo, resumen y lista de lo que falta configurar. */
@Composable
private fun EncabezadoTorneo(draft: TorneoDraft, vm: TorneosViewModel) {
    val colores = MaterialTheme.colorScheme
    val color = colorDe(draft)
    val pasos = listOf(
        "Nombre" to draft.nombre.isNotBlank(),
        "Horarios" to draft.horarios.isNotEmpty(),
        "2+ equipos" to (draft.equipos.size >= 2),
        "Plantillas" to (draft.equipos.isNotEmpty() && draft.equipos.all { it.jugadores.isNotEmpty() }),
    )
    val listos = pasos.count { it.second }

    Surface(
        shape = MaterialTheme.shapes.large,
        color = colores.surfaceContainerLow,
        border = BorderStroke(1.dp, color.copy(alpha = 0.4f)),
        modifier = Modifier.fillMaxWidth(),
    ) {
        Column(
            Modifier
                .background(Brush.verticalGradient(listOf(color.copy(alpha = 0.16f), Color.Transparent)))
                .padding(20.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Surface(shape = CircleShape, color = color, contentColor = Color.White, modifier = Modifier.size(48.dp)) {
                    Box(contentAlignment = Alignment.Center) { Icon(Icons.Default.EmojiEvents, null) }
                }
                Spacer(Modifier.width(12.dp))
                Column(Modifier.weight(1f)) {
                    Text("NOMBRE DEL TORNEO", style = MaterialTheme.typography.labelSmall, color = color)
                    Text(
                        draft.nombre.uppercase().ifBlank { "SIN NOMBRE" },
                        style = MaterialTheme.typography.headlineSmall,
                        color = if (draft.nombre.isBlank()) colores.outline else colores.onSurface,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                }
            }
            OutlinedTextField(
                value = draft.nombre,
                onValueChange = vm::setNombre,
                placeholder = { Text("Ej. Liga Infantil 2026") },
                singleLine = true,
                isError = draft.nombre.isBlank(),
                supportingText = if (draft.nombre.isBlank()) ({ Text("Escribe un nombre para poder guardar") }) else null,
                keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Words, imeAction = ImeAction.Done),
                modifier = Modifier.fillMaxWidth(),
            )
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Dato(Icons.Default.Groups, "${draft.equipos.size}", "equipos", Modifier.weight(1f))
                Dato(Icons.Default.Person, "${draft.equipos.sumOf { it.jugadores.size }}", "jugadores", Modifier.weight(1f))
                Dato(Icons.Default.Schedule, "${draft.horarios.size}", "horarios", Modifier.weight(1f))
            }
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(
                        if (listos == pasos.size) "¡LISTO PARA JUGAR!" else "CONFIGURACIÓN · $listos DE ${pasos.size}",
                        style = MaterialTheme.typography.labelSmall,
                        color = if (listos == pasos.size) color else colores.onSurfaceVariant,
                        modifier = Modifier.weight(1f),
                    )
                }
                LinearProgressIndicator(
                    progress = { listos / pasos.size.toFloat() },
                    color = color,
                    trackColor = colores.outlineVariant,
                    strokeCap = StrokeCap.Round,
                    gapSize = 0.dp,
                    drawStopIndicator = {},
                    modifier = Modifier.fillMaxWidth().height(6.dp),
                )
                Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    pasos.forEach { (nombre, ok) ->
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Icon(
                                if (ok) Icons.Default.CheckCircle else Icons.Default.RadioButtonUnchecked,
                                null,
                                Modifier.size(16.dp),
                                tint = if (ok) color else colores.outline,
                            )
                            Text(
                                nombre,
                                style = MaterialTheme.typography.labelMedium,
                                color = if (ok) colores.onSurface else colores.onSurfaceVariant,
                                modifier = Modifier.padding(start = 4.dp),
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun Dato(icon: ImageVector, valor: String, etiqueta: String, modifier: Modifier = Modifier) {
    Surface(shape = MaterialTheme.shapes.small, color = MaterialTheme.colorScheme.surface, modifier = modifier) {
        Column(Modifier.padding(vertical = 10.dp), horizontalAlignment = Alignment.CenterHorizontally) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Icon(icon, null, Modifier.size(16.dp), tint = MaterialTheme.colorScheme.onSurfaceVariant)
                Text(valor, style = MaterialTheme.typography.titleMedium, modifier = Modifier.padding(start = 4.dp))
            }
            Text(etiqueta.uppercase(), style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
    }
}

private val TorneoStatus.icono: ImageVector
    get() = when (this) {
        TorneoStatus.Activo -> Icons.Default.PlayCircle
        TorneoStatus.Inactivo -> Icons.Default.PauseCircle
        TorneoStatus.Liguilla -> Icons.Default.EmojiEvents
    }

private val TorneoStatus.descripcion: String
    get() = when (this) {
        TorneoStatus.Activo -> "Temporada regular: aparece en Jornada y en la página pública."
        TorneoStatus.Inactivo -> "Pausado u oculto: no se programa ni se muestra."
        TorneoStatus.Liguilla -> "Fase final por eliminación. Mejor iníciala desde la sección Liguilla."
    }

/** Tres tarjetas grandes en lugar de un control pequeño, con lo que significa cada estado. */
@Composable
private fun EstadoSection(draft: TorneoDraft, vm: TorneosViewModel) {
    val colores = MaterialTheme.colorScheme
    SectionCard("Estado") {
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            TorneoStatus.entries.forEach { status ->
                val sel = draft.status == status
                val acento = when (status) {
                    TorneoStatus.Activo -> Color(0xFF10B981)
                    TorneoStatus.Inactivo -> colores.outline
                    TorneoStatus.Liguilla -> colores.tertiary
                }
                val fondo by animateColorAsState(if (sel) acento.copy(alpha = 0.16f) else colores.surfaceContainerLow, label = "estado")
                Surface(
                    onClick = { vm.setStatus(status) },
                    shape = MaterialTheme.shapes.medium,
                    color = fondo,
                    border = BorderStroke(if (sel) 2.dp else 1.dp, if (sel) acento else colores.outlineVariant),
                    modifier = Modifier.weight(1f).heightIn(min = 76.dp),
                ) {
                    Column(
                        Modifier.padding(vertical = 12.dp, horizontal = 6.dp),
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.Center,
                    ) {
                        Icon(status.icono, null, tint = if (sel) acento else colores.onSurfaceVariant)
                        Spacer(Modifier.height(4.dp))
                        Text(
                            status.label.uppercase(),
                            style = MaterialTheme.typography.labelMedium,
                            color = if (sel) colores.onSurface else colores.onSurfaceVariant,
                        )
                    }
                }
            }
        }
        Text(draft.status.descripcion, style = MaterialTheme.typography.bodySmall, color = colores.onSurfaceVariant)
    }
}

/** Atajos para elegir horarios de golpe. */
private enum class AtajoHorario(val label: String, val filtro: (dia: String, hora: String) -> Boolean) {
    Todos("Toda la semana", { _, _ -> true }),
    EntreSemana("Lun a Vie", { dia, _ -> dia != "Sábado" }),
    Sabado("Solo sábado", { dia, _ -> dia == "Sábado" }),
    Tardes("Desde 18:00", { _, hora -> hora >= "18:00" }),
    ;

    fun slots(cancha: Cancha): Set<String> = Horarios.dias.flatMap { dia ->
        cancha.esquema[dia].orEmpty().filter { filtro(dia, it) }.map { Horarios.slotKey(dia, it) }
    }.toSet()
}

/** Toda la semana a la vista: cada día con sus horarios, y atajos para no tocar uno por uno. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun HorariosSection(draft: TorneoDraft, vm: TorneosViewModel, otrosTorneos: List<Torneo>) {
    val colores = MaterialTheme.colorScheme
    val color = colorDe(draft)
    var menuCopiar by remember { mutableStateOf(false) }

    SectionCard(
        title = "Horarios permitidos",
        trailing = {
            Text(
                "${draft.horarios.size} de ${draft.cancha.totalSlots}",
                style = MaterialTheme.typography.labelMedium,
                color = color,
            )
        },
    ) {
        Text(
            "¿Cuándo puede jugar este torneo? Usa un atajo o toca cada horario.",
            style = MaterialTheme.typography.bodySmall,
            color = colores.onSurfaceVariant,
        )
        // ---- Atajos ----
        Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            AtajoHorario.entries.forEach { atajo ->
                val slots = remember(atajo, draft.canchaId) { atajo.slots(draft.cancha) }
                val activo = draft.horarios == slots
                AssistChip(
                    onClick = { vm.setHorarios(slots) },
                    label = { Text(atajo.label) },
                    leadingIcon = if (activo) ({ Icon(Icons.Default.CheckCircle, null, Modifier.size(16.dp), tint = color) }) else null,
                    border = BorderStroke(1.dp, if (activo) color else colores.outlineVariant),
                )
            }
            if (otrosTorneos.isNotEmpty()) {
                Box {
                    AssistChip(
                        onClick = { menuCopiar = true },
                        label = { Text("Copiar de…") },
                        leadingIcon = { Icon(Icons.Default.ContentCopy, null, Modifier.size(16.dp)) },
                    )
                    DropdownMenu(expanded = menuCopiar, onDismissRequest = { menuCopiar = false }) {
                        otrosTorneos.forEach { t ->
                            DropdownMenuItem(
                                leadingIcon = { Box(Modifier.size(10.dp).background(torneoColor(t.id), CircleShape)) },
                                text = { Text("${t.nombre} · ${t.horariosPermitidos.size}") },
                                onClick = { menuCopiar = false; vm.copiarHorariosDe(t.id) },
                            )
                        }
                    }
                }
            }
            if (draft.horarios.isNotEmpty()) {
                AssistChip(
                    onClick = { vm.setHorarios(emptySet()) },
                    label = { Text("Limpiar") },
                    leadingIcon = { Icon(Icons.Default.Close, null, Modifier.size(16.dp)) },
                )
            }
        }
        HorizontalDivider(color = colores.outlineVariant)
        // ---- Semana completa ----
        Horarios.dias.forEach { dia ->
            val slotsDia = draft.cancha.esquema[dia].orEmpty().map { Horarios.slotKey(dia, it) }
            val cuenta = slotsDia.count { it in draft.horarios }
            val todos = cuenta == slotsDia.size
            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(dia.uppercase(), style = MaterialTheme.typography.titleSmall.merge(TeamNameStyle))
                    Text(
                        "  $cuenta/${slotsDia.size}",
                        style = MaterialTheme.typography.labelMedium,
                        color = if (cuenta > 0) color else colores.onSurfaceVariant,
                        modifier = Modifier.weight(1f),
                    )
                    TextButton(onClick = { vm.setHorariosDia(slotsDia, !todos) }, contentPadding = PaddingValues(horizontal = 8.dp)) {
                        Text(if (todos) "Ninguno" else "Todo el día", style = MaterialTheme.typography.labelMedium)
                    }
                }
                FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    slotsDia.forEach { key ->
                        HoraToggle(Horarios.horaDe(key), key in draft.horarios, color) { vm.toggleHorario(key) }
                    }
                }
            }
        }
    }
}

/** Botón compacto de horario; seleccionado se pinta con el color del torneo. */
@Composable
private fun HoraToggle(hora: String, seleccionado: Boolean, color: Color, onClick: () -> Unit) {
    val colores = MaterialTheme.colorScheme
    val fondo by animateColorAsState(if (seleccionado) color else colores.surfaceContainerLow, label = "hora")
    Surface(
        onClick = onClick,
        shape = MaterialTheme.shapes.extraSmall,
        color = fondo,
        contentColor = if (seleccionado) Color.White else colores.onSurfaceVariant,
        border = if (seleccionado) null else BorderStroke(1.dp, colores.outlineVariant),
        modifier = Modifier.width(62.dp).height(38.dp),
    ) {
        Box(contentAlignment = Alignment.Center) {
            Text(hora, style = MaterialTheme.typography.labelLarge, fontWeight = FontWeight.Bold)
        }
    }
}

@Composable
private fun EquiposSection(draft: TorneoDraft, vm: TorneosViewModel, onOpenEquipo: (Int) -> Unit) {
    val colores = MaterialTheme.colorScheme
    val color = colorDe(draft)
    var nuevo by rememberSaveable { mutableStateOf("") }
    var pegarLista by remember { mutableStateOf(false) }
    var renombrar by remember { mutableStateOf<Int?>(null) }
    var quitar by remember { mutableStateOf<Int?>(null) }
    val agregar = { if (vm.agregarEquipo(nuevo)) nuevo = "" }
    val sinPlantilla = draft.equipos.count { it.jugadores.isEmpty() }

    SectionCard(
        title = "Equipos",
        trailing = {
            Text("${draft.equipos.size}", style = MaterialTheme.typography.labelLarge, color = color)
        },
    ) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            OutlinedTextField(
                value = nuevo,
                onValueChange = { nuevo = it },
                placeholder = { Text("Nombre del equipo…") },
                singleLine = true,
                keyboardOptions = KeyboardOptions(
                    capitalization = KeyboardCapitalization.Characters,
                    imeAction = ImeAction.Done,
                ),
                keyboardActions = KeyboardActions(onDone = { agregar() }),
                modifier = Modifier.weight(1f),
            )
            FilledTonalButton(onClick = agregar, enabled = nuevo.isNotBlank(), contentPadding = PaddingValues(16.dp)) {
                Icon(Icons.Default.Add, "Agregar equipo")
            }
        }
        TextButton(onClick = { pegarLista = true }, contentPadding = PaddingValues(horizontal = 4.dp)) {
            Icon(Icons.AutoMirrored.Filled.PlaylistAdd, null, Modifier.size(18.dp))
            Spacer(Modifier.width(6.dp))
            Text("Agregar varios a la vez")
        }
        if (draft.equipos.isEmpty()) {
            Surface(shape = MaterialTheme.shapes.medium, color = colores.surfaceContainer, modifier = Modifier.fillMaxWidth()) {
                Column(Modifier.padding(24.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                    Icon(Icons.Default.Groups, null, Modifier.size(40.dp), tint = colores.outline)
                    Text(
                        "Aún no hay equipos",
                        style = MaterialTheme.typography.titleSmall,
                        modifier = Modifier.padding(top = 8.dp),
                    )
                    Text(
                        "Escribe uno arriba o pega la lista completa con “Agregar varios”.",
                        style = MaterialTheme.typography.bodySmall,
                        color = colores.onSurfaceVariant,
                        textAlign = TextAlign.Center,
                    )
                }
            }
        } else {
            Text(
                buildString {
                    append("Toca un equipo para editar su plantilla. El orden define la siembra de la liguilla.")
                    if (sinPlantilla > 0) append(" $sinPlantilla sin jugadores.")
                },
                style = MaterialTheme.typography.bodySmall,
                color = colores.onSurfaceVariant,
            )
        }
        draft.equipos.forEachIndexed { i, equipo ->
            EquipoFila(
                posicion = i + 1,
                nombre = equipo.nombre,
                jugadores = equipo.jugadores.size,
                color = color,
                puedeSubir = i > 0,
                puedeBajar = i < draft.equipos.lastIndex,
                onClick = { onOpenEquipo(i) },
                onSubir = { vm.moverEquipo(i, -1) },
                onBajar = { vm.moverEquipo(i, 1) },
                onRenombrar = { renombrar = i },
                onQuitar = { if (equipo.jugadores.isEmpty()) vm.eliminarEquipo(i) else quitar = i },
            )
        }
    }

    if (pegarLista) {
        ListaDialog(
            titulo = "Agregar equipos",
            ayuda = "Escribe o pega un equipo por línea (también sirven comas).",
            onConfirm = { texto ->
                val n = vm.agregarEquipos(texto)
                vm.mensaje(if (n == 0) "No se agregaron equipos nuevos" else "Se agregaron $n equipos")
            },
            onDismiss = { pegarLista = false },
        )
    }
    renombrar?.let { idx ->
        draft.equipos.getOrNull(idx)?.let { eq ->
            RenombrarDialog(
                actual = eq.nombre,
                onConfirm = { vm.renombrarEquipo(idx, it) },
                onDismiss = { renombrar = null },
            )
        }
    }
    quitar?.let { idx ->
        draft.equipos.getOrNull(idx)?.let { eq ->
            ConfirmDialog(
                title = "¿Quitar ${eq.nombre}?",
                text = "Tiene ${eq.jugadores.size} jugadores registrados. Se quitará al guardar.",
                confirmLabel = "Quitar",
                destructive = true,
                onConfirm = { vm.eliminarEquipo(idx) },
                onDismiss = { quitar = null },
            )
        }
    }
}

@Composable
private fun EquipoFila(
    posicion: Int,
    nombre: String,
    jugadores: Int,
    color: Color,
    puedeSubir: Boolean,
    puedeBajar: Boolean,
    onClick: () -> Unit,
    onSubir: () -> Unit,
    onBajar: () -> Unit,
    onRenombrar: () -> Unit,
    onQuitar: () -> Unit,
) {
    val colores = MaterialTheme.colorScheme
    var menu by remember { mutableStateOf(false) }
    Surface(
        onClick = onClick,
        shape = MaterialTheme.shapes.medium,
        color = colores.surfaceContainerLow,
        border = BorderStroke(1.dp, colores.outlineVariant),
        modifier = Modifier.fillMaxWidth(),
    ) {
        Row(Modifier.padding(start = 12.dp, top = 10.dp, bottom = 10.dp), verticalAlignment = Alignment.CenterVertically) {
            Surface(shape = CircleShape, color = color.copy(alpha = 0.16f), contentColor = color, modifier = Modifier.size(36.dp)) {
                Box(contentAlignment = Alignment.Center) { Text("$posicion", style = MaterialTheme.typography.labelLarge) }
            }
            Column(Modifier.weight(1f).padding(start = 12.dp)) {
                Text(nombre, style = MaterialTheme.typography.titleMedium.merge(TeamNameStyle), maxLines = 1, overflow = TextOverflow.Ellipsis)
                Text(
                    when (jugadores) {
                        0 -> "Sin jugadores · toca para agregar"
                        1 -> "1 jugador"
                        else -> "$jugadores jugadores"
                    },
                    style = MaterialTheme.typography.labelMedium,
                    color = if (jugadores == 0) colores.tertiary else colores.onSurfaceVariant,
                )
            }
            IconButton(onClick = onSubir, enabled = puedeSubir) { Icon(Icons.Default.KeyboardArrowUp, "Subir") }
            IconButton(onClick = onBajar, enabled = puedeBajar) { Icon(Icons.Default.KeyboardArrowDown, "Bajar") }
            Box {
                IconButton(onClick = { menu = true }) { Icon(Icons.Default.MoreVert, "Opciones del equipo") }
                DropdownMenu(expanded = menu, onDismissRequest = { menu = false }) {
                    DropdownMenuItem(
                        text = { Text("Editar plantilla") },
                        leadingIcon = { Icon(Icons.Default.Person, null) },
                        onClick = { menu = false; onClick() },
                    )
                    DropdownMenuItem(
                        text = { Text("Renombrar") },
                        leadingIcon = { Icon(Icons.Default.Edit, null) },
                        onClick = { menu = false; onRenombrar() },
                    )
                    DropdownMenuItem(
                        text = { Text("Quitar equipo", color = colores.error) },
                        leadingIcon = { Icon(Icons.Default.DeleteOutline, null, tint = colores.error) },
                        onClick = { menu = false; onQuitar() },
                    )
                }
            }
        }
    }
}

/** Caja de texto de varias líneas para pegar una lista de nombres. */
@Composable
private fun ListaDialog(titulo: String, ayuda: String, onConfirm: (String) -> Unit, onDismiss: () -> Unit) {
    var texto by remember { mutableStateOf("") }
    val cuenta = texto.split('\n', ',', ';').count { it.isNotBlank() }
    AlertDialog(
        onDismissRequest = onDismiss,
        icon = { Icon(Icons.AutoMirrored.Filled.PlaylistAdd, null) },
        title = { Text(titulo) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(ayuda, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
                OutlinedTextField(
                    value = texto,
                    onValueChange = { texto = it },
                    placeholder = { Text("TIGRES\nPUMAS\nHALCONES") },
                    keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Characters),
                    minLines = 5,
                    maxLines = 10,
                    modifier = Modifier.fillMaxWidth(),
                )
            }
        },
        confirmButton = {
            TextButton(onClick = { onConfirm(texto); onDismiss() }, enabled = cuenta > 0) {
                Text(if (cuenta > 0) "Agregar $cuenta" else "Agregar")
            }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Cancelar") } },
    )
}

@Composable
private fun RenombrarDialog(actual: String, onConfirm: (String) -> Boolean, onDismiss: () -> Unit) {
    var texto by remember { mutableStateOf(actual) }
    AlertDialog(
        onDismissRequest = onDismiss,
        icon = { Icon(Icons.Default.Edit, null) },
        title = { Text("Renombrar equipo") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedTextField(
                    value = texto,
                    onValueChange = { texto = it },
                    singleLine = true,
                    keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Characters),
                    modifier = Modifier.fillMaxWidth(),
                )
                Text(
                    "Los partidos ya jugados y la jornada publicada conservan el nombre anterior.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        },
        confirmButton = {
            TextButton(
                onClick = { if (onConfirm(texto)) onDismiss() },
                enabled = texto.isNotBlank() && texto.trim().uppercase() != actual,
            ) { Text("Guardar") }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Cancelar") } },
    )
}

@Composable
private fun LiguillaSection(torneo: Torneo, hayCambios: Boolean, vm: TorneosViewModel) {
    var dialogoInicio by remember { mutableStateOf(false) }
    var avancePendiente by remember { mutableStateOf<Liguilla.Avance?>(null) }
    val config = torneo.configLiguilla
    val enLiguilla = torneo.status == TorneoStatus.Liguilla

    SectionCard(title = "Liguilla", trailing = { StatusChip(torneo.status) }) {
        if (enLiguilla && config != null) {
            if (config.campeon != null) {
                Text("🏆 CAMPEÓN", style = MaterialTheme.typography.labelLarge, color = MaterialTheme.colorScheme.tertiary)
                Text(config.campeon, style = MaterialTheme.typography.headlineSmall.merge(TeamNameStyle))
            } else {
                Text(config.rondaActual.uppercase(), style = MaterialTheme.typography.headlineSmall)
            }
            config.rondas[config.rondaActual]?.partidos.orEmpty().forEach { cruce ->
                val ganador = Liguilla.ganadorDe(torneo, cruce)
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(
                        cruce.local,
                        style = MaterialTheme.typography.bodyMedium.merge(TeamNameStyle),
                        color = if (ganador == cruce.local) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurface,
                        modifier = Modifier.weight(1f),
                    )
                    Text("vs", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    Text(
                        cruce.visitante,
                        style = MaterialTheme.typography.bodyMedium.merge(TeamNameStyle),
                        color = if (ganador == cruce.visitante) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurface,
                        modifier = Modifier.weight(1f).padding(start = 12.dp),
                    )
                }
            }
            val esperando = Liguilla.equiposEsperando(config)
            if (esperando.isNotEmpty()) {
                Text(
                    "Pasan directo: ${esperando.joinToString(", ")}",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        } else {
            Text(
                "Cuando termine la temporada regular, inicia la liguilla con los primeros equipos de la lista.",
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
        if (hayCambios) {
            Text(
                "Guarda los cambios antes de operar la liguilla.",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.tertiary,
            )
        }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            OutlinedButton(onClick = { dialogoInicio = true }, enabled = !enLiguilla && !hayCambios) {
                Icon(Icons.Default.EmojiEvents, null, Modifier.size(18.dp))
                Spacer(Modifier.width(8.dp))
                Text("Iniciar")
            }
            Button(
                onClick = {
                    when (val avance = vm.prepararAvance(torneo)) {
                        is Liguilla.Avance.Error -> vm.mensaje(avance.mensaje)
                        else -> avancePendiente = avance
                    }
                },
                enabled = enLiguilla && config?.campeon == null && !hayCambios,
            ) {
                Icon(Icons.Default.KeyboardDoubleArrowRight, null, Modifier.size(18.dp))
                Spacer(Modifier.width(8.dp))
                Text("Avanzar ronda")
            }
        }
    }

    if (dialogoInicio) {
        IniciarLiguillaDialog(
            torneo = torneo,
            onConfirm = { vm.iniciarLiguilla(torneo, it) },
            onDismiss = { dialogoInicio = false },
        )
    }

    when (val avance = avancePendiente) {
        is Liguilla.Avance.Listo -> {
            val ronda = avance.config.rondas[avance.siguiente]
            val esperando = Liguilla.equiposEsperando(avance.config)
            ConfirmDialog(
                title = "¿Avanzar a ${avance.siguiente}?",
                text = buildString {
                    append(ronda?.partidos.orEmpty().joinToString("\n") { "${it.local} vs ${it.visitante}" })
                    if (esperando.isNotEmpty()) append("\n\nPasan directo: ${esperando.joinToString(", ")}")
                },
                confirmLabel = "Avanzar",
                icon = Icons.Default.KeyboardDoubleArrowRight,
                onConfirm = { vm.confirmarAvance(torneo, avance.config, "Avanzado a ${avance.siguiente}") },
                onDismiss = { avancePendiente = null },
            )
        }
        is Liguilla.Avance.Campeon -> ConfirmDialog(
            title = "¿Cerrar la liguilla?",
            text = "Campeón: ${avance.campeon}",
            confirmLabel = "Cerrar",
            icon = Icons.Default.EmojiEvents,
            onConfirm = { vm.confirmarAvance(torneo, avance.config, "¡${avance.campeon} es campeón! 🏆") },
            onDismiss = { avancePendiente = null },
        )
        else -> Unit
    }
}

@Composable
private fun IniciarLiguillaDialog(torneo: Torneo, onConfirm: (Int) -> Unit, onDismiss: () -> Unit) {
    val maximo = minOf(torneo.equipos.size, Liguilla.MAX_EQUIPOS)
    var cantidad by remember { mutableIntStateOf(minOf(8, maximo)) }
    val posible = maximo >= Liguilla.MIN_EQUIPOS
    AlertDialog(
        onDismissRequest = onDismiss,
        icon = { Icon(Icons.Default.EmojiEvents, null, tint = MaterialTheme.colorScheme.tertiary) },
        title = { Text("Iniciar liguilla") },
        text = {
            Column {
                Text(
                    "${torneo.nombre} · ${torneo.equipos.size} equipos",
                    style = MaterialTheme.typography.labelLarge,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                Spacer(Modifier.height(16.dp))
                if (!posible) {
                    Text("Se necesitan al menos ${Liguilla.MIN_EQUIPOS} equipos.")
                } else {
                    Text("Equipos clasificados", style = MaterialTheme.typography.labelMedium)
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        IconButton(onClick = { cantidad-- }, enabled = cantidad > Liguilla.MIN_EQUIPOS) {
                            Icon(Icons.Default.Remove, "Menos equipos")
                        }
                        Text(
                            "$cantidad",
                            style = MaterialTheme.typography.headlineMedium,
                            modifier = Modifier.padding(horizontal = 16.dp),
                        )
                        IconButton(onClick = { cantidad++ }, enabled = cantidad < maximo) {
                            Icon(Icons.Default.Add, "Más equipos")
                        }
                    }
                    Text(
                        "Del 1º al ${cantidad}º de la lista. ${Liguilla.descripcion(cantidad)}.",
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            }
        },
        confirmButton = {
            TextButton(onClick = { onConfirm(cantidad); onDismiss() }, enabled = posible) { Text("Comenzar") }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Cancelar") } },
    )
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun JugadoresSheet(equipoIndex: Int, draft: TorneoDraft, vm: TorneosViewModel, onDismiss: () -> Unit) {
    val equipo = draft.equipos[equipoIndex]
    val color = colorDe(draft)
    val jugadoresVm: JugadoresViewModel = viewModel()
    val coleccion by jugadoresVm.state.collectAsStateWithLifecycle()
    // Jugador sin vincular (plantillas viejas) que se está buscando en la colección
    var vincular by remember { mutableStateOf<Int?>(null) }
    // Quien ya está en este u otro equipo del torneo no se puede volver a elegir
    val ocupados = draft.equipos.flatMap { eq ->
        eq.jugadores.mapNotNull { j -> j.jugadorId?.let { it to if (eq == equipo) "Ya está aquí" else "En ${eq.nombre}" } }
    }.toMap()

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
    ) {
        Column(Modifier.fillMaxWidth().navigationBarsPadding().imePadding().padding(horizontal = 24.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Surface(shape = CircleShape, color = color, contentColor = Color.White, modifier = Modifier.size(44.dp)) {
                    Box(contentAlignment = Alignment.Center) { Text("${equipoIndex + 1}", style = MaterialTheme.typography.titleMedium) }
                }
                Column(Modifier.padding(start = 12.dp)) {
                    Text(equipo.nombre, style = MaterialTheme.typography.headlineSmall)
                    Text(
                        "PLANTILLA · ${equipo.jugadores.size} JUGADORES",
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            }
            Spacer(Modifier.height(16.dp))
            BuscadorJugadores(
                onSeleccionar = { vm.agregarJugador(equipoIndex, it) },
                ocupados = ocupados,
                vm = jugadoresVm,
            )
            Spacer(Modifier.height(8.dp))
            LazyColumn(Modifier.fillMaxWidth().height(300.dp)) {
                if (equipo.jugadores.isEmpty()) {
                    item {
                        Text(
                            "Sin jugadores registrados. Busca por nombre; si no existe, créalo con su fecha de nacimiento.",
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            modifier = Modifier.padding(vertical = 24.dp),
                        )
                    }
                }
                itemsIndexed(equipo.jugadores) { j, jugador ->
                    val registro = coleccion.porId(jugador.jugadorId)
                    ListItem(
                        leadingContent = {
                            Surface(shape = CircleShape, color = color.copy(alpha = 0.16f), contentColor = color, modifier = Modifier.size(32.dp)) {
                                Box(contentAlignment = Alignment.Center) { Text("${j + 1}", style = MaterialTheme.typography.labelMedium) }
                            }
                        },
                        headlineContent = { Text(jugador.nombre, fontWeight = FontWeight.Bold) },
                        supportingContent = {
                            when {
                                jugador.jugadorId == null -> Text(
                                    "Sin vincular · toca para buscarlo o crearlo",
                                    color = MaterialTheme.colorScheme.tertiary,
                                )
                                registro != null -> Text(
                                    listOf(registro.textoNacimiento(), registro.resumenPartidos()).filter { it.isNotEmpty() }.joinToString(" · "),
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis,
                                )
                            }
                        },
                        trailingContent = {
                            IconButton(onClick = { vm.eliminarJugador(equipoIndex, j) }) {
                                Icon(Icons.Default.Close, "Quitar jugador")
                            }
                        },
                        modifier = if (jugador.jugadorId == null) Modifier.clickable { vincular = j } else Modifier,
                    )
                }
            }
            Button(onClick = onDismiss, modifier = Modifier.fillMaxWidth().padding(vertical = 16.dp).height(52.dp)) {
                Text("Listo")
            }
        }
    }

    vincular?.let { j ->
        equipo.jugadores.getOrNull(j)?.let { jugador ->
            AlertDialog(
                onDismissRequest = { vincular = null },
                icon = { Icon(Icons.Default.Link, null) },
                title = { Text("Vincular ${jugador.nombre}") },
                text = {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text(
                            "Elige su registro en la base de jugadores (o créalo) para que acumule estadísticas.",
                            style = MaterialTheme.typography.bodyMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                        BuscadorJugadores(
                            onSeleccionar = { if (vm.vincularJugador(equipoIndex, j, it)) vincular = null },
                            ocupados = ocupados,
                            textoInicial = jugador.nombre,
                            vm = jugadoresVm,
                        )
                    }
                },
                confirmButton = {},
                dismissButton = { TextButton(onClick = { vincular = null }) { Text("Cancelar") } },
            )
        }
    }
}

/** El torneo se acerca al límite de tamaño de un documento de Firestore (ver TamanoTorneo). */
@Composable
private fun AvisoTamano(texto: String) {
    Card(
        colors = CardDefaults.cardColors(
            containerColor = MaterialTheme.colorScheme.errorContainer,
            contentColor = MaterialTheme.colorScheme.onErrorContainer,
        ),
        modifier = Modifier.fillMaxWidth(),
    ) {
        Row(Modifier.padding(16.dp), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            Icon(Icons.Default.Warning, contentDescription = null)
            Text(texto, style = MaterialTheme.typography.bodyMedium)
        }
    }
}
