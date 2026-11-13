package com.blacklabs.cantera.admin.ui.jornada

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.ArrowDropDown
import androidx.compose.material.icons.filled.DeleteOutline
import androidx.compose.material.icons.filled.Edit
import androidx.compose.material.icons.filled.Lightbulb
import androidx.compose.material.icons.filled.Link
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedCard
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.blacklabs.cantera.admin.data.Canchas
import com.blacklabs.cantera.admin.data.GrupoLigado
import com.blacklabs.cantera.admin.data.MiembroLigado
import com.blacklabs.cantera.admin.domain.EquiposLigados
import com.blacklabs.cantera.admin.ui.components.ConfirmDialog

/**
 * Equipos ligados entre canchas: comparten jugadores y no deben jugar a la misma hora. El admin los
 * liga a mano (los nombres no tienen que coincidir); la app solo sugiere. Igual que el diálogo
 * «Equipos ligados» de la Jornada en el panel web.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
internal fun EquiposLigadosSheet(
    state: JornadaUiState,
    onGuardar: (GrupoLigado, onError: (String) -> Unit, onDone: () -> Unit) -> Unit,
    onBorrar: (GrupoLigado, onError: (String) -> Unit) -> Unit,
    onDismiss: () -> Unit,
) {
    var editando by remember { mutableStateOf<GrupoLigado?>(null) }
    var borrar by remember { mutableStateOf<GrupoLigado?>(null) }
    var errorLista by remember { mutableStateOf<String?>(null) }
    var errorGrupo by remember { mutableStateOf<String?>(null) }
    val sugerencias = remember(state.torneosTodas, state.grupos) { EquiposLigados.sugerencias(state.torneosTodas, state.grupos) }

    ModalBottomSheet(onDismissRequest = onDismiss, sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)) {
        Column(
            Modifier.fillMaxWidth().navigationBarsPadding().verticalScroll(rememberScrollState()).padding(horizontal = 20.dp, vertical = 8.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Text("Equipos ligados", style = MaterialTheme.typography.titleLarge)
            Text(
                "Equipos de distintas canchas que comparten jugadores. El autogenerador nunca los pone a la misma hora " +
                    "y te avisa si tú lo haces a mano.",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            errorLista?.let { Text(it, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.error) }
            if (state.puedeLigar) {
                FilledTonalButton(onClick = { errorGrupo = null; editando = GrupoLigado("", "", emptyList()) }, modifier = Modifier.fillMaxWidth()) {
                    Icon(Icons.Default.Add, null, Modifier.size(18.dp))
                    Spacer(Modifier.width(6.dp))
                    Text("Ligar equipos")
                }
            }
            if (state.grupos.isEmpty()) {
                Text("Todavía no hay equipos ligados.", style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            state.grupos.forEach { g ->
                OutlinedCard(Modifier.fillMaxWidth()) {
                    Row(Modifier.padding(start = 14.dp, top = 8.dp, bottom = 8.dp, end = 4.dp), verticalAlignment = Alignment.CenterVertically) {
                        Icon(Icons.Default.Link, null, Modifier.size(20.dp), tint = MaterialTheme.colorScheme.primary)
                        Column(Modifier.weight(1f).padding(start = 10.dp)) {
                            Text(g.nombre, style = MaterialTheme.typography.titleSmall)
                            Text(textoMiembros(g.miembros), style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                        if (state.puedeLigar) {
                            IconButton(onClick = { errorGrupo = null; editando = g }) { Icon(Icons.Default.Edit, "Editar") }
                            IconButton(onClick = { borrar = g }) { Icon(Icons.Default.DeleteOutline, "Quitar", tint = MaterialTheme.colorScheme.error) }
                        }
                    }
                }
            }
            if (state.puedeLigar && sugerencias.isNotEmpty()) {
                SeccionTitulo("Sugerencias")
                Text(
                    "Equipos que comparten jugadores o se llaman igual. Revisa antes de ligarlos.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                sugerencias.forEach { sug ->
                    OutlinedCard(Modifier.fillMaxWidth()) {
                        Row(Modifier.padding(start = 14.dp, top = 8.dp, bottom = 8.dp, end = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                            Icon(Icons.Default.Lightbulb, null, Modifier.size(20.dp), tint = MaterialTheme.colorScheme.tertiary)
                            Column(Modifier.weight(1f).padding(start = 10.dp)) {
                                Text(textoMiembros(sug.miembros), style = MaterialTheme.typography.titleSmall)
                                Text(sug.motivo, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            }
                            TextButton(onClick = { errorGrupo = null; editando = GrupoLigado("", sug.miembros.first().equipo, sug.miembros) }) { Text("Ligar") }
                        }
                    }
                }
            }
            Spacer(Modifier.size(8.dp))
        }
    }

    editando?.let { g ->
        GrupoLigadoDialog(
            grupo = g,
            equiposPorCancha = remember(state.torneosTodas) {
                Canchas.todas.associate { c ->
                    c.id to state.torneosTodas.filter { it.canchaId == c.id }.flatMap { t -> t.equipos.map { it.nombre } }
                        .distinctBy { EquiposLigados.clave(it) }.sortedBy { it.lowercase() }
                }
            },
            error = errorGrupo,
            onGuardar = { nuevo -> errorGrupo = null; onGuardar(nuevo, { errorGrupo = it }) { editando = null } },
            onDismiss = { editando = null },
        )
    }
    borrar?.let { g ->
        ConfirmDialog(
            title = "¿Quitar «${g.nombre}»?",
            text = "Estos equipos dejarán de estar ligados: ${textoMiembros(g.miembros)}.",
            confirmLabel = "Quitar",
            destructive = true,
            onConfirm = { errorLista = null; onBorrar(g) { errorLista = it } },
            onDismiss = { borrar = null },
        )
    }
}

private fun textoMiembros(miembros: List<MiembroLigado>) =
    miembros.joinToString(" · ") { "${Canchas.de(it.canchaId).corto}: ${it.equipo}" }

/** Nombre del grupo y un equipo por cancha (o ninguno). */
@Composable
private fun GrupoLigadoDialog(
    grupo: GrupoLigado,
    equiposPorCancha: Map<String, List<String>>,
    /** Por qué no se guardó (validación o Firestore), dentro del diálogo para que se vea. */
    error: String?,
    onGuardar: (GrupoLigado) -> Unit,
    onDismiss: () -> Unit,
) {
    var nombre by remember { mutableStateOf(grupo.nombre) }
    val elegidos = remember { mutableStateMapOf<String, String>().apply { grupo.miembros.forEach { put(it.canchaId, it.equipo) } } }
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(if (grupo.id.isBlank()) "Ligar equipos" else "Editar equipos ligados") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                OutlinedTextField(
                    value = nombre,
                    onValueChange = { if (it.length <= 60) nombre = it },
                    label = { Text("Nombre del grupo") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth(),
                )
                Canchas.todas.forEach { c ->
                    SelectorEquipo(
                        titulo = c.corto,
                        equipos = equiposPorCancha[c.id].orEmpty(),
                        elegido = elegidos[c.id],
                        onElegir = { if (it == null) elegidos.remove(c.id) else elegidos[c.id] = it },
                    )
                }
                Text(
                    "Elige el equipo de al menos dos canchas. No tienen que llamarse igual.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                error?.let { Text(it, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.error) }
            }
        },
        confirmButton = {
            TextButton(onClick = {
                val miembros = Canchas.todas.mapNotNull { c -> elegidos[c.id]?.let { MiembroLigado(c.id, it) } }
                onGuardar(grupo.copy(nombre = nombre.trim(), miembros = miembros))
            }) { Text("Guardar") }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Cancelar") } },
    )
}

@Composable
private fun SelectorEquipo(titulo: String, equipos: List<String>, elegido: String?, onElegir: (String?) -> Unit) {
    var abierto by remember { mutableStateOf(false) }
    Column {
        SeccionTitulo(titulo)
        Box {
            OutlinedButton(onClick = { abierto = true }, modifier = Modifier.fillMaxWidth()) {
                Text(elegido ?: "Ninguno", modifier = Modifier.weight(1f), maxLines = 1, overflow = TextOverflow.Ellipsis)
                Icon(Icons.Default.ArrowDropDown, null)
            }
            DropdownMenu(expanded = abierto, onDismissRequest = { abierto = false }) {
                DropdownMenuItem(text = { Text("Ninguno") }, onClick = { abierto = false; onElegir(null) })
                if (equipos.isEmpty()) {
                    DropdownMenuItem(text = { Text("Sin torneos activos en esta cancha") }, enabled = false, onClick = {})
                }
                equipos.forEach { e -> DropdownMenuItem(text = { Text(e) }, onClick = { abierto = false; onElegir(e) }) }
            }
        }
    }
}
