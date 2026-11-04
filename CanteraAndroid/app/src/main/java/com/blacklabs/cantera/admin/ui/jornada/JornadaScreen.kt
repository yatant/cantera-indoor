package com.blacklabs.cantera.admin.ui.jornada

import com.blacklabs.cantera.admin.ui.components.LocalCancha
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.animateContentSize
import androidx.compose.animation.scaleIn
import androidx.compose.animation.scaleOut
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.AutoAwesome
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.CloudDone
import androidx.compose.material.icons.filled.CloudUpload
import androidx.compose.material.icons.filled.DeleteOutline
import androidx.compose.material.icons.filled.DeleteSweep
import androidx.compose.material.icons.filled.EditCalendar
import androidx.compose.material.icons.filled.Groups
import androidx.compose.material.icons.filled.MoreVert
import androidx.compose.material.icons.filled.Schedule
import androidx.compose.material.icons.filled.Scoreboard
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.automirrored.filled.Undo
import androidx.compose.material3.Badge
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ExtendedFloatingActionButton
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.ListItem
import androidx.compose.material3.LocalContentColor
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedCard
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.VerticalDivider
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.blacklabs.cantera.admin.data.Horarios
import com.blacklabs.cantera.admin.data.PartidoSemana
import com.blacklabs.cantera.admin.data.Torneo
import com.blacklabs.cantera.admin.ui.components.AccountMenu
import com.blacklabs.cantera.admin.ui.components.ConfirmDialog
import com.blacklabs.cantera.admin.ui.components.DayStrip
import com.blacklabs.cantera.admin.ui.components.DiasPager
import com.blacklabs.cantera.admin.ui.components.Enfrentamiento
import com.blacklabs.cantera.admin.ui.components.FranjaTorneo
import com.blacklabs.cantera.admin.ui.components.LoadingBox
import com.blacklabs.cantera.admin.ui.components.Pill
import com.blacklabs.cantera.admin.ui.components.TorneoDot
import com.blacklabs.cantera.admin.ui.components.TorneoEtiqueta
import com.blacklabs.cantera.admin.ui.components.WidthClass
import com.blacklabs.cantera.admin.ui.components.widthClassOf
import com.blacklabs.cantera.admin.ui.theme.TeamNameStyle
import com.blacklabs.cantera.admin.ui.theme.torneoColor

