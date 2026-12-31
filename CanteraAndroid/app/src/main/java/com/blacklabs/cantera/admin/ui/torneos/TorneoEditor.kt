package com.blacklabs.cantera.admin.ui.torneos

import androidx.compose.foundation.clickable
import kotlinx.coroutines.launch
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.foundation.relocation.bringIntoViewRequester
import androidx.compose.foundation.relocation.BringIntoViewRequester
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.expandVertically
import androidx.compose.animation.shrinkVertically
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.Undo
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Gavel
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.DeleteOutline
import androidx.compose.material.icons.filled.EmojiEvents
import androidx.compose.material.icons.filled.Groups
import androidx.compose.material.icons.filled.Person
import androidx.compose.material.icons.filled.RadioButtonUnchecked
import androidx.compose.material.icons.filled.Save
import androidx.compose.material.icons.filled.Schedule
import com.blacklabs.cantera.admin.ui.components.Button
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.blacklabs.cantera.admin.data.Horarios
import com.blacklabs.cantera.admin.ui.components.ConfirmDialog
import com.blacklabs.cantera.admin.ui.theme.torneoColor
import com.blacklabs.cantera.admin.ui.components.AltoBotonGrande
import com.blacklabs.cantera.admin.ui.components.BarraSuperior
import com.blacklabs.cantera.admin.ui.components.imePaddingVisible
import androidx.compose.runtime.getValue
import androidx.compose.runtime.setValue

/** Color del torneo que se está editando; uno nuevo usa el color principal hasta guardarse. */
@Composable
internal fun colorDe(draft: TorneoDraft): Color = draft.id?.let { torneoColor(it) } ?: MaterialTheme.colorScheme.primary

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
            BarraSuperior(
                titulo = if (draft.esNuevo) "Nuevo torneo" else "Editar torneo",
                onAtras = if (mostrarAtras) onBack else null,
            ) {
                if (!draft.esNuevo) {
                    IconButton(onClick = { confirmarBorrado = true }) { Icon(Icons.Default.DeleteOutline, "Eliminar torneo", tint = MaterialTheme.colorScheme.error) }
                }
            }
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
        BoxWithConstraints(Modifier.fillMaxSize().padding(padding).imePaddingVisible()) {
            val ancho = maxWidth >= 720.dp
            // Tocar un paso pendiente lleva a su sección (en el panel, los enlaces de la lista de pasos)
            val aNombre = remember { BringIntoViewRequester() }
            val aHorarios = remember { BringIntoViewRequester() }
            val aEquipos = remember { BringIntoViewRequester() }
            val scopePasos = rememberCoroutineScope()
            val irAPaso: (String) -> Unit = { paso ->
                scopePasos.launch { when (paso) { "Nombre" -> aNombre; "Horarios", "Calendario", "Publicado" -> aHorarios; else -> aEquipos }.bringIntoView() }
            }
            val izquierda: @Composable () -> Unit = {
                state.avisoTamano?.let { AvisoTamano(it) }
                EncabezadoTorneo(draft, vm, onPaso = irAPaso)
                Box(Modifier.bringIntoViewRequester(aNombre)) { EstadoSection(draft, state.torneoEditado, vm) }
                TipoSection(draft, state.tipoFijo, vm)
                if (draft.esCorto) {
                    SorteoSection(state, draft, vm)
                    HorariosCortoSection(state, draft, vm)
                    Box(Modifier.bringIntoViewRequester(aHorarios)) { CalendarioCortoSection(state, draft, vm) }
                    ResultadosCortoSection(state, draft, vm)
                }
                CobranzaSection(draft, vm)
                if (!draft.esCorto) {
                    Box(Modifier.bringIntoViewRequester(aHorarios)) { HorariosSection(draft, vm, otrosTorneos) }
                    state.torneoEditado?.let { LiguillaSection(it, state.hayCambios, vm) }
                }
                state.torneoEditado?.let { JuegoLimpioSection(it) }
            }
            val derecha: @Composable () -> Unit = {
                Box(Modifier.bringIntoViewRequester(aEquipos)) { EquiposSection(draft, vm, onOpenEquipo = { equipoAbierto = it }) }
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

    // Jugador que no cumple la elegibilidad: solo se agrega si el admin lo autoriza (queda en la bitácora)
    state.pendienteForzar?.let { p ->
        ConfirmDialog(
            title = "¿Autorizar de todos modos?",
            text = "${p.texto}. Si lo autorizas, quedará registrado en la bitácora con tu nombre.",
            confirmLabel = "Autorizar",
            icon = Icons.Default.Gavel,
            onConfirm = vm::forzar,
            onDismiss = vm::descartarForzar,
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
                    OutlinedButton(onClick = onDescartar, enabled = hayCambios && !guardando, modifier = Modifier.height(AltoBotonGrande)) {
                        Icon(Icons.AutoMirrored.Filled.Undo, null, Modifier.size(18.dp))
                        Spacer(Modifier.width(6.dp))
                        Text("Descartar")
                    }
                }
                Button(
                    onClick = onGuardar,
                    enabled = puedeGuardar,
                    colors = androidx.compose.material3.ButtonDefaults.buttonColors(containerColor = color),
                    modifier = Modifier.weight(1f).height(AltoBotonGrande),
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
private fun EncabezadoTorneo(draft: TorneoDraft, vm: TorneosViewModel, onPaso: (String) -> Unit = {}) {
    val colores = MaterialTheme.colorScheme
    val color = colorDe(draft)
    val conPlantillas = draft.equipos.isNotEmpty() && draft.equipos.all { it.jugadores.isNotEmpty() }
    val pasos = if (draft.esCorto) listOf(
        "Nombre" to draft.nombre.isNotBlank(),
        "Equipos" to (com.blacklabs.cantera.admin.domain.TorneoCorto.errorEquipos(draft.tipo, draft.equipos.size) == null),
        "Plantillas" to conPlantillas,
        "Calendario" to draft.corto.partidos.isNotEmpty(),
        "Publicado" to draft.corto.publicado,
    ) else listOf(
        "Nombre" to draft.nombre.isNotBlank(),
        "Horarios" to draft.horarios.isNotEmpty(),
        "2+ equipos" to (draft.equipos.size >= 2),
        "Plantillas" to conPlantillas,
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
                Dato(Icons.Default.Schedule, "${if (draft.esCorto) draft.corto.horarios.size else draft.horarios.size}", "horarios", Modifier.weight(1f))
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
                // Si no caben en una línea, bajan a la siguiente (antes se cortaba "Plantillas")
                FlowRow(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    pasos.forEach { (nombre, ok) ->
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            modifier = if (ok) Modifier else Modifier.clickable(onClickLabel = "Ir a $nombre") { onPaso(nombre) },
                        ) {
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
