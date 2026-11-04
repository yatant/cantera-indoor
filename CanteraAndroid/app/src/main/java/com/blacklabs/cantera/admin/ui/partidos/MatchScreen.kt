package com.blacklabs.cantera.admin.ui.partidos

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.Undo
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.EmojiEvents
import androidx.compose.material.icons.filled.Flag
import androidx.compose.material.icons.filled.PersonAdd
import androidx.compose.material.icons.filled.Remove
import androidx.compose.material.icons.filled.Tv
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import com.blacklabs.cantera.admin.ui.theme.Neutral700
import com.blacklabs.cantera.admin.ui.theme.Neutral300
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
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
import androidx.compose.ui.draw.scale
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.blacklabs.cantera.admin.data.Cancha
import com.blacklabs.cantera.admin.data.Jugador
import com.blacklabs.cantera.admin.ui.components.ConfirmDialog
import com.blacklabs.cantera.admin.ui.components.EmptyState
import com.blacklabs.cantera.admin.ui.components.LoadingBox
import com.blacklabs.cantera.admin.ui.jugadores.BuscadorJugadores
import com.blacklabs.cantera.admin.ui.theme.CanteraTheme
import com.blacklabs.cantera.admin.ui.theme.Emerald500
import com.blacklabs.cantera.admin.ui.theme.Rojo900
import com.blacklabs.cantera.admin.ui.theme.Red500
import com.blacklabs.cantera.admin.ui.theme.Neutral900
import com.blacklabs.cantera.admin.ui.theme.Neutral950
import com.blacklabs.cantera.admin.ui.theme.TeamNameStyle
import com.blacklabs.cantera.admin.ui.theme.Yellow400

/** Colores de cada lado, los mismos que usa la TV (cian / magenta). */
private val ColorLocal = Color(0xFF22D3EE)
private val ColorVisitante = Color(0xFFE879F9)
private fun colorDe(lado: Lado) = if (lado == Lado.Local) ColorLocal else ColorVisitante

/**
 * Marcador a pantalla completa (siempre en modo oscuro, como la TV).
 * Gol y falta se suman con un toque; el resto de opciones del jugador se abren tocando su nombre.
 * Teléfono: se cambia de equipo tocando su lado del marcador. Tablet: ambos equipos lado a lado.
 */
