package com.blacklabs.cantera.admin.ui.transmision

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import android.view.SurfaceView
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat
import com.blacklabs.cantera.admin.MainActivity
import com.blacklabs.cantera.admin.data.Cancha
import com.blacklabs.cantera.admin.data.Canchas
import com.blacklabs.cantera.admin.data.EnVivoRepository
import com.blacklabs.cantera.admin.domain.Transmision
import com.blacklabs.cantera.admin.domain.Transmision.Estado
import com.pedro.common.ConnectChecker
import com.pedro.encoder.input.audio.AmplitudeEffect
import com.pedro.encoder.input.gl.render.filters.`object`.ImageObjectFilterRender
import com.pedro.encoder.input.sources.audio.MicrophoneSource
import com.pedro.encoder.input.sources.video.Camera2Source
import com.pedro.encoder.input.video.CameraHelper
import com.pedro.encoder.utils.gl.TranslateTo
import com.pedro.library.generic.GenericStream
import com.pedro.library.util.BitrateAdapter
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.catch
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import coil3.toBitmap

/** Partido que se eligió transmitir: su marcador va encima del video. */
data class PartidoElegido(val key: String, val local: String, val visitor: String, val torneo: String)

/** Lo que la consola muestra de la transmisión. */
data class InfoTransmision(
    val estado: Estado = Estado.Lista,
    val segundos: Long = 0,
    /** Bits por segundo que de verdad se están enviando. */
    val enviando: Long = 0,
    /** Nivel del micrófono de 0 a 1. */
    val nivel: Float = 0f,
    val silenciado: Boolean = false,
    val camaraFrontal: Boolean = false,
    val calidad: Transmision.Calidad = Transmision.Calidad.Media,
    /** Último fallo, ya en español. */
    val error: String? = null,
    /** Partido elegido; null: el video va sin marcador. */
    val partido: PartidoElegido? = null,
    /** Marcador que va encima del video (del partido elegido); null si no hay partido elegido. */
    val marcador: Transmision.Marcador? = null,
    /** Patrocinadores activos con su anuncio listo. */
    val patrocinadores: Int = 0,
    /** Nombre del patrocinador cuyo anuncio se ve ahora en el video, o null. */
    val anuncio: String? = null,
)

/**
 * Servicio en primer plano que tiene la cámara, el micrófono y la conexión RTMP (RootEncoder). Así la
 * transmisión sigue con la pantalla apagada o si se cambia de app; la consola ([TransmisionScreen]) solo
 * muestra la vista previa y manda órdenes. Encima del video pone el marcador del partido elegido (goles de
 * `en_vivo/{cancha}` con [EnVivoRepository.transmision]; no escribe nada en Firebase), el logo de La Cantera
 * arriba a la derecha y, cada cierto tiempo, el anuncio de un patrocinador abajo a la derecha.
 */
class TransmisionService : Service(), ConnectChecker {

    companion object {
        private const val CANAL = "transmision"
        private const val NOTIFICACION = 7301
        private const val EXTRA_CANCHA = "cancha"
        private const val ACCION_FINALIZAR = "com.blacklabs.cantera.admin.transmision.FINALIZAR"
        /** Reintentos al cortarse la señal: cada 5 s, unos 2 minutos y medio. */
        private const val REINTENTOS = 30

        private val activo = MutableStateFlow<TransmisionService?>(null)
        /** El servicio en marcha, o null. La consola lo observa para conectarse a él. */
        val servicio: StateFlow<TransmisionService?> = activo.asStateFlow()

        /** Arranca la cámara (sin transmitir aún). Pedir antes los permisos de cámara y micrófono. */
        fun iniciar(context: Context, cancha: Cancha) {
            val intent = Intent(context, TransmisionService::class.java).putExtra(EXTRA_CANCHA, cancha.id)
            ContextCompat.startForegroundService(context, intent)
        }

        fun detener(context: Context) {
            context.stopService(Intent(context, TransmisionService::class.java))
        }
    }

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    private val _info = MutableStateFlow(InfoTransmision())
    val info: StateFlow<InfoTransmision> = _info.asStateFlow()

    private lateinit var stream: GenericStream
    private val marcadorFiltro = ImageObjectFilterRender()
    private val logoFiltro = ImageObjectFilterRender()
    private val anuncioFiltro = ImageObjectFilterRender()
    /** Los tres dibujos ya están puestos en el video (se vuelven a poner al cambiar la calidad). */
    private var filtrosPuestos = false
    /** Anuncios listos (nombre del patrocinador y su tarjeta), en el orden de Cuenta → Patrocinadores. */
    private var anuncios: List<Pair<String, android.graphics.Bitmap>> = emptyList()
    private var anunciosCada = 5
    private var anuncioActual: Int? = null
    private var escuchaCancha: Job? = null
    private var reloj: Job? = null
    private var canchaId: String? = null
    /** Último marcador en vivo de la cancha, para saber los goles del partido elegido cuando el árbitro lo lleva. */
    private var enVivo: EnVivoRepository.Transmision? = null
    private var ultimoNivel = 0L
    /** Se detuvo a propósito: no hay que reconectar. */
    private var finalizando = false

