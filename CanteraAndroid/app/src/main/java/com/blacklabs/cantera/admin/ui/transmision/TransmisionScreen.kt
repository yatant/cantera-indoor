package com.blacklabs.cantera.admin.ui.transmision

import android.Manifest
import android.app.Activity
import android.content.Context
import android.content.ContextWrapper
import android.content.pm.ActivityInfo
import android.content.pm.PackageManager
import android.os.Build
import android.os.SystemClock
import android.view.SurfaceHolder
import android.view.SurfaceView
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.VideocamOff
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.content.ContextCompat
import com.blacklabs.cantera.admin.data.Cancha
import com.blacklabs.cantera.admin.data.PartidoSemana
import com.blacklabs.cantera.admin.data.PreferenciasTransmision
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import kotlinx.coroutines.flow.catch
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.retryWhen
import com.blacklabs.cantera.admin.ui.cuenta.ClavesTransmisionDialog
import com.blacklabs.cantera.admin.data.Usuario
import com.blacklabs.cantera.admin.data.ConfigTransmision
import com.blacklabs.cantera.admin.data.ClavesTransmisionRepository
import com.blacklabs.cantera.admin.data.ClavesTransmision
import com.blacklabs.cantera.admin.domain.Transmision.Estado
import com.blacklabs.cantera.admin.ui.components.ConfirmDialog
import com.blacklabs.cantera.admin.ui.components.EstadoError
import com.blacklabs.cantera.admin.ui.components.MantenerPantallaEncendida
import com.blacklabs.cantera.admin.ui.theme.CanteraTheme
import com.blacklabs.cantera.admin.ui.theme.Neutral950
import kotlinx.coroutines.flow.MutableStateFlow

private val PERMISOS = buildList {
    add(Manifest.permission.CAMERA)
    add(Manifest.permission.RECORD_AUDIO)
    // El aviso de «Transmitiendo» con el botón Finalizar; si lo niegan, la transmisión igual funciona.
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) add(Manifest.permission.POST_NOTIFICATIONS)
}.toTypedArray()

private val OBLIGATORIOS = listOf(Manifest.permission.CAMERA, Manifest.permission.RECORD_AUDIO)

private fun Context.tienePermisos() = OBLIGATORIOS.all { ContextCompat.checkSelfPermission(this, it) == PackageManager.PERMISSION_GRANTED }

internal tailrec fun Context.actividad(): Activity? = when (this) {
    is Activity -> this
    is ContextWrapper -> baseContext.actividad()
    else -> null
}

/**
 * Consola de transmisión en vivo (solo Android). Primero se elige el partido ([ElegirPartido]); luego la cámara
 * del teléfono con el marcador de ese partido encima,
 * enviada a Facebook, YouTube u otro servidor RTMP. Siempre horizontal y en oscuro. La transmisión vive en
 * [TransmisionService]; al salir de aquí se finaliza (con confirmación si está al aire).
 */
