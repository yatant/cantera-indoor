package com.blacklabs.cantera.admin.ui

import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.animation.slideInVertically
import androidx.compose.material3.NavigationBarItemDefaults
import androidx.compose.material3.NavigationRailItemDefaults
import androidx.compose.material3.adaptive.navigationsuite.NavigationSuiteDefaults
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.graphics.drawscope.clipRect
import androidx.compose.ui.graphics.graphicsLayer
import com.blacklabs.cantera.admin.ui.components.LocalAcento
import com.blacklabs.cantera.admin.ui.components.colorDeSeccion
import com.blacklabs.cantera.admin.ui.components.mezcla
import com.blacklabs.cantera.admin.ui.components.resorteRebote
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
import androidx.compose.material.icons.filled.WifiOff
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.blacklabs.cantera.admin.data.Conexion
import androidx.compose.material3.BadgedBox
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.material3.adaptive.currentWindowAdaptiveInfoV2
import androidx.compose.material3.adaptive.navigationsuite.NavigationSuiteScaffold
import androidx.compose.material3.adaptive.navigationsuite.NavigationSuiteScaffoldDefaults
import androidx.compose.material3.adaptive.navigationsuite.NavigationSuiteType
import androidx.compose.material3.adaptive.navigationsuite.NavigationSuiteScaffoldValue
import androidx.compose.material3.adaptive.navigationsuite.rememberNavigationSuiteScaffoldState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LifecycleEventEffect
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.blacklabs.cantera.admin.data.Cancha
import com.blacklabs.cantera.admin.data.Canchas
import com.blacklabs.cantera.admin.data.Horarios
import com.blacklabs.cantera.admin.ui.components.CanchaBar
import com.blacklabs.cantera.admin.ui.components.LocalCancha
import com.blacklabs.cantera.admin.ui.partidos.PartidosViewModel
import com.blacklabs.cantera.admin.ui.inicio.InicioScreen
import com.blacklabs.cantera.admin.ui.inicio.InicioViewModel
import com.blacklabs.cantera.admin.ui.tienda.PestanaTienda
import com.blacklabs.cantera.admin.ui.cobros.PestanaCobros
import androidx.compose.material.icons.filled.Home
import androidx.compose.material.icons.automirrored.filled.MenuOpen
import androidx.compose.material.icons.filled.Menu
import androidx.compose.material3.SmallFloatingActionButton
import androidx.compose.animation.Crossfade
import androidx.compose.material.icons.outlined.Home
import com.blacklabs.cantera.admin.ui.components.ConfirmDialog
import com.blacklabs.cantera.admin.ui.torneos.TorneosViewModel
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.statusBars
import androidx.compose.runtime.key
import com.blacklabs.cantera.admin.ui.jornada.JornadaViewModel
import com.blacklabs.cantera.admin.ui.theme.LocalTorneoColores
import com.blacklabs.cantera.admin.ui.theme.coloresDeTorneos
import kotlinx.coroutines.flow.catch
import com.blacklabs.cantera.admin.data.CanteraRepository
import com.blacklabs.cantera.admin.ui.jornada.JornadaScreen
import com.blacklabs.cantera.admin.ui.jugadores.JugadoresScreen
import com.blacklabs.cantera.admin.ui.jugadores.JugadoresViewModel
import com.blacklabs.cantera.admin.ui.login.LoginScreen
import com.blacklabs.cantera.admin.ui.partidos.MatchScreen
import com.blacklabs.cantera.admin.ui.partidos.PartidosScreen
import com.blacklabs.cantera.admin.ui.torneos.TorneosScreen
import androidx.compose.material.icons.filled.AccountCircle
import androidx.compose.material.icons.outlined.AccountCircle
import androidx.compose.material.icons.filled.PointOfSale
import androidx.compose.material.icons.outlined.PointOfSale
import com.blacklabs.cantera.admin.ui.tienda.TiendaScreen
import com.blacklabs.cantera.admin.ui.escuela.EscuelaScreen
import androidx.compose.material.icons.filled.School
import androidx.compose.material.icons.outlined.School
import androidx.compose.material.icons.filled.MoreHoriz
import androidx.compose.material.icons.filled.RequestQuote
import androidx.compose.material.icons.outlined.RequestQuote
import com.blacklabs.cantera.admin.ui.cobros.CobrosScreen
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ListItem
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.ui.unit.dp
import androidx.compose.ui.Alignment
import com.blacklabs.cantera.admin.data.Rol
import com.blacklabs.cantera.admin.data.TorneoStatus
import com.blacklabs.cantera.admin.data.Usuario
import com.blacklabs.cantera.admin.ui.components.LocalUsuario
import com.blacklabs.cantera.admin.ui.components.LoadingBox
import com.blacklabs.cantera.admin.ui.cuenta.CuentaScreen
import com.blacklabs.cantera.admin.ui.cuenta.SinAccesoScreen

