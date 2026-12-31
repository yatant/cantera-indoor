package com.blacklabs.cantera.admin.ui.torneos

import com.blacklabs.cantera.admin.data.Cancha
import androidx.compose.animation.animateColorAsState
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.ContentCopy
import androidx.compose.material.icons.filled.EmojiEvents
import androidx.compose.material.icons.filled.PauseCircle
import androidx.compose.material.icons.filled.PlayCircle
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.blacklabs.cantera.admin.data.Horarios
import com.blacklabs.cantera.admin.data.Torneo
import com.blacklabs.cantera.admin.data.TorneoStatus
import com.blacklabs.cantera.admin.domain.Liguilla
import com.blacklabs.cantera.admin.ui.components.SectionCard
import com.blacklabs.cantera.admin.ui.theme.TeamNameStyle
import com.blacklabs.cantera.admin.ui.theme.torneoColor
import com.blacklabs.cantera.admin.ui.components.ChipAccion
import com.blacklabs.cantera.admin.ui.theme.Emerald500
import androidx.compose.runtime.getValue
import androidx.compose.runtime.setValue

internal val TorneoStatus.icono: ImageVector
    get() = when (this) {
        TorneoStatus.Activo -> Icons.Default.PlayCircle
        TorneoStatus.Inactivo -> Icons.Default.PauseCircle
        TorneoStatus.Liguilla -> Icons.Default.EmojiEvents
    }

internal val TorneoStatus.descripcion: String
    get() = when (this) {
        TorneoStatus.Activo -> "Temporada regular: aparece en Jornada y en la página pública."
        TorneoStatus.Inactivo -> "Pausado u oculto: no se programa ni se muestra."
        TorneoStatus.Liguilla -> "Fase final por eliminación. Se inicia desde la sección Liguilla."
    }

/** Tarjetas grandes en lugar de un control pequeño, con lo que significa cada estado. «Liguilla» solo sale si ya se inició. */
@Composable
internal fun EstadoSection(draft: TorneoDraft, torneo: Torneo?, vm: TorneosViewModel) {
    val colores = MaterialTheme.colorScheme
    SectionCard("Estado") {
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            // En un torneo corto la fase se calcula sola: activo o inactivo, y «Terminado» cuando ya tiene campeón
            val estados = if (!draft.esCorto) Liguilla.estadosDisponibles(torneo, draft.status)
            else listOf(if (draft.status == TorneoStatus.Liguilla) TorneoStatus.Liguilla else TorneoStatus.Activo, TorneoStatus.Inactivo)
            estados.forEach { status ->
                val sel = draft.status == status
                val acento = when (status) {
                    TorneoStatus.Activo -> Emerald500
                    TorneoStatus.Inactivo -> colores.outline
                    TorneoStatus.Liguilla -> colores.tertiary
                }
                val fondo by animateColorAsState(if (sel) acento.copy(alpha = 0.16f) else colores.surfaceContainerLow, label = "estado")
                Surface(
                    onClick = { vm.setStatus(status) },
                    shape = MaterialTheme.shapes.medium,
                    color = fondo,
                    border = BorderStroke(if (sel) 2.dp else 1.dp, if (sel) acento else colores.outlineVariant),
                    modifier = Modifier.weight(1f).heightIn(min = 76.dp),
                ) {
                    Column(
                        Modifier.padding(vertical = 12.dp, horizontal = 6.dp),
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.Center,
                    ) {
                        Icon(status.icono, null, tint = if (sel) acento else colores.onSurfaceVariant)
                        Spacer(Modifier.height(4.dp))
                        Text(
                            (if (draft.esCorto && status == TorneoStatus.Liguilla) "Terminado" else status.label).uppercase(),
                            style = MaterialTheme.typography.labelMedium,
                            color = if (sel) colores.onSurface else colores.onSurfaceVariant,
                        )
                    }
                }
            }
        }
        Text(
            when {
                !draft.esCorto || draft.status == TorneoStatus.Inactivo -> draft.status.descripcion
                draft.status == TorneoStatus.Liguilla -> "Ya tiene campeón. Archívalo cuando ya no quieras mostrarlo."
                else -> "Se juega con su propio calendario y aparece en la página pública."
            }, style = MaterialTheme.typography.bodySmall, color = colores.onSurfaceVariant)
    }
}

/** Atajos para elegir horarios de golpe. */
internal enum class AtajoHorario(val label: String, val filtro: (dia: String, hora: String) -> Boolean) {
    Todos("Toda la semana", { _, _ -> true }),
    EntreSemana("Lun a Vie", { dia, _ -> dia != "Sábado" }),
    Sabado("Solo sábado", { dia, _ -> dia == "Sábado" }),
    Tardes("Desde 18:00", { _, hora -> hora >= "18:00" }),
    ;