/**
 * Programación de la semana.
 * Teléfono: tira de días + horarios deslizables por día. Tablet grande: tablero con todos los días + panel de equipos.
 * Toca un horario para asignar, editar o mover el partido.
 *
 * El día, el filtro de torneo y el horario a abrir vienen de [com.blacklabs.cantera.admin.ui.AdminApp]
 * para que Partidos y Torneos puedan llevar al usuario directo al lugar correcto.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun JornadaScreen(
    onLogout: () -> Unit,
    dia: String,
    onDiaChange: (String) -> Unit,
    torneoFiltro: String?,
    onTorneoFiltro: (String?) -> Unit,
    slotPedido: String?,
    onSlotPedidoAtendido: () -> Unit,
    onOpenMatch: (String) -> Unit,
    vm: JornadaViewModel = viewModel(),
) {
    val esquema = LocalCancha.current.esquema
    val state by vm.state.collectAsStateWithLifecycle()
    val snackbar = remember { SnackbarHostState() }
    var slotAbierto by rememberSaveable { mutableStateOf<String?>(null) }
    var verEquipos by remember { mutableStateOf(false) }
    var menu by remember { mutableStateOf(false) }
    var confirmarLimpiar by remember { mutableStateOf(false) }
    var confirmarPublicar by remember { mutableStateOf(false) }

    LaunchedEffect(Unit) { vm.mensajes.collect { snackbar.showSnackbar(it) } }

    // Llegada desde otra pestaña ("Asignar rival" en Partidos): abre ese horario
    LaunchedEffect(slotPedido) {
        val key = slotPedido ?: return@LaunchedEffect
        onDiaChange(Horarios.diaDe(key))
        slotAbierto = key
        onSlotPedidoAtendido()
    }

    // Si el torneo filtrado ya no está (inactivo o borrado), quita el filtro
    LaunchedEffect(state.torneos, torneoFiltro) {
        if (torneoFiltro != null && !state.cargandoTorneos && state.torneos.none { it.id == torneoFiltro }) onTorneoFiltro(null)
    }

    val cambiados = state.slotsCambiados
    val permitidos = state.permitidosPorSlot

    BoxWithConstraints(Modifier.fillMaxSize()) {
        val widthClass = widthClassOf(maxWidth)

        Scaffold(
            snackbarHost = { SnackbarHost(snackbar) },
            topBar = {
                TopAppBar(
                    title = {
                        Column {
                            Text("JORNADA", style = MaterialTheme.typography.headlineSmall)
                            Text(
                                "Semana ${state.semanaId}",
                                style = MaterialTheme.typography.labelMedium,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        }
                    },
                    actions = {
                        if (widthClass != WidthClass.Expanded) {
                            IconButton(onClick = { verEquipos = true }) { Icon(Icons.Default.Groups, "Equipos") }
                        }
                        IconButton(onClick = vm::autogenerar) { Icon(Icons.Default.AutoAwesome, "Autogenerar") }
                        Box {
                            IconButton(onClick = { menu = true }) { Icon(Icons.Default.MoreVert, "Más opciones") }
                            DropdownMenu(expanded = menu, onDismissRequest = { menu = false }) {
                                DropdownMenuItem(
                                    text = { Text("Autogenerar partidos") },
                                    leadingIcon = { Icon(Icons.Default.AutoAwesome, null) },
                                    onClick = { menu = false; vm.autogenerar() },
                                )
                                DropdownMenuItem(
                                    text = { Text("Descartar cambios") },
                                    leadingIcon = { Icon(Icons.AutoMirrored.Filled.Undo, null) },
                                    enabled = state.hayCambios,
                                    onClick = { menu = false; vm.descartarCambios() },
                                )
                                DropdownMenuItem(
                                    text = { Text("Limpiar tablero") },
                                    leadingIcon = { Icon(Icons.Default.DeleteSweep, null) },
                                    onClick = { menu = false; confirmarLimpiar = true },
                                )
                            }
                        }
                        AccountMenu(onLogout)
                    },
                )
            },
            floatingActionButton = {
                AnimatedVisibility(visible = state.hayCambios, enter = scaleIn(), exit = scaleOut()) {
                    ExtendedFloatingActionButton(
                        onClick = { if (!state.publicando) confirmarPublicar = true },
                        icon = { Icon(Icons.Default.CloudUpload, null) },
                        text = { Text(if (state.publicando) "Publicando…" else "Publicar (${cambiados.size})") },
                        containerColor = MaterialTheme.colorScheme.primary,
                        contentColor = MaterialTheme.colorScheme.onPrimary,
                    )
                }
            },
        ) { padding ->
            if (state.cargando) {
                LoadingBox(Modifier.padding(padding))
                return@Scaffold
            }
            val encabezado: @Composable () -> Unit = {
                ResumenSemana(
                    state = state,
                    cambios = cambiados.size,
                    onVerEquipos = { verEquipos = true },
                    mostrarEquipos = widthClass != WidthClass.Expanded,
                )
                if (state.torneos.size > 1) {
                    FiltroTorneos(state.torneos, torneoFiltro, onTorneoFiltro)
                }
            }
            if (widthClass == WidthClass.Expanded) {
                Row(Modifier.fillMaxSize().padding(padding)) {
                    EquiposPanel(state.equipos, Modifier.width(280.dp).fillMaxHeight())
                    VerticalDivider()
                    Column(Modifier.weight(1f)) {
                        encabezado()
                        Tablero(
                            partidos = state.locales,
                            cambiados = cambiados,
                            permitidos = permitidos,
                            filtro = torneoFiltro,
                            diaSeleccionado = dia,
                            onDiaClick = onDiaChange,
                            onSlotClick = { slotAbierto = it },
                        )
                    }
                }
            } else {
                Column(Modifier.fillMaxSize().padding(padding)) {
                    encabezado()
                    DayStrip(seleccionado = dia, resumen = state.resumenDias, onSelect = onDiaChange)
                    DiasPager(dia = dia, onDiaChange = onDiaChange, modifier = Modifier.fillMaxSize()) { d ->
                        LazyColumn(
                            contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 4.dp, bottom = 104.dp),
                            verticalArrangement = Arrangement.spacedBy(8.dp),
                            modifier = Modifier.fillMaxSize(),
                        ) {
                            items(esquema[d].orEmpty(), key = { it }) { hora ->
                                val key = Horarios.slotKey(d, hora)
                                SlotCard(
                                    hora = hora,
                                    partido = state.locales[key],
                                    cambiado = key in cambiados,
                                    permitidos = permitidos[key].orEmpty(),
                                    filtro = torneoFiltro,
                                    onClick = { slotAbierto = key },
                                    modifier = Modifier.animateItem(),
                                )
                            }
                        }
                    }
                }
            }
        }
    }

    slotAbierto?.let { key ->
        val actual = state.locales[key]
        SlotEditorSheet(
            slotKey = key,
            actual = actual,
            torneos = state.torneos,
            equipos = state.equipos,
            ocupados = state.locales.keys,
            torneoInicial = torneoFiltro,
            // Solo se puede abrir el marcador de un partido ya publicado tal cual, con rival y sin jugar
            puedeAbrirMarcador = actual != null && actual.visitor != null && !actual.finalizado && key !in cambiados,
            onSave = { destino, torneo, local, visitor -> vm.asignar(destino, torneo, local, visitor, origen = key) },
            onRemove = { vm.quitar(key) },
            onOpenMatch = { onOpenMatch(key) },
            onDismiss = { slotAbierto = null },
        )
    }

    if (verEquipos) {
        ModalBottomSheet(onDismissRequest = { verEquipos = false }) {
            EquiposPanel(state.equipos, Modifier.fillMaxWidth().height(520.dp).navigationBarsPadding())
        }
    }

    if (confirmarLimpiar) {
        ConfirmDialog(
            title = "¿Limpiar tablero?",
            text = "Se quitarán todos los partidos del tablero. No se borra nada en la web hasta que publiques.",
            confirmLabel = "Limpiar",
            destructive = true,
            onConfirm = vm::limpiar,
            onDismiss = { confirmarLimpiar = false },
        )
    }

    if (confirmarPublicar) {
        ConfirmDialog(
            title = "¿Publicar jornada?",
            text = "Se guardarán ${state.locales.size} partidos para la semana ${state.semanaId} " +
                "(${cambiados.size} cambios). La página pública y la pestaña Partidos se actualizarán al instante.",
            confirmLabel = "Publicar",
            icon = Icons.Default.CloudUpload,
            onConfirm = vm::publicar,
            onDismiss = { confirmarPublicar = false },
        )
    }
}

/** Avance de la semana y estado de publicación, siempre visibles arriba. */
@Composable
private fun ResumenSemana(state: JornadaUiState, cambios: Int, onVerEquipos: () -> Unit, mostrarEquipos: Boolean) {
    val colores = MaterialTheme.colorScheme
    val ocupados = state.locales.size
    val total = state.totalSlots
    val sinPartido = state.equipos.count { it.juegos == 0 }
    Surface(
        shape = MaterialTheme.shapes.medium,
        color = colores.surfaceContainerLow,
        border = BorderStroke(1.dp, colores.outlineVariant),
        modifier = Modifier.fillMaxWidth().padding(start = 16.dp, end = 16.dp, top = 4.dp, bottom = 4.dp),
    ) {
        Column(Modifier.padding(horizontal = 14.dp, vertical = 12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text("$ocupados", style = MaterialTheme.typography.titleLarge)
                Text(
                    " / $total horarios",
                    style = MaterialTheme.typography.labelLarge,
                    color = colores.onSurfaceVariant,
                    modifier = Modifier.weight(1f),
                )
                if (cambios > 0) {
                    Pill("$cambios sin publicar", background = colores.tertiaryContainer, content = colores.onTertiaryContainer)
                } else {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Icon(Icons.Default.CloudDone, null, Modifier.size(16.dp), tint = colores.primary)
                        Text(
                            "PUBLICADA",
                            style = MaterialTheme.typography.labelSmall,
                            color = colores.primary,
                            modifier = Modifier.padding(start = 4.dp),
                        )
                    }
                }
            }
            LinearProgressIndicator(
                progress = { if (total == 0) 0f else ocupados / total.toFloat() },
                strokeCap = StrokeCap.Round,
                gapSize = 0.dp,
                drawStopIndicator = {},
                trackColor = colores.outlineVariant,
                modifier = Modifier.fillMaxWidth().height(6.dp),
            )
            if (sinPartido > 0) {
                Surface(
                    onClick = onVerEquipos,
                    enabled = mostrarEquipos,
                    color = colores.surfaceContainerLow,
                    shape = MaterialTheme.shapes.extraSmall,
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Icon(Icons.Default.Groups, null, Modifier.size(16.dp), tint = colores.tertiary)
                        Text(
                            if (sinPartido == 1) "1 equipo sin partido esta semana" else "$sinPartido equipos sin partido esta semana",
                            style = MaterialTheme.typography.labelMedium,
                            color = colores.tertiary,
                            modifier = Modifier.padding(start = 6.dp),
                        )
                        if (mostrarEquipos) {
                            Text(" · Ver", style = MaterialTheme.typography.labelMedium, color = colores.primary)
                        }
                    }
                }
            } else if (state.equipos.isNotEmpty()) {
                Text("Todos los equipos tienen partido ✓", style = MaterialTheme.typography.labelMedium, color = colores.primary)
            }
        }
    }
}