@Composable
fun MatchScreen(partidoKey: String, cancha: Cancha, onClose: () -> Unit, vm: MatchViewModel = viewModel()) {
    val state by vm.state.collectAsStateWithLifecycle()
    val snackbar = remember { SnackbarHostState() }
    var confirmarSalir by remember { mutableStateOf(false) }
    var confirmarTV by remember { mutableStateOf(false) }
    var confirmarFin by remember { mutableStateOf(false) }
    var ladoVisible by rememberSaveable { mutableStateOf(Lado.Local) }
    var jugadorAbierto by remember { mutableStateOf<Pair<Lado, Int>?>(null) }
    var agregarEn by remember { mutableStateOf<Lado?>(null) }

    LaunchedEffect(partidoKey, cancha) { vm.abrir(partidoKey, cancha) }
    LaunchedEffect(Unit) { vm.mensajes.collect { snackbar.showSnackbar(it) } }

    val salir = { vm.cerrar(); onClose() }
    LaunchedEffect(state.terminado) { if (state.terminado) salir() }
    val pedirSalir = { if (state.hayDatos || state.enVivo) confirmarSalir = true else salir() }

    BackHandler { pedirSalir() }

    CanteraTheme(darkTheme = true) {
        BoxWithConstraints(Modifier.fillMaxSize()) {
            val dosColumnas = maxWidth >= 700.dp

            Scaffold(
                containerColor = Neutral950,
                snackbarHost = { SnackbarHost(snackbar) },
                topBar = {
                    Scoreboard(
                        state = state,
                        ladoVisible = if (dosColumnas) null else ladoVisible,
                        onLado = { ladoVisible = it },
                        onClose = pedirSalir,
                        onDeshacer = vm::deshacer,
                    )
                },
                bottomBar = {
                    if (state.partido != null) {
                        BottomActions(
                            state = state,
                            onTV = { confirmarTV = true },
                            onFinalizar = {
                                if (vm.necesitaShootout()) vm.pedirShootout(true) else confirmarFin = true
                            },
                        )
                    }
                },
            ) { padding ->
                Box(Modifier.fillMaxSize().padding(padding)) {
                    when {
                        state.cargando -> LoadingBox(message = "Cargando plantillas…")
                        state.error != null -> EmptyState(Icons.Default.Close, "No se pudo abrir el partido", subtitle = state.error)
                        dosColumnas -> Row(Modifier.fillMaxSize()) {
                            Lado.entries.forEach { lado ->
                                ListaJugadores(
                                    lado = lado,
                                    jugadores = state.jugadores(lado),
                                    vm = vm,
                                    onAbrir = { jugadorAbierto = lado to it },
                                    onAgregar = { agregarEn = lado },
                                    modifier = Modifier.weight(1f),
                                )
                                if (lado == Lado.Local) {
                                    Box(Modifier.width(1.dp).fillMaxHeight().background(Color.White.copy(alpha = 0.06f)))
                                }
                            }
                        }
                        else -> ListaJugadores(
                            lado = ladoVisible,
                            jugadores = state.jugadores(ladoVisible),
                            vm = vm,
                            onAbrir = { jugadorAbierto = ladoVisible to it },
                            onAgregar = { agregarEn = ladoVisible },
                            modifier = Modifier.fillMaxSize(),
                        )
                    }
                }
            }
        }

        jugadorAbierto?.let { (lado, index) ->
            state.jugadores(lado).getOrNull(index)?.let { jugador ->
                JugadorSheet(
                    jugador = jugador,
                    lado = lado,
                    onStat = { stat, delta -> vm.cambiarStat(lado, index, stat, delta) },
                    onTarjeta = { vm.agregarTarjeta(lado, index, it) },
                    onQuitarTarjeta = { vm.quitarTarjeta(lado, index, it) },
                    onAsistencia = { vm.toggleAsistencia(lado, index) },
                    onDismiss = { jugadorAbierto = null },
                )
            }
        }

        agregarEn?.let { lado ->
            AgregarJugadorDialog(
                equipo = state.partido?.let { if (lado == Lado.Local) it.local else it.visitor }.orEmpty(),
                ocupados = vm.ocupados(),
                onAgregar = { vm.agregarRefuerzo(lado, it) },
                onDismiss = { agregarEn = null },
            )
        }

        if (confirmarSalir) {
            ConfirmDialog(
                title = "¿Salir del marcador?",
                text = "Las estadísticas que no hayas guardado se perderán." +
                    if (state.enVivo) " La TV seguirá mostrando el último marcador." else "",
                confirmLabel = "Salir",
                destructive = true,
                onConfirm = salir,
                onDismiss = { confirmarSalir = false },
            )
        }
        if (confirmarTV) {
            ConfirmDialog(
                title = "¿Iniciar transmisión en TV?",
                text = "El marcador de este partido aparecerá en la pantalla de la cancha y se actualizará en vivo.",
                confirmLabel = "Transmitir",
                icon = Icons.Default.Tv,
                onConfirm = vm::iniciarTV,
                onDismiss = { confirmarTV = false },
            )
        }
        if (confirmarFin) {
            ConfirmDialog(
                title = "¿Finalizar partido?",
                text = "Se guardará el resultado ${state.golesLocal} - ${state.golesVisitor} y el partido quedará cerrado.",
                confirmLabel = "Guardar y finalizar",
                icon = Icons.Default.Flag,
                onConfirm = { vm.finalizar() },
                onDismiss = { confirmarFin = false },
            )
        }
        val partido = state.partido
        if (state.mostrarShootout && partido != null) {
            AlertDialog(
                onDismissRequest = { vm.pedirShootout(false) },
                icon = { Icon(Icons.Default.EmojiEvents, null, tint = MaterialTheme.colorScheme.tertiary) },
                title = { Text("¡Empate! Define al ganador") },
                text = {
                    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                        Text(state.cancha.desempate.pregunta)
                        listOfNotNull(partido.local to Lado.Local, partido.visitor?.let { it to Lado.Visitor }).forEach { (equipo, lado) ->
                            FilledTonalButton(
                                onClick = { vm.finalizar(ganadorShootout = equipo) },
                                colors = ButtonDefaults.filledTonalButtonColors(
                                    containerColor = colorDe(lado).copy(alpha = 0.18f),
                                    contentColor = colorDe(lado),
                                ),
                                modifier = Modifier.fillMaxWidth().height(56.dp),
                            ) { Text(equipo, style = TeamNameStyle) }
                        }
                    }
                },
                confirmButton = {},
                dismissButton = { TextButton(onClick = { vm.pedirShootout(false) }) { Text("Cancelar") } },
            )
        }
    }
}

// ---------- Marcador superior ----------

