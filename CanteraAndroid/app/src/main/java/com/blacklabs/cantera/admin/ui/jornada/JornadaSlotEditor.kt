package com.blacklabs.cantera.admin.ui.jornada

import com.blacklabs.cantera.admin.ui.components.LocalCancha
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.animateContentSize
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.DeleteOutline
import androidx.compose.material.icons.filled.EditCalendar
import androidx.compose.material.icons.filled.EventBusy
import androidx.compose.material.icons.filled.Schedule
import androidx.compose.material.icons.filled.Scoreboard
import com.blacklabs.cantera.admin.ui.components.Button
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.LocalContentColor
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Checkbox
import androidx.compose.foundation.clickable
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.blacklabs.cantera.admin.data.Canchas
import com.blacklabs.cantera.admin.data.Horarios
import com.blacklabs.cantera.admin.data.PartidoSemana
import com.blacklabs.cantera.admin.data.Renta
import com.blacklabs.cantera.admin.domain.AgendaRentas
import com.blacklabs.cantera.admin.domain.Empalmes
import com.blacklabs.cantera.admin.domain.JornadaGenerator
import com.blacklabs.cantera.admin.data.Torneo
import com.blacklabs.cantera.admin.ui.components.Pill
import com.blacklabs.cantera.admin.ui.components.TorneoDot
import com.blacklabs.cantera.admin.ui.theme.TeamNameStyle
import com.blacklabs.cantera.admin.ui.theme.torneoColor
import com.blacklabs.cantera.admin.ui.components.ChipFiltro
import com.blacklabs.cantera.admin.ui.components.AltoBotonGrande
import androidx.compose.runtime.getValue
import androidx.compose.runtime.setValue

internal enum class LadoSlot { Local, Visitante }

