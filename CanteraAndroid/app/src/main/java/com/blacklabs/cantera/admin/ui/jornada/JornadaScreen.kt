package com.blacklabs.cantera.admin.ui.jornada

import com.blacklabs.cantera.admin.ui.components.Visual
import androidx.compose.material3.TextButton
import com.blacklabs.cantera.admin.ui.components.avisarConDeshacer
import androidx.compose.ui.graphics.compositeOver
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.clickable
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.material.icons.filled.ExpandMore
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.material3.HorizontalDivider
import com.blacklabs.cantera.admin.ui.components.DiaResumen
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.ui.draw.clip
import androidx.compose.ui.unit.sp
import androidx.compose.material.icons.filled.EditCalendar
import com.blacklabs.cantera.admin.ui.components.EmptyState
import com.blacklabs.cantera.admin.ui.components.BotonPrincipal
import androidx.compose.foundation.layout.Spacer
import androidx.compose.material.icons.filled.CheckBoxOutlineBlank
import androidx.compose.material.icons.filled.PersonSearch
import androidx.compose.material.icons.filled.SportsSoccer
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.FilledTonalButton
import androidx.compose.ui.graphics.Color
import com.blacklabs.cantera.admin.ui.components.LocalAcento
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
import androidx.compose.ui.layout.layout
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.blacklabs.cantera.admin.data.Horarios
import com.blacklabs.cantera.admin.data.Torneo
import com.blacklabs.cantera.admin.domain.AgendaRentas
import com.blacklabs.cantera.admin.domain.Empalmes
import com.blacklabs.cantera.admin.domain.JornadaGenerator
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
    // El domingo solo existe si un torneo corto juega ese día en esta cancha
    val dia = dia.takeIf { it in state.dias } ?: state.dias.first()
    val apartados = state.apartados
    val snackbar = remember { SnackbarHostState() }
    var slotAbierto by rememberSaveable { mutableStateOf<String?>(null) }
    // Equipo elegido en la lista de Equipos: el editor se abre con él como local (asignarEquipo en el panel web)
    var equipoAsignar by remember { mutableStateOf<EquipoJornada?>(null) }
    var verEquipos by remember { mutableStateOf(false) }
    var menu by remember { mutableStateOf(false) }
    var confirmarLimpiar by remember { mutableStateOf(false) }
    var confirmarPublicar by remember { mutableStateOf(false) }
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
    LaunchedEffect(state.enCancha, torneoFiltro) {
        if (torneoFiltro != null && !state.cargandoTorneos && state.enCancha.none { it.id == torneoFiltro }) onTorneoFiltro(null)
    }

    val cambiados = state.slotsCambiados
    val permitidos = state.permitidosPorSlot
    val rentas = state.rentasPorSlot
    // Asignar partido desde la lista de Equipos (horariosEquipo / asignarEquipo en el panel web)
    val claves = remember(esquema) { esquema.flatMap { (d, hs) -> hs.map { Horarios.slotKey(d, it) } } }
    val horariosDe: (EquipoJornada) -> List<JornadaGenerator.HorarioParaEquipo> = { eq ->
        JornadaGenerator.horariosParaEquipo(state.torneos.firstOrNull { it.id == eq.torneoId }, claves, state.locales.keys + apartados.keys)
    }
    val notaDe: (EquipoJornada, String) -> String? = { eq, k ->
        when {
            state.ocupados[k].orEmpty().any { Empalmes.clave(it.equipo) == Empalmes.clave(eq.nombre) } -> "Juega en otra cancha"
            rentas[k].orEmpty().isNotEmpty() -> "Renta"
            else -> null
        }
    }
    val asignarEquipo: (EquipoJornada, String) -> Unit = { eq, k ->
        verEquipos = false
        equipoAsignar = eq
        onDiaChange(Horarios.diaDe(k))
        slotAbierto = k
    }
    val choques = rentas.filterKeys { it in state.locales && state.locales[it]?.finalizado != true }
    val empalmes = state.choques
    val orden = { k: String -> state.dias.indexOf(Horarios.diaDe(k)) * 10_000 + AgendaRentas.intervaloSlot(Horarios.diaDe(k), Horarios.horaDe(k), esquema).first }
    /** Abre el editor de [k]; los partidos de torneos cortos y lo que apartan solo avisan. */
    fun abrirSlot(k: String) {
        val p = state.locales[k]
        val aviso = if (p?.corto != null) "${p.nombreTorneo}: su calendario se cambia en Torneos." else if (p == null) state.textoApartado(k, apartados)?.let { "$it." } else null
        if (aviso != null) scope.launch { snackbar.showSnackbar(aviso) } else slotAbierto = k
    }
    /** Abre el primer partido con choque (renta u otra cancha): cambia al día y abre su editor (igual que el panel). */
    fun irAChoque(renta: Boolean) {
        val k = (if (renta) choques.keys else empalmes.keys).minByOrNull(orden) ?: return
        onDiaChange(Horarios.diaDe(k))
        abrirSlot(k)
    }
    val nuevos = state.previaNuevos.toSet()
    val previa: @Composable () -> Unit = {
        if (nuevos.isNotEmpty()) PreviaAutogenerar(nuevos.size, onAplicar = vm::aplicarPrevia, onDescartar = vm::descartarPrevia)
    }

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
                                text = { Text("Compartir en Facebook") },
                                leadingIcon = { Icon(Icons.Default.Share, null) },
                                onClick = { menu = false; compartir() },
                            )
                            DropdownMenuItem(
                                text = { Text("Descartar cambios") },
                                leadingIcon = { Icon(Icons.AutoMirrored.Filled.Undo, null) },
                                enabled = state.hayCambios,
                                onClick = {
                                    menu = false
                                    val antes = vm.descartarCambios()
                                    scope.launch { snackbar.avisarConDeshacer("Cambios descartados") { vm.restaurarTablero(antes) } }
                                },
                            )
                            DropdownMenuItem(
                                // Acción que quita: en rojo, como en el panel
                                text = { Text("Limpiar tablero", color = MaterialTheme.colorScheme.error) },
                                leadingIcon = { Icon(Icons.Default.DeleteSweep, null, tint = MaterialTheme.colorScheme.error) },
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
                // Casi siempre llega de la caché al instante: el indicador solo sale si tarda (si no, parpadea al cambiar de cancha)
                var verCarga by remember { mutableStateOf(false) }
                LaunchedEffect(Unit) { kotlinx.coroutines.delay(350); verCarga = true }
                if (verCarga) LoadingBox(Modifier.padding(padding))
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
                    onAutogenerar = vm::autogenerar,
                    onIrAChoque = ::irAChoque,
                )
                if (widthClass != WidthClass.Compact) previa()
                if (state.enCancha.size > 1) {
                    FiltroTorneos(state.enCancha, torneoFiltro, onTorneoFiltro)
                }
                LeyendaJornada()
                // Tablero vacío: invita a autogenerar (.vacio-jornada en la web)
                if (state.locales.isEmpty() && state.torneos.isNotEmpty()) {
                    TableroVacio(onAutogenerar = vm::autogenerar)
                }
            }
            if (widthClass == WidthClass.Expanded) {
                // Pantalla ancha: a un lado resumen, filtro, leyenda y equipos; al otro, la semana completa
                // (.jornada-lado / .jornada-horarios en la web)
                Row(Modifier.fillMaxSize().padding(padding)) {
                    Column(Modifier.width(340.dp).fillMaxHeight()) {
                        Column(Modifier.weight(1f, fill = false).verticalScroll(rememberScrollState())) { encabezado() }
                        HorizontalDivider()
                        EquiposPanel(state.equipos, Modifier.fillMaxWidth().weight(1f), horariosDe, notaDe, asignarEquipo)
                    }
                    VerticalDivider()
                    Column(Modifier.weight(1f)) {
                        Tablero(
                            partidos = state.locales,
                            cambiados = cambiados,
                            permitidos = permitidos,
                            rentas = rentas,
                            empalmes = empalmes,
                            filtro = torneoFiltro,
                            diaSeleccionado = dia,
                            onDiaClick = onDiaChange,
                            onSlotClick = ::abrirSlot,
                            nuevos = nuevos,
                            dias = state.dias,
                            horasDe = state::horas,
                            apartadoPor = { state.textoApartado(it, apartados) },
                        )
                    }
                }
            } else {
                // Horarios de un día, deslizables entre días (igual en teléfono y tablet)
                // [cabecera]: en el teléfono el resumen va dentro de la lista y se desplaza con los horarios
                // (antes era un bloque fijo que, abierto, tapaba los horarios y no dejaba hacer scroll)
                val horariosDelDia: @Composable (Modifier, (@Composable () -> Unit)?) -> Unit = { mod, cabecera ->
                    DiasPager(dia = dia, onDiaChange = onDiaChange, modifier = mod, dias = state.dias) { d ->
                        LazyColumn(
                            contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 4.dp, bottom = 104.dp),
                            verticalArrangement = Arrangement.spacedBy(8.dp),
                            modifier = Modifier.fillMaxSize(),
                        ) {
                            if (cabecera != null) item(key = "cabecera") {
                                // El resumen ya trae su margen de 16 dp: se anula el de la lista para que no quede doble
                                Column(
                                    Modifier.layout { medible, c ->
                                        val extra = 32.dp.roundToPx()
                                        val p = medible.measure(c.copy(minWidth = c.minWidth + extra, maxWidth = c.maxWidth + extra))
                                        layout(c.maxWidth, p.height) { p.place(-16.dp.roundToPx(), 0) }
                                    },
                                ) { cabecera() }
                            }
                            items(state.horas(d), key = { it }) { hora ->
                                val key = Horarios.slotKey(d, hora)
                                SlotCard(
                                    hora = hora,
                                    partido = state.locales[key],
                                    cambiado = key in cambiados,
                                    permitidos = permitidos[key].orEmpty(),
                                    filtro = torneoFiltro,
                                    onClick = { abrirSlot(key) },
                                    modifier = Modifier.animateItem(),
                                    rentas = rentas[key].orEmpty(),
                                    empalmes = empalmes[key].orEmpty(),
                                    nuevo = key in nuevos,
                                    apartado = state.textoApartado(key, apartados),
                                )
                            }
                        }
                    }
                }
                if (widthClass == WidthClass.Medium) {
                    // Tablet: a un lado los días como pestañas verticales, el resumen, el filtro y la leyenda;
                    // al otro, los horarios del día (.jornada-lado / .jornada-horarios en la web)
                    Row(Modifier.fillMaxSize().padding(padding)) {
                        Column(
                            Modifier.fillMaxWidth(0.34f).fillMaxHeight().verticalScroll(rememberScrollState()).padding(bottom = 96.dp),
                        ) {
                            DiasVerticales(seleccionado = dia, resumen = state.resumenDias, onSelect = onDiaChange)
                            encabezado()
                        }
                        VerticalDivider()
                        Column(Modifier.weight(1f).fillMaxHeight()) {
                            CabeceraDia(dia, state.resumenDias[dia])
                            horariosDelDia(Modifier.fillMaxSize(), null)
                        }
                    }
                } else {
                    Column(Modifier.fillMaxSize().padding(padding)) {
                        // Teléfono: resumen, filtro y leyenda plegados en una barra para dar más vista al horario
                        // (.plegable-jornada en la web). Con el tablero vacío se muestran abiertos.
                        var abierto by rememberSaveable { mutableStateOf(false) }
                        val avisos = choques.size + empalmes.size + state.locales.values.count { it.visitor == null }
                        val total = state.totalSlots
                        BarraResumenPlegable(
                            ocupados = state.locales.size,
                            total = total,
                            avisos = avisos,
                            abierto = abierto || state.locales.isEmpty(),
                            onToggle = { abierto = !abierto },
                        )
                        DayStrip(seleccionado = dia, resumen = state.resumenDias, onSelect = onDiaChange, dias = state.dias)
                        val verEncabezado = abierto || state.locales.isEmpty()
                        horariosDelDia(Modifier.fillMaxSize()) {
                            AnimatedVisibility(verEncabezado) { Column { encabezado() } }
                            previa()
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
            ocupados = state.locales.keys + apartados.keys,
            rentasPorSlot = rentas,
            empalmesOtras = state.ocupados,
            torneoInicial = equipoAsignar?.torneoId ?: torneoFiltro,
            localInicial = equipoAsignar?.nombre,
            // Solo se puede abrir el marcador de un partido ya publicado tal cual, con rival y sin jugar
            puedeAbrirMarcador = actual != null && actual.visitor != null && !actual.finalizado && key !in cambiados,
            onSave = { destino, torneo, local, visitor, agregarHorario -> vm.asignar(destino, torneo, local, visitor, origen = key, agregarHorario = agregarHorario) },
            onRemove = {
                vm.quitar(key)?.let { p ->
                    scope.launch { snackbar.avisarConDeshacer("${p.local} vs ${p.visitor ?: "—"} quitado") { vm.restaurar(key, p) } }
                }
            },
            onOpenMatch = { onOpenMatch(key) },
            onDismiss = { slotAbierto = null; equipoAsignar = null },
        )
    }

    if (verEquipos) {
        ModalBottomSheet(onDismissRequest = { verEquipos = false }) {
            EquiposPanel(state.equipos, Modifier.fillMaxWidth().height(520.dp).navigationBarsPadding(), horariosDe, notaDe, asignarEquipo)
        }
    }

    if (confirmarLimpiar) {
        ConfirmDialog(
            title = "¿Limpiar tablero?",
            text = (if (state.locales.values.any { it.corto != null }) "Se quitarán los partidos de liga del tablero (los torneos cortos se quedan)." else "Se quitarán todos los partidos del tablero.") + " No se borra nada en la web hasta que publiques.",
            confirmLabel = "Limpiar",
            destructive = true,
            onConfirm = {
                val antes = vm.limpiar()
                scope.launch { snackbar.avisarConDeshacer("Tablero limpio") { vm.restaurarTablero(antes) } }
            },
            onDismiss = { confirmarLimpiar = false },
        )
    }

    if (confirmarPublicar) {
        val base = "Cambios: ${state.textoCambios}.\nSe guardarán ${state.locales.size} partidos para la semana ${state.semanaId}. " +
            "La web, la TV y Partidos se actualizan al instante."
        val avisoRentas = if (choques.isEmpty()) "" else {
            val lista = choques.entries
                .sortedBy { (k, _) -> state.dias.indexOf(Horarios.diaDe(k)) * 10_000 + AgendaRentas.intervaloSlot(Horarios.diaDe(k), Horarios.horaDe(k), esquema).first }
                .joinToString("\n") { (k, r) -> "• ${Horarios.diaDe(k)} ${Horarios.horaDe(k)}: renta ${r.joinToString(", ", transform = AgendaRentas::textoRenta)}" }
            "\n\n⚠ ${if (choques.size == 1) "1 partido choca" else "${choques.size} partidos chocan"} con rentas apartadas:\n$lista\n\n" +
                "Mueve el partido o cambia la renta en Cobros → Rentas antes de publicar."
        }
        val avisoEmpalmes = if (empalmes.isEmpty()) "" else {
            val lista = empalmes.entries
                .sortedBy { (k, _) -> state.dias.indexOf(Horarios.diaDe(k)) * 10_000 + AgendaRentas.intervaloSlot(Horarios.diaDe(k), Horarios.horaDe(k), esquema).first }
                .joinToString("\n") { (k, e) -> "• ${Horarios.diaDe(k)} ${Horarios.horaDe(k)}: ${e.joinToString("; ") { it.texto }}" }
            "\n\n⚠ ${if (empalmes.size == 1) "1 partido se empalma" else "${empalmes.size} partidos se empalman"} con jugadores que también juegan en otra cancha a esa hora:\n$lista"
        }
        val hayAvisos = choques.isNotEmpty() || empalmes.isNotEmpty()
        ConfirmDialog(
            title = if (!hayAvisos) "¿Publicar jornada?" else "¿Publicar con choques?",
            text = base + avisoRentas + avisoEmpalmes,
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
private fun ResumenSemana(
    state: JornadaUiState,
    cambios: Int,
    choques: Int,
    empalmes: Int,
    onVerEquipos: () -> Unit,
    mostrarEquipos: Boolean,
    onAutogenerar: () -> Unit,
    /** Toca un aviso de choque: true = con renta, false = con otra cancha. */
    onIrAChoque: (Boolean) -> Unit = {},
) {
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
                // Anillo con el porcentaje de horarios llenos (.anillo en la web)
                AnilloAvance(if (total == 0) 0f else ocupados / total.toFloat())
                Spacer(Modifier.width(12.dp))
                // Cifra arriba y estado de publicación debajo: así cabe también en la columna angosta de tablet
                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Row(verticalAlignment = Alignment.Bottom) {
                        Text("$ocupados", style = MaterialTheme.typography.titleLarge, maxLines = 1)
                        Text(
                            " / $total horarios",
                            style = MaterialTheme.typography.labelLarge,
                            color = colores.onSurfaceVariant,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                            modifier = Modifier.padding(bottom = 3.dp),
                        )
                    }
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
            }
            LinearProgressIndicator(
                progress = { if (total == 0) 0f else ocupados / total.toFloat() },
                // Tono ámbar / azul / verde según el avance (igual que el panel)
                color = Color(0xFF000000 or Visual.colorTono(Visual.tonoPorcentaje(if (total == 0) 0 else ocupados * 100 / total))),
                strokeCap = StrokeCap.Round,
                gapSize = 0.dp,
                drawStopIndicator = {},
                trackColor = colores.outlineVariant,
                modifier = Modifier.fillMaxWidth().height(6.dp),
            )
            // Datos de la semana en píldoras y el botón de autogenerar a la mano (.resumen-datos y .btn-magia en la web)
            val acento = LocalAcento.current
            val sinRival = state.locales.values.count { it.visitor == null }
            // Si no caben en una línea, pasan a la siguiente (antes el botón se cortaba en teléfonos)
            FlowRow(
                Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(6.dp),
                verticalArrangement = Arrangement.spacedBy(6.dp),
                itemVerticalAlignment = Alignment.CenterVertically,
            ) {
                DatoSemana(Icons.Default.SportsSoccer, "$ocupados partidos", acento)
                DatoSemana(Icons.Default.CheckBoxOutlineBlank, "${total - ocupados} libres", acento)
                if (sinRival > 0) DatoSemana(Icons.Default.PersonSearch, "$sinRival sin rival", colores.tertiary)
                FilledTonalButton(
                    onClick = onAutogenerar,
                    colors = ButtonDefaults.filledTonalButtonColors(containerColor = acento, contentColor = Color.White),
                    contentPadding = PaddingValues(horizontal = 14.dp, vertical = 6.dp),
                    modifier = Modifier.height(34.dp),
                ) {
                    Icon(Icons.Default.AutoAwesome, null, Modifier.size(16.dp))
                    Spacer(Modifier.width(6.dp))
                    Text("Autogenerar", style = MaterialTheme.typography.labelLarge)
                }
            }
            // Tocar un aviso de choque abre ese partido (en la web, «· Ver»)
            if (choques > 0) {
                Row(Modifier.clickable { onIrAChoque(true) }.heightIn(min = 48.dp), verticalAlignment = Alignment.CenterVertically) {
                    Icon(Icons.Default.Warning, null, Modifier.size(16.dp), tint = colores.error)
                    Text(
                        if (choques == 1) "1 partido choca con una renta" else "$choques partidos chocan con rentas",
                        style = MaterialTheme.typography.labelMedium,
                        color = colores.error,
                        modifier = Modifier.padding(start = 6.dp),
                    )
                    Text(" · Ver", style = MaterialTheme.typography.labelMedium, color = colores.primary)
                }
            }
            if (empalmes > 0) {
                Row(Modifier.clickable { onIrAChoque(false) }.heightIn(min = 48.dp), verticalAlignment = Alignment.CenterVertically) {
                    Icon(Icons.Default.Warning, null, Modifier.size(16.dp), tint = colores.error)
                    Text(
                        if (empalmes == 1) "1 partido se empalma con otra cancha" else "$empalmes partidos se empalman con otra cancha",
                        style = MaterialTheme.typography.labelMedium,
                        color = colores.error,
                        modifier = Modifier.padding(start = 6.dp),
                    )
                    Text(" · Ver", style = MaterialTheme.typography.labelMedium, color = colores.primary)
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

/** Píldora con un dato de la semana (.dato en la web). */
@Composable
private fun DatoSemana(icono: androidx.compose.ui.graphics.vector.ImageVector, texto: String, color: Color) {
    Surface(shape = CircleShape, color = color.copy(alpha = 0.12f), contentColor = color) {
        Row(Modifier.padding(horizontal = 10.dp, vertical = 5.dp), verticalAlignment = Alignment.CenterVertically) {
            Icon(icono, null, Modifier.size(14.dp))
            Text(texto, style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurface, modifier = Modifier.padding(start = 5.dp))
        }
    }
}

/** Anillo con el porcentaje de la semana ya programado (.anillo en la web). */
@Composable
private fun AnilloAvance(avance: Float) {
    val acento = LocalAcento.current
    val pista = MaterialTheme.colorScheme.surfaceContainerHighest
    val animado by androidx.compose.animation.core.animateFloatAsState(avance, androidx.compose.animation.core.tween(600), label = "anillo")
    Box(Modifier.size(48.dp), contentAlignment = Alignment.Center) {
        androidx.compose.foundation.Canvas(Modifier.matchParentSize()) {
            val grosor = 5.dp.toPx()
            val estilo = androidx.compose.ui.graphics.drawscope.Stroke(grosor, cap = StrokeCap.Round)
            val margen = grosor / 2
            val area = androidx.compose.ui.geometry.Size(size.width - grosor, size.height - grosor)
            val origen = androidx.compose.ui.geometry.Offset(margen, margen)
            drawArc(pista, 0f, 360f, false, origen, area, style = estilo)
            drawArc(acento, -90f, 360f * animado, false, origen, area, style = estilo)
        }
        Text("${(avance * 100).toInt()}%", style = MaterialTheme.typography.labelSmall.copy(letterSpacing = 0.sp))
    }
}

/** Qué significa cada color del tablero (.leyenda-jornada en la web). */
@Composable
private fun LeyendaJornada() {
    val c = MaterialTheme.colorScheme
    val acento = LocalAcento.current
    Row(
        Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()).padding(horizontal = 16.dp, vertical = 4.dp),
        horizontalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        listOf(
            Triple("Libre", c.outlineVariant, false), Triple("Partido", acento, true), Triple("Falta rival", c.tertiary, false),
            Triple("Sin publicar", c.tertiary, true), Triple("Renta", c.tertiary.copy(alpha = 0.5f), true), Triple("Choque", c.error, false),
        ).forEach { (texto, color, lleno) ->
            Row(verticalAlignment = Alignment.CenterVertically) {
                Box(
                    Modifier.size(12.dp).clip(RoundedCornerShape(3.dp))
                        .background(if (lleno) color.copy(alpha = 0.25f) else Color.Transparent)
                        .border(1.5.dp, color, RoundedCornerShape(3.dp)),
                )
                Text(texto, style = MaterialTheme.typography.labelSmall.copy(letterSpacing = 0.sp), color = c.onSurfaceVariant, modifier = Modifier.padding(start = 6.dp))
            }
        }
    }
}

/** Tablero sin partidos: explica Autogenerar y lo ofrece (.vacio-jornada en la web). */
/** Vista previa del autogenerador: los partidos nuevos van resaltados hasta aplicarlos o descartarlos (.previa-jornada en la web). */
@Composable
private fun PreviaAutogenerar(nuevos: Int, onAplicar: () -> Unit, onDescartar: () -> Unit) {
    val oro = com.blacklabs.cantera.admin.ui.theme.Amber500
    Surface(
        shape = MaterialTheme.shapes.medium,
        color = oro.copy(alpha = 0.12f).compositeOver(MaterialTheme.colorScheme.surface),
        border = BorderStroke(1.dp, oro.copy(alpha = 0.5f)),
        modifier = Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 4.dp),
    ) {
        FlowRow(
            Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            itemVerticalAlignment = Alignment.CenterVertically,
        ) {
            Icon(Icons.Default.AutoAwesome, null, tint = oro)
            Text(
                (if (nuevos == 1) "1 partido nuevo" else "$nuevos partidos nuevos") + " resaltados. Revísalos antes de publicar.",
                style = MaterialTheme.typography.bodyMedium,
            )
            TextButton(onClick = onDescartar) { Text("Descartar") }
            FilledTonalButton(onClick = onAplicar) { Text("Aplicar") }
        }
    }
}

@Composable
private fun TableroVacio(onAutogenerar: () -> Unit) {
    Column(Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 4.dp), horizontalAlignment = Alignment.CenterHorizontally) {
        EmptyState(
            Icons.Default.EditCalendar, "El tablero está vacío",
            Modifier.height(260.dp),
            subtitle = "Autogenerar llena los horarios con los cruces que faltan, respetando los horarios de cada torneo, las rentas y los jugadores de otras canchas.",
        )
        BotonPrincipal(onClick = onAutogenerar) {
            Icon(Icons.Default.AutoAwesome, null, Modifier.size(18.dp))
            Spacer(Modifier.width(8.dp))
            Text("Autogenerar jornada")
        }
    }
}

/** Hoy según los días que se ven: en domingo, el lunes, salvo que se vea el domingo (torneos cortos). */
private fun diaDeHoyEn(dias: Collection<String>) = Horarios.diaDeJuego(dias.map { "$it-" })

/** Días como pestañas verticales con su avance, para la columna lateral en tablet (.jornada-lado .tira-dias en la web). */
@Composable
private fun DiasVerticales(seleccionado: String, resumen: Map<String, DiaResumen>, onSelect: (String) -> Unit) {
    val hoy = diaDeHoyEn(resumen.keys)
    val acento = LocalAcento.current
    val c = MaterialTheme.colorScheme
    Column(Modifier.fillMaxWidth().padding(12.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
        resumen.keys.forEach { d ->
            val on = d == seleccionado
            val r = resumen[d]
            val avance = if (r == null || r.total == 0) 0f else r.hechos / r.total.toFloat()
            Surface(
                onClick = { onSelect(d) },
                shape = RoundedCornerShape(12.dp),
                color = if (on) acento else c.surface,
                contentColor = if (on) Color.White else c.onSurface,
                border = if (on) null else androidx.compose.foundation.BorderStroke(1.dp, if (d == hoy) acento else c.outlineVariant),
                shadowElevation = if (on) 4.dp else 0.dp,
            ) {
                Row(Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 10.dp), verticalAlignment = Alignment.CenterVertically) {
                    Text(
                        if (d == hoy) "HOY" else d.take(3).uppercase(),
                        style = MaterialTheme.typography.labelMedium,
                        color = if (on) Color.White.copy(alpha = 0.9f) else if (d == hoy) acento else c.onSurfaceVariant,
                        modifier = Modifier.width(40.dp),
                    )
                    LinearProgressIndicator(
                        progress = { avance },
                        modifier = Modifier.weight(1f).height(4.dp).clip(CircleShape),
                        color = if (on) Color.White else acento,
                        trackColor = if (on) Color.White.copy(alpha = 0.3f) else c.surfaceContainerHighest,
                        drawStopIndicator = {},
                    )
                    Spacer(Modifier.width(10.dp))
                    if (r?.alerta == true) {
                        Box(Modifier.size(7.dp).clip(CircleShape).background(c.tertiary))
                        Spacer(Modifier.width(6.dp))
                    }
                    Text("${r?.hechos ?: 0}/${r?.total ?: 0}", style = MaterialTheme.typography.labelLarge)
                }
            }
        }
    }
}

/** Encabezado del día abierto sobre sus horarios en tablet: nombre, fecha, HOY y avance (.dia-cab en la web). */
@Composable
private fun CabeceraDia(dia: String, r: DiaResumen?) {
    val acento = LocalAcento.current
    Row(Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 12.dp), verticalAlignment = Alignment.CenterVertically) {
        Column(Modifier.weight(1f)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(dia.uppercase(), style = MaterialTheme.typography.headlineSmall)
                if (dia == diaDeHoyEn(listOf(dia))) {
                    Spacer(Modifier.width(8.dp))
                    Surface(shape = CircleShape, color = acento, contentColor = Color.White) {
                        Text("HOY", style = MaterialTheme.typography.labelSmall, modifier = Modifier.padding(horizontal = 8.dp, vertical = 2.dp))
                    }
                }
            }
            Text(Horarios.fechaCorta(dia), style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
        Text("${r?.hechos ?: 0}/${r?.total ?: 0}", style = MaterialTheme.typography.titleMedium)
    }
}

/** Barra compacta del resumen en teléfono; al tocarla se despliegan resumen, filtro y leyenda. */
@Composable
private fun BarraResumenPlegable(ocupados: Int, total: Int, avisos: Int, abierto: Boolean, onToggle: () -> Unit) {
    val acento = LocalAcento.current
    val c = MaterialTheme.colorScheme
    val giro by androidx.compose.animation.core.animateFloatAsState(if (abierto) 180f else 0f, label = "giro")
    Surface(
        onClick = onToggle,
        shape = RoundedCornerShape(14.dp),
        color = c.surfaceContainerLow,
        modifier = Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 6.dp),
    ) {
        Row(Modifier.padding(horizontal = 12.dp, vertical = 8.dp), verticalAlignment = Alignment.CenterVertically) {
            LinearProgressIndicator(
                progress = { if (total == 0) 0f else ocupados / total.toFloat() },
                modifier = Modifier.width(48.dp).height(5.dp).clip(CircleShape),
                color = Color(0xFF000000 or Visual.colorTono(Visual.tonoPorcentaje(if (total == 0) 0 else ocupados * 100 / total))),
                trackColor = c.surfaceContainerHighest,
                drawStopIndicator = {},
            )
            Text("$ocupados/$total horarios", style = MaterialTheme.typography.labelLarge, modifier = Modifier.padding(start = 10.dp))
            if (avisos > 0) {
                Spacer(Modifier.width(8.dp))
                Surface(shape = CircleShape, color = c.tertiary.copy(alpha = 0.15f), contentColor = c.tertiary) {
                    Row(Modifier.padding(horizontal = 8.dp, vertical = 2.dp), verticalAlignment = Alignment.CenterVertically) {
                        Icon(Icons.Default.Warning, null, Modifier.size(12.dp))
                        Text("$avisos", style = MaterialTheme.typography.labelMedium, modifier = Modifier.padding(start = 3.dp))
                    }
                }
            }
            Spacer(Modifier.weight(1f))
            Text(if (abierto) "Ocultar" else "Resumen y filtros", style = MaterialTheme.typography.labelMedium, color = c.onSurfaceVariant)
            Icon(
                Icons.Default.ExpandMore, if (abierto) "Ocultar resumen" else "Ver resumen",
                Modifier.size(20.dp).graphicsLayer { rotationZ = giro },
                tint = c.onSurfaceVariant,
            )
        }
    }
}
