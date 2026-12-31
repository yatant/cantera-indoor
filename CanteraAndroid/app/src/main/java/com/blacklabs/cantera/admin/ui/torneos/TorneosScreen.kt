package com.blacklabs.cantera.admin.ui.torneos

import com.blacklabs.cantera.admin.ui.components.ChipAccion
import androidx.compose.material.icons.filled.Refresh
import com.blacklabs.cantera.admin.ui.components.Dibujo
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.GridItemSpan
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.automirrored.filled.ArrowForward
import androidx.compose.material.icons.filled.CalendarMonth
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Surface
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.graphics.Color
import com.blacklabs.cantera.admin.domain.TablaPosiciones
import com.blacklabs.cantera.admin.domain.TorneoCorto
import com.blacklabs.cantera.admin.ui.components.FranjaTorneo
import com.blacklabs.cantera.admin.ui.theme.torneoColor
import androidx.compose.material.icons.filled.EmojiEvents
import androidx.compose.material.icons.filled.TouchApp
import androidx.compose.material.icons.filled.VisibilityOff
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.material3.adaptive.ExperimentalMaterial3AdaptiveApi
import androidx.compose.material3.adaptive.layout.AnimatedPane
import androidx.compose.material3.adaptive.layout.ListDetailPaneScaffoldRole
import androidx.compose.material3.adaptive.layout.PaneAdaptedValue
import androidx.compose.material3.adaptive.navigation.NavigableListDetailPaneScaffold
import androidx.compose.material3.adaptive.navigation.rememberListDetailPaneScaffoldNavigator
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.input.nestedscroll.nestedScroll
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.blacklabs.cantera.admin.data.Torneo
import com.blacklabs.cantera.admin.data.TorneoStatus
import com.blacklabs.cantera.admin.ui.components.AccountMenu
import com.blacklabs.cantera.admin.ui.components.ConfirmDialog
import com.blacklabs.cantera.admin.ui.components.EmptyState
import com.blacklabs.cantera.admin.ui.components.LoadingBox
import com.blacklabs.cantera.admin.ui.components.StatusChip
import com.blacklabs.cantera.admin.ui.theme.TeamNameStyle
import kotlinx.coroutines.launch
import com.blacklabs.cantera.admin.ui.components.ChipFiltro
import com.blacklabs.cantera.admin.ui.components.BotonFlotante
import com.blacklabs.cantera.admin.ui.components.BarraSuperior
import androidx.compose.runtime.getValue
import androidx.compose.runtime.setValue

private const val NUEVO = "__nuevo__"

/**
 * Torneos con patrón lista-detalle:
 * en teléfono se navega de la lista al editor; en tablet ambos paneles se ven a la vez.
 */
