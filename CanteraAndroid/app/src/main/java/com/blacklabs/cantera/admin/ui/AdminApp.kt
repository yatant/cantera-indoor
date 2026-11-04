package com.blacklabs.cantera.admin.ui

import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.consumeWindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.CalendarMonth
import androidx.compose.material.icons.filled.EmojiEvents
import androidx.compose.material.icons.filled.Groups
import androidx.compose.material.icons.filled.SportsSoccer
import androidx.compose.material.icons.outlined.CalendarMonth
import androidx.compose.material.icons.outlined.EmojiEvents
import androidx.compose.material.icons.outlined.Groups
import androidx.compose.material.icons.outlined.SportsSoccer
import androidx.compose.material3.Badge
import androidx.compose.material3.BadgedBox
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.material3.adaptive.currentWindowAdaptiveInfo
import androidx.compose.material3.adaptive.navigationsuite.NavigationSuiteScaffold
import androidx.compose.material3.adaptive.navigationsuite.NavigationSuiteScaffoldDefaults
import androidx.compose.material3.adaptive.navigationsuite.NavigationSuiteType
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.blacklabs.cantera.admin.data.Horarios
import com.blacklabs.cantera.admin.ui.jornada.JornadaViewModel
import com.blacklabs.cantera.admin.ui.theme.LocalTorneoColores
import com.blacklabs.cantera.admin.ui.theme.coloresDeTorneos
import kotlinx.coroutines.flow.catch
import com.blacklabs.cantera.admin.data.CanteraRepository
import com.blacklabs.cantera.admin.ui.jornada.JornadaScreen
import com.blacklabs.cantera.admin.ui.jugadores.JugadoresScreen
import com.blacklabs.cantera.admin.ui.login.LoginScreen
import com.blacklabs.cantera.admin.ui.partidos.MatchScreen
import com.blacklabs.cantera.admin.ui.partidos.PartidosScreen
import com.blacklabs.cantera.admin.ui.torneos.TorneosScreen
import com.google.firebase.Firebase
import com.google.firebase.auth.auth

/** Raíz: muestra el login o el panel según la sesión de Firebase. */
@Composable
fun CanteraRoot() {
    val repo = CanteraRepository.instance
    val usuario by repo.usuario.collectAsStateWithLifecycle(initialValue = Firebase.auth.currentUser)

    AnimatedContent(
        targetState = usuario != null,
        transitionSpec = { fadeIn() togetherWith fadeOut() },
        label = "auth",
    ) { logueado ->
        if (logueado) AdminApp(onLogout = repo::cerrarSesion) else LoginScreen()
    }
}

/** Secciones del panel. Añade aquí una nueva entrada para crear otra pestaña. */
enum class Seccion(val label: String, val icon: ImageVector, val iconSelected: ImageVector) {
    Torneos("Torneos", Icons.Outlined.EmojiEvents, Icons.Filled.EmojiEvents),
    Jornada("Jornada", Icons.Outlined.CalendarMonth, Icons.Filled.CalendarMonth),
    Partidos("Partidos", Icons.Outlined.SportsSoccer, Icons.Filled.SportsSoccer),
    Jugadores("Jugadores", Icons.Outlined.Groups, Icons.Filled.Groups),
}

/**
 * Panel de administración adaptable:
 * barra inferior en teléfonos, riel lateral en tablets y plegables.
 *
 * Aquí vive el estado que comparten las pestañas para que todo se mueva junto:
 * el día elegido (Jornada y Partidos), el torneo resaltado en Jornada y los colores de cada torneo.
 */
@Composable
fun AdminApp(onLogout: () -> Unit) {
    var seccion by rememberSaveable { mutableStateOf(Seccion.Torneos) }
    // Clave del partido abierto en el marcador ("Lunes-15:00"); sobrevive a la rotación.
    var partidoAbierto by rememberSaveable { mutableStateOf<String?>(null) }
    var dia by rememberSaveable { mutableStateOf(Horarios.diaDeHoy()) }
    var torneoFiltro by rememberSaveable { mutableStateOf<String?>(null) }
    // Horario que Jornada debe abrir al llegar desde otra pestaña
    var slotPedido by rememberSaveable { mutableStateOf<String?>(null) }

    // Misma instancia que usa JornadaScreen: sus cambios sin publicar se ven en las otras pestañas.
    val jornadaVm: JornadaViewModel = viewModel()
    val jornada by jornadaVm.state.collectAsStateWithLifecycle()
    val torneosFlow = remember { CanteraRepository.instance.torneos().catch { emit(emptyList()) } }
    val torneos by torneosFlow.collectAsStateWithLifecycle(initialValue = emptyList())
    val colores = remember(torneos) { coloresDeTorneos(torneos.map { it.id }) }
    val cambiosSinPublicar = jornada.slotsCambiados.size
    val programadosPorTorneo = remember(jornada.locales) {
        jornada.locales.values.groupingBy { it.torneoId }.eachCount()
    }

    CompositionLocalProvider(LocalTorneoColores provides colores) {
        val partidoKey = partidoAbierto
        if (partidoKey != null) {
            MatchScreen(partidoKey = partidoKey, onClose = { partidoAbierto = null })
            return@CompositionLocalProvider
        }

        val layoutType = NavigationSuiteScaffoldDefaults.calculateFromAdaptiveInfo(currentWindowAdaptiveInfo())

        NavigationSuiteScaffold(
            layoutType = layoutType,
            navigationSuiteItems = {
                Seccion.entries.forEach { s ->
                    item(
                        selected = s == seccion,
                        onClick = { seccion = s },
                        icon = {
                            BadgedBox(
                                badge = {
                                    if (s == Seccion.Jornada && cambiosSinPublicar > 0) Badge { Text("$cambiosSinPublicar") }
                                },
                            ) {
                                Icon(if (s == seccion) s.iconSelected else s.icon, contentDescription = null)
                            }
                        },
                        label = { Text(s.label) },
                    )
                }
            },
        ) {
            // Con barra inferior, ella ya ocupa el espacio de la barra de navegación del sistema.
            val consumed = if (layoutType == NavigationSuiteType.NavigationBar) WindowInsets.navigationBars else WindowInsets(0)
            Box(Modifier.fillMaxSize().consumeWindowInsets(consumed)) {
                when (seccion) {
                    Seccion.Torneos -> TorneosScreen(
                        onLogout = onLogout,
                        programadosPorTorneo = programadosPorTorneo,
                        onVerJornada = { id ->
                            torneoFiltro = id
                            seccion = Seccion.Jornada
                        },
                    )
                    Seccion.Jornada -> JornadaScreen(
                        onLogout = onLogout,
                        dia = dia,
                        onDiaChange = { dia = it },
                        torneoFiltro = torneoFiltro,
                        onTorneoFiltro = { torneoFiltro = it },
                        slotPedido = slotPedido,
                        onSlotPedidoAtendido = { slotPedido = null },
                        onOpenMatch = { partidoAbierto = it },
                        vm = jornadaVm,
                    )
                    Seccion.Partidos -> PartidosScreen(
                        onLogout = onLogout,
                        dia = dia,
                        onDiaChange = { dia = it },
                        cambiosSinPublicar = cambiosSinPublicar,
                        onIrAJornada = { key ->
                            slotPedido = key
                            seccion = Seccion.Jornada
                        },
                        onOpenMatch = { partidoAbierto = it },
                    )
                    Seccion.Jugadores -> JugadoresScreen(onLogout = onLogout)
                }
            }
        }
    }
}