/** Raíz: login, panel o "sin acceso" según la sesión de Firebase y el rol del usuario. */
@Composable
fun CanteraRoot(vm: SesionViewModel = viewModel()) {
    val sesion by vm.sesion.collectAsStateWithLifecycle()

    AnimatedContent(
        targetState = sesion,
        contentKey = { it::class },
        transitionSpec = { fadeIn() togetherWith fadeOut() },
        label = "sesion",
    ) { s ->
        when (s) {
            Sesion.Cargando -> LoadingBox(message = "Cargando tu cuenta…", esqueleto = false)
            Sesion.SinSesion -> LoginScreen()
            is Sesion.SinAcceso -> SinAccesoScreen(s, onReintentar = vm::reintentar, onLogout = vm::cerrarSesion)
            // El perfil puede cambiar (rol, nombre) sin salir del panel
            is Sesion.Activa -> AdminApp(usuario = (sesion as? Sesion.Activa)?.usuario ?: s.usuario, onLogout = vm::cerrarSesion)
        }
    }
}

/** Secciones del panel. Añade aquí una nueva entrada para crear otra pestaña. */
enum class Seccion(
    val label: String,
    val icon: ImageVector,
    val iconSelected: ImageVector,
    /** Roles que ven la pestaña. */
    val roles: Set<Rol> = setOf(Rol.Admin),
) {
    /** Resumen del día según el rol (espejo de /admin/ en el panel web). */
    Inicio("Inicio", Icons.Outlined.Home, Icons.Filled.Home, Rol.entries.toSet()),
    Torneos("Torneos", Icons.Outlined.EmojiEvents, Icons.Filled.EmojiEvents),
    Jornada("Jornada", Icons.Outlined.CalendarMonth, Icons.Filled.CalendarMonth),
    Partidos("Partidos", Icons.Outlined.SportsSoccer, Icons.Filled.SportsSoccer, setOf(Rol.Admin, Rol.Arbitro)),
    /** Punto de venta. Para el cajero es solo la caja (y se llama así). */
    Tienda("Tienda", Icons.Outlined.PointOfSale, Icons.Filled.PointOfSale, setOf(Rol.Admin, Rol.Cajero)),
    /** Cuotas de los equipos de liga y rentas de cancha (ver COBROS.md). */
    Cobros("Cobros", Icons.Outlined.RequestQuote, Icons.Filled.RequestQuote, setOf(Rol.Admin, Rol.Cajero)),
    /** Escuelita de fútbol: alumnos y pagos mensuales. */
    Escuela("Escuela", Icons.Outlined.School, Icons.Filled.School),
    Jugadores("Jugadores", Icons.Outlined.Groups, Icons.Filled.Groups),
    Cuenta("Cuenta", Icons.Outlined.AccountCircle, Icons.Filled.AccountCircle, Rol.entries.toSet()),
    ;

    /** Id como en la web (marco.js · SECCIONES): "torneos", "tienda"… */
    val id get() = name.lowercase()

    /** Solo Torneos, Jornada y Partidos son de una cancha (y el Inicio de quien ve la liga): en las demás no va el selector. */
    val conCancha get() = this == Torneos || this == Jornada || this == Partidos

    fun etiqueta(rol: Rol) = if (this == Tienda && rol == Rol.Cajero) "Caja" else label

    companion object {
        fun para(rol: Rol) = entries.filter { rol in it.roles }

        /** La sección con ese id de la web ("tienda", "cobros"…), si existe. */
        fun deId(id: String) = entries.firstOrNull { it.id == id }

        /** En teléfonos la barra inferior muestra a lo más 5 botones; si hay más, los últimos van en "Más". */
        const val MAX_BARRA = 5
    }
}

