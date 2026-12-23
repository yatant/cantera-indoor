package com.blacklabs.cantera.admin.ui.partidos

import com.blacklabs.cantera.admin.ui.components.Pill
import com.blacklabs.cantera.admin.domain.SugerenciaMvp
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Star
import androidx.compose.material3.AlertDialog
import com.blacklabs.cantera.admin.ui.components.Button
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.RadioButton
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.blacklabs.cantera.admin.ui.theme.TeamNameStyle

/**
 * Último paso de Finalizar: elegir al jugador del partido (MVP) entre los presentes y guardar.
 * Es opcional ("Sin MVP"). Aparece en la TV, en la imagen del resultado y suma 1 a su estadística.
 */
@Composable
internal fun MvpDialog(state: MatchUiState, onConfirmar: (SeleccionMvp?) -> Unit, onDismiss: () -> Unit) {
    val partido = state.partido ?: return
    // Presentes de ambos equipos; los que anotaron primero, para encontrarlos rápido
    val candidatos = Lado.entries.flatMap { lado ->
        state.jugadores(lado).mapIndexedNotNull { i, j -> if (j.asistencia) Triple(SeleccionMvp(lado, i), j, lado) else null }
    }.sortedByDescending { it.second.goles }
    // Ya viene elegido el sugerido: el que más goles metió (SugerenciaMvp ↔ partidos/mvp.js en la web)
    val sugerido = remember(state.local, state.visitor, state.ganadorDesempate) {
        val aCandidato = { j: JugadorPartido -> SugerenciaMvp.Candidato(j.goles, j.faltas, j.rojas, j.asistencia) }
        SugerenciaMvp.sugerir(
            state.local.map(aCandidato),
            state.visitor.map(aCandidato),
            SugerenciaMvp.ladoGanador(state.golesLocal, state.golesVisitor, state.ganadorDesempate, partido.local),
        )?.let { SeleccionMvp(if (it.lado == "local") Lado.Local else Lado.Visitor, it.index) }
    }
    var elegido by remember { mutableStateOf(sugerido) }

    AlertDialog(
        onDismissRequest = onDismiss,
        icon = { Icon(Icons.Default.Star, null, tint = MaterialTheme.colorScheme.tertiary) },
        title = { Text("Jugador del partido") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(
                    "Se guardará el resultado ${state.golesLocal} - ${state.golesVisitor}" +
                        (state.ganadorDesempate?.let { " (gana $it en ${state.cancha.desempate.nombre})" }
                            ?: if (state.empateDesempate) " (empate tras ${state.cancha.desempate.nombre}: 2 puntos cada uno)" else "") +
                        " y el partido quedará cerrado. Elige al mejor jugador (opcional).",
                    style = MaterialTheme.typography.bodyMedium,
                )
                LazyColumn(Modifier.heightIn(max = 360.dp)) {
                    item {
                        FilaMvp(seleccionado = elegido == null, onClick = { elegido = null }) {
                            Text("Sin MVP", style = MaterialTheme.typography.bodyLarge)
                        }
                    }
                    items(candidatos, key = { "${it.first.lado}-${it.first.index}" }) { (sel, j, lado) ->
                        FilaMvp(seleccionado = elegido == sel, onClick = { elegido = sel }) {
                            Column(Modifier.weight(1f)) {
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    Text(j.nombre, maxLines = 1, overflow = TextOverflow.Ellipsis, style = MaterialTheme.typography.bodyLarge, modifier = Modifier.weight(1f, fill = false))
                                    if (sel == sugerido) {
                                        Pill(
                                            "Sugerido",
                                            background = MaterialTheme.colorScheme.tertiaryContainer,
                                            content = MaterialTheme.colorScheme.onTertiaryContainer,
                                            modifier = Modifier.padding(start = 6.dp),
                                        )
                                    }
                                }
                                Text(
                                    (if (lado == Lado.Local) partido.local else partido.visitor.orEmpty()) +
                                        if (j.goles > 0) " · ${j.goles} ${if (j.goles == 1) "gol" else "goles"}" else "",
                                    style = TeamNameStyle.merge(MaterialTheme.typography.labelMedium),
                                    color = colorDe(lado),
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis,
                                )
                                if (j.jugadorId == null) {
                                    Text(
                                        "Sin vincular: no se le suma el MVP en la app",
                                        style = MaterialTheme.typography.labelSmall,
                                        color = MaterialTheme.colorScheme.error,
                                    )
                                }
                            }
                        }
                    }
                }
                if (candidatos.isEmpty()) {
                    Text("Nadie está marcado como presente.", style = MaterialTheme.typography.bodySmall)
                }
            }
        },
        confirmButton = { Button(onClick = { onConfirmar(elegido) }) { Text("Guardar y finalizar") } },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Cancelar") } },
    )
}

@Composable
private fun FilaMvp(seleccionado: Boolean, onClick: () -> Unit, contenido: @Composable androidx.compose.foundation.layout.RowScope.() -> Unit) {
    Row(
        Modifier.fillMaxWidth().clickable(onClick = onClick).padding(vertical = 4.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        RadioButton(selected = seleccionado, onClick = onClick)
        contenido()
    }
}
