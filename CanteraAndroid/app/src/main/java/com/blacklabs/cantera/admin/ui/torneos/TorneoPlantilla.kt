package com.blacklabs.cantera.admin.ui.torneos

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Link
import androidx.compose.material3.AlertDialog
import com.blacklabs.cantera.admin.ui.components.Button
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.ListItem
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.blacklabs.cantera.admin.ui.jugadores.BuscadorJugadores
import com.blacklabs.cantera.admin.ui.jugadores.JugadoresViewModel
import com.blacklabs.cantera.admin.ui.jugadores.resumenPartidos
import com.blacklabs.cantera.admin.ui.jugadores.textoNacimiento
import com.blacklabs.cantera.admin.ui.components.AltoBotonGrande
import androidx.compose.runtime.getValue
import androidx.compose.runtime.setValue

@OptIn(ExperimentalMaterial3Api::class)
@Composable
internal fun JugadoresSheet(equipoIndex: Int, draft: TorneoDraft, vm: TorneosViewModel, onDismiss: () -> Unit) {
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
                            "Sin jugadores registrados. Busca por nombre; si no existe, créalo con su año de nacimiento.",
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
                                Icon(Icons.Default.Close, "Quitar a ${jugador.nombre}", tint = MaterialTheme.colorScheme.error)
                            }
                        },
                        modifier = if (jugador.jugadorId == null) Modifier.clickable { vincular = j } else Modifier,
                    )
                }
            }
            Button(onClick = onDismiss, modifier = Modifier.fillMaxWidth().padding(vertical = 16.dp).height(AltoBotonGrande)) {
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
