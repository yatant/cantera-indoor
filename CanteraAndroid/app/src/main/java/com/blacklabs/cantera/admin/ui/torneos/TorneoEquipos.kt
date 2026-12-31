package com.blacklabs.cantera.admin.ui.torneos

import com.blacklabs.cantera.admin.ui.components.Escudo
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.draw.clip
import androidx.compose.foundation.clickable
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.PlaylistAdd
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.DeleteOutline
import androidx.compose.material.icons.filled.Edit
import androidx.compose.material.icons.filled.Groups
import androidx.compose.material.icons.filled.KeyboardArrowDown
import androidx.compose.material.icons.filled.KeyboardArrowUp
import androidx.compose.material.icons.filled.MoreVert
import androidx.compose.material.icons.filled.Person
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.blacklabs.cantera.admin.ui.components.ConfirmDialog
import com.blacklabs.cantera.admin.ui.components.SectionCard
import com.blacklabs.cantera.admin.ui.theme.TeamNameStyle

@Composable
internal fun EquiposSection(draft: TorneoDraft, vm: TorneosViewModel, onOpenEquipo: (Int) -> Unit) {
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
                    append("Toca un equipo para editar su plantilla." + if (draft.esCorto) "" else " El orden define la siembra de la liguilla.")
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
internal fun EquipoFila(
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
            // Escudo de color del equipo (igual que en la web)
            Escudo(nombre, ancho = 28.dp, modifier = Modifier.padding(start = 10.dp))
            Column(Modifier.weight(1f).padding(start = 12.dp)) {
                Text(nombre, style = MaterialTheme.typography.titleMedium.merge(TeamNameStyle), maxLines = 1, overflow = TextOverflow.Ellipsis)
                Text(
                    when (jugadores) {
                        0 -> "Sin jugadores"
                        1 -> "1 jugador"
                        else -> "$jugadores jugadores"
                    },
                    style = MaterialTheme.typography.labelMedium,
                    color = if (jugadores == 0) colores.tertiary else colores.onSurfaceVariant,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
            }
            // Subir y bajar apilados: dejan más espacio para el nombre del equipo
            Column(Modifier.padding(start = 4.dp)) {
                FlechaOrden(Icons.Default.KeyboardArrowUp, "Subir", puedeSubir, onSubir)
                FlechaOrden(Icons.Default.KeyboardArrowDown, "Bajar", puedeBajar, onBajar)
            }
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

@Composable
private fun FlechaOrden(icono: ImageVector, descripcion: String, habilitada: Boolean, onClick: () -> Unit) {
    val colores = MaterialTheme.colorScheme
    Box(
        Modifier
            .size(width = 40.dp, height = 26.dp)
            .clip(CircleShape)
            .clickable(enabled = habilitada, role = Role.Button, onClickLabel = descripcion, onClick = onClick),
        contentAlignment = Alignment.Center,
    ) {
        Icon(icono, descripcion, Modifier.size(22.dp), tint = if (habilitada) colores.onSurfaceVariant else colores.outlineVariant)
    }
}

/** Caja de texto de varias líneas para pegar una lista de nombres. */
@Composable
internal fun ListaDialog(titulo: String, ayuda: String, onConfirm: (String) -> Unit, onDismiss: () -> Unit) {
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
internal fun RenombrarDialog(actual: String, onConfirm: (String) -> Boolean, onDismiss: () -> Unit) {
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
