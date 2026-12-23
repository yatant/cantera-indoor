package com.blacklabs.cantera.admin.ui.partidos

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.PersonAdd
import androidx.compose.material.icons.filled.Remove
import androidx.compose.material3.AlertDialog
import com.blacklabs.cantera.admin.ui.components.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.blacklabs.cantera.admin.data.Jugador
import com.blacklabs.cantera.admin.ui.jugadores.BuscadorJugadores
import com.blacklabs.cantera.admin.ui.theme.Red500
import com.blacklabs.cantera.admin.ui.theme.Neutral900
import com.blacklabs.cantera.admin.ui.theme.TeamNameStyle
import com.blacklabs.cantera.admin.ui.theme.Yellow400
import com.blacklabs.cantera.admin.ui.components.AltoBotonGrande
import androidx.compose.runtime.getValue
import androidx.compose.runtime.setValue

@OptIn(ExperimentalMaterial3Api::class)
@Composable
internal fun JugadorSheet(
    jugador: JugadorPartido,
    lado: Lado,
    onStat: (Stat, Int) -> Unit,
    onTarjeta: (Tarjeta) -> Unit,
    onQuitarTarjeta: (Tarjeta) -> Unit,
    onAsistencia: () -> Unit,
    onDismiss: () -> Unit,
) {
    ModalBottomSheet(
        onDismissRequest = onDismiss,
        sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
        containerColor = Neutral900,
    ) {
        Column(
            Modifier.fillMaxWidth().navigationBarsPadding().padding(horizontal = 20.dp).padding(bottom = 16.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp),
        ) {
            Column {
                Text(
                    if (lado == Lado.Local) "LOCAL" else "VISITANTE",
                    style = MaterialTheme.typography.labelSmall,
                    color = colorDe(lado),
                )
                Text(jugador.nombre, style = MaterialTheme.typography.headlineSmall.merge(TeamNameStyle))
            }

            Surface(shape = MaterialTheme.shapes.medium, color = MaterialTheme.colorScheme.surfaceContainerHigh) {
                Row(
                    Modifier.fillMaxWidth().clickable(onClick = onAsistencia).padding(horizontal = 16.dp, vertical = 12.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Column(Modifier.weight(1f)) {
                        Text("Vino al partido", style = MaterialTheme.typography.titleSmall)
                        Text(
                            when {
                                jugador.asistencia -> "Aparece en la TV y en el resultado"
                                jugador.suspension != null -> "${jugador.suspension}. No puede jugar este partido."
                                else -> "No aparece en la TV ni en el resultado"
                            },
                            style = MaterialTheme.typography.bodySmall,
                            color = if (!jugador.asistencia && jugador.suspendido) Red500 else MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                    Switch(checked = jugador.asistencia, onCheckedChange = { onAsistencia() })
                }
            }

            ContadorGrande("Goles", jugador.goles, colorDe(lado), onStat = { onStat(Stat.Goles, it) })
            ContadorGrande("Faltas", jugador.faltas, Color.White, onStat = { onStat(Stat.Faltas, it) })

            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("TARJETAS", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    BotonTarjeta(
                        texto = "Amarilla",
                        cantidad = jugador.amarillas,
                        color = Yellow400,
                        contenido = Color.Black,
                        onAgregar = { onTarjeta(Tarjeta.Amarilla) },
                        onQuitar = { onQuitarTarjeta(Tarjeta.Amarilla) },
                        modifier = Modifier.weight(1f),
                    )
                    BotonTarjeta(
                        texto = "Roja",
                        cantidad = jugador.rojas,
                        color = Red500,
                        contenido = Color.White,
                        onAgregar = { onTarjeta(Tarjeta.Roja) },
                        onQuitar = { onQuitarTarjeta(Tarjeta.Roja) },
                        modifier = Modifier.weight(1f),
                    )
                }
                Text(
                    "Automático: 3 faltas = amarilla · 6 faltas o 2 amarillas = roja",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }

            Button(onClick = onDismiss, modifier = Modifier.fillMaxWidth().height(AltoBotonGrande)) { Text("Listo") }
        }
    }
}

@Composable
internal fun ContadorGrande(etiqueta: String, valor: Int, color: Color, onStat: (Int) -> Unit) {
    Surface(shape = MaterialTheme.shapes.medium, color = MaterialTheme.colorScheme.surfaceContainerHigh) {
        Row(Modifier.fillMaxWidth().padding(8.dp), verticalAlignment = Alignment.CenterVertically) {
            Surface(
                onClick = { onStat(-1) },
                enabled = valor > 0,
                shape = MaterialTheme.shapes.small,
                color = MaterialTheme.colorScheme.surfaceContainerHighest,
                modifier = Modifier.size(64.dp).alpha(if (valor > 0) 1f else 0.4f),
            ) {
                Box(contentAlignment = Alignment.Center) { Icon(Icons.Default.Remove, "Restar ${etiqueta.lowercase()}") }
            }
            Column(Modifier.weight(1f), horizontalAlignment = Alignment.CenterHorizontally) {
                Text("$valor", style = MaterialTheme.typography.displaySmall, color = color)
                Text(etiqueta.uppercase(), style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            Surface(
                onClick = { onStat(1) },
                shape = MaterialTheme.shapes.small,
                color = color.copy(alpha = 0.22f),
                contentColor = color,
                modifier = Modifier.size(64.dp),
            ) {
                Box(contentAlignment = Alignment.Center) { Icon(Icons.Default.Add, "Sumar ${etiqueta.lowercase()}") }
            }
        }
    }
}

@Composable
internal fun BotonTarjeta(
    texto: String,
    cantidad: Int,
    color: Color,
    contenido: Color,
    onAgregar: () -> Unit,
    onQuitar: () -> Unit,
    modifier: Modifier = Modifier,
) {
    Column(modifier, horizontalAlignment = Alignment.CenterHorizontally) {
        Button(
            onClick = onAgregar,
            colors = ButtonDefaults.buttonColors(containerColor = color, contentColor = contenido),
            shape = MaterialTheme.shapes.small,
            modifier = Modifier.fillMaxWidth().height(AltoBotonGrande),
        ) {
            Text(if (cantidad > 0) "$texto · $cantidad" else texto, fontWeight = FontWeight.Bold)
        }
        TextButton(onClick = onQuitar, enabled = cantidad > 0) { Text("Quitar") }
    }
}

@Composable
internal fun AgregarJugadorDialog(
    equipo: String,
    ocupados: Map<String, String>,
    onAgregar: (Jugador) -> Boolean,
    onDismiss: () -> Unit,
) {
    AlertDialog(
        onDismissRequest = onDismiss,
        icon = { Icon(Icons.Default.PersonAdd, null) },
        title = { Text("Agregar jugador") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(
                    "Se suma a $equipo y quedará en su plantilla al finalizar el partido.",
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                BuscadorJugadores(
                    onSeleccionar = { if (onAgregar(it)) onDismiss() },
                    ocupados = ocupados.mapValues { (_, eq) -> "Juega con $eq" },
                    modifier = Modifier.imePadding(),
                )
            }
        },
        confirmButton = {},
        dismissButton = { TextButton(onClick = onDismiss) { Text("Cancelar") } },
    )
}

// ---------- Acciones inferiores ----------
