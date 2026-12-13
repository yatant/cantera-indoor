package com.blacklabs.cantera.admin.ui.jugadores

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.CallMerge
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.WarningAmber
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Icon
import androidx.compose.material3.RadioButton
import androidx.compose.material3.TextButton
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.BorderStroke
import androidx.compose.ui.Alignment
import androidx.compose.ui.semantics.Role
import androidx.compose.material3.Card
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.blacklabs.cantera.admin.data.Jugador
import com.blacklabs.cantera.admin.domain.DuplicadosJugadores
import com.blacklabs.cantera.admin.domain.UnificarJugadores
import com.blacklabs.cantera.admin.ui.components.Avatar
import com.blacklabs.cantera.admin.ui.components.ChipAccion
import com.blacklabs.cantera.admin.ui.components.ChipFiltro
import com.blacklabs.cantera.admin.ui.components.EmptyState
import com.blacklabs.cantera.admin.ui.theme.Amber500
import com.blacklabs.cantera.admin.ui.theme.Rojo600

/**
 * Jugadores · Posibles duplicados: parejas que pueden ser la misma persona. Sale de la lista que ya se
 * descargó (resumen/jugadores_0..3): no cuesta lecturas extra. Tocar un jugador abre su edición; «Unificar»
 * junta las dos fichas en una ([onUnificar] recibe la que se queda y la que se quita).
 * Espejo de admin/jugadores/duplicados (panel).
 */
@Composable
fun JugadoresDuplicados(
    jugadores: List<Jugador>,
    onEditar: (Jugador) -> Unit,
    modifier: Modifier = Modifier,
    unificando: Boolean = false,
    onUnificar: (queda: Jugador, quita: Jugador, onListo: () -> Unit) -> Unit = { _, _, _ -> },
) {
    var unir by remember { mutableStateOf<DuplicadosJugadores.Pareja?>(null) }
    unir?.let { p ->
        UnificarDialog(p, unificando, onDismiss = { if (!unificando) unir = null }) { queda, quita -> onUnificar(queda, quita) { unir = null } }
    }
    val parejas = remember(jugadores) { DuplicadosJugadores.posibles(jugadores) }
    var fuerza by rememberSaveable { mutableIntStateOf(0) }
    var limite by rememberSaveable { mutableIntStateOf(100) }
    val filtradas = remember(parejas, fuerza) { if (fuerza == 0) parejas else parejas.filter { it.fuerza == fuerza } }

    LazyColumn(modifier = modifier, contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        item {
            Text(
                "Jugadores que pueden ser la misma persona. Toca uno para corregir su nombre o año, o usa «Unificar» si son la misma persona.",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
        item {
            LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                item { ChipFiltro(fuerza == 0, { fuerza = 0; limite = 100 }, { Text("Todos (${parejas.size})") }) }
                items(listOf(3, 2, 1)) { f ->
                    ChipFiltro(fuerza == f, { fuerza = f; limite = 100 }, { Text("${DuplicadosJugadores.FUERZAS[f]} (${parejas.count { it.fuerza == f }})") })
                }
            }
        }
        if (filtradas.isEmpty()) {
            item { EmptyState(Icons.Default.CheckCircle, "No encontramos jugadores repetidos") }
        }
        items(filtradas.take(limite), key = { it.a.id + "|" + it.b.id }) { p -> ParejaCard(p, onEditar) { unir = p } }
        if (filtradas.size > limite) {
            item { OutlinedButton(onClick = { limite += 100 }, modifier = Modifier.fillMaxWidth()) { Text("Ver más (${filtradas.size - limite})") } }
        }
    }
}

@Composable
private fun ParejaCard(p: DuplicadosJugadores.Pareja, onEditar: (Jugador) -> Unit, onUnir: () -> Unit) {
    val color = when (p.fuerza) { 3 -> Rojo600; 2 -> Amber500; else -> MaterialTheme.colorScheme.onSurfaceVariant }
    Card(Modifier.fillMaxWidth()) {
        Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                Surface(color = color.copy(alpha = .14f), shape = RoundedCornerShape(99.dp)) {
                    Text(DuplicadosJugadores.FUERZAS[p.fuerza].orEmpty(), color = color, fontWeight = FontWeight.ExtraBold,
                        style = MaterialTheme.typography.labelSmall, modifier = Modifier.padding(horizontal = 9.dp, vertical = 3.dp))
                }
                Text(p.motivo, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.weight(1f))
                ChipAccion(onClick = onUnir, label = { Text("Unificar") }, leadingIcon = { Icon(Icons.Default.CallMerge, null, Modifier.size(18.dp)) })
            }
            listOf(p.a, p.b).forEach { j -> JugadorDePareja(j) { onEditar(j) } }
        }
    }
}