    private val adaptador = BitrateAdapter { bitrate -> stream.setVideoBitrateOnFly(bitrate) }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        crearCanal()
        stream = GenericStream(this, this).apply {
            getGlInterface().autoHandleOrientation = false
            getStreamClient().setReTries(REINTENTOS)
        }
        // Nivel del micrófono para el medidor (máximo ~10 veces por segundo, para no repintar de más)
        (stream.audioSource as? MicrophoneSource)?.setAudioEffect(
            AmplitudeEffect(object : AmplitudeEffect.Listener {
                override fun onAmplitude(amplitude: Float) {
                    val ahora = System.currentTimeMillis()
                    if (ahora - ultimoNivel >= 100) {
                        ultimoNivel = ahora
                        _info.update { it.copy(nivel = Transmision.nivelMicrofono(amplitude)) }
                    }
                }
            }).also { it.start() }
        )
        preparar(_info.value.calidad)
        cargarAnuncios()
        activo.value = this
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == ACCION_FINALIZAR) {
            finalizar(avisar = false)
            stopSelf()
            return START_NOT_STICKY
        }
        ServiceCompat.startForeground(
            this, NOTIFICACION, notificacion(),
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                ServiceInfo.FOREGROUND_SERVICE_TYPE_CAMERA or ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE
            } else 0,
        )
        val id = intent?.getStringExtra(EXTRA_CANCHA)
        if (id != null && id != canchaId) escucharMarcador(Canchas.de(id))
        return START_NOT_STICKY
    }

    /** Prepara cámara y micrófono con la [calidad]. Solo si no se está transmitiendo. */
    private fun preparar(calidad: Transmision.Calidad): Boolean {
        val listo = runCatching {
            stream.prepareVideo(
                width = calidad.ancho, height = calidad.alto, bitrate = calidad.bitrate,
                rotation = CameraHelper.getCameraOrientation(this),
            ) && stream.prepareAudio(sampleRate = 44_100, isStereo = true, bitrate = 128_000)
        }.getOrDefault(false)
        if (!listo) _info.update { it.copy(error = "Este teléfono no puede grabar video en ${calidad.etiqueta}.") }
        else _info.update { it.copy(calidad = calidad, error = null) }
        return listo
    }

    /** Cambia la calidad (vuelve a preparar la cámara). No se puede mientras se transmite. */
    fun cambiarCalidad(calidad: Transmision.Calidad, vista: SurfaceView?) {
        if (stream.isStreaming || calidad == _info.value.calidad) return
        val conVista = stream.isOnPreview
        if (conVista) stream.stopPreview()
        if (preparar(calidad) && conVista && vista != null) stream.startPreview(vista)
        filtrosPuestos = false
        asegurarFiltros()
        _info.value.marcador?.let(::pintarMarcador)
    }

    fun mostrarVista(vista: SurfaceView) {
        if (!stream.isOnPreview) stream.startPreview(vista)
        asegurarFiltros()
        _info.value.marcador?.let(::pintarMarcador)
    }

    fun ocultarVista() {
        if (stream.isOnPreview) stream.stopPreview()
    }

    /** Empieza a enviar a [url] (servidor + clave). [anunciosCada]: minutos entre anuncios (0 = apagados). */
    fun iniciarTransmision(url: String, anunciosCada: Int) {
        if (stream.isStreaming) return
        this.anunciosCada = anunciosCada
        finalizando = false
        adaptador.setMaxBitrate(_info.value.calidad.bitrate)
        adaptador.reset()
        _info.update { it.copy(estado = Estado.Conectando, error = null, segundos = 0, enviando = 0) }
        stream.startStream(url)
        actualizarNotificacion()
    }

    fun finalizar() = finalizar(avisar = true)

    /** [avisar] falso al cerrar el servicio: volver a publicar la notificación la dejaría pegada. */
    private fun finalizar(avisar: Boolean) {
        finalizando = true
        reloj?.cancel()
        mostrarAnuncio(null)
        if (::stream.isInitialized && stream.isStreaming) stream.stopStream()
        _info.update { it.copy(estado = Estado.Lista, enviando = 0) }
        if (avisar) actualizarNotificacion()
    }

    fun silenciar(silenciar: Boolean) {
        val mic = stream.audioSource as? MicrophoneSource ?: return
        if (silenciar) mic.mute() else mic.unMute()
        _info.update { it.copy(silenciado = mic.isMuted()) }
    }

    fun cambiarCamara() {
        val camara = stream.videoSource as? Camera2Source ?: return
        camara.switchCamera()
        _info.update { it.copy(camaraFrontal = camara.getCameraFacing() == CameraHelper.Facing.FRONT) }
    }

    // ---- Marcador encima del video ----

    /** Partido cuyo marcador va en el video; null para transmitir sin marcador. Se puede cambiar al aire. */
    fun elegirPartido(partido: PartidoElegido?) {
        _info.update { it.copy(partido = partido) }
        actualizarMarcador()
    }

    private fun escucharMarcador(cancha: Cancha) {
        canchaId = cancha.id
        escuchaCancha?.cancel()
        escuchaCancha = scope.launch {
            EnVivoRepository.instance.transmision(cancha)
                .catch { emit(null) }
                .collect { t ->
                    enVivo = t
                    actualizarMarcador()
                }
        }
    }

    private fun actualizarMarcador() {
        val p = _info.value.partido
        val t = enVivo
        val m = p?.let {
            Transmision.marcadorDe(it.key, it.local, it.visitor, t?.partidoKey, t?.golesLocal ?: 0, t?.golesVisitor ?: 0,
                t?.faltasLocal ?: 0, t?.faltasVisitor ?: 0,
            )
        }
        _info.update { it.copy(marcador = m) }
        if (m != null) pintarMarcador(m) else marcadorFiltro.alpha = 0f
    }

    private fun pintarMarcador(m: Transmision.Marcador) {
        asegurarFiltros()
        val calidad = _info.value.calidad
        val (ancho, alto) = Transmision.escalaMarcador(MarcadorVideo.ANCHO, MarcadorVideo.ALTO, calidad.ancho, calidad.alto)
        marcadorFiltro.setImage(MarcadorVideo.dibujar(this, m))
        marcadorFiltro.setScale(ancho, alto)
        marcadorFiltro.setPosition(TranslateTo.TOP_LEFT)
        // Un poco separado de la orilla (en % del video)
        marcadorFiltro.setPosition(3f, 4f)
        marcadorFiltro.alpha = 1f
    }

    /** Cambia cada cuántos minutos salen los anuncios; se puede al aire. */
    fun cambiarAnuncios(minutos: Int) {
        anunciosCada = minutos
        if (minutos <= 0) mostrarAnuncio(null)
    }

    // ---- Logo y anuncios ----

    /** Pone en el video los tres dibujos (marcador, logo y anuncio) una sola vez; el logo queda fijo. */
    private fun asegurarFiltros() {
        if (filtrosPuestos) return
        runCatching {
            // Cada capa empieza con una imagen transparente: una capa sin imagen deja el video en negro
            val vacia = android.graphics.Bitmap.createBitmap(4, 4, android.graphics.Bitmap.Config.ARGB_8888)
            marcadorFiltro.setImage(vacia)
            anuncioFiltro.setImage(vacia)
            val gl = stream.getGlInterface()
            gl.clearFilters()
            gl.addFilter(marcadorFiltro)
            gl.addFilter(logoFiltro)
            gl.addFilter(anuncioFiltro)
        }.onSuccess { filtrosPuestos = true } .onFailure { return }

        val calidad = _info.value.calidad
        val (anchoLogo, altoLogo) = Transmision.escalaMarcador(
            MarcadorVideo.LADO_LOGO, MarcadorVideo.LADO_LOGO, calidad.ancho, calidad.alto, fraccionAncho = 0.08f,
        )
        logoFiltro.setImage(MarcadorVideo.logo(this))
        logoFiltro.setScale(anchoLogo, altoLogo)
        logoFiltro.setPosition(Transmision.posicionDerecha(anchoLogo), 4f)
        logoFiltro.alpha = 0.9f

        val (anchoAnuncio, altoAnuncio) = Transmision.escalaMarcador(
            MarcadorVideo.ANCHO_ANUNCIO, MarcadorVideo.ALTO_ANUNCIO, calidad.ancho, calidad.alto, fraccionAncho = 0.24f,
        )
        anuncioFiltro.setScale(anchoAnuncio, altoAnuncio)
        anuncioFiltro.setPosition(Transmision.posicionDerecha(anchoAnuncio), Transmision.posicionAbajo(altoAnuncio))
        anuncioFiltro.alpha = 0f
        anuncioActual = null
        marcadorFiltro.alpha = if (_info.value.marcador != null) 1f else 0f
    }

    /** Baja los patrocinadores activos (1 lectura) y arma la tarjeta de cada uno con su logo (Coil, con caché). */
    private fun cargarAnuncios() {
        scope.launch {
            com.blacklabs.cantera.admin.data.PatrocinadoresRepository.instance.lista()
                .catch { emit(emptyList()) }
                .collect { lista ->
                    val activos = com.blacklabs.cantera.admin.data.Patrocinadores.activos(lista)
                    anuncios = activos.map { p -> p.nombre to MarcadorVideo.anuncio(this@TransmisionService, p.nombre, bajarImagen(p.imagenUrl)) }
                    mostrarAnuncio(null)
                    _info.update { it.copy(patrocinadores = anuncios.size) }
                }
        }
    }

    private suspend fun bajarImagen(url: String): android.graphics.Bitmap? = runCatching {
        val pedido = coil3.request.ImageRequest.Builder(this).data(url).size(800).build()
        val r = coil3.SingletonImageLoader.get(this).execute(pedido)
        (r as? coil3.request.SuccessResult)?.image?.toBitmap()
            // Copia por software: la GPU del video no puede leer un bitmap de hardware
            ?.let { if (it.config == android.graphics.Bitmap.Config.HARDWARE) it.copy(android.graphics.Bitmap.Config.ARGB_8888, false) else it }
    }.getOrNull()

    /** Muestra el anuncio [indice] de la lista, o lo quita con null. */
    private fun mostrarAnuncio(indice: Int?) {
        if (indice == anuncioActual) return
        anuncioActual = indice
        val a = indice?.let { anuncios.getOrNull(it) }
        if (a != null) {
            anuncioFiltro.setImage(a.second)
            anuncioFiltro.alpha = 1f
        } else {
            anuncioFiltro.alpha = 0f
        }
        _info.update { it.copy(anuncio = a?.first) }
    }

    // ---- ConnectChecker (llega desde hilos de la librería) ----

    override fun onConnectionStarted(url: String) = Unit

    override fun onConnectionSuccess() {
        _info.update { it.copy(estado = Estado.EnVivo, error = null) }
        if (reloj?.isActive != true) {
            reloj = scope.launch {
                while (isActive) {
                    delay(1000)
                    if (_info.value.estado == Estado.EnVivo) {
                        _info.update { it.copy(segundos = it.segundos + 1) }
                        mostrarAnuncio(Transmision.anuncioEnTurno(_info.value.segundos, anunciosCada, anuncios.size))
                    }
                }
            }
        }
        scope.launch { actualizarNotificacion() }
    }

    override fun onConnectionFailed(reason: String) {
        if (finalizando) return
        val mensaje = Transmision.mensajeFallo(reason)
        if (stream.getStreamClient().reTry(5000, reason)) {
            _info.update { it.copy(estado = Estado.Reconectando, error = mensaje) }
        } else {
            scope.launch {
                finalizar()
                _info.update { it.copy(error = mensaje) }
            }
        }
        scope.launch { actualizarNotificacion() }
    }

    override fun onNewBitrate(bitrate: Long) {
        adaptador.adaptBitrate(bitrate, stream.getStreamClient().hasCongestion())
        _info.update { it.copy(enviando = bitrate) }
    }

    override fun onDisconnect() {
        if (finalizando) _info.update { it.copy(estado = Estado.Lista, enviando = 0) }
    }

    override fun onAuthError() {
        scope.launch {
            finalizar()
            _info.update { it.copy(error = Transmision.mensajeFallo("auth")) }
        }
    }

    override fun onAuthSuccess() = Unit

    // ---- Notificación ----

    private fun crearCanal() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val canal = NotificationChannel(CANAL, "Transmisión en vivo", NotificationManager.IMPORTANCE_LOW)
            canal.description = "Aviso mientras la app usa la cámara para transmitir"
            getSystemService(NotificationManager::class.java).createNotificationChannel(canal)
        }
    }

    private fun notificacion(): Notification {
        val abrir = PendingIntent.getActivity(
            this, 0, Intent(this, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP),
            PendingIntent.FLAG_IMMUTABLE,
        )
        val parar = PendingIntent.getService(
            this, 1, Intent(this, TransmisionService::class.java).setAction(ACCION_FINALIZAR),
            PendingIntent.FLAG_IMMUTABLE,
        )
        val info = _info.value
        return NotificationCompat.Builder(this, CANAL)
            .setSmallIcon(android.R.drawable.presence_video_online)
            .setContentTitle(if (info.estado == Estado.Lista) "Cámara lista" else "Transmisión en vivo")
            .setContentText(Transmision.textoEstado(info.estado, info.segundos))
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setContentIntent(abrir)
            .addAction(0, "Finalizar", parar)
            .build()
    }

    private fun actualizarNotificacion() {
        getSystemService(NotificationManager::class.java).notify(NOTIFICACION, notificacion())
    }

    override fun onDestroy() {
        finalizar(avisar = false)
        if (stream.isOnPreview) stream.stopPreview()
        stream.release()
        activo.value = null
        scope.cancel()
        super.onDestroy()
    }
}
