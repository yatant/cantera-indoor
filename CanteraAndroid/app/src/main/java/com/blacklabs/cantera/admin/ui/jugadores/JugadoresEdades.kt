package com.blacklabs.cantera.admin.ui.jugadores

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Cake
import androidx.compose.material3.Card
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.blacklabs.cantera.admin.data.Jugador
import com.blacklabs.cantera.admin.domain.EdadesJugadores
import com.blacklabs.cantera.admin.ui.components.ControlSegmentado
import com.blacklabs.cantera.admin.ui.components.EmptyState
import java.time.LocalDate
import java.util.Locale

/** Una fila de la tabla: año o rango de edad con sus totales. */
private data class FilaEdad(val clave: String, val titulo: String, val g: EdadesJugadores.Grupo)

/**
 * Jugadores · Por edad: jugadores y estadísticas por año de nacimiento y rango de edad. Sale de la lista
 * que ya se descargó (resumen/jugadores_0..3): no cuesta lecturas extra. Espejo de admin/jugadores/edades (panel).
 */
@Composable
fun JugadoresEdades(jugadores: List<Jugador>, modifier: Modifier = Modifier) {
    var porRango by rememberSaveable { mutableStateOf(false) }
    var soloConPartidos by rememberSaveable { mutableStateOf(false) }
    val anioActual = remember { LocalDate.now().year }
    val resumen = remember(jugadores, soloConPartidos) {
        EdadesJugadores.resumen(if (soloConPartidos) jugadores.filter { it.partidos > 0 } else jugadores, anioActual)
    }
    val filas = remember(resumen, porRango) {
        if (porRango) resumen.rangos.filter { it.grupo.jugadores > 0 }.map { FilaEdad(it.rango.id, "${it.rango.nombre} años", it.grupo) }
        else resumen.anios.map { FilaEdad(it.anio.toString(), "${it.anio} · ${it.edad} años", it.grupo) }
    }
    val maximo = filas.maxOfOrNull { it.g.jugadores }?.coerceAtLeast(1) ?: 1

    LazyColumn(
        modifier = modifier,
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        item {
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                Dato("Con año", resumen.conAnio.toString(), "jugadores", Modifier.weight(1f))
                Dato("Edad promedio", resumen.edadPromedio?.let { String.format(Locale.US, "%.1f", it).removeSuffix(".0") } ?: "—", "años", Modifier.weight(1f))
                Dato("Sin año", resumen.sinAnio.toString(), "corrígelos en Lista", Modifier.weight(1f))
            }
        }
        item {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                ControlSegmentado(listOf(false, true), porRango, { porRango = it }, { if (it) "Por rango" else "Por año" })
                ControlSegmentado(listOf(false, true), soloConPartidos, { soloConPartidos = it }, { if (it) "Con partidos" else "Todos" })
            }
        }
        if (filas.isEmpty()) {
            item { EmptyState(Icons.Default.Cake, "Aún no hay jugadores con año de nacimiento") }
        }
        items(filas, key = { it.clave }) { f -> FilaEdadCard(f, maximo) }
    }
}

@Composable
private fun Dato(titulo: String, valor: String, pie: String, modifier: Modifier = Modifier) {
    Card(modifier) {
        Column(Modifier.padding(12.dp)) {
            Text(titulo.uppercase(), style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 1)
            Text(valor, style = MaterialTheme.typography.headlineMedium, fontWeight = FontWeight.Black)
            Text(pie, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
    }
}

@Composable
private fun FilaEdadCard(f: FilaEdad, maximo: Int) {
    val g = f.g
    Card(Modifier.fillMaxWidth()) {
        Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(f.titulo, fontWeight = FontWeight.Bold, modifier = Modifier.weight(1f))
                Text("${g.jugadores} jugadores", fontWeight = FontWeight.Bold)
            }
            // Barra proporcional al número de jugadores
            Box(Modifier.fillMaxWidth().height(4.dp).clip(RoundedCornerShape(99.dp)).background(MaterialTheme.colorScheme.surfaceVariant)) {
                Box(Modifier.fillMaxWidth(g.jugadores.toFloat() / maximo).height(4.dp).background(MaterialTheme.colorScheme.primary.copy(alpha = .6f)))
            }
            Text(
                "${g.conPartidos} jugaron · ${g.partidos} PJ · ${g.goles} goles · " +
                    String.format(Locale.US, "%.2f", g.golesPorPartido) + " goles/PJ · ${g.mvp} MVP · ${g.campeonatos} títulos",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            g.goleador?.let {
                Text("Goleador: ${it.nombre} (${it.goles})", style = MaterialTheme.typography.bodySmall, maxLines = 1, overflow = TextOverflow.Ellipsis)
            }
        }
    }
}