@Composable
private fun JugadorDePareja(j: Jugador, onClick: () -> Unit) {
    Surface(color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = .6f), shape = RoundedCornerShape(12.dp), modifier = Modifier.fillMaxWidth().clickable(onClick = onClick)) {
        Row(Modifier.padding(10.dp), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            Avatar(j.nombre)
            Column {
                Text(j.nombre, fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                Text("${j.anioNacimiento ?: "Sin año"} · ${j.partidos} PJ · ${j.goles} goles", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
        }
    }
}

/** Elegir la ficha que se queda y confirmar. Mismo texto que el diálogo del panel. */
@Composable
private fun UnificarDialog(p: DuplicadosJugadores.Pareja, unificando: Boolean, onDismiss: () -> Unit, onUnificar: (Jugador, Jugador) -> Unit) {
    // Por omisión se queda la ficha con más partidos (la que más se ha usado)
    var quedaId by remember(p) { mutableStateOf(if (p.a.partidos >= p.b.partidos) p.a.id else p.b.id) }
    val (queda, quita) = if (quedaId == p.a.id) p.a to p.b else p.b to p.a
    val r = UnificarJugadores.sumarFichas(fichaDe(queda), fichaDe(quita))
    AlertDialog(
        onDismissRequest = onDismiss,
        icon = { Icon(Icons.Default.CallMerge, null) },
        title = { Text("Unificar jugadores") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text(
                    "Elige la ficha que se queda: conserva su nombre y año, suma las estadísticas de la otra y la reemplaza en plantillas, partidos e historial. La otra ficha se borra.",
                    style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                Column(Modifier.selectableGroup(), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    listOf(p.a, p.b).forEach { j ->
                        val elegido = j.id == quedaId
                        Surface(
                            shape = RoundedCornerShape(12.dp),
                            color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = .6f),
                            border = if (elegido) BorderStroke(2.dp, MaterialTheme.colorScheme.primary) else null,
                            modifier = Modifier.fillMaxWidth().selectable(elegido, enabled = !unificando, role = Role.RadioButton) { quedaId = j.id },
                        ) {
                            Row(Modifier.padding(8.dp), verticalAlignment = Alignment.CenterVertically) {
                                RadioButton(selected = elegido, onClick = null)
                                Spacer(Modifier.size(8.dp))
                                Column {
                                    Text(j.nombre, fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                    Text("${j.anioNacimiento ?: "Sin año"} · ${j.partidos} PJ · ${j.goles} goles", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                }
                            }
                        }
                    }
                }
                Text("Así queda:", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                Text(
                    "${r["partidos"]} PJ · ${r["goles"]} goles · ${r["faltas"]} faltas · ${r["mvp"]} MVP · ${r["torneos"]} torneos · ${r["campeonatos"]} títulos · ${r["campeonGoleador"]} goleo",
                    style = MaterialTheme.typography.bodySmall, fontWeight = FontWeight.SemiBold,
                )
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                    Icon(Icons.Default.WarningAmber, null, tint = MaterialTheme.colorScheme.error, modifier = Modifier.size(16.dp))
                    Text("No se puede deshacer.", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.error)
                }
            }
        },
        confirmButton = {
            TextButton(onClick = { onUnificar(queda, quita) }, enabled = !unificando) {
                Text(if (unificando) "Unificando…" else "Unificar", color = MaterialTheme.colorScheme.error)
            }
        },
        dismissButton = { TextButton(onClick = onDismiss, enabled = !unificando) { Text("Cancelar") } },
    )
}

private fun fichaDe(j: Jugador): Map<String, Any?> = mapOf(
    "partidos" to j.partidos, "goles" to j.goles, "faltas" to j.faltas, "torneos" to j.torneos,
    "campeonatos" to j.campeonatos, "campeonGoleador" to j.campeonGoleador, "mvp" to j.mvp, "anioNacimiento" to j.anioNacimiento,
)
