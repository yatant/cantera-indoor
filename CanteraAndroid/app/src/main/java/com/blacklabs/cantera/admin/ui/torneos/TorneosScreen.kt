package com.blacklabs.cantera.admin.ui.torneos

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
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.TextButton
import com.blacklabs.cantera.admin.ui.components.FranjaTorneo
import com.blacklabs.cantera.admin.ui.theme.torneoColor
import androidx.compose.material.icons.filled.EmojiEvents
import androidx.compose.material.icons.filled.Groups
import androidx.compose.material.icons.filled.SportsSoccer
import androidx.compose.material.icons.filled.TouchApp
import androidx.compose.material.icons.filled.VisibilityOff
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ExtendedFloatingActionButton
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.material3.adaptive.ExperimentalMaterial3AdaptiveApi
import androidx.compose.material3.adaptive.layout.AnimatedPane
import androidx.compose.material3.adaptive.layout.ListDetailPaneScaffoldRole
import androidx.compose.material3.adaptive.layout.PaneAdaptedValue
import androidx.compose.material3.adaptive.navigation.NavigableListDetailPaneScaffold
import androidx.compose.material3.adaptive.navigation.rememberListDetailPaneScaffoldNavigator
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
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
    vm: TorneosViewModel = viewModel(),
) {
    val state by vm.state.collectAsStateWithLifecycle()
    val navigator = rememberListDetailPaneScaffoldNavigator<String>()
    val scope = rememberCoroutineScope()
    val snackbar = remember { SnackbarHostState() }
    var navegacionPendiente by remember { mutableStateOf<(() -> Unit)?>(null) }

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
    onLogout: () -> Unit,
    programadosPorTorneo: Map<String, Int>,
    onVerJornada: (String) -> Unit,
) {
    val scrollBehavior = TopAppBarDefaults.pinnedScrollBehavior()
    Scaffold(
        modifier = Modifier.nestedScroll(scrollBehavior.nestedScrollConnection),
        topBar = {
            TopAppBar(
                title = {
                    Column {
                        Text("TORNEOS", style = MaterialTheme.typography.headlineSmall)
                        Text(
                            "Categorías y plantillas",
                            style = MaterialTheme.typography.labelMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                },
                actions = { AccountMenu(onLogout) },
                scrollBehavior = scrollBehavior,
            )
        },
        floatingActionButton = {
            ExtendedFloatingActionButton(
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
                horizontalArrangement = Arrangement.spacedBy(16.dp),
                verticalArrangement = Arrangement.spacedBy(16.dp),
                modifier = Modifier.fillMaxSize(),
            ) {
                item(span = { GridItemSpan(maxLineSpan) }) {
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        FilterChip(
                            selected = state.mostrarInactivos,
                            onClick = onToggleInactivos,
                            label = { Text("Mostrar inactivos") },
                            leadingIcon = { Icon(Icons.Default.VisibilityOff, null, Modifier.size(18.dp)) },
                        )
                    }
                }
                if (state.visibles.isEmpty()) {
                    item(span = { GridItemSpan(maxLineSpan) }) {
                        EmptyState(Icons.Default.EmojiEvents, "No hay torneos", subtitle = "Pulsa “Nuevo torneo” para crear el primero.")
                    }
                }
                items(state.visibles, key = { it.id }) { torneo ->
                    TorneoCard(
                        torneo,
                        seleccionado = torneo.id == seleccion,
                        programados = programadosPorTorneo[torneo.id] ?: 0,
                        onClick = { onOpen(torneo.id) },
                        onVerJornada = { onVerJornada(torneo.id) },
                    )
                }
            }
        }
    }
}

@Composable
private fun TorneoCard(
    torneo: Torneo,
    seleccionado: Boolean,
    programados: Int,
    onClick: () -> Unit,
    onVerJornada: () -> Unit,
) {
    val color = torneoColor(torneo.id)
    val activo = torneo.status != TorneoStatus.Inactivo
    Card(
        onClick = onClick,
        colors = CardDefaults.elevatedCardColors(),
        elevation = CardDefaults.elevatedCardElevation(),
        border = if (seleccionado) BorderStroke(2.dp, color) else null,
        modifier = Modifier.fillMaxWidth(),
    ) {
        Row(Modifier.height(IntrinsicSize.Min)) {
            FranjaTorneo(torneo.id.takeIf { activo }, Modifier.fillMaxHeight())
            Column(Modifier.weight(1f).padding(start = 18.dp, end = 12.dp, top = 18.dp, bottom = 8.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    StatusChip(torneo.status)
                    if (torneo.status == TorneoStatus.Liguilla && torneo.configLiguilla != null) {
                        Text(
                            torneo.configLiguilla.campeon?.let { "🏆 $it" } ?: torneo.configLiguilla.rondaActual,
                            style = MaterialTheme.typography.labelMedium,
                            color = MaterialTheme.colorScheme.tertiary,
                            modifier = Modifier.padding(start = 8.dp),
                        )
                    }
                }
                Text(
                    torneo.nombre.uppercase(),
                    style = MaterialTheme.typography.titleLarge.merge(TeamNameStyle),
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis,
                )
                Row(horizontalArrangement = Arrangement.spacedBy(16.dp)) {
                    Meta(Icons.Default.Groups, "${torneo.equipos.size} equipos")
                    Meta(Icons.Default.SportsSoccer, "${torneo.games.size} jugados")
                }
                if (activo) {
                    HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant)
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Icon(Icons.Default.CalendarMonth, null, Modifier.size(16.dp), tint = color)
                        Text(
                            when (programados) {
                                0 -> "Sin partidos esta semana"
                                1 -> "1 partido esta semana"
                                else -> "$programados partidos esta semana"
                            },
                            style = MaterialTheme.typography.labelMedium,
                            color = if (programados == 0) MaterialTheme.colorScheme.tertiary else MaterialTheme.colorScheme.onSurface,
                            modifier = Modifier.padding(start = 6.dp).weight(1f),
                        )
                        TextButton(onClick = onVerJornada) {
                            Text("Ver en Jornada", color = color)
                            Icon(Icons.AutoMirrored.Filled.ArrowForward, null, Modifier.padding(start = 4.dp).size(16.dp), tint = color)
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun Meta(icon: ImageVector, text: String) {
    Row(verticalAlignment = Alignment.CenterVertically) {
        Icon(icon, null, Modifier.size(16.dp), tint = MaterialTheme.colorScheme.onSurfaceVariant)
        Text(
            text,
            style = MaterialTheme.typography.labelMedium,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            modifier = Modifier.padding(start = 4.dp),
        )
    }
}