@Composable
private fun Scoreboard(
    state: MatchUiState,
    ladoVisible: Lado?,
    onLado: (Lado) -> Unit,
    onClose: () -> Unit,
    onDeshacer: () -> Unit,
) {
    val p = state.partido
    Column(
        Modifier
            .fillMaxWidth()
            .background(Brush.verticalGradient(listOf(Rojo900, Neutral900)))
            .statusBarsPadding()
            .padding(start = 4.dp, end = 4.dp, bottom = 8.dp),
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            IconButton(onClick = onClose) { Icon(Icons.Default.Close, "Salir", tint = Color.White) }
            Column(Modifier.weight(1f), horizontalAlignment = Alignment.CenterHorizontally) {
                Text(
                    p?.nombreTorneo.orEmpty().uppercase(),
                    style = MaterialTheme.typography.labelSmall,
                    color = Color.White.copy(alpha = 0.7f),
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
                if (state.enVivo) {
                    LivePill()
                } else if (p != null) {
                    Text("${p.dia} · ${p.hora}", style = MaterialTheme.typography.labelMedium, color = Color.White.copy(alpha = 0.5f))
                }
            }
            IconButton(onClick = onDeshacer, enabled = state.puedeDeshacer) {
                Icon(
                    Icons.AutoMirrored.Filled.Undo,
                    "Deshacer",
                    tint = if (state.puedeDeshacer) Color.White else Color.White.copy(alpha = 0.25f),
                )
            }
        }
        Row(
            Modifier.fillMaxWidth().padding(horizontal = 8.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            EquipoMarcador(
                lado = Lado.Local,
                nombre = p?.local.orEmpty(),
                goles = state.golesLocal,
                faltas = state.faltasEquipo(Lado.Local),
                seleccionado = ladoVisible == Lado.Local,
                seleccionable = ladoVisible != null,
                onClick = { onLado(Lado.Local) },
                modifier = Modifier.weight(1f),
            )
            Text(
                "–",
                style = MaterialTheme.typography.titleLarge,
                color = Color.White.copy(alpha = 0.3f),
                modifier = Modifier.padding(horizontal = 4.dp),
            )
            EquipoMarcador(
                lado = Lado.Visitor,
                nombre = p?.visitor.orEmpty(),
                goles = state.golesVisitor,
                faltas = state.faltasEquipo(Lado.Visitor),
                seleccionado = ladoVisible == Lado.Visitor,
                seleccionable = ladoVisible != null,
                onClick = { onLado(Lado.Visitor) },
                modifier = Modifier.weight(1f),
            )
        }
    }
}

/** Un lado del marcador. En teléfono también sirve para elegir qué equipo se edita. */
@Composable
private fun EquipoMarcador(
    lado: Lado,
    nombre: String,
    goles: Int,
    faltas: Int,
    seleccionado: Boolean,
    seleccionable: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val color = colorDe(lado)
    val local = lado == Lado.Local
    Surface(
        onClick = onClick,
        enabled = seleccionable,
        shape = MaterialTheme.shapes.medium,
        color = if (seleccionado) color.copy(alpha = 0.14f) else Color.White.copy(alpha = 0.04f),
        border = if (seleccionado) BorderStroke(2.dp, color) else null,
        modifier = modifier,
    ) {
        // Compacto: nombre y faltas a un lado, goles grandes hacia el centro del marcador
        Row(
            Modifier.fillMaxWidth().padding(horizontal = 10.dp, vertical = 6.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            val goleador: @Composable () -> Unit = {
                Text("$goles", style = MaterialTheme.typography.headlineLarge, color = Color.White)
            }
            if (!local) goleador()
            Column(
                Modifier.weight(1f).padding(horizontal = 6.dp),
                horizontalAlignment = if (local) Alignment.Start else Alignment.End,
            ) {
                Text(
                    if (local) "LOCAL" else "VISITANTE",
                    style = MaterialTheme.typography.labelSmall,
                    color = color,
                )
                Text(
                    nombre,
                    style = MaterialTheme.typography.titleSmall.merge(TeamNameStyle),
                    color = Color.White,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
                Text(
                    "$faltas ${if (faltas == 1) "falta" else "faltas"}",
                    style = MaterialTheme.typography.labelSmall.copy(fontWeight = FontWeight.Medium, letterSpacing = 0.sp),
                    color = Color.White.copy(alpha = 0.55f),
                )
            }
            if (local) goleador()
        }
    }
}

@Composable
private fun LivePill() {
    Surface(color = Red500, shape = CircleShape, modifier = Modifier.padding(top = 2.dp)) {
        Row(Modifier.padding(horizontal = 10.dp, vertical = 3.dp), verticalAlignment = Alignment.CenterVertically) {
            Box(Modifier.size(7.dp).background(Color.White, CircleShape))
            Text("EN VIVO EN TV", style = MaterialTheme.typography.labelSmall, color = Color.White, modifier = Modifier.padding(start = 6.dp))
        }
    }
}

// ---------- Lista de jugadores ----------

@Composable
private fun ListaJugadores(
    lado: Lado,
    jugadores: List<JugadorPartido>,
    vm: MatchViewModel,
    onAbrir: (Int) -> Unit,
    onAgregar: () -> Unit,
    modifier: Modifier = Modifier,
) {
    LazyColumn(
        modifier.fillMaxSize(),
        contentPadding = PaddingValues(12.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        if (jugadores.isEmpty()) {
            item {
                Text(
                    "Este equipo no tiene jugadores registrados. Agrégalos con el botón de abajo.",
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    textAlign = TextAlign.Center,
                    modifier = Modifier.fillMaxWidth().padding(vertical = 24.dp),
                )
            }
        }
        // Primero los que vinieron, luego los ausentes; cada grupo conserva el orden de la plantilla.
        // Se guarda el índice original porque el ViewModel edita por posición.
        val (presentes, ausentes) = jugadores.withIndex().partition { it.value.asistencia }
        val fila: LazyListScope.(IndexedValue<JugadorPartido>) -> Unit = { (i, jugador) ->
            item(key = "$i-${jugador.nombre}") {
                JugadorFila(
                    jugador = jugador,
                    color = colorDe(lado),
                    onAbrir = { onAbrir(i) },
                    onAsistencia = { vm.toggleAsistencia(lado, i) },
                    onGol = { vm.cambiarStat(lado, i, Stat.Goles, 1) },
                    onFalta = { vm.cambiarStat(lado, i, Stat.Faltas, 1) },
                    modifier = Modifier.animateItem(),
                )
            }
        }
        if (presentes.isNotEmpty()) {
            item(key = "titulo-presentes") { TituloGrupo("Vinieron · ${presentes.size}", Modifier.animateItem()) }
            presentes.forEach { fila(it) }
        }
        if (ausentes.isNotEmpty()) {
            item(key = "titulo-ausentes") { TituloGrupo("No vinieron · ${ausentes.size}", Modifier.animateItem()) }
            ausentes.forEach { fila(it) }
        }
        item {
            OutlinedButton(
                onClick = onAgregar,
                modifier = Modifier.fillMaxWidth().height(56.dp).padding(top = 4.dp),
            ) {
                Icon(Icons.Default.PersonAdd, null, Modifier.size(20.dp))
                Spacer(Modifier.width(8.dp))
                Text("Agregar jugador")
            }
        }
    }
}

@Composable
private fun TituloGrupo(texto: String, modifier: Modifier = Modifier) {
    Text(
        texto.uppercase(),
        style = MaterialTheme.typography.labelSmall,
        color = Color.White.copy(alpha = 0.5f),
        modifier = modifier.padding(start = 4.dp, top = 4.dp),
    )
}

@Composable
private fun JugadorFila(
    jugador: JugadorPartido,
    color: Color,
    onAbrir: () -> Unit,
    onAsistencia: () -> Unit,
    onGol: () -> Unit,
    onFalta: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val expulsado = jugador.rojas > 0
    Surface(
        shape = MaterialTheme.shapes.medium,
        color = MaterialTheme.colorScheme.surfaceContainer,
        border = if (expulsado) BorderStroke(1.dp, Red500.copy(alpha = 0.6f)) else null,
        modifier = modifier.fillMaxWidth(),
    ) {
        Row(Modifier.padding(8.dp), verticalAlignment = Alignment.CenterVertically) {
            Column(
                Modifier
                    .weight(1f)
                    .clip(MaterialTheme.shapes.small)
                    .clickable(onClick = onAbrir)
                    .padding(horizontal = 8.dp, vertical = 10.dp),
            ) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(
                        jugador.nombre,
                        style = MaterialTheme.typography.titleMedium.merge(TeamNameStyle),
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.weight(1f, fill = false).alpha(if (jugador.asistencia) 1f else 0.5f),
                    )
                    repeat(jugador.amarillas) { MarcaTarjeta(Yellow400) }
                    if (expulsado) MarcaTarjeta(Red500)
                }
                Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.padding(top = 4.dp)) {
                    // Asistencia a la mano, sin abrir las opciones del jugador
                    Switch(
                        checked = jugador.asistencia,
                        onCheckedChange = { onAsistencia() },
                        // Apagado con borde y riel visibles para que se lea como switch sobre fondo oscuro
                        colors = SwitchDefaults.colors(
                            checkedThumbColor = Color.White,
                            checkedTrackColor = color,
                            checkedBorderColor = color,
                            uncheckedThumbColor = Neutral300,
                            uncheckedTrackColor = Neutral700,
                            uncheckedBorderColor = Neutral300,
                        ),
                        modifier = Modifier.scale(0.85f).size(width = 46.dp, height = 28.dp),
                    )
                    Text(
                        when {
                            expulsado -> "Expulsado"
                            jugador.refuerzo -> "Refuerzo · más opciones"
                            else -> "Más opciones"
                        },
                        style = MaterialTheme.typography.bodySmall,
                        color = when {
                            expulsado -> Red500
                            jugador.refuerzo -> MaterialTheme.colorScheme.tertiary
                            else -> MaterialTheme.colorScheme.onSurfaceVariant
                        },
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.padding(start = 6.dp),
                    )
                }
            }
            BotonSumar(
                valor = jugador.faltas,
                etiqueta = "FALTA",
                fondo = MaterialTheme.colorScheme.surfaceContainerHighest,
                texto = Color.White,
                onClick = onFalta,
            )
            Spacer(Modifier.width(8.dp))
            BotonSumar(
                valor = jugador.goles,
                etiqueta = "GOL",
                fondo = color.copy(alpha = 0.2f),
                texto = color,
                onClick = onGol,
            )
        }
    }
}

/** Botón grande que suma 1 y muestra el total actual. */
@Composable
private fun BotonSumar(valor: Int, etiqueta: String, fondo: Color, texto: Color, onClick: () -> Unit) {
    Surface(
        onClick = onClick,
        shape = MaterialTheme.shapes.small,
        color = fondo,
        contentColor = texto,
        modifier = Modifier.size(width = 72.dp, height = 64.dp),
    ) {
        Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center) {
            Text("$valor", style = MaterialTheme.typography.headlineSmall)
            Text("+ $etiqueta", style = MaterialTheme.typography.labelSmall)
        }
    }
}