/**
 * Panel de administración adaptable:
 * barra inferior en teléfonos, riel lateral en tablets y plegables.
 *
 * Aquí vive el estado que comparten las pestañas para que todo se mueva junto:
 * el día elegido (Jornada y Partidos), el torneo resaltado en Jornada y los colores de cada torneo.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun AdminApp(usuario: Usuario, onLogout: () -> Unit) {
    // Versión publicada por el admin (Cuenta → Versión de la app)
    val actualizacion = rememberActualizacion()
    val secciones = Seccion.para(usuario.rol)
    var seccionGuardada by rememberSaveable { mutableStateOf(secciones.first()) }
    // Si le cambian el rol con la app abierta, cae en una pestaña que sí puede ver
    val seccion = seccionGuardada.takeIf { it in secciones } ?: secciones.first()
    val esAdmin = usuario.esAdmin
    var verMas by remember { mutableStateOf(false) }
    // Torneo a medio editar: cambiar de cancha o de sección lo pierde, así que pregunta antes (como avisarAlSalir en la web)
    var torneoSinGuardar by remember { mutableStateOf(false) }
    var salidaPendiente by remember { mutableStateOf<(() -> Unit)?>(null) }
    fun conAviso(accion: () -> Unit) {
        if (torneoSinGuardar && seccion == Seccion.Torneos) salidaPendiente = accion else accion()
    }
    // El cajero solo ve la caja: no se descargan torneos, jornada ni jugadores
    val veLiga = usuario.rol != Rol.Cajero
    // Clave del partido abierto en el marcador ("Lunes-15:00"); sobrevive a la rotación.
    var partidoAbierto by rememberSaveable { mutableStateOf<String?>(null) }
    // Consola de transmisión en vivo abierta (solo Android: el navegador no puede enviar RTMP)
    var transmitiendo by rememberSaveable { mutableStateOf(false) }
    var dia by rememberSaveable { mutableStateOf(Horarios.diaDeHoy()) }
    var torneoFiltro by rememberSaveable { mutableStateOf<String?>(null) }
    // Horario que Jornada debe abrir al llegar desde otra pestaña
    var slotPedido by rememberSaveable { mutableStateOf<String?>(null) }
    // Pestaña de Tienda o Cobros que pidió un acceso del Inicio (id de la web: "caja", "rentas"…)
    var pestanaPedida by rememberSaveable { mutableStateOf<String?>(null) }
    // Cancha elegida arriba: Torneos, Jornada y Partidos muestran solo lo suyo
    // Se recuerda al cerrar la app (igual que el panel web con localStorage 'panel-cancha')
    val contextoCancha = LocalContext.current
    val preferencias = remember { contextoCancha.getSharedPreferences("preferencias", android.content.Context.MODE_PRIVATE) }
    var canchaId by rememberSaveable { mutableStateOf(Canchas.de(preferencias.getString("cancha", null) ?: Cancha.RAPIDO).id) }
    LaunchedEffect(canchaId) { preferencias.edit().putString("cancha", canchaId).apply() }
    val cancha = Canchas.de(canchaId)
    // Riel de secciones en tablet: se puede cerrar y se recuerda (igual que el menú lateral del panel web, localStorage 'panel-riel')
    var rielAbierto by rememberSaveable { mutableStateOf(preferencias.getBoolean("riel", true)) }
    LaunchedEffect(rielAbierto) { preferencias.edit().putBoolean("riel", rielAbierto).apply() }
    // Semana en curso. Se revisa cada vez que la app vuelve al frente: si quedó abierta de sábado a
    // lunes, Jornada y Partidos pasan a la semana nueva (antes seguían en la anterior y se podía
    // publicar la jornada en la semana equivocada).
    var semana by rememberSaveable { mutableStateOf(Horarios.semanaId()) }
    LifecycleEventEffect(Lifecycle.Event.ON_RESUME) {
        val actual = Horarios.semanaId()
        if (actual != semana) {
            semana = actual
            dia = Horarios.diaDeHoy()
        }
    }

    // Misma instancia que usa JornadaScreen: sus cambios sin publicar se ven en las otras pestañas.
    // Una por cancha, para que cambiar de cancha no mezcle ni pierda lo que falta publicar.
    val jornadaVm: JornadaViewModel? = if (veLiga) viewModel(key = "jornada-${cancha.id}-$semana") { JornadaViewModel(cancha, conRentas = esAdmin) } else null
    val jornada = jornadaVm?.state?.collectAsStateWithLifecycle()?.value
    // En domingo se abre el lunes, salvo que un torneo corto juegue hoy
    LaunchedEffect(jornada?.cargandoJornada, canchaId, semana) {
        if (jornada?.cargandoJornada == false && dia == Horarios.diaDeHoy()) dia = Horarios.diaDeJuego(jornada.remotos.keys)
    }
    val torneosFlow = remember(veLiga) {
        if (veLiga) CanteraRepository.instance.torneos().catch { emit(emptyList()) } else kotlinx.coroutines.flow.flowOf(emptyList())
    }
    val torneos by torneosFlow.collectAsStateWithLifecycle(initialValue = emptyList())
    val colores = remember(torneos) {
        // Igual que la web, que solo descarga los torneos activos y en liguilla
        coloresDeTorneos(torneos.filter { it.status != TorneoStatus.Inactivo }.map { it.id })
    }
    // Se crea al entrar (no hasta abrir la pestaña Jugadores): así revisa en cuanto abre la app que el
    // resumen de jugadores de la web (resumen/jugadores_0..3) esté al día. Es la misma instancia que usan
    // las demás pantallas, así que la lista se descarga una sola vez.
    if (veLiga) viewModel<JugadoresViewModel>()
    val cambiosSinPublicar = if (esAdmin) jornada?.slotsCambiados?.size ?: 0 else 0
    val programadosPorTorneo = remember(jornada?.locales) {
        jornada?.locales.orEmpty().values.groupingBy { it.torneoId }.eachCount()
    }

    // Acento de la sección abierta (Visual.colorSeccion ↔ --acento del panel web)
    val acento = colorDeSeccion(seccion.id)
    CompositionLocalProvider(LocalTorneoColores provides colores, LocalCancha provides cancha, LocalUsuario provides usuario, LocalAcento provides acento) {
        val partidoKey = partidoAbierto
        if (partidoKey != null) {
            MatchScreen(partidoKey = partidoKey, cancha = cancha, usuario = usuario, onClose = { partidoAbierto = null })
            return@CompositionLocalProvider
        }
        if (transmitiendo) {
            // Mismo ViewModel que la sección Partidos: la lista de partidos no cuesta lecturas extra
            val partidosVm = viewModel(key = "partidos-${cancha.id}-$semana") { PartidosViewModel(cancha) }
            val partidos by partidosVm.partidos.collectAsStateWithLifecycle()
            com.blacklabs.cantera.admin.ui.transmision.TransmisionScreen(cancha = cancha, partidos = partidos, usuario = usuario, onClose = { transmitiendo = false })
            return@CompositionLocalProvider
        }

        // Va después del marcador y la transmisión: un partido en curso se termina antes de pedir la actualización
        if (actualizacion.bloquear) {
            ActualizarScreen(actualizacion.version, onLogout)
            return@CompositionLocalProvider
        }
        if (actualizacion.estado != com.blacklabs.cantera.admin.domain.VersionApp.Estado.AlDia) AvisoActualizacion(actualizacion.version)

        val adaptativo = NavigationSuiteScaffoldDefaults.calculateFromAdaptiveInfo(currentWindowAdaptiveInfoV2())
        // En tablet el riel se abre y se cierra con su botón; en teléfono la barra de abajo siempre está
        val conRiel = adaptativo != NavigationSuiteType.NavigationBar && adaptativo != NavigationSuiteType.None
        val layoutType = adaptativo
        // El riel se esconde y se muestra deslizándose (como el menú lateral del panel web), no de golpe
        val estadoRiel = rememberNavigationSuiteScaffoldState(
            if (conRiel && !rielAbierto) NavigationSuiteScaffoldValue.Hidden else NavigationSuiteScaffoldValue.Visible,
        )
        LaunchedEffect(conRiel, rielAbierto) {
            if (conRiel && !rielAbierto) estadoRiel.hide() else estadoRiel.show()
        }

        // Teléfono: barra inferior con 4 secciones + "Más" (el resto, en una hoja). Tablet: riel con todas.
        val conMas = layoutType == NavigationSuiteType.NavigationBar && secciones.size > Seccion.MAX_BARRA
        val enBarra = if (conMas) secciones.take(Seccion.MAX_BARRA - 1) else secciones
        val enMas = secciones - enBarra.toSet()

        // Colores de cada botón de la barra (se calculan aquí: la lista de botones no es @Composable)
        val coloresBarra = secciones.associateWith { coloresDeSeccion(it) }
        val coloresMas = coloresDeSeccion(seccion.takeIf { it in enMas })
        NavigationSuiteScaffold(
            layoutType = layoutType,
            state = estadoRiel,
            navigationSuiteItems = {
                if (conRiel) item(
                    selected = false,
                    onClick = { rielAbierto = false },
                    icon = { Icon(Icons.AutoMirrored.Filled.MenuOpen, contentDescription = null) },
                    label = { Text("Cerrar", maxLines = 1) },
                )
                enBarra.forEach { s ->
                    item(
                        selected = s == seccion,
                        onClick = { if (s != seccion) conAviso { seccionGuardada = s; pestanaPedida = null } },
                        colors = coloresBarra.getValue(s),
                        icon = {
                            BadgedBox(
                                badge = {
                                    if (s == Seccion.Jornada && cambiosSinPublicar > 0) Badge { Text("$cambiosSinPublicar") }
                                },
                            ) {
                                IconoSeccion(if (s == seccion) s.iconSelected else s.icon, elegida = s == seccion)
                            }
                        },
                        label = { Text(s.etiqueta(usuario.rol), maxLines = 1) },
                    )
                }
                if (enMas.isNotEmpty()) {
                    val dentro = seccion in enMas
                    item(
                        selected = dentro,
                        onClick = { verMas = true },
                        colors = coloresMas,
                        icon = { Icon(if (dentro) seccion.iconSelected else Icons.Filled.MoreHoriz, contentDescription = null) },
                        // Si la sección abierta está en "Más", el botón muestra su nombre
                        label = { Text(if (dentro) seccion.etiqueta(usuario.rol) else "Más", maxLines = 1) },
                    )
                }
            },
        ) {
            // Con barra inferior, ella ya ocupa el espacio de la barra de navegación del sistema.
            val consumed = if (layoutType == NavigationSuiteType.NavigationBar) WindowInsets.navigationBars else WindowInsets(0)
            val conCancha = seccion.conCancha || (seccion == Seccion.Inicio && veLiga)
            Column(Modifier.fillMaxSize().consumeWindowInsets(consumed)) {
                if (conCancha) CanchaBar(cancha, onSelect = { c -> if (c.id != canchaId) conAviso { canchaId = c.id } })
                Box(
                    Modifier.weight(1f).fillMaxWidth()
                        .consumeWindowInsets(if (conCancha) WindowInsets.statusBars else WindowInsets(0)),
                ) {
                    // Cambio de sección con fundido hacia arriba (mejora 100 del panel web: main.wrap > * entra subiendo)
                    AnimatedContent(
                        targetState = seccion,
                        transitionSpec = {
                            (fadeIn(tween(260, delayMillis = 60)) + slideInVertically(tween(320)) { it / 24 }) togetherWith fadeOut(tween(120))
                        },
                        label = "seccion",
                    ) { seccionVista ->
                    // Cambio de cancha con fundido (como el panel web, que no muestra el esqueleto al cambiar): sin parpadeo
                    Crossfade(targetState = cancha, animationSpec = tween(220), label = "cancha") { cancha ->
                    key(cancha.id) {
                        when (seccionVista) {
                            Seccion.Inicio -> {
                                val partidosVm: PartidosViewModel? = if (veLiga) viewModel(key = "partidos-${cancha.id}-$semana") { PartidosViewModel(cancha) } else null
                                val partidosInicio = partidosVm?.partidos?.collectAsStateWithLifecycle()?.value
                                InicioScreen(
                                    usuario = usuario,
                                    onLogout = onLogout,
                                    cancha = cancha,
                                    partidos = partidosInicio,
                                    torneos = torneos,
                                    vm = viewModel(key = "inicio-${usuario.uid}") { InicioViewModel(usuario) },
                                    puede = { d -> puedeAbrir(usuario, secciones, d) },
                                    onAbrir = { d ->
                                        Seccion.deId(d.seccion)?.let { s ->
                                            pestanaPedida = d.pestana
                                            seccionGuardada = s
                                        }
                                    },
                                    onAbrirPartido = { c, key ->
                                        canchaId = c.id
                                        partidoAbierto = key
                                    },
                                )
                            }
                            Seccion.Torneos -> TorneosScreen(
                                onLogout = onLogout,
                                vm = viewModel(key = "torneos-${cancha.id}") { TorneosViewModel(cancha, usuario) },
                                programadosPorTorneo = programadosPorTorneo,
                                onVerJornada = { id ->
                                    conAviso {
                                        torneoFiltro = id
                                        seccionGuardada = Seccion.Jornada
                                    }
                                },
                                onSinGuardar = { torneoSinGuardar = it },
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
                                vm = jornadaVm!!,
                            )
                            Seccion.Partidos -> PartidosScreen(
                                onLogout = onLogout,
                                dia = dia,
                                onDiaChange = { dia = it },
                                cambiosSinPublicar = cambiosSinPublicar,
                                onIrAJornada = { key ->
                                    slotPedido = key
                                    seccionGuardada = Seccion.Jornada
                                },
                                onOpenMatch = { partidoAbierto = it },
                                onTransmitir = { transmitiendo = true },
                                puedeProgramar = esAdmin,
                                vm = viewModel(key = "partidos-${cancha.id}-$semana") { PartidosViewModel(cancha) },
                            )
                            Seccion.Jugadores -> JugadoresScreen(onLogout = onLogout, usuario = usuario)
                            Seccion.Escuela -> EscuelaScreen(usuario = usuario, onLogout = onLogout)
                            Seccion.Tienda -> TiendaScreen(
                                usuario = usuario, onLogout = onLogout,
                                pestanaInicial = PestanaTienda.entries.firstOrNull { it.name.lowercase() == pestanaPedida },
                            )
                            Seccion.Cobros -> CobrosScreen(
                                usuario = usuario, onLogout = onLogout,
                                pestanaInicial = PestanaCobros.entries.firstOrNull { it.name.lowercase() == pestanaPedida },
                            )
                            Seccion.Cuenta -> CuentaScreen(usuario = usuario, onLogout = onLogout)
                        }
                    }
                    }
                    }
                    // Riel cerrado: botón chico abajo a la izquierda para abrirlo (en la web va en la barra de arriba;
                    // aquí cada pantalla tiene su propia barra, así que va flotando para no tapar sus botones)
                    if (conRiel && !rielAbierto) {
                        SmallFloatingActionButton(
                            onClick = { rielAbierto = true },
                            modifier = Modifier.align(Alignment.BottomStart).navigationBarsPadding().padding(12.dp),
                        ) { Icon(Icons.Filled.Menu, contentDescription = "Abrir menú") }
                    }
                }
                AvisoSinConexion()
            }
        }

        salidaPendiente?.let { accion ->
            ConfirmDialog(
                title = "Cambios sin guardar",
                text = "Si sales ahora perderás los cambios de este torneo.",
                confirmLabel = "Descartar",
                destructive = true,
                onConfirm = {
                    salidaPendiente = null
                    torneoSinGuardar = false
                    accion()
                },
                onDismiss = { salidaPendiente = null },
            )
        }

        if (verMas && enMas.isNotEmpty()) {
            ModalBottomSheet(onDismissRequest = { verMas = false }) {
                Column(Modifier.navigationBarsPadding().padding(bottom = 16.dp)) {
                    enMas.forEach { s ->
                        ListItem(
                            headlineContent = { Text(s.etiqueta(usuario.rol)) },
                            leadingContent = { Icon(if (s == seccion) s.iconSelected else s.icon, contentDescription = null, tint = colorDeSeccion(s.id)) },
                            modifier = Modifier.clickable {
                                verMas = false
                                conAviso {
                                    seccionGuardada = s
                                    pestanaPedida = null
                                }
                            },
                        )
                    }
                }
            }
        }
    }
}

/**
 * ¿[usuario] puede abrir [d] (sección y pestaña)? Mismas reglas que las pestañas de cada pantalla:
 * la Tienda del cajero es solo la Caja y en Cobros hay pestañas solo del admin. Igual que seccionesPara en la web.
 */
