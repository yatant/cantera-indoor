package com.blacklabs.cantera.admin.ui.torneos

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.blacklabs.cantera.admin.data.Torneo
import com.blacklabs.cantera.admin.domain.JuegoLimpio
import com.blacklabs.cantera.admin.ui.components.SectionCard
import com.blacklabs.cantera.admin.ui.theme.TeamNameStyle

/**
 * Juego limpio del torneo guardado: disciplina por equipo y los más castigados, con los partidos que ya
 * trae el torneo (0 lecturas). Igual que la tarjeta «Juego limpio» del panel (torneos/juego-limpio.js).
 */
@Composable
internal fun JuegoLimpioSection(torneo: Torneo) {
    val equipos = remember(torneo) { JuegoLimpio.equipos(torneo) }
    val jugadores = remember(torneo) { JuegoLimpio.jugadores(torneo) }
    if (equipos.isEmpty()) return
    val c = MaterialTheme.colorScheme
    SectionCard("Juego limpio") {
        Text(
            "Por partido: 3 a 5 faltas de un jugador = amarilla (1 punto); 6 o más, o roja = roja (3 puntos). Primero el que menos puntos tiene por partido.",
            style = MaterialTheme.typography.bodySmall, color = c.onSurfaceVariant,
        )
        Column(verticalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.padding(top = 8.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text("Equipo", style = MaterialTheme.typography.labelSmall, color = c.onSurfaceVariant, modifier = Modifier.weight(1f))
                listOf("PJ", "Faltas", "Amar.", "Rojas", "Pts/PJ").forEach {
                    Text(it, style = MaterialTheme.typography.labelSmall, color = c.onSurfaceVariant, textAlign = TextAlign.End, modifier = Modifier.width(48.dp))
                }
            }
            equipos.forEachIndexed { i, e ->
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text("${i + 1}. ${e.nombre}", style = MaterialTheme.typography.bodyMedium.merge(TeamNameStyle), modifier = Modifier.weight(1f))
                    listOf("${e.pj}", "${e.faltas}", "${e.amarillas}", "${e.rojas}").forEach {
                        Text(it, style = MaterialTheme.typography.bodyMedium, textAlign = TextAlign.End, modifier = Modifier.width(48.dp))
                    }
                    Text(
                        "%.1f".format(java.util.Locale.US, e.puntos.toDouble() / e.pj), style = MaterialTheme.typography.bodyMedium,
                        fontWeight = FontWeight.Bold, textAlign = TextAlign.End, modifier = Modifier.width(48.dp),
                    )
                }
            }
        }
        if (jugadores.isNotEmpty()) {
            HorizontalDivider(Modifier.padding(vertical = 8.dp))
            Text("Más castigados", style = MaterialTheme.typography.labelMedium)
            jugadores.forEach { x ->
                val partes = listOfNotNull(
                    "${x.faltas} faltas",
                    if (x.amarillas > 0) "${x.amarillas} amarilla${if (x.amarillas == 1) "" else "s"}" else null,
                    if (x.rojas > 0) "${x.rojas} roja${if (x.rojas == 1) "" else "s"}" else null,
                )
                Text("${x.nombre} (${x.equipo}) · ${partes.joinToString(" · ")}", style = MaterialTheme.typography.bodySmall, color = c.onSurfaceVariant)
            }
        }
    }
}