/** Chips para resaltar un torneo: sus partidos y los horarios libres que tiene permitidos. */
@Composable
private fun FiltroTorneos(torneos: List<Torneo>, seleccionado: String?, onSelect: (String?) -> Unit) {
    Row(
        Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()).padding(horizontal = 16.dp, vertical = 2.dp),
        horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        FilterChip(
            selected = seleccionado == null,
            onClick = { onSelect(null) },
            label = { Text("Todos") },
        )
        torneos.forEach { t ->
            val color = torneoColor(t.id)
            FilterChip(
                selected = t.id == seleccionado,
                onClick = { onSelect(if (t.id == seleccionado) null else t.id) },
                label = { Text(t.nombre) },
                leadingIcon = { TorneoDot(t.id, size = 10.dp) },
                colors = FilterChipDefaults.filterChipColors(
                    selectedContainerColor = color.copy(alpha = 0.18f),
                    selectedLabelColor = MaterialTheme.colorScheme.onSurface,
                ),
                border = FilterChipDefaults.filterChipBorder(
                    enabled = true,
                    selected = t.id == seleccionado,
                    selectedBorderColor = color,
                    selectedBorderWidth = 1.5.dp,
                ),
            )
        }
    }
}

/** Tablero completo con una columna por día (tablets grandes). */
@Composable
private fun Tablero(
    partidos: Map<String, PartidoSemana>,
    cambiados: Set<String>,
    permitidos: Map<String, List<Torneo>>,
    filtro: String?,
    diaSeleccionado: String,
    onDiaClick: (String) -> Unit,
    onSlotClick: (String) -> Unit,
) {
    val esquema = LocalCancha.current.esquema
    val colores = MaterialTheme.colorScheme
    Row(
        Modifier.fillMaxSize().horizontalScroll(rememberScrollState()).padding(16.dp),
        horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Horarios.dias.forEach { dia ->
            val seleccionado = dia == diaSeleccionado
            val delDia = esquema[dia].orEmpty()
            Surface(
                shape = MaterialTheme.shapes.large,
                color = colores.surfaceContainer,
                border = if (seleccionado) BorderStroke(2.dp, colores.primary) else null,
                modifier = Modifier.width(240.dp).fillMaxHeight(),
            ) {
                Column(Modifier.verticalScroll(rememberScrollState()).padding(10.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Surface(
                        onClick = { onDiaClick(dia) },
                        color = if (seleccionado) colores.primary else colores.surfaceContainer,
                        contentColor = if (seleccionado) colores.onPrimary else colores.onSurface,
                        shape = MaterialTheme.shapes.small,
                    ) {
                        Column(Modifier.fillMaxWidth().padding(vertical = 6.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                            Text(dia.uppercase(), style = MaterialTheme.typography.titleMedium.merge(TeamNameStyle))
                            Text(
                                "${delDia.count { Horarios.slotKey(dia, it) in partidos }}/${delDia.size}",
                                style = MaterialTheme.typography.labelMedium,
                            )
                        }
                    }
                    delDia.forEach { hora ->
                        val key = Horarios.slotKey(dia, hora)
                        SlotCard(
                            hora = hora,
                            partido = partidos[key],
                            cambiado = key in cambiados,
                            permitidos = permitidos[key].orEmpty(),
                            filtro = filtro,
                            onClick = { onSlotClick(key) },
                        )
                    }
                    Spacer(Modifier.height(72.dp))
                }
            }
        }
    }
}

@Composable
private fun SlotCard(
    hora: String,
    partido: PartidoSemana?,
    cambiado: Boolean,
    permitidos: List<Torneo>,
    filtro: String?,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val colores = MaterialTheme.colorScheme
    if (partido == null) {
        val torneoFiltrado = permitidos.firstOrNull { it.id == filtro }
        val atenuado = filtro != null && torneoFiltrado == null
        val acento = torneoFiltrado?.let { torneoColor(it.id) }
        OutlinedCard(
            onClick = onClick,
            border = BorderStroke(if (acento != null) 1.5.dp else 1.dp, acento ?: colores.outlineVariant),
            colors = CardDefaults.outlinedCardColors(containerColor = acento?.copy(alpha = 0.06f) ?: colores.surface),
            modifier = modifier.fillMaxWidth().heightIn(min = 56.dp).alpha(if (atenuado) 0.4f else 1f),
        ) {
            Row(
                Modifier.fillMaxWidth().padding(horizontal = 14.dp, vertical = 12.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(hora, style = MaterialTheme.typography.titleMedium, color = colores.onSurfaceVariant)
                Text(
                    if (torneoFiltrado != null) "Libre para ${torneoFiltrado.nombre}" else "Libre",
                    style = MaterialTheme.typography.labelMedium,
                    color = acento ?: colores.outline,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.padding(start = 10.dp).weight(1f),
                )
                // Qué torneos pueden jugar aquí
                if (filtro == null) {
                    Row(horizontalArrangement = Arrangement.spacedBy(3.dp), modifier = Modifier.padding(end = 8.dp)) {
                        permitidos.take(5).forEach { TorneoDot(it.id, size = 7.dp) }
                    }
                }
                Icon(Icons.Default.Add, "Asignar", tint = acento ?: colores.outline)
            }
        }
        return
    }
    val atenuado = filtro != null && partido.torneoId != filtro
    Card(
        onClick = onClick,
        colors = CardDefaults.cardColors(containerColor = colores.surfaceContainerLow),
        border = if (cambiado) BorderStroke(1.5.dp, colores.tertiary) else BorderStroke(1.dp, colores.outlineVariant),
        modifier = modifier.fillMaxWidth().heightIn(min = 88.dp).alpha(
            when {
                atenuado -> 0.35f
                partido.finalizado -> 0.6f
                else -> 1f
            },
        ),
    ) {
        Row(Modifier.height(IntrinsicSize.Min)) {
            FranjaTorneo(partido.torneoId, Modifier.fillMaxHeight())
            Column(Modifier.weight(1f).padding(horizontal = 12.dp, vertical = 10.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(hora, style = MaterialTheme.typography.titleMedium)
                    TorneoEtiqueta(
                        partido.torneoId,
                        partido.nombreTorneo,
                        Modifier.padding(start = 10.dp).weight(1f),
                    )
                    when {
                        partido.finalizado -> Icon(Icons.Default.CheckCircle, "Finalizado", Modifier.size(18.dp), tint = colores.primary)
                        cambiado -> Pill("Sin publicar", background = colores.tertiaryContainer, content = colores.onTertiaryContainer)
                    }
                }
                Enfrentamiento(partido.local, partido.visitor)
            }
        }
    }
}

/** Lista de equipos con cuántos partidos tienen esta semana; primero los que aún no juegan. */
@Composable
private fun EquiposPanel(equipos: List<EquipoJornada>, modifier: Modifier = Modifier) {
    var filtro by rememberSaveable { mutableStateOf("") }
    val filtrados = equipos
        .filter { it.nombre.contains(filtro, ignoreCase = true) || it.nombreTorneo.contains(filtro, ignoreCase = true) }
        .sortedBy { it.juegos > 0 }
    val sinPartido = equipos.count { it.juegos == 0 }

    Column(modifier.padding(12.dp)) {
        Text("EQUIPOS", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        Text(
            if (sinPartido == 0) "Todos tienen partido esta semana" else "$sinPartido sin partido esta semana",
            style = MaterialTheme.typography.bodySmall,
            color = if (sinPartido == 0) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.tertiary,
        )
        OutlinedTextField(
            value = filtro,
            onValueChange = { filtro = it },
            placeholder = { Text("Filtrar…") },
            leadingIcon = { Icon(Icons.Default.Search, null) },
            singleLine = true,
            modifier = Modifier.fillMaxWidth().padding(vertical = 8.dp),
        )
        LazyColumn(Modifier.weight(1f)) {
            items(filtrados, key = { "${it.torneoId}-${it.nombre}" }) { eq ->
                ListItem(
                    modifier = Modifier.alpha(if (eq.juegos > 0) 0.5f else 1f).animateItem(),
                    leadingContent = { TorneoDot(eq.torneoId, size = 10.dp) },
                    headlineContent = { Text(eq.nombre, style = MaterialTheme.typography.titleSmall.merge(TeamNameStyle)) },
                    supportingContent = { Text(eq.nombreTorneo, color = torneoColor(eq.torneoId)) },
                    trailingContent = {
                        if (eq.juegos > 0) Badge(containerColor = MaterialTheme.colorScheme.primary) { Text("${eq.juegos}") }
                        else Text("LIBRE", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.tertiary)
                    },
                )
            }
        }
    }
}

private enum class LadoSlot { Local, Visitante }

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun SlotEditorSheet(
    slotKey: String,
    actual: PartidoSemana?,
    torneos: List<Torneo>,
    equipos: List<EquipoJornada>,
    ocupados: Set<String>,
    torneoInicial: String?,
    puedeAbrirMarcador: Boolean,
    onSave: (destino: String, Torneo, String, String?) -> Unit,
    onRemove: () -> Unit,
    onOpenMatch: () -> Unit,
    onDismiss: () -> Unit,
) {
    var destino by remember(slotKey) { mutableStateOf(slotKey) }
    var cambiandoHorario by remember(slotKey) { mutableStateOf(false) }
    val permitidos = remember(torneos, destino) { torneos.filter { destino in it.horariosPermitidos } }
    val otros = remember(torneos, destino) { torneos.filter { destino !in it.horariosPermitidos } }
    var torneoId by remember(slotKey) {
        mutableStateOf(
            actual?.torneoId
                ?: torneoInicial?.takeIf { id -> torneos.any { it.id == id } }
                ?: (permitidos + otros).firstOrNull()?.id,
        )
    }
    var local by remember(slotKey) { mutableStateOf(actual?.local) }
    var visitor by remember(slotKey) { mutableStateOf(actual?.visitor) }
    var lado by remember(slotKey) { mutableStateOf(if (actual?.local == null) LadoSlot.Local else LadoSlot.Visitante) }
    val torneo = torneos.firstOrNull { it.id == torneoId }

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

                // ---- Cambiar de horario ----
                AnimatedVisibility(visible = cambiandoHorario) {
                    SelectorHorario(
                        destino = destino,
                        origen = slotKey,
                        ocupados = ocupados,
                        torneo = torneo,
                        onSelect = { destino = it },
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
                        (permitidos + otros).forEach { t ->
                            TorneoChip(t, seleccionado = t.id == torneoId, permitido = t in permitidos) {
                                if (t.id != torneoId) { torneoId = t.id; local = null; visitor = null; lado = LadoSlot.Local }
                            }
                        }
                    }
                    if (torneo != null && destino !in torneo.horariosPermitidos) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Icon(Icons.Default.Schedule, null, Modifier.size(16.dp), tint = MaterialTheme.colorScheme.tertiary)
                            Text(
                                "Este horario no está entre los permitidos de ${torneo.nombre}.",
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
                    modifier = Modifier.fillMaxWidth().padding(start = 20.dp, end = 20.dp, top = 12.dp).height(48.dp),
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
                        modifier = Modifier.weight(1f).height(52.dp),
                    ) {
                        Icon(Icons.Default.DeleteOutline, null, Modifier.size(18.dp), tint = MaterialTheme.colorScheme.error)
                        Spacer(Modifier.width(6.dp))
                        Text("Quitar", color = MaterialTheme.colorScheme.error)
                    }
                }
                Button(
                    onClick = {
                        val l = local
                        if (torneo != null && l != null) onSave(destino, torneo, l, visitor)
                        onDismiss()
                    },
                    enabled = torneo != null && local != null,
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

/** Todos los horarios de la semana; los ocupados se bloquean y los permitidos del torneo se marcan. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun SelectorHorario(destino: String, origen: String, ocupados: Set<String>, torneo: Torneo?, onSelect: (String) -> Unit) {
    val esquema = LocalCancha.current.esquema
    val colores = MaterialTheme.colorScheme
    Surface(shape = MaterialTheme.shapes.medium, color = colores.surfaceContainer, modifier = Modifier.animateContentSize()) {
        Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Text(
                torneo?.let { "Con ● están los horarios permitidos de ${it.nombre}" } ?: "Elige un horario libre",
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
                            FilterChip(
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
private fun SeccionTitulo(texto: String) {
    Text(texto.uppercase(), style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
}

/** Un lado del partido en la vista previa; el activo es el que se está eligiendo. */
@Composable
private fun LadoCard(titulo: String, equipo: String?, activo: Boolean, onClick: () -> Unit, modifier: Modifier = Modifier) {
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
private fun TorneoChip(torneo: Torneo, seleccionado: Boolean, permitido: Boolean, onClick: () -> Unit) {
    val color = torneoColor(torneo.id)
    FilterChip(
        selected = seleccionado,
        onClick = onClick,
        label = { Text(torneo.nombre) },
        leadingIcon = when {
            seleccionado -> { { Icon(Icons.Default.Check, null, Modifier.size(18.dp), tint = color) } }
            !permitido -> { { Icon(Icons.Default.Schedule, "Fuera de horario", Modifier.size(18.dp)) } }
            else -> { { TorneoDot(torneo.id, size = 10.dp) } }
        },
        colors = FilterChipDefaults.filterChipColors(selectedContainerColor = color.copy(alpha = 0.18f)),
        border = FilterChipDefaults.filterChipBorder(
            enabled = true,
            selected = seleccionado,
            selectedBorderColor = color,
            selectedBorderWidth = 1.5.dp,
        ),
        modifier = Modifier.alpha(if (permitido || seleccionado) 1f else 0.6f),
    )
}

@Composable
private fun EquipoOpcion(
    nombre: String,
    juegos: Int,
    seleccionado: Boolean,
    bloqueado: Boolean,
    modifier: Modifier = Modifier,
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
                        juegos == 0 -> "Libre esta semana"
                        juegos == 1 -> "Ya juega 1 vez"
                        else -> "Ya juega $juegos veces"
                    },
                    style = MaterialTheme.typography.labelSmall.copy(letterSpacing = 0.sp),
                    color = when {
                        seleccionado -> colores.onPrimary.copy(alpha = 0.8f)
                        juegos > 0 -> colores.tertiary
                        else -> colores.onSurfaceVariant
                    },
                )
            }
            if (seleccionado) Icon(Icons.Default.CheckCircle, null, Modifier.size(20.dp))
        }
    }
}