internal fun puedeAbrir(usuario: Usuario, secciones: List<Seccion>, d: com.blacklabs.cantera.admin.domain.Inicio.Destino): Boolean {
    val s = Seccion.deId(d.seccion) ?: return false
    if (s !in secciones) return false
    val p = d.pestana ?: return true
    return when (s) {
        Seccion.Tienda -> PestanaTienda.entries.any { it.name.lowercase() == p } && (usuario.esAdmin || p == "caja")
        Seccion.Cobros -> PestanaCobros.entries.firstOrNull { it.name.lowercase() == p }?.let { !it.soloAdmin || usuario.esAdmin } == true
        else -> p == "index"
    }
}

/** Franja fija abajo mientras no hay internet (igual que `.sin-conexion` del panel web). */
@Composable
internal fun AvisoSinConexion() {
    val enLinea by Conexion.enLinea.collectAsStateWithLifecycle()
    if (enLinea) return
    // Rayas que avanzan (.sin-conexion en la web, mejora 83)
    val base = androidx.compose.material3.MaterialTheme.colorScheme.tertiaryContainer
    val raya = base.mezcla(androidx.compose.material3.MaterialTheme.colorScheme.tertiary, 0.16f)
    val avance by rememberInfiniteTransition(label = "rayas").animateFloat(
        0f, 1f, infiniteRepeatable(tween(1200, easing = LinearEasing)), label = "avance",
    )
    androidx.compose.material3.Surface(
        color = base,
        modifier = Modifier.fillMaxWidth().drawBehind {
            val paso = 28.dp.toPx()
            val dx = avance * paso * 2
            clipRect {
                var x = -size.height - paso * 2 + dx
                while (x < size.width + size.height) {
                    val p = androidx.compose.ui.graphics.Path().apply {
                        moveTo(x, size.height); lineTo(x + size.height, 0f); lineTo(x + size.height + paso / 2, 0f); lineTo(x + paso / 2, size.height); close()
                    }
                    drawPath(p, raya)
                    x += paso
                }
            }
        },
    ) {
        androidx.compose.foundation.layout.Row(
            Modifier.padding(horizontal = 16.dp, vertical = 8.dp),
            verticalAlignment = androidx.compose.ui.Alignment.CenterVertically,
        ) {
            Icon(androidx.compose.material.icons.Icons.Default.WifiOff, contentDescription = null, modifier = Modifier.padding(end = 8.dp))
            Text(Conexion.TEXTO_SIN_CONEXION, style = androidx.compose.material3.MaterialTheme.typography.bodySmall)
        }
    }
}