@OptIn(ExperimentalMaterial3AdaptiveApi::class)
@Composable
fun TorneosScreen(
    onLogout: () -> Unit,
    /** Partidos programados esta semana por torneo (lo que se ve en Jornada). */
    programadosPorTorneo: Map<String, Int>,
    onVerJornada: (torneoId: String) -> Unit,
    /** Avisa si hay un torneo con cambios sin guardar, para preguntar antes de cambiar de cancha o de sección. */
    onSinGuardar: (Boolean) -> Unit = {},
    vm: TorneosViewModel = viewModel(),
) {
    val state by vm.state.collectAsStateWithLifecycle()
    val navigator = rememberListDetailPaneScaffoldNavigator<String>()
    val scope = rememberCoroutineScope()
    val snackbar = remember { SnackbarHostState() }
    var navegacionPendiente by remember { mutableStateOf<(() -> Unit)?>(null) }

    LaunchedEffect(state.hayCambios) { onSinGuardar(state.hayCambios) }
    LaunchedEffect(Unit) { vm.mensajes.collect { snackbar.showSnackbar(it) } }

    // Sincroniza el borrador con el elemento abierto en el navegador
    val seleccion = navigator.currentDestination?.contentKey
    LaunchedEffect(seleccion) {
        when (seleccion) {
            null -> vm.cerrar()
            NUEVO -> if (state.draft?.esNuevo != true) vm.nuevo()
            else -> if (state.draft?.id != seleccion) vm.abrir(seleccion)
        }
    }

    val dosPaneles = navigator.scaffoldValue[ListDetailPaneScaffoldRole.List] == PaneAdaptedValue.Expanded &&
        navigator.scaffoldValue[ListDetailPaneScaffoldRole.Detail] == PaneAdaptedValue.Expanded

    // Si hay cambios sin guardar, pregunta antes de cambiar de torneo
    fun conConfirmacion(accion: () -> Unit) {
        if (state.hayCambios) navegacionPendiente = accion else accion()
    }

    fun abrir(key: String) = conConfirmacion {
        scope.launch { navigator.navigateTo(ListDetailPaneScaffoldRole.Detail, key) }
    }

    Scaffold(
        snackbarHost = { SnackbarHost(snackbar) },
        contentWindowInsets = WindowInsets(0),
    ) { _ ->
        NavigableListDetailPaneScaffold(
            navigator = navigator,
            listPane = {
                AnimatedPane {
                    TorneosList(
                        state = state,
                        seleccion = seleccion,
                        onOpen = ::abrir,
                        onNew = {
                            conConfirmacion {
                                vm.nuevo()
                                scope.launch { navigator.navigateTo(ListDetailPaneScaffoldRole.Detail, NUEVO) }
                            }
                        },
                        onToggleInactivos = vm::toggleInactivos,
                        onRecalcular = vm::recalcularResumenes,
                        onLogout = onLogout,
                        programadosPorTorneo = programadosPorTorneo,
                        onVerJornada = onVerJornada,
                    )
                }
            },
            detailPane = {
                AnimatedPane {
                    val draft = state.draft
                    if (draft == null) {
                        EmptyState(
                            icon = Icons.Default.TouchApp,
                            title = "Selecciona un torneo",
                            subtitle = "O crea uno nuevo para empezar a editar.",
                            ilustracion = Dibujo.Trofeo,
                        )
                    } else {
                        BackHandler(enabled = state.hayCambios) {
                            navegacionPendiente = { scope.launch { navigator.navigateBack() } }
                        }
                        TorneoEditor(
                            state = state,
                            draft = draft,
                            vm = vm,
                            mostrarAtras = !dosPaneles,
                            onBack = { conConfirmacion { scope.launch { navigator.navigateBack() } } },
                            onDeleted = { scope.launch { navigator.navigateBack() } },
                        )
                    }
                }
            },
        )
    }

    navegacionPendiente?.let { accion ->
        ConfirmDialog(
            title = "Cambios sin guardar",
            text = "Si sales ahora perderás los cambios de este torneo.",
            confirmLabel = "Descartar",
            destructive = true,
            onConfirm = {
                vm.cerrar()
                accion()
            },
            onDismiss = { navegacionPendiente = null },
        )
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun TorneosList(
    state: TorneosUiState,
    seleccion: String?,
    onOpen: (String) -> Unit,
    onNew: () -> Unit,
    onToggleInactivos: () -> Unit,
    onRecalcular: () -> Unit,
    onLogout: () -> Unit,
    programadosPorTorneo: Map<String, Int>,
    onVerJornada: (String) -> Unit,
) {
    val scrollBehavior = TopAppBarDefaults.pinnedScrollBehavior()
    Scaffold(
        modifier = Modifier.nestedScroll(scrollBehavior.nestedScrollConnection),
        topBar = {
            BarraSuperior(
                titulo = "Torneos",
                subtitulo = "Categorías y plantillas",
                scrollBehavior = scrollBehavior,
            ) { AccountMenu(onLogout) }
        },
        floatingActionButton = {
            BotonFlotante(
                onClick = onNew,
                icon = { Icon(Icons.Default.Add, null) },
                text = { Text("Nuevo torneo") },
            )
        },
    ) { padding ->
        when {
            state.cargando -> LoadingBox(Modifier.padding(padding))
            else -> LazyVerticalGrid(
                columns = GridCells.Adaptive(minSize = 280.dp),
                contentPadding = PaddingValues(
                    start = 16.dp, end = 16.dp,
                    top = padding.calculateTopPadding() + 8.dp,
                    bottom = padding.calculateBottomPadding() + 96.dp,
                ),
                horizontalArrangement = Arrangement.spacedBy(12.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp),
                modifier = Modifier.fillMaxSize(),
            ) {
                item(span = { GridItemSpan(maxLineSpan) }) {
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        ChipFiltro(
                            selected = state.mostrarInactivos,
                            onClick = onToggleInactivos,
                            label = { Text("Mostrar inactivos") },
                            leadingIcon = { Icon(Icons.Default.VisibilityOff, null, Modifier.size(18.dp)) },
                        )
                        // Rehace el Salón de la fama y el historial de jugadores de la web (como el panel)
                        var confirmar by remember { mutableStateOf(false) }
                        ChipAccion(
                            onClick = { if (!state.recalculando) confirmar = true },
                            label = { Text(if (state.recalculando) "Recalculando…" else "Recalcular resúmenes") },
                            leadingIcon = { Icon(Icons.Default.Refresh, null, Modifier.size(18.dp)) },
                        )
                        if (confirmar) ConfirmDialog(
                            title = "¿Recalcular resúmenes?",
                            text = "Lee una vez todos los torneos con campeón (1 lectura por torneo) y rehace el Salón de la fama y el historial de los jugadores que usa la web pública.",
                            confirmLabel = "Recalcular",
                            onConfirm = { confirmar = false; onRecalcular() },
                            onDismiss = { confirmar = false },
                            icon = Icons.Default.Refresh,
                        )
                    }
                }
                if (state.visibles.isEmpty()) {
                    item(span = { GridItemSpan(maxLineSpan) }) {
                        EmptyState(Icons.Default.EmojiEvents, "No hay torneos", subtitle = "Pulsa “Nuevo torneo” para crear el primero.", ilustracion = Dibujo.Trofeo)
                    }
                }
                items(state.visibles, key = { it.id }) { torneo -> Box(Modifier.animateItem()) {
                    TorneoCard(
                        torneo,
                        seleccionado = torneo.id == seleccion,
                        programados = programadosPorTorneo[torneo.id] ?: 0,
                        onClick = { onOpen(torneo.id) },
                        onVerJornada = { onVerJornada(torneo.id) },
                    )
                } }
            }
        }
    }
}

/**
 * Tarjeta compacta de un torneo: nombre y estado arriba, tres cifras (equipos, jugados y partidos de
 * esta semana) y el líder o la ronda de liguilla. Toda la tarjeta abre el torneo; el botón pequeño
 * lleva a la Jornada con el torneo resaltado.
 */
@Composable
private fun TorneoCard(
    torneo: Torneo,
    seleccionado: Boolean,
    programados: Int,
    onClick: () -> Unit,
    onVerJornada: () -> Unit,
) {
    val colores = MaterialTheme.colorScheme
    val color = torneoColor(torneo.id)
    val activo = torneo.status != TorneoStatus.Inactivo
    val esCorto = TorneoCorto.esCorto(torneo)
    val lider = remember(torneo.games, torneo.equipos) {
        if (torneo.games.isEmpty() || esCorto) null else TablaPosiciones.calcular(torneo).firstOrNull()
    }
    val destacado: String? = when {
        torneo.status == TorneoStatus.Liguilla && torneo.configLiguilla != null ->
            torneo.configLiguilla.campeon?.let { "🏆 Campeón: $it" } ?: "${if (esCorto) torneo.tipo.label else "Liguilla"} · ${torneo.configLiguilla.rondaActual}"
        lider != null && lider.pj > 0 -> "1° ${lider.nombre} · ${lider.pts} pts"
        esCorto -> torneo.tipo.label
        else -> null
    }
    Card(
        onClick = onClick,
        shape = MaterialTheme.shapes.large,
        colors = CardDefaults.cardColors(containerColor = colores.surfaceContainerLow),
        border = BorderStroke(if (seleccionado) 2.dp else 1.dp, if (seleccionado) color else colores.outlineVariant),
        modifier = Modifier.fillMaxWidth().alpha(if (activo) 1f else 0.6f),
    ) {
        Row(Modifier.height(IntrinsicSize.Min)) {
            FranjaTorneo(torneo.id.takeIf { activo }, Modifier.fillMaxHeight())
            Column(
                Modifier.weight(1f).padding(start = 14.dp, end = 12.dp, top = 12.dp, bottom = 12.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                // Nombre + estado
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(
                        torneo.nombre.uppercase(),
                        style = MaterialTheme.typography.titleMedium.merge(TeamNameStyle),
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.weight(1f),
                    )
                    StatusChip(
                        torneo.status, Modifier.padding(start = 8.dp),
                        texto = when {
                            !esCorto || torneo.status != TorneoStatus.Liguilla -> torneo.status.label
                            torneo.configLiguilla?.campeon != null -> "Terminado"
                            else -> "Eliminatorias"
                        },
                    )
                }
                // Cifras
                Row(verticalAlignment = Alignment.Bottom) {
                    Cifra("${torneo.equipos.size}", "equipos")
                    SeparadorCifra()
                    Cifra("${torneo.games.size}", "jugados")
                    if (activo) {
                        SeparadorCifra()
                        Cifra(
                            "$programados",
                            "esta semana",
                            color = if (programados == 0) colores.tertiary else colores.onSurface,
                        )
                    }
                }
                if (destacado != null || activo) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text(
                            destacado.orEmpty(),
                            style = MaterialTheme.typography.labelMedium,
                            color = if (torneo.status == TorneoStatus.Liguilla) colores.tertiary else colores.onSurfaceVariant,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                            modifier = Modifier.weight(1f),
                        )
                        if (activo) {
                            Surface(
                                onClick = onVerJornada,
                                shape = CircleShape,
                                color = color.copy(alpha = 0.12f),
                                contentColor = color,
                                modifier = Modifier.padding(start = 8.dp),
                            ) {
                                Row(
                                    Modifier.padding(start = 10.dp, end = 8.dp, top = 6.dp, bottom = 6.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                ) {
                                    Icon(Icons.Default.CalendarMonth, null, Modifier.size(14.dp))
                                    Text(
                                        "Jornada",
                                        style = MaterialTheme.typography.labelMedium,
                                        maxLines = 1,
                                        softWrap = false,
                                        modifier = Modifier.padding(horizontal = 4.dp),
                                    )
                                    Icon(Icons.AutoMirrored.Filled.ArrowForward, "Ver en Jornada", Modifier.size(14.dp))
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}

/** Número grande con su etiqueta debajo. */
@Composable
private fun Cifra(valor: String, etiqueta: String, color: Color = MaterialTheme.colorScheme.onSurface) {
    Column {
        Text(valor, style = MaterialTheme.typography.titleLarge.merge(TeamNameStyle), color = color)
        Text(etiqueta, style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
    }
}

@Composable
private fun SeparadorCifra() {
    Box(
        Modifier.padding(horizontal = 12.dp, vertical = 4.dp).width(1.dp).height(28.dp)
            .background(MaterialTheme.colorScheme.outlineVariant),
    )
}