@OptIn(ExperimentalMaterial3Api::class)
@Composable
internal fun SlotEditorSheet(
    slotKey: String,
    actual: PartidoSemana?,
    torneos: List<Torneo>,
    equipos: List<EquipoJornada>,
    ocupados: Set<String>,
    rentasPorSlot: Map<String, List<Renta>>,
    /** Por horario, equipos de esta cancha con jugadores que ya juegan a esa hora en otra cancha. */
    empalmesOtras: Map<String, List<Empalmes.Empalme>>,
    torneoInicial: String?,
    puedeAbrirMarcador: Boolean,
    /** Equipo local ya elegido (al asignar desde la lista de Equipos): solo falta el rival. */
    localInicial: String? = null,
    /** El último: si el torneo no tenía ese horario, ¿agregárselo? */
    onSave: (destino: String, Torneo, String, String?, Boolean) -> Unit,
    onRemove: () -> Unit,
    onOpenMatch: () -> Unit,
    onDismiss: () -> Unit,
) {
    var destino by remember(slotKey) { mutableStateOf(slotKey) }
    var cambiandoHorario by remember(slotKey) { mutableStateOf(false) }
    // A mano se puede cualquier torneo en cualquier horario libre (el autogenerador sí respeta los permitidos):
    // primero los que tienen este horario, y se avisa si el elegido no lo tiene
    val permitidos = remember(torneos, destino, actual) {
        JornadaGenerator.torneosParaHorarioManual(torneos, destino, actual, slotKey)
    }
    var torneoId by remember(slotKey) {
        mutableStateOf(
            actual?.torneoId
                ?: torneoInicial?.takeIf { id -> permitidos.any { it.id == id } }
                ?: permitidos.firstOrNull()?.id,
        )
    }
    var agregarHorario by remember(slotKey) { mutableStateOf(false) }
    var local by remember(slotKey) { mutableStateOf(actual?.local ?: localInicial) }
    var visitor by remember(slotKey) { mutableStateOf(actual?.visitor) }
    var lado by remember(slotKey) { mutableStateOf(if ((actual?.local ?: localInicial) == null) LadoSlot.Local else LadoSlot.Visitante) }
    val torneo = torneos.firstOrNull { it.id == torneoId }
    val horarioValido = torneo != null
    val fueraDeHorario = torneo != null && !JornadaGenerator.horarioPermitido(torneo, destino, actual, slotKey)
    val empalmes = Empalmes.empalmesDe(destino, local, visitor, empalmesOtras)
    val ocupadosAqui = empalmesOtras[destino].orEmpty()

    // Partidos de cada equipo esta semana sin contar este horario
    val juegosSemana = remember(equipos, actual) {
        equipos.associate { eq ->
            val enEste = actual != null && actual.torneoId == eq.torneoId &&
                (actual.local == eq.nombre || actual.visitor == eq.nombre)
            (eq.torneoId to eq.nombre) to (eq.juegos - if (enEste) 1 else 0)
        }
    }

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
    ) {
        Column(Modifier.fillMaxWidth().navigationBarsPadding()) {
            Column(
                Modifier.weight(1f, fill = false).verticalScroll(rememberScrollState()).padding(horizontal = 20.dp),
                verticalArrangement = Arrangement.spacedBy(20.dp),
            ) {
                // ---- Encabezado ----
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        Text(
                            if (actual == null) "NUEVO PARTIDO" else "EDITAR PARTIDO",
                            style = MaterialTheme.typography.labelSmall,
                            color = torneo?.let { torneoColor(it.id) } ?: MaterialTheme.colorScheme.primary,
                        )
                        Text(
                            "${Horarios.diaDe(destino)} · ${Horarios.horaDe(destino)}".uppercase(),
                            style = MaterialTheme.typography.headlineSmall,
                        )
                        if (destino != slotKey) {
                            Text(
                                "Se moverá desde ${Horarios.diaDe(slotKey)} ${Horarios.horaDe(slotKey)}",
                                style = MaterialTheme.typography.labelMedium,
                                color = MaterialTheme.colorScheme.tertiary,
                            )
                        }
                    }
                    if (actual?.finalizado == true) {
                        Pill(
                            "Finalizado",
                            background = MaterialTheme.colorScheme.primaryContainer,
                            content = MaterialTheme.colorScheme.onPrimaryContainer,
                        )
                    } else {
                        TextButton(onClick = { cambiandoHorario = !cambiandoHorario }) {
                            Icon(Icons.Default.EditCalendar, null, Modifier.size(18.dp))
                            Spacer(Modifier.width(6.dp))
                            Text(if (cambiandoHorario) "Listo" else if (actual == null) "Horario" else "Mover")
                        }
                    }
                }

                // ---- Renta apartada en este horario ----
                rentasPorSlot[destino]?.takeIf { it.isNotEmpty() && actual?.finalizado != true }?.let { rentas ->
                    Surface(
                        color = MaterialTheme.colorScheme.errorContainer,
                        contentColor = MaterialTheme.colorScheme.onErrorContainer,
                        shape = MaterialTheme.shapes.medium,
                    ) {
                        Row(Modifier.fillMaxWidth().padding(12.dp), verticalAlignment = Alignment.CenterVertically) {
                            Icon(Icons.Default.EventBusy, null, Modifier.size(20.dp))
                            Text(
                                "Este horario tiene renta apartada: " +
                                    rentas.joinToString(", ", transform = AgendaRentas::textoRenta) +
                                    ". Elige otro horario o cambia la renta en Cobros → Rentas.",
                                style = MaterialTheme.typography.bodySmall,
                                modifier = Modifier.padding(start = 10.dp),
                            )
                        }
                    }
                }

                // ---- Jugadores que ya juegan a esta hora en otra cancha ----
                if (empalmes.isNotEmpty() && actual?.finalizado != true) {
                    Surface(
                        color = MaterialTheme.colorScheme.errorContainer,
                        contentColor = MaterialTheme.colorScheme.onErrorContainer,
                        shape = MaterialTheme.shapes.medium,
                    ) {
                        Row(Modifier.fillMaxWidth().padding(12.dp), verticalAlignment = Alignment.CenterVertically) {
                            Icon(Icons.Default.EventBusy, null, Modifier.size(20.dp))
                            Text(
                                "Se empalma: " + empalmes.joinToString("; ") { it.texto } +
                                    ". Puedes guardarlo, pero mejor elige otro horario.",
                                style = MaterialTheme.typography.bodySmall,
                                modifier = Modifier.padding(start = 10.dp),
                            )
                        }
                    }
                }

                // ---- Cambiar de horario ----
                AnimatedVisibility(visible = cambiandoHorario) {
                    SelectorHorario(
                        destino = destino,
                        origen = slotKey,
                        ocupados = ocupados,
                        torneo = torneo,
                        actual = actual,
                        onSelect = { destino = it; agregarHorario = false },
                    )
                }

                // ---- Vista previa del partido ----
                Row(verticalAlignment = Alignment.CenterVertically) {
                    LadoCard(
                        titulo = "LOCAL",
                        equipo = local,
                        activo = lado == LadoSlot.Local,
                        onClick = { lado = LadoSlot.Local },
                        modifier = Modifier.weight(1f),
                    )
                    Surface(
                        shape = CircleShape,
                        color = MaterialTheme.colorScheme.inverseSurface,
                        contentColor = MaterialTheme.colorScheme.inverseOnSurface,
                        modifier = Modifier.padding(horizontal = 8.dp).size(36.dp),
                    ) {
                        Box(contentAlignment = Alignment.Center) {
                            Text("VS", style = MaterialTheme.typography.labelSmall)
                        }
                    }
                    LadoCard(
                        titulo = "VISITANTE",
                        equipo = visitor,
                        activo = lado == LadoSlot.Visitante,
                        onClick = { lado = LadoSlot.Visitante },
                        modifier = Modifier.weight(1f),
                    )
                }

                // ---- Torneo ----
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    SeccionTitulo("Torneo")
                    Row(
                        Modifier.horizontalScroll(rememberScrollState()),
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        permitidos.forEach { t ->
                            TorneoChip(t, seleccionado = t.id == torneoId, permitido = destino in t.horariosPermitidos) {
                                if (t.id != torneoId) { torneoId = t.id; local = null; visitor = null; lado = LadoSlot.Local; agregarHorario = false }
                            }
                        }
                    }
                    if (permitidos.isEmpty()) {
                        Text(
                            "No hay torneos activos en esta cancha.",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                    // Fuera de horario: se puede igual; se avisa y se ofrece agregar el horario al torneo (espejo del panel web)
                    if (torneo != null && fueraDeHorario) {
                        Surface(shape = MaterialTheme.shapes.medium, color = MaterialTheme.colorScheme.tertiaryContainer) {
                            Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                Text(
                                    "${torneo.nombre} no tiene asignado ${Horarios.diaDe(destino)} ${Horarios.horaDe(destino)}. Puedes poner el partido aquí de todos modos.",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onTertiaryContainer,
                                )
                                Row(
                                    Modifier.fillMaxWidth().clickable { agregarHorario = !agregarHorario },
                                    verticalAlignment = Alignment.CenterVertically,
                                ) {
                                    Checkbox(checked = agregarHorario, onCheckedChange = { agregarHorario = it })
                                    Text("Agregar este horario a ${torneo.nombre}", style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onTertiaryContainer)
                                }
                            }
                        }
                    } else if (torneo != null && destino !in torneo.horariosPermitidos) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Icon(Icons.Default.Schedule, null, Modifier.size(16.dp), tint = MaterialTheme.colorScheme.tertiary)
                            Text(
                                "Este horario no está entre los de ${torneo.nombre}; el partido ya estaba aquí.",
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.tertiary,
                                modifier = Modifier.padding(start = 6.dp),
                            )
                        }
                    }
                }

                // ---- Equipos (primero los libres) ----
                if (torneo != null) {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        SeccionTitulo(if (lado == LadoSlot.Local) "Elige al local" else "Elige al visitante")
                        val otroLado = if (lado == LadoSlot.Local) visitor else local
                        val seleccionado = if (lado == LadoSlot.Local) local else visitor
                        if (torneo.equipos.isEmpty()) {
                            Text(
                                "Este torneo no tiene equipos.",
                                style = MaterialTheme.typography.bodyMedium,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        }
                        val ordenados = remember(torneo, juegosSemana) {
                            torneo.equipos.sortedBy { juegosSemana[torneo.id to it.nombre] ?: 0 }
                        }
                        ordenados.chunked(2).forEach { fila ->
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                fila.forEach { eq ->
                                    EquipoOpcion(
                                        nombre = eq.nombre,
                                        juegos = juegosSemana[torneo.id to eq.nombre] ?: 0,
                                        seleccionado = eq.nombre == seleccionado,
                                        bloqueado = eq.nombre == otroLado,
                                        empalme = ocupadosAqui.firstOrNull { Empalmes.clave(it.equipo) == Empalmes.clave(eq.nombre) }
                                            ?.let { "Juega en ${Canchas.de(it.canchaId).corto} a esta hora" },
                                        modifier = Modifier.weight(1f),
                                        onClick = {
                                            if (lado == LadoSlot.Local) {
                                                local = eq.nombre
                                                if (visitor == null) lado = LadoSlot.Visitante
                                            } else {
                                                visitor = if (visitor == eq.nombre) null else eq.nombre
                                            }
                                        },
                                    )
                                }
                                if (fila.size == 1) Spacer(Modifier.weight(1f))
                            }
                        }
                    }
                }
                Spacer(Modifier.height(4.dp))
            }

            // ---- Acciones (siempre visibles) ----
            HorizontalDivider()
            if (puedeAbrirMarcador && destino == slotKey) {
                FilledTonalButton(
                    onClick = { onDismiss(); onOpenMatch() },
                    modifier = Modifier.fillMaxWidth().padding(start = 20.dp, end = 20.dp, top = 12.dp).height(AltoBotonGrande),
                ) {
                    Icon(Icons.Default.Scoreboard, null, Modifier.size(18.dp))
                    Spacer(Modifier.width(8.dp))
                    Text("Abrir marcador")
                }
            }
            Row(
                Modifier.fillMaxWidth().padding(horizontal = 20.dp, vertical = 12.dp),
                horizontalArrangement = Arrangement.spacedBy(12.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                if (actual != null) {
                    OutlinedButton(
                        onClick = { onRemove(); onDismiss() },
                        border = BorderStroke(1.dp, MaterialTheme.colorScheme.error.copy(alpha = 0.5f)),
                        modifier = Modifier.weight(1f).height(AltoBotonGrande),
                    ) {
                        Icon(Icons.Default.DeleteOutline, null, Modifier.size(18.dp), tint = MaterialTheme.colorScheme.error)
                        Spacer(Modifier.width(6.dp))
                        Text("Quitar", color = MaterialTheme.colorScheme.error)
                    }
                }
                Button(
                    onClick = {
                        val l = local
                        if (torneo != null && l != null) onSave(destino, torneo, l, visitor, fueraDeHorario && agregarHorario)
                        onDismiss()
                    },
                    enabled = horarioValido && local != null,
                    modifier = Modifier.weight(if (actual != null) 1.4f else 1f).height(52.dp),
                ) {
                    Icon(Icons.Default.Check, null, Modifier.size(18.dp))
                    Spacer(Modifier.width(6.dp))
                    Text(
                        when {
                            destino != slotKey -> "Mover y guardar"
                            local != null && visitor == null -> "Guardar sin rival"
                            else -> "Guardar"
                        },
                    )
                }
            }
        }
    }
}

