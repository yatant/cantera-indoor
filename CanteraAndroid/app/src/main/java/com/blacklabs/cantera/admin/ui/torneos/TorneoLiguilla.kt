package com.blacklabs.cantera.admin.ui.torneos

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.EmojiEvents
import androidx.compose.material.icons.filled.Inventory2
import androidx.compose.material.icons.filled.KeyboardDoubleArrowRight
import androidx.compose.material.icons.filled.Remove
import androidx.compose.material3.AlertDialog
import com.blacklabs.cantera.admin.ui.components.Button
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.blacklabs.cantera.admin.data.CanteraRepository
import com.blacklabs.cantera.admin.data.Torneo
import com.blacklabs.cantera.admin.data.TorneoStatus
import com.blacklabs.cantera.admin.domain.Liguilla
import com.blacklabs.cantera.admin.domain.TablaPosiciones
import com.blacklabs.cantera.admin.ui.components.ConfirmDialog
import com.blacklabs.cantera.admin.ui.components.SectionCard
import com.blacklabs.cantera.admin.ui.components.StatusChip
import com.blacklabs.cantera.admin.ui.theme.TeamNameStyle

@Composable
internal fun LiguillaSection(torneo: Torneo, hayCambios: Boolean, vm: TorneosViewModel) {
    var dialogoInicio by remember { mutableStateOf(false) }
    var avancePendiente by remember { mutableStateOf<Liguilla.Avance?>(null) }
    val config = torneo.configLiguilla
    val enLiguilla = torneo.status == TorneoStatus.Liguilla
    // Con campeón la liguilla ya terminó aunque el torneo se haya pasado a activo o inactivo:
    // no se puede volver a iniciar (sumaría otra vez torneos y campeonatos a los jugadores).
    val conCampeon = config?.campeon != null

    SectionCard(title = "Liguilla", trailing = { StatusChip(torneo.status) }) {
        if ((enLiguilla || conCampeon) && config != null) {
            if (config.campeon != null) {
                Text("🏆 CAMPEÓN", style = MaterialTheme.typography.labelLarge, color = MaterialTheme.colorScheme.tertiary)
                Text(config.campeon, style = MaterialTheme.typography.headlineSmall.merge(TeamNameStyle))
            } else {
                Text(config.rondaActual.uppercase(), style = MaterialTheme.typography.headlineSmall)
            }
            config.rondas[config.rondaActual]?.partidos.orEmpty().forEach { cruce ->
                val ganador = Liguilla.ganadorDe(torneo, cruce)
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(
                        cruce.local,
                        style = MaterialTheme.typography.bodyMedium.merge(TeamNameStyle),
                        color = if (ganador == cruce.local) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurface,
                        modifier = Modifier.weight(1f),
                    )
                    Text("vs", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    Text(
                        cruce.visitante,
                        style = MaterialTheme.typography.bodyMedium.merge(TeamNameStyle),
                        color = if (ganador == cruce.visitante) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurface,
                        modifier = Modifier.weight(1f).padding(start = 12.dp),
                    )
                }
            }
            val esperando = Liguilla.equiposEsperando(config)
            if (esperando.isNotEmpty()) {
                Text(
                    "Pasan directo: ${esperando.joinToString(", ")}",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        } else {
            Text(
                "Cuando termine la temporada regular, inicia la liguilla: clasifican los primeros de la tabla de posiciones.",
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
        if (hayCambios) {
            Text(
                "Guarda los cambios antes de operar la liguilla.",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.tertiary,
            )
        }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            OutlinedButton(onClick = { dialogoInicio = true }, enabled = !enLiguilla && !conCampeon && !hayCambios) {
                Icon(Icons.Default.EmojiEvents, null, Modifier.size(18.dp))
                Spacer(Modifier.width(8.dp))
                Text("Iniciar")
            }
            Button(
                onClick = {
                    when (val avance = vm.prepararAvance(torneo)) {
                        is Liguilla.Avance.Error -> vm.mensaje(avance.mensaje)
                        else -> avancePendiente = avance
                    }
                },
                enabled = enLiguilla && config?.campeon == null && !hayCambios,
            ) {
                Icon(Icons.Default.KeyboardDoubleArrowRight, null, Modifier.size(18.dp))
                Spacer(Modifier.width(8.dp))
                Text("Avanzar ronda")
            }
        }
        if (conCampeon && torneo.status != TorneoStatus.Inactivo) BotonArchivar(torneo, hayCambios, vm)
    }

    if (dialogoInicio) {
        IniciarLiguillaDialog(
            torneo = torneo,
            onConfirm = { vm.iniciarLiguilla(torneo, it) },
            onDismiss = { dialogoInicio = false },
        )
    }

    when (val avance = avancePendiente) {
        is Liguilla.Avance.Listo -> {
            val ronda = avance.config.rondas[avance.siguiente]
            val esperando = Liguilla.equiposEsperando(avance.config)
            ConfirmDialog(
                title = "¿Avanzar a ${avance.siguiente}?",
                text = buildString {
                    append(ronda?.partidos.orEmpty().joinToString("\n") { "${it.local} vs ${it.visitante}" })
                    if (esperando.isNotEmpty()) append("\n\nPasan directo: ${esperando.joinToString(", ")}")
                },
                confirmLabel = "Avanzar",
                icon = Icons.Default.KeyboardDoubleArrowRight,
                onConfirm = { vm.confirmarAvance(torneo, avance.config, "Avanzado a ${avance.siguiente}") },
                onDismiss = { avancePendiente = null },
            )
        }
        is Liguilla.Avance.Campeon -> ConfirmDialog(
            title = "¿Cerrar la liguilla?",
            text = "Campeón: ${avance.campeon}",
            confirmLabel = "Cerrar",
            icon = Icons.Default.EmojiEvents,
            onConfirm = { vm.confirmarAvance(torneo, avance.config, "¡${avance.campeon} es campeón! 🏆") },
            onDismiss = { avancePendiente = null },
        )
        else -> Unit
    }
}

@Composable
internal fun IniciarLiguillaDialog(torneo: Torneo, onConfirm: (Int) -> Unit, onDismiss: () -> Unit) {
    val maximo = minOf(torneo.equipos.size, Liguilla.MAX_EQUIPOS)
    var cantidad by remember { mutableIntStateOf(minOf(8, maximo)) }
    val posible = maximo >= Liguilla.MIN_EQUIPOS
    val tabla = remember(torneo) { TablaPosiciones.calcular(torneo) }
    AlertDialog(
        onDismissRequest = onDismiss,
        icon = { Icon(Icons.Default.EmojiEvents, null, tint = MaterialTheme.colorScheme.tertiary) },
        title = { Text("Iniciar liguilla") },
        text = {
            Column(Modifier.verticalScroll(rememberScrollState())) {
                Text(
                    "${torneo.nombre} · ${torneo.equipos.size} equipos",
                    style = MaterialTheme.typography.labelLarge,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                Spacer(Modifier.height(16.dp))
                if (!posible) {
                    Text("Se necesitan al menos ${Liguilla.MIN_EQUIPOS} equipos.")
                } else {
                    Text("Equipos clasificados", style = MaterialTheme.typography.labelMedium)
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        IconButton(onClick = { cantidad-- }, enabled = cantidad > Liguilla.MIN_EQUIPOS) {
                            Icon(Icons.Default.Remove, "Menos equipos")
                        }
                        Text(
                            "$cantidad",
                            style = MaterialTheme.typography.headlineMedium,
                            modifier = Modifier.padding(horizontal = 16.dp),
                        )
                        IconButton(onClick = { cantidad++ }, enabled = cantidad < maximo) {
                            Icon(Icons.Default.Add, "Más equipos")
                        }
                    }
                    Text(
                        "Del 1º al ${cantidad}º de la tabla. ${Liguilla.descripcion(cantidad)}.",
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                    Spacer(Modifier.height(12.dp))
                    // Quiénes clasifican, para revisarlo contra la tabla antes de confirmar
                    tabla.forEachIndexed { i, fila ->
                        val clasifica = i < cantidad
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Text(
                                "${i + 1}.",
                                style = MaterialTheme.typography.labelMedium,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                modifier = Modifier.width(28.dp),
                            )
                            Text(
                                fila.nombre,
                                style = MaterialTheme.typography.bodyMedium.merge(TeamNameStyle),
                                color = if (clasifica) MaterialTheme.colorScheme.onSurface else MaterialTheme.colorScheme.outline,
                                modifier = Modifier.weight(1f),
                            )
                            Text(
                                "${fila.pts} pts · ${if (fila.dg > 0) "+" else ""}${fila.dg}",
                                style = MaterialTheme.typography.labelMedium,
                                color = if (clasifica) MaterialTheme.colorScheme.onSurfaceVariant else MaterialTheme.colorScheme.outline,
                            )
                        }
                    }
                }
            }
        },
        confirmButton = {
            TextButton(onClick = { onConfirm(cantidad); onDismiss() }, enabled = posible) { Text("Comenzar") }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Cancelar") } },
    )
}

/** «Archivar torneo» con su confirmación (liguilla y torneos cortos ya con campeón). */
@Composable
internal fun BotonArchivar(torneo: Torneo, hayCambios: Boolean, vm: TorneosViewModel) {
    var confirmar by remember { mutableStateOf(false) }
    OutlinedButton(onClick = { confirmar = true }, enabled = !hayCambios) {
        Icon(Icons.Default.Inventory2, null, Modifier.size(18.dp))
        Spacer(Modifier.width(8.dp))
        Text("Archivar torneo")
    }
    if (confirmar) {
        ConfirmDialog(
            title = "¿Archivar ${torneo.nombre}?",
            text = "Pasa a inactivo: deja de descargarse en la app y en la web (salvo en el historial de los jugadores). " +
                "Se conservan equipos, partidos, campeón y cuotas. También se borran las jornadas de hace más de " +
                "${CanteraRepository.SEMANAS_JORNADA} semanas que ya no tengan partidos de torneos activos.",
            confirmLabel = "Archivar",
            icon = Icons.Default.Inventory2,
            onConfirm = { vm.archivar(torneo) },
            onDismiss = { confirmar = false },
        )
    }
}