    fun slots(cancha: Cancha): Set<String> = Horarios.dias.flatMap { dia ->
        cancha.esquema[dia].orEmpty().filter { filtro(dia, it) }.map { Horarios.slotKey(dia, it) }
    }.toSet()
}

/** Toda la semana a la vista: cada día con sus horarios, y atajos para no tocar uno por uno. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun HorariosSection(draft: TorneoDraft, vm: TorneosViewModel, otrosTorneos: List<Torneo>) {
    val colores = MaterialTheme.colorScheme
    val color = colorDe(draft)
    var menuCopiar by remember { mutableStateOf(false) }

    SectionCard(
        title = "Horarios permitidos",
        trailing = {
            Text(
                "${draft.horarios.size} de ${draft.cancha.totalSlots}",
                style = MaterialTheme.typography.labelMedium,
                color = color,
            )
        },
    ) {
        Text(
            "¿Cuándo puede jugar este torneo? Usa un atajo o toca cada horario.",
            style = MaterialTheme.typography.bodySmall,
            color = colores.onSurfaceVariant,
        )
        // ---- Atajos ----
        Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            AtajoHorario.entries.forEach { atajo ->
                val slots = remember(atajo, draft.canchaId) { atajo.slots(draft.cancha) }
                val activo = draft.horarios == slots
                ChipAccion(
                    onClick = { vm.setHorarios(slots) },
                    label = { Text(atajo.label) },
                    leadingIcon = if (activo) ({ Icon(Icons.Default.CheckCircle, null, Modifier.size(16.dp), tint = color) }) else null,
                    border = BorderStroke(1.dp, if (activo) color else colores.outlineVariant),
                )
            }
            if (otrosTorneos.isNotEmpty()) {
                Box {
                    ChipAccion(
                        onClick = { menuCopiar = true },
                        label = { Text("Copiar de…") },
                        leadingIcon = { Icon(Icons.Default.ContentCopy, null, Modifier.size(16.dp)) },
                    )
                    DropdownMenu(expanded = menuCopiar, onDismissRequest = { menuCopiar = false }) {
                        otrosTorneos.forEach { t ->
                            DropdownMenuItem(
                                leadingIcon = { Box(Modifier.size(10.dp).background(torneoColor(t.id), CircleShape)) },
                                text = { Text("${t.nombre} · ${t.horariosPermitidos.size}") },
                                onClick = { menuCopiar = false; vm.copiarHorariosDe(t.id) },
                            )
                        }
                    }
                }
            }
            if (draft.horarios.isNotEmpty()) {
                ChipAccion(
                    onClick = { vm.setHorarios(emptySet()) },
                    label = { Text("Limpiar") },
                    leadingIcon = { Icon(Icons.Default.Close, null, Modifier.size(16.dp)) },
                )
            }
        }
        HorizontalDivider(color = colores.outlineVariant)
        // ---- Semana completa ----
        Horarios.dias.forEach { dia ->
            val slotsDia = draft.cancha.esquema[dia].orEmpty().map { Horarios.slotKey(dia, it) }
            val cuenta = slotsDia.count { it in draft.horarios }
            val todos = cuenta == slotsDia.size
            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(dia.uppercase(), style = MaterialTheme.typography.titleSmall.merge(TeamNameStyle))
                    Text(
                        "  $cuenta/${slotsDia.size}",
                        style = MaterialTheme.typography.labelMedium,
                        color = if (cuenta > 0) color else colores.onSurfaceVariant,
                        modifier = Modifier.weight(1f),
                    )
                    TextButton(onClick = { vm.setHorariosDia(slotsDia, !todos) }, contentPadding = PaddingValues(horizontal = 8.dp)) {
                        Text(if (todos) "Ninguno" else "Todo el día", style = MaterialTheme.typography.labelMedium)
                    }
                }
                FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    slotsDia.forEach { key ->
                        HoraToggle(Horarios.horaDe(key), key in draft.horarios, color) { vm.toggleHorario(key) }
                    }
                }
            }
        }
    }
}

/** Botón compacto de horario; seleccionado se pinta con el color del torneo. */
@Composable
internal fun HoraToggle(hora: String, seleccionado: Boolean, color: Color, onClick: () -> Unit) {
    val colores = MaterialTheme.colorScheme
    val fondo by animateColorAsState(if (seleccionado) color else colores.surfaceContainerLow, label = "hora")
    Surface(
        onClick = onClick,
        shape = MaterialTheme.shapes.extraSmall,
        color = fondo,
        contentColor = if (seleccionado) Color.White else colores.onSurfaceVariant,
        border = if (seleccionado) null else BorderStroke(1.dp, colores.outlineVariant),
        modifier = Modifier.width(62.dp).height(38.dp),
    ) {
        Box(contentAlignment = Alignment.Center) {
            Text(hora, style = MaterialTheme.typography.labelLarge, fontWeight = FontWeight.Bold)
        }
    }
}