@Composable
private fun MarcaTarjeta(color: Color) {
    Box(
        Modifier
            .padding(start = 6.dp)
            .size(width = 12.dp, height = 17.dp)
            .background(color, RoundedCornerShape(2.dp)),
    )
}

// ---------- Opciones de un jugador ----------

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun JugadorSheet(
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
                            if (jugador.asistencia) "Aparece en la TV y en el resultado" else "No aparece en la TV ni en el resultado",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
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

            Button(onClick = onDismiss, modifier = Modifier.fillMaxWidth().height(52.dp)) { Text("Listo") }
        }
    }
}

@Composable
private fun ContadorGrande(etiqueta: String, valor: Int, color: Color, onStat: (Int) -> Unit) {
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
private fun BotonTarjeta(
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
            modifier = Modifier.fillMaxWidth().height(56.dp),
        ) {
            Text(if (cantidad > 0) "$texto · $cantidad" else texto, fontWeight = FontWeight.Bold)
        }
        TextButton(onClick = onQuitar, enabled = cantidad > 0) { Text("Quitar") }
    }
}

@Composable
private fun AgregarJugadorDialog(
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

@Composable
private fun BottomActions(state: MatchUiState, onTV: () -> Unit, onFinalizar: () -> Unit) {
    Surface(color = Neutral900) {
        Column {
            HorizontalDivider(color = Color.White.copy(alpha = 0.06f))
            Row(
                Modifier.fillMaxWidth().navigationBarsPadding().padding(12.dp),
                horizontalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                if (!state.enVivo) {
                    OutlinedButton(
                        onClick = onTV,
                        border = BorderStroke(1.dp, Emerald500),
                        colors = ButtonDefaults.outlinedButtonColors(contentColor = Emerald500),
                        modifier = Modifier.weight(1f).height(56.dp),
                    ) {
                        Icon(Icons.Default.Tv, null)
                        Spacer(Modifier.width(8.dp))
                        Text("Pasar a TV")
                    }
                }
                Button(
                    onClick = onFinalizar,
                    enabled = !state.guardando,
                    modifier = Modifier.weight(1f).height(56.dp),
                ) {
                    if (state.guardando) {
                        CircularProgressIndicator(Modifier.size(22.dp), strokeWidth = 2.dp)
                    } else {
                        Icon(Icons.Default.Flag, null)
                        Spacer(Modifier.width(8.dp))
                        Text("Finalizar ${state.golesLocal}–${state.golesVisitor}")
                    }
                }
            }
        }
    }
}
