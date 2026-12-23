package com.blacklabs.cantera.admin.ui.partidos

import com.blacklabs.cantera.admin.ui.components.Vibracion
import com.blacklabs.cantera.admin.ui.components.rememberVibrar
import com.blacklabs.cantera.admin.ui.components.MantenerPantallaEncendida
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.EmojiEvents
import androidx.compose.material.icons.filled.Flag
import androidx.compose.material.icons.filled.Tv
import androidx.compose.material3.AlertDialog
import com.blacklabs.cantera.admin.ui.components.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.blacklabs.cantera.admin.data.Cancha
import com.blacklabs.cantera.admin.ui.components.ConfirmDialog
import com.blacklabs.cantera.admin.ui.components.EmptyState
import com.blacklabs.cantera.admin.ui.components.LoadingBox
import com.blacklabs.cantera.admin.ui.theme.CanteraTheme
import com.blacklabs.cantera.admin.ui.theme.Emerald500
import com.blacklabs.cantera.admin.ui.theme.Neutral900
import com.blacklabs.cantera.admin.ui.theme.Neutral950
import com.blacklabs.cantera.admin.ui.theme.TeamNameStyle
import com.blacklabs.cantera.admin.ui.components.AltoBotonGrande
import androidx.compose.runtime.getValue
import androidx.compose.runtime.setValue

/** Colores de cada lado, los mismos que usa la TV (cian / magenta). */
private val ColorLocal = Color(0xFF22D3EE)

private val ColorVisitante = Color(0xFFE879F9)

internal fun colorDe(lado: Lado) = if (lado == Lado.Local) ColorLocal else ColorVisitante

/**
 * Marcador a pantalla completa (siempre en modo oscuro, como la TV).
 * Gol y falta se suman con un toque; el resto de opciones del jugador se abren tocando su nombre.
 * Teléfono: se cambia de equipo tocando su lado del marcador. Tablet: ambos equipos lado a lado.
 */
