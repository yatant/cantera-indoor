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
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material3.Card
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.blacklabs.cantera.admin.data.Jugador
import com.blacklabs.cantera.admin.domain.DuplicadosJugadores
import com.blacklabs.cantera.admin.ui.components.Avatar
import com.blacklabs.cantera.admin.ui.components.ChipFiltro
import com.blacklabs.cantera.admin.ui.components.EmptyState
import com.blacklabs.cantera.admin.ui.theme.Amber500
import com.blacklabs.cantera.admin.ui.theme.Rojo600

/**
 * Jugadores · Posibles duplicados: parejas que pueden ser la misma persona. Sale de la lista que ya se
 * descargó (resumen/jugadores): no cuesta lecturas extra. Tocar un jugador abre su edición.
 * Espejo de admin/jugadores/duplicados (panel).
 */
@Composable
fun JugadoresDuplicados(jugadores: List<Jugador>, onEditar: (Jugador) -> Unit, modifier: Modifier = Modifier) {
    val parejas = remember(jugadores) { DuplicadosJugadores.posibles(jugadores) }
    var fuerza by rememberSaveable { mutableIntStateOf(0) }
    var limite by rememberSaveable { mutableIntStateOf(100) }
    val filtradas = remember(parejas, fuerza) { if (fuerza == 0) parejas else parejas.filter { it.fuerza == fuerza } }

    LazyColumn(modifier = modifier, contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        item {
            Text(
                "Jugadores que pueden ser la misma persona. Toca uno para corregir su nombre o año.",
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
        items(filtradas.take(limite), key = { it.a.id + "|" + it.b.id }) { p -> ParejaCard(p, onEditar) }
        if (filtradas.size > limite) {
            item { OutlinedButton(onClick = { limite += 100 }, modifier = Modifier.fillMaxWidth()) { Text("Ver más (${filtradas.size - limite})") } }
        }
    }
}

@Composable
private fun ParejaCard(p: DuplicadosJugadores.Pareja, onEditar: (Jugador) -> Unit) {
    val color = when (p.fuerza) { 3 -> Rojo600; 2 -> Amber500; else -> MaterialTheme.colorScheme.onSurfaceVariant }
    Card(Modifier.fillMaxWidth()) {
        Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Surface(color = color.copy(alpha = .14f), shape = RoundedCornerShape(99.dp)) {
                    Text(DuplicadosJugadores.FUERZAS[p.fuerza].orEmpty(), color = color, fontWeight = FontWeight.ExtraBold,
                        style = MaterialTheme.typography.labelSmall, modifier = Modifier.padding(horizontal = 9.dp, vertical = 3.dp))
                }
                Text(p.motivo, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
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