@Composable
fun TransmisionScreen(
    cancha: Cancha,
    /** Partidos de la semana de la cancha (los mismos de la sección Partidos); null mientras cargan. */
    partidos: Map<String, PartidoSemana>?,
    /** Quien transmite: su clave y su narrador se guardan aparte en el teléfono; el admin administra las claves guardadas. */
    usuario: Usuario,
    onClose: () -> Unit,
) {
    val context = LocalContext.current
    var permisos by remember { mutableStateOf(context.tienePermisos()) }
    var negados by remember { mutableStateOf(false) }
    val pedir = rememberLauncherForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) {
        permisos = context.tienePermisos()
        negados = !permisos
    }
    LaunchedEffect(Unit) { if (!permisos) pedir.launch(PERMISOS) }

    // Horizontal mientras se está aquí; al salir vuelve a como estaba
    DisposableEffect(Unit) {
        val actividad = context.actividad()
        val antes = actividad?.requestedOrientation
        actividad?.requestedOrientation = ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE
        onDispose { if (antes != null) actividad.requestedOrientation = antes }
    }
    MantenerPantallaEncendida()

    LaunchedEffect(permisos, cancha.id) { if (permisos) TransmisionService.iniciar(context, cancha) }

    val servicio by TransmisionService.servicio.collectAsState()
    val sinServicio = remember { MutableStateFlow(InfoTransmision()) }
    val info by (servicio?.info ?: sinServicio).collectAsState()
    var config by remember(usuario.uid) { mutableStateOf(PreferenciasTransmision.leer(context, usuario.uid)) }
    val guardarConfig = { c: ConfigTransmision -> config = c; PreferenciasTransmision.guardar(context, usuario.uid, c) }
    // Claves que guardó el admin (1 lectura al abrir); la elegida se pone al día si el admin la cambia o la borra
    // Si falla (sin internet o sin permiso) lo vuelve a intentar 3 veces; al cerrar «Administrar claves» se escucha de nuevo
    var administrarClaves by remember { mutableStateOf(false) }
    val claves by remember(administrarClaves) {
        ClavesTransmisionRepository.instance.lista()
            .retryWhen { _, intento -> (intento < 3).also { if (it) delay(5_000) } }
            .catch { emit(emptyList()) }
    }.collectAsStateWithLifecycle(initialValue = null)
    LaunchedEffect(claves) {
        val lista = claves ?: return@LaunchedEffect
        val puesta = ClavesTransmision.aplicar(config, lista)
        if (puesta != config) guardarConfig(puesta)
    }
    // Lo último elegido en «Controles»: la pestaña y cómo repetir (lo usa también el botón rápido «Repetir»)
    var pestana by rememberSaveable { mutableStateOf(PestanaControles.EnJuego) }
    var segundosRepeticion by rememberSaveable { mutableIntStateOf(com.blacklabs.cantera.admin.domain.MemoriaRepeticion.DURACION_S) }
    var repeticionLenta by rememberSaveable { mutableStateOf(true) }
    var configurando by remember { mutableStateOf(false) }
    /** Panel con todos los controles abierto. */
    var controles by remember { mutableStateOf(false) }
    var tutorial by remember { mutableStateOf(false) }
    val faltaClave = com.blacklabs.cantera.admin.domain.Transmision.mostrarTutorial(config.destino, config.servidor, config.clave)
    var confirmarSalir by remember { mutableStateOf(false) }
    var confirmarFinalizar by remember { mutableStateOf(false) }
    var vista by remember { mutableStateOf<SurfaceView?>(null) }
    /** Último toque para enfocar (dónde y cuándo), para dibujar el aro. */
    var toque by remember { mutableStateOf<Pair<Offset, Long>?>(null) }
    // Primero se elige el partido; si se vuelve a una transmisión en marcha, se sigue con el que tenía
    var eligiendo by remember { mutableStateOf(TransmisionService.servicio.value?.info?.value?.partido == null) }
    var elegido by remember { mutableStateOf(TransmisionService.servicio.value?.info?.value?.partido) }
    var yaEligio by remember { mutableStateOf(!eligiendo) }
    LaunchedEffect(servicio, elegido, yaEligio) { if (yaEligio) servicio?.elegirPartido(elegido) }

    val alAire = info.estado != Estado.Lista
    val salir = {
        TransmisionService.detener(context)
        onClose()
    }
    BackHandler {
        when {
            eligiendo && yaEligio -> eligiendo = false
            alAire -> confirmarSalir = true
            else -> salir()
        }
    }

    // La vista previa se conecta cuando hay superficie y servicio, en el orden en que lleguen
    LaunchedEffect(servicio, vista) {
        val s = servicio
        val v = vista
        if (s != null && v != null) s.mostrarVista(v)
    }

    CanteraTheme(darkTheme = true) {
        Box(Modifier.fillMaxSize().background(Neutral950).ahorroBrillo(config.ahorrarBrillo, alAire)) {
            if (!permisos) {
                EstadoError(
                    titulo = if (negados) "Sin permiso de cámara y micrófono" else "Pidiendo permisos…",
                    mensaje = if (negados) "Para transmitir, la app necesita usar la cámara y el micrófono." else null,
                    onReintentar = { pedir.launch(PERMISOS) },
                )
                return@Box
            }
            AndroidView(
                factory = { ctx ->
                    SurfaceView(ctx).apply {
                        escucharGestos(
                            onZoom = { TransmisionService.servicio.value?.zoomGesto(it) },
                            onToque = { v, e ->
                                TransmisionService.servicio.value?.enfocar(v, e)
                                toque = Offset(e.x, e.y) to SystemClock.uptimeMillis()
                            },
                        )
                        holder.addCallback(object : SurfaceHolder.Callback {
                            override fun surfaceCreated(h: SurfaceHolder) { vista = this@apply }
                            override fun surfaceChanged(h: SurfaceHolder, f: Int, w: Int, a: Int) = Unit
                            override fun surfaceDestroyed(h: SurfaceHolder) {
                                TransmisionService.servicio.value?.ocultarVista()
                                vista = null
                            }
                        })
                    }
                },
                modifier = Modifier.fillMaxSize(),
            )
            if (servicio == null) {
                EstadoError("Abriendo la cámara…", null)
            }
            ConsolaControles(
                info = info,
                config = config,
                onAtras = { if (alAire) confirmarSalir = true else salir() },
                onConfigurar = { configurando = true },
                onIniciar = {
                    if (faltaClave) tutorial = true
                    else if (config.error != null) configurando = true
                    else servicio?.iniciarTransmision(
                        config.url, config.anunciosCada, config.guardarCopia, config.url2, config.presentacion, config.narrador,
                    )
                },
                // Durante la despedida ya se confirmó: tocar otra vez corta enseguida
                onFinalizar = { if (info.despedida != null) servicio?.finalizar() else confirmarFinalizar = true },
                onControles = { controles = true },
                onCambiarPartido = { eligiendo = true },
                segundosRepeticion = segundosRepeticion,
                onReloj = { servicio?.alternarReloj() },
                onRepetir = { servicio?.repetir(segundosRepeticion, repeticionLenta) },
                onCortarRepeticion = { servicio?.cortarRepeticion() },
                onTiempoFuera = {
                    val fuera = info.espera == com.blacklabs.cantera.admin.domain.AvisosVideo.Espera.TiempoFuera
                    servicio?.ponerEspera(if (fuera) null else com.blacklabs.cantera.admin.domain.AvisosVideo.Espera.TiempoFuera)
                },
                modifier = Modifier.fillMaxSize(),
            )
            IndicadoresCamara(info, toque, onQuitarZoom = { servicio?.quitarZoom() })
            if (controles) {
                PanelControles(
                    info = info,
                    pestana = pestana,
                    onPestana = { pestana = it },
                    segundosRepeticion = segundosRepeticion,
                    repeticionLenta = repeticionLenta,
                    onSegundosRepeticion = { segundosRepeticion = it },
                    onRepeticionLenta = { repeticionLenta = it },
                    onCerrar = { controles = false },
                    onReloj = { servicio?.alternarReloj() },
                    onReiniciarReloj = { servicio?.reiniciarReloj() },
                    onPeriodo = { servicio?.cambiarPeriodo(it) },
                    onEspera = { servicio?.ponerEspera(it) },
                    onPresentar = { servicio?.presentar() },
                    onTablero = { servicio?.ponerTablero(it) },
                    onRepetir = { segundos, lenta -> servicio?.repetir(segundos, lenta) },
                    onCortarRepeticion = { servicio?.cortarRepeticion() },
                    onSilenciar = { servicio?.silenciar(!info.silenciado) },
                    onCambiarCamara = { servicio?.cambiarCamara() },
                    onMicrofono = { servicio?.elegirMicrofono(it) },
                    onCambiarPartido = { controles = false; eligiendo = true },
                    narrador = config.narrador,
                    onCinta = { servicio?.tiras?.cinta(it) },
                    onMensaje = { servicio?.tiras?.mensaje(it) },
                    onNombreNarrador = { nombre -> guardarConfig(config.copy(narrador = nombre)) },
                    onPresentarNarrador = { servicio?.tiras?.narrador(config.narrador) },
                )
            }
            if (eligiendo) {
                ElegirPartido(
                    cancha = cancha,
                    partidos = partidos,
                    elegido = elegido?.key,
                    onElegir = { p ->
                        elegido = PartidoElegido(p.key, p.local, p.visitor.orEmpty(), p.nombreTorneo, p.torneoId)
                        // La primera vez sin clave, sale solo el tutorial
                        if (!yaEligio && faltaClave) { if (claves.isNullOrEmpty()) tutorial = true else configurando = true }
                        yaEligio = true
                        eligiendo = false
                    },
                    onSinMarcador = {
                        if (!yaEligio && faltaClave) { if (claves.isNullOrEmpty()) tutorial = true else configurando = true }
                        elegido = null; yaEligio = true; eligiendo = false
                    },
                    onAtras = { if (yaEligio) eligiendo = false else if (alAire) confirmarSalir = true else salir() },
                )
            }
            if (configurando) {
                ConfigTransmisionDialog(
                    inicial = config,
                    claves = claves.orEmpty(),
                    onAdministrarClaves = if (usuario.esAdmin) ({ administrarClaves = true }) else null,
                    onTutorial = { configurando = false; tutorial = true },
                    puedeCambiarCalidad = !alAire,
                    onGuardar = {
                        guardarConfig(it)
                        servicio?.cambiarCalidad(it.calidad, vista)
                        servicio?.cambiarAnuncios(it.anunciosCada)
                        configurando = false
                    },
                    onCerrar = { configurando = false },
                )
            }
        }

        if (tutorial) {
            TutorialClave(
                inicial = config,
                onListo = {
                    // Con la clave pegada en el tutorial ya no se usa la guardada que tenía elegida
                    guardarConfig(if (it.clave != config.clave) it.copy(claveId = "") else it)
                    tutorial = false
                },
                onCerrar = { tutorial = false },
            )
        }
        if (administrarClaves) ClavesTransmisionDialog(usuario, onDismiss = { administrarClaves = false })
        if (confirmarFinalizar) {
            ConfirmDialog(
                title = "¿Finalizar transmisión?",
                text = "El video deja de llegar a ${config.destinos}. Para seguir después hay que volver a iniciar.",
                confirmLabel = "Finalizar",
                icon = Icons.Default.VideocamOff,
                destructive = true,
                onConfirm = { servicio?.finalizar(); confirmarFinalizar = false },
                onDismiss = { confirmarFinalizar = false },
            )
        }
        if (confirmarSalir) {
            ConfirmDialog(
                title = "¿Salir y finalizar?",
                text = "Estás al aire. Si sales de esta pantalla, la transmisión se termina.",
                confirmLabel = "Finalizar y salir",
                icon = Icons.Default.VideocamOff,
                destructive = true,
                onConfirm = { confirmarSalir = false; salir() },
                onDismiss = { confirmarSalir = false },
            )
        }
    }
}