@Composable
fun MatchScreen(
    partidoKey: String,
    cancha: Cancha,
    usuario: com.blacklabs.cantera.admin.data.Usuario,
    onClose: () -> Unit,
    vm: MatchViewModel = viewModel(),
) {
    val state by vm.state.collectAsStateWithLifecycle()
    val contexto = androidx.compose.ui.platform.LocalContext.current
    val snackbar = remember { SnackbarHostState() }
    var confirmarSalir by remember { mutableStateOf(false) }
    var confirmarTV by remember { mutableStateOf(false) }
    var ladoVisible by rememberSaveable { mutableStateOf(Lado.Local) }
    var jugadorAbierto by remember { mutableStateOf<Pair<Lado, Int>?>(null) }
    var agregarEn by remember { mutableStateOf<Lado?>(null) }

    LaunchedEffect(usuario.uid) { vm.usuario = usuario }
    LaunchedEffect(partidoKey, cancha) { vm.abrir(partidoKey, cancha) }
    LaunchedEffect(Unit) { vm.mensajes.collect { snackbar.showSnackbar(it) } }

    val salir = { vm.cerrar(); onClose() }
    LaunchedEffect(state.terminado) { if (state.terminado) salir() }
    val pedirSalir = { if (state.hayDatos || state.enVivo) confirmarSalir = true else salir() }

    BackHandler { pedirSalir() }
    // La pantalla no se apaga mientras el marcador está abierto (en la web, mantenerPantalla())
    MantenerPantallaEncendida()
    val vibrar = rememberVibrar()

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
                        // Cédula arbitral con las plantillas de este partido (igual que «Cédula» en el panel)
                        onImprimir = {
                            val p = state.partido
                            if (p != null) {
                                fun equipo(nombre: String, l: List<JugadorPartido>) =
                                    com.blacklabs.cantera.admin.domain.Cedula.EquipoCedula(nombre, l.map { com.blacklabs.cantera.admin.domain.Cedula.JugadorCedula(it.nombre, it.suspension) })
                                val html = com.blacklabs.cantera.admin.domain.Cedula.html(
                                    torneo = state.nombreTorneo.ifBlank { p.nombreTorneo }, cancha = state.cancha.nombre,
                                    fecha = runCatching { com.blacklabs.cantera.admin.data.Horarios.fechaDe(p.dia).toString() }.getOrDefault(""),
                                    hora = p.hora, local = equipo(p.local, state.local), visitor = p.visitor?.let { equipo(it, state.visitor) },
                                )
                                com.blacklabs.cantera.admin.ui.components.imprimirHtml(contexto, html, "Cédula ${p.local} vs ${p.visitor ?: "por definir"}")
                            }
                        },
                    )
                },
                bottomBar = {
                    if (state.partido != null) {
                        BottomActions(
                            state = state,
                            onTV = { confirmarTV = true },
                            onFinalizar = vm::empezarFinalizar,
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
                    onStat = { stat, delta ->
                        if (delta > 0) vibrar(if (stat == Stat.Goles) Vibracion.OK else Vibracion.TOQUE)
                        vm.cambiarStat(lado, index, stat, delta)
                    },
                    onTarjeta = { vibrar(if (it == Tarjeta.Roja) Vibracion.ERROR else Vibracion.TOQUE); vm.agregarTarjeta(lado, index, it) },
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

        // Refuerzo que no cumple la elegibilidad: el admin puede autorizarlo; el árbitro no
        state.refuerzoBloqueado?.let { b ->
            if (usuario.esAdmin) {
                com.blacklabs.cantera.admin.ui.components.ConfirmDialog(
                    title = "¿Autorizar refuerzo?",
                    text = "${b.texto}. Si lo autorizas, quedará registrado en la bitácora con tu nombre.",
                    confirmLabel = "Autorizar",
                    onConfirm = vm::forzarRefuerzo,
                    onDismiss = vm::descartarRefuerzo,
                )
            } else {
                androidx.compose.material3.AlertDialog(
                    onDismissRequest = vm::descartarRefuerzo,
                    title = { Text("No se puede agregar") },
                    text = { Text("${b.texto}. Solo un administrador puede autorizarlo.") },
                    confirmButton = { androidx.compose.material3.TextButton(onClick = vm::descartarRefuerzo) { Text("Entendido") } },
                )
            }
        }

        // Suspendido por roja: el admin puede dejarlo jugar; el árbitro no
        state.suspendidoBloqueado?.let { b ->
            if (usuario.esAdmin) {
                ConfirmDialog(
                    title = "¿Dejarlo jugar?",
                    text = "${b.texto}. Si lo autorizas, quedará registrado en la bitácora con tu nombre.",
                    confirmLabel = "Autorizar",
                    onConfirm = vm::forzarSuspendido,
                    onDismiss = vm::descartarSuspendido,
                )
            } else {
                AlertDialog(
                    onDismissRequest = vm::descartarSuspendido,
                    title = { Text("Jugador suspendido") },
                    text = { Text("${b.texto}. Solo un administrador puede autorizarlo.") },
                    confirmButton = { TextButton(onClick = vm::descartarSuspendido) { Text("Entendido") } },
                )
            }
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
        val partido = state.partido
        if (state.elegirMvp && partido != null) {
            MvpDialog(
                state = state,
                onConfirmar = vm::finalizar,
                onDismiss = vm::cancelarFinalizar,
            )
        }
        if (state.mostrarShootout && partido != null) {
            AlertDialog(
                onDismissRequest = vm::cancelarFinalizar,
                icon = { Icon(Icons.Default.EmojiEvents, null, tint = MaterialTheme.colorScheme.tertiary) },
                title = { Text("¡Empate! Define al ganador") },
                text = {
                    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                        Text(state.cancha.desempate.pregunta)
                        listOfNotNull(partido.local to Lado.Local, partido.visitor?.let { it to Lado.Visitor }).forEach { (equipo, lado) ->
                            FilledTonalButton(
                                onClick = { vm.elegirGanadorDesempate(equipo) },
                                colors = ButtonDefaults.filledTonalButtonColors(
                                    containerColor = colorDe(lado).copy(alpha = 0.18f),
                                    contentColor = colorDe(lado),
                                ),
                                modifier = Modifier.fillMaxWidth().height(AltoBotonGrande),
                            ) { Text(equipo, style = TeamNameStyle) }
                        }
                        // Nueva regla: si después del desempate siguen empatados, 2 puntos a cada uno (no en liguilla)
                        if (!state.enLiguilla) {
                            OutlinedButton(
                                onClick = vm::empatarDesempate,
                                modifier = Modifier.fillMaxWidth().height(AltoBotonGrande),
                            ) { Text("Siguen empatados · 2 puntos cada uno") }
                        }
                    }
                },
                confirmButton = {},
                dismissButton = { TextButton(onClick = vm::cancelarFinalizar) { Text("Cancelar") } },
            )
        }
    }
}

// ---------- Marcador superior ----------

@Composable
private fun BottomActions(state: MatchUiState, onTV: () -> Unit, onFinalizar: () -> Unit) {
    Surface(color = Neutral900) {
        Column {
            if (state.pendienteSinConexion && !state.terminado) {
                Text(
                    "Sin conexión: el resultado se guardará solo en cuanto vuelva internet. No cierres el marcador.",
                    color = Color.White, style = androidx.compose.material3.MaterialTheme.typography.bodySmall,
                    modifier = Modifier.fillMaxWidth().background(Color(0xFFB45309)).padding(horizontal = 16.dp, vertical = 8.dp),
                )
            }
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
                        modifier = Modifier.weight(1f).height(AltoBotonGrande),
                    ) {
                        Icon(Icons.Default.Tv, null)
                        Spacer(Modifier.width(8.dp))
                        Text("Pasar a TV")
                    }
                }
                Button(
                    onClick = onFinalizar,
                    enabled = !state.guardando && !state.pendienteSinConexion,
                    modifier = Modifier.weight(1f).height(AltoBotonGrande),
                ) {
                    if (state.guardando) {
                        CircularProgressIndicator(Modifier.size(22.dp), strokeWidth = 2.dp)
                    } else if (state.pendienteSinConexion) {
                        Text("Esperando conexión…")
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