/** Horarios de la semana: cualquiera libre (a mano vale fuera de horario); los permitidos del torneo van marcados con ●. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun SelectorHorario(
    destino: String,
    origen: String,
    ocupados: Set<String>,
    torneo: Torneo?,
    actual: PartidoSemana?,
    onSelect: (String) -> Unit,
) {
    val esquema = LocalCancha.current.esquema
    val colores = MaterialTheme.colorScheme
    Surface(shape = MaterialTheme.shapes.medium, color = colores.surfaceContainer, modifier = Modifier.animateContentSize()) {
        Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Text(
                torneo?.let { "● = horario permitido de ${it.nombre}. Puedes elegir otro libre; se avisa." } ?: "Elige un horario libre",
                style = MaterialTheme.typography.labelMedium,
                color = colores.onSurfaceVariant,
            )
            Horarios.dias.forEach { dia ->
                Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    SeccionTitulo(dia)
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        esquema[dia].orEmpty().forEach { hora ->
                            val key = Horarios.slotKey(dia, hora)
                            val libre = key == origen || key !in ocupados
                            val torneoPermitido = torneo?.takeIf { key in it.horariosPermitidos }?.id
                            ChipFiltro(
                                selected = key == destino,
                                onClick = { onSelect(key) },
                                enabled = libre,
                                label = { Text(hora) },
                                leadingIcon = if (torneoPermitido != null) {
                                    { TorneoDot(torneoPermitido, size = 8.dp) }
                                } else null,
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
internal fun SeccionTitulo(texto: String) {
    Text(texto.uppercase(), style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
}

/** Un lado del partido en la vista previa; el activo es el que se está eligiendo. */
@Composable
internal fun LadoCard(titulo: String, equipo: String?, activo: Boolean, onClick: () -> Unit, modifier: Modifier = Modifier) {
    val colores = MaterialTheme.colorScheme
    Surface(
        onClick = onClick,
        shape = MaterialTheme.shapes.large,
        color = if (activo) colores.primaryContainer else colores.surfaceContainerHigh,
        contentColor = if (activo) colores.onPrimaryContainer else colores.onSurface,
        border = if (activo) BorderStroke(2.dp, colores.primary) else null,
        modifier = modifier.height(96.dp),
    ) {
        Column(
            Modifier.fillMaxSize().padding(12.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.Center,
        ) {
            Text(
                titulo,
                style = MaterialTheme.typography.labelSmall,
                color = if (activo) colores.primary else colores.onSurfaceVariant,
            )
            Spacer(Modifier.height(6.dp))
            Text(
                equipo ?: "Elegir…",
                style = MaterialTheme.typography.titleMedium.merge(TeamNameStyle),
                color = if (equipo == null) colores.outline else LocalContentColor.current,
                textAlign = TextAlign.Center,
                maxLines = 2,
                overflow = TextOverflow.Ellipsis,
            )
        }
    }
}

@Composable
internal fun TorneoChip(torneo: Torneo, seleccionado: Boolean, permitido: Boolean, onClick: () -> Unit) {
    val color = torneoColor(torneo.id)
    ChipFiltro(
        selected = seleccionado,
        onClick = onClick,
        label = { Text(torneo.nombre) },
        leadingIcon = when {
            seleccionado -> { { Icon(Icons.Default.Check, null, Modifier.size(18.dp), tint = color) } }
            !permitido -> { { Icon(Icons.Default.Schedule, "Fuera de horario", Modifier.size(18.dp)) } }
            else -> { { TorneoDot(torneo.id, size = 10.dp) } }
        },
        colorTorneo = color,
        modifier = Modifier.alpha(if (permitido || seleccionado) 1f else 0.6f),
    )
}

@Composable
internal fun EquipoOpcion(
    nombre: String,
    juegos: Int,
    seleccionado: Boolean,
    bloqueado: Boolean,
    modifier: Modifier = Modifier,
    /** Aviso si alguno de sus jugadores ya juega a esta hora en otra cancha. */
    empalme: String? = null,
    onClick: () -> Unit,
) {
    val colores = MaterialTheme.colorScheme
    Surface(
        onClick = onClick,
        enabled = !bloqueado,
        shape = MaterialTheme.shapes.medium,
        color = when {
            seleccionado -> colores.primary
            else -> colores.surfaceContainerLow
        },
        contentColor = if (seleccionado) colores.onPrimary else colores.onSurface,
        border = if (seleccionado) null else BorderStroke(1.dp, colores.outlineVariant),
        modifier = modifier.heightIn(min = 64.dp).alpha(if (bloqueado) 0.35f else 1f),
    ) {
        Row(Modifier.padding(horizontal = 12.dp, vertical = 10.dp), verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                Text(
                    nombre,
                    style = MaterialTheme.typography.titleSmall.merge(TeamNameStyle),
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis,
                )
                Text(
                    when {
                        bloqueado -> "Ya está en el otro lado"
                        empalme != null -> empalme
                        juegos == 0 -> "Libre esta semana"
                        juegos == 1 -> "Ya juega 1 vez"
                        else -> "Ya juega $juegos veces"
                    },
                    style = MaterialTheme.typography.labelSmall.copy(letterSpacing = 0.sp),
                    color = when {
                        seleccionado -> colores.onPrimary.copy(alpha = 0.8f)
                        empalme != null && !bloqueado -> colores.error
                        juegos > 0 -> colores.tertiary
                        else -> colores.onSurfaceVariant
                    },
                )
            }
            if (seleccionado) Icon(Icons.Default.CheckCircle, null, Modifier.size(20.dp))
        }
    }
}
