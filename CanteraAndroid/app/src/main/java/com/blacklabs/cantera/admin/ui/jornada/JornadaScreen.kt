package com.blacklabs.cantera.admin.ui.jornada

import com.blacklabs.cantera.admin.ui.components.LocalCancha
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.scaleIn
import androidx.compose.animation.scaleOut
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.AutoAwesome
import androidx.compose.material.icons.filled.CloudDone
import androidx.compose.material.icons.filled.CloudUpload
import androidx.compose.material.icons.filled.DeleteSweep
import androidx.compose.material.icons.filled.Groups
import androidx.compose.material.icons.filled.Link
import androidx.compose.material.icons.filled.MoreVert
import androidx.compose.material.icons.filled.Share
import androidx.compose.material.icons.filled.Warning
import androidx.compose.material.icons.automirrored.filled.Undo
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.VerticalDivider
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.platform.LocalContext
import kotlinx.coroutines.launch
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.blacklabs.cantera.admin.data.Horarios
import com.blacklabs.cantera.admin.data.Torneo
import com.blacklabs.cantera.admin.domain.AgendaRentas
import com.blacklabs.cantera.admin.ui.components.AccountMenu
import com.blacklabs.cantera.admin.ui.components.ConfirmDialog
import com.blacklabs.cantera.admin.ui.components.DayStrip
import com.blacklabs.cantera.admin.ui.components.DiasPager
import com.blacklabs.cantera.admin.ui.components.LoadingBox
import com.blacklabs.cantera.admin.ui.components.Pill
import com.blacklabs.cantera.admin.ui.components.TorneoDot
import com.blacklabs.cantera.admin.ui.components.WidthClass
import com.blacklabs.cantera.admin.ui.components.widthClassOf
import com.blacklabs.cantera.admin.ui.theme.torneoColor
import com.blacklabs.cantera.admin.ui.components.ChipFiltro
import com.blacklabs.cantera.admin.ui.components.BotonFlotante
import com.blacklabs.cantera.admin.ui.components.BarraSuperior
import androidx.compose.runtime.getValue
import androidx.compose.runtime.setValue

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
    var verLigados by remember { mutableStateOf(false) }
    val context = LocalContext.current
    val scope = rememberCoroutineScope()

    // Compartir en Facebook: siempre lo publicado (lo que ve el público), no lo que se está editando
    fun compartir() {
        val datos = JornadaCompartir.porDia(state.remotos.values, state.domingo)
        if (datos.total == 0) {
            val m = if (state.hayCambios) "Publica la jornada antes de compartirla." else "No hay partidos publicados esta semana."
            scope.launch { snackbar.showSnackbar(m) }
            return
        }
        JornadaCompartir.compartir(context, datos, state.cancha.nombre, "${state.semanaId}-${state.cancha.id}")
        if (state.hayCambios) scope.launch { snackbar.showSnackbar("Se compartió lo publicado; tienes cambios sin publicar.") }
    }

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
    val rentas = state.rentasPorSlot
    val choques = rentas.filterKeys { it in state.locales && state.locales[it]?.finalizado != true }
    val empalmes = state.choquesLigados

    BoxWithConstraints(Modifier.fillMaxSize()) {
        val widthClass = widthClassOf(maxWidth)

        Scaffold(
            snackbarHost = { SnackbarHost(snackbar) },
            topBar = {
                BarraSuperior(
                    titulo = "Jornada",
                    subtitulo = "Semana ${state.semanaId}",
                ) {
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
                                text = { Text("Equipos ligados") },
                                leadingIcon = { Icon(Icons.Default.Link, null) },
                                onClick = { menu = false; verLigados = true },
                            )
                            DropdownMenuItem(
                                text = { Text("Compartir en Facebook") },
                                leadingIcon = { Icon(Icons.Default.Share, null) },
                                onClick = { menu = false; compartir() },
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
                }
            },
            floatingActionButton = {
                AnimatedVisibility(visible = state.hayCambios, enter = scaleIn(), exit = scaleOut()) {
                    BotonFlotante(
                        onClick = { if (!state.publicando) confirmarPublicar = true },
                        icon = { Icon(Icons.Default.CloudUpload, null) },
                        text = { Text(if (state.publicando) "Publicando…" else "Publicar (${cambiados.size})") },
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
                    choques = choques.size,
                    empalmes = empalmes.size,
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
                            rentas = rentas,
                            empalmes = empalmes,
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
                                    rentas = rentas[key].orEmpty(),
                                    empalmes = empalmes[key].orEmpty(),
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
            rentasPorSlot = rentas,
            ocupadosLigados = state.ocupadosTodos,
            torneoInicial = torneoFiltro,
            // Solo se puede abrir el marcador de un partido ya publicado tal cual, con rival y sin jugar
            puedeAbrirMarcador = actual != null && actual.visitor != null && !actual.finalizado && key !in cambiados,
            onSave = { destino, torneo, local, visitor -> vm.asignar(destino, torneo, local, visitor, origen = key) },
            onRemove = { vm.quitar(key) },
            onOpenMatch = { onOpenMatch(key) },
            onDismiss = { slotAbierto = null },
        )
    }

    if (verLigados) {
        EquiposLigadosSheet(
            state = state,
            onGuardar = vm::guardarGrupo,
            onBorrar = vm::borrarGrupo,
            onDismiss = { verLigados = false },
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
        val base = "Se guardarán ${state.locales.size} partidos para la semana ${state.semanaId} " +
            "(${cambiados.size} cambios). La página pública y la pestaña Partidos se actualizarán al instante."
        val avisoRentas = if (choques.isEmpty()) "" else {
            val lista = choques.entries
                .sortedBy { (k, _) -> Horarios.dias.indexOf(Horarios.diaDe(k)) * 10_000 + AgendaRentas.intervaloSlot(Horarios.diaDe(k), Horarios.horaDe(k), esquema).first }
                .joinToString("\n") { (k, r) -> "• ${Horarios.diaDe(k)} ${Horarios.horaDe(k)}: renta ${r.joinToString(", ", transform = AgendaRentas::textoRenta)}" }
            "\n\n⚠ ${if (choques.size == 1) "1 partido choca" else "${choques.size} partidos chocan"} con rentas apartadas:\n$lista\n\n" +
                "Mueve el partido o cambia la renta en Cobros → Rentas antes de publicar."
        }
        val avisoLigados = if (empalmes.isEmpty()) "" else {
            val lista = empalmes.entries
                .sortedBy { (k, _) -> Horarios.dias.indexOf(Horarios.diaDe(k)) * 10_000 + AgendaRentas.intervaloSlot(Horarios.diaDe(k), Horarios.horaDe(k), esquema).first }
                .joinToString("\n") { (k, e) -> "• ${Horarios.diaDe(k)} ${Horarios.horaDe(k)}: ${e.joinToString("; ") { it.texto }}" }
            "\n\n⚠ ${if (empalmes.size == 1) "1 partido se empalma" else "${empalmes.size} partidos se empalman"} con otra cancha (equipos ligados o jugadores en común):\n$lista"
        }
        val hayAvisos = choques.isNotEmpty() || empalmes.isNotEmpty()
        ConfirmDialog(
            title = if (!hayAvisos) "¿Publicar jornada?" else "¿Publicar con choques?",
            text = base + avisoRentas + avisoLigados,
            confirmLabel = if (!hayAvisos) "Publicar" else "Publicar de todos modos",
            destructive = hayAvisos,
            icon = if (!hayAvisos) Icons.Default.CloudUpload else Icons.Default.Warning,
            onConfirm = vm::publicar,
            onDismiss = { confirmarPublicar = false },
        )
    }
}

/** Avance de la semana y estado de publicación, siempre visibles arriba. */
@Composable
private fun ResumenSemana(state: JornadaUiState, cambios: Int, choques: Int, empalmes: Int, onVerEquipos: () -> Unit, mostrarEquipos: Boolean) {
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
            if (choques > 0) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Icon(Icons.Default.Warning, null, Modifier.size(16.dp), tint = colores.error)
                    Text(
                        if (choques == 1) "1 partido choca con una renta" else "$choques partidos chocan con rentas",
                        style = MaterialTheme.typography.labelMedium,
                        color = colores.error,
                        modifier = Modifier.padding(start = 6.dp),
                    )
                }
            }
            if (empalmes > 0) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Icon(Icons.Default.Warning, null, Modifier.size(16.dp), tint = colores.error)
                    Text(
                        if (empalmes == 1) "1 partido se empalma con otra cancha" else "$empalmes partidos se empalman con otra cancha",
                        style = MaterialTheme.typography.labelMedium,
                        color = colores.error,
                        modifier = Modifier.padding(start = 6.dp),
                    )
                }
            }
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
        ChipFiltro(
            selected = seleccionado == null,
            onClick = { onSelect(null) },
            label = { Text("Todos") },
        )
        torneos.forEach { t ->
            val color = torneoColor(t.id)
            ChipFiltro(
                selected = t.id == seleccionado,
                onClick = { onSelect(if (t.id == seleccionado) null else t.id) },
                label = { Text(t.nombre) },
                leadingIcon = { TorneoDot(t.id, size = 10.dp) },
                colorTorneo = color,
            )
        }
    }
}