/** Colores de la barra/riel para una sección: icono y fondo de la elegida en su acento (.bottom-nav a.on en la web). */
@Composable
private fun coloresDeSeccion(s: Seccion?): androidx.compose.material3.adaptive.navigationsuite.NavigationSuiteItemColors {
    val colores = androidx.compose.material3.MaterialTheme.colorScheme
    val ac = s?.let { colorDeSeccion(it.id) } ?: colores.onSurface
    val suave = ac.copy(alpha = 0.16f)
    val apagado = colores.onSurfaceVariant.mezcla(ac, 0.45f)
    return NavigationSuiteDefaults.itemColors(
        navigationBarItemColors = NavigationBarItemDefaults.colors(
            selectedIconColor = ac, selectedTextColor = ac, indicatorColor = suave, unselectedIconColor = apagado,
        ),
        navigationRailItemColors = NavigationRailItemDefaults.colors(
            selectedIconColor = ac, selectedTextColor = ac, indicatorColor = suave, unselectedIconColor = apagado,
        ),
    )
}

/** Icono de sección que brinca al elegirla (.tabs.secciones a.on i en la web, mejora 29). */
@Composable
private fun IconoSeccion(icono: ImageVector, elegida: Boolean) {
    val escala = remember { Animatable(1f) }
    LaunchedEffect(elegida) {
        if (elegida) { escala.snapTo(0.6f); escala.animateTo(1f, resorteRebote()) }
    }
    Icon(icono, contentDescription = null, modifier = Modifier.graphicsLayer { scaleX = escala.value; scaleY = escala.value })
}
