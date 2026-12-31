package com.blacklabs.cantera.admin.ui.transmision

import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import android.view.MotionEvent
import android.view.SurfaceView
import android.view.View
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat
import com.blacklabs.cantera.admin.data.Cancha
import com.blacklabs.cantera.admin.data.Canchas
import com.blacklabs.cantera.admin.data.EnVivoRepository
import com.blacklabs.cantera.admin.domain.AnimacionVideo
import com.blacklabs.cantera.admin.domain.AvisosVideo
import com.blacklabs.cantera.admin.domain.EquipoTransmision
import com.blacklabs.cantera.admin.domain.PantallasVideo
import com.blacklabs.cantera.admin.domain.RelojPartido
import com.blacklabs.cantera.admin.domain.Transmision
import com.blacklabs.cantera.admin.domain.Transmision.Estado
import com.pedro.common.ConnectChecker
import com.pedro.encoder.input.sources.audio.MicrophoneSource
import com.pedro.encoder.input.sources.video.Camera2Source
import com.pedro.encoder.input.video.CameraHelper
import com.pedro.library.multiple.MultiStream
import com.pedro.library.multiple.MultiType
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

/**
 * Servicio en primer plano con la cámara, el micrófono y la conexión RTMP (RootEncoder `MultiStream`: uno o dos
 * destinos con el mismo video). Así la transmisión sigue con la pantalla apagada; la consola ([TransmisionScreen])
 * solo muestra la vista previa y manda órdenes. Encima del video van el marcador (de `en_vivo/{cancha}`, solo
 * lectura), el logo y los anuncios de patrocinadores.
 */
class TransmisionService : Service(), ConnectChecker {

    companion object {
        private const val EXTRA_CANCHA = "cancha"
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

    private lateinit var stream: MultiStream
    /** El segundo destino (índice 1); el principal es el 0 y su estado es el de [info]. */
    private val segundo = EnvioSegundo { e -> _info.update { it.copy(segundo = e) } }
    private val microfonos by lazy {
        MicrofonosTransmision(this) { lista, m -> _info.update { it.copy(microfonos = lista, microfono = m) } }
    }
    private val camara = ControlCamara({ stream.videoSource as? Camera2Source }) { z, minimo, frontal ->
        _info.update { it.copy(zoom = z, zoomMinimo = minimo, camaraFrontal = frontal) }
    }
    private val telefono by lazy {
        CuidadoTelefono(this) { b, aviso -> _info.update { it.copy(bateria = b, avisoTelefono = aviso) } }
    }
    private val capas by lazy { CapasVideo(this, scope) }
    private val anuncios by lazy { AnunciosTransmision(this) }
    private val copia by lazy { CopiaVideo(this) }
    /** Torneos activos (de la escucha que comparte toda la app): plantillas y tabla para las pantallas. */
    private var torneos: List<com.blacklabs.cantera.admin.data.Torneo> = emptyList()
    private var trabajoSenal: Job? = null
    private var anunciosCada = 5
    private var escuchaCancha: Job? = null
    private var reloj: Job? = null
    private var canchaId: String? = null
    /** Última lectura de `en_vivo` de la cancha (sea del partido que sea), para comparar y sacar los avisos. */
    private var enVivo: AvisosVideo.EstadoVivo? = null
    /** Lo último que se sabe del partido elegido (en curso o su final): de ahí sale el marcador. */
    private var delPartido: AvisosVideo.EstadoVivo? = null
    private val avisos by lazy { AvisosEnPantalla(this, capas, scope) { cambio -> _info.update(cambio) } }
    private val repeticion by lazy { RepeticionEnVivo(capas) }
    private val presentacion by lazy { PresentacionVideo(this, capas, scope) { cambio -> _info.update(cambio) } }
    /** Mensaje libre, narrador y cinta de resultados (la consola les habla directo). */
    internal val tiras by lazy { TirasEnPantalla(this, capas, scope, { torneos }, { _info.value.partido }) { c -> _info.update(c) } }
    /** Narrador que se presenta solo al empezar (null si no hay o ya salió). */
    private var faltaNarrador: String? = null
    /** Entrada y despedida animadas; [faltaPresentar]: la entrada sale al conectar. */
    private var conPresentacion = true
    private var faltaPresentar = false
    private var trabajoReloj: Job? = null
    /** Se detuvo a propósito: no hay que reconectar. */
    private var finalizando = false

    private val adaptador = BitrateAdapter { bitrate -> stream.setVideoBitrateOnFly(bitrate) }

    /** El envío al destino principal. */
    private fun principal() = stream.getStreamClient(MultiType.RTMP, 0)

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        NotificacionTransmision.crearCanal(this)
        // El mismo video codificado una vez sirve para los dos destinos (el segundo solo si se elige)
        stream = MultiStream(this, arrayOf<ConnectChecker>(this, segundo), emptyArray(), emptyArray(), emptyArray()).apply {
            getGlInterface().autoHandleOrientation = false
            // Guarda lo que sale al aire para la repetición (y sigue grabando la copia si se pide)
            setRecordController(repeticion.grabador)
        }
        (stream.audioSource as? MicrophoneSource)?.medirNivel { n -> _info.update { it.copy(nivel = n) } }
        segundo.stream = stream
        principal().setReTries(REINTENTOS)
        microfonos.empezar(stream.audioSource as? MicrophoneSource)
        telefono.empezar()
        preparar(_info.value.calidad)
        anuncios.cargar(scope) { n ->
            mostrarAnuncio(null)
            _info.update { it.copy(patrocinadores = n) }
        }
        scope.launch {
            com.blacklabs.cantera.admin.data.CanteraRepository.instance.torneos()
                .catch { emit(emptyList()) }
                .collect { torneos = it; revisarTabla(); redibujarTablero(); tiras.redibujarCinta() }
        }
        activo.value = this
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == NotificacionTransmision.ACCION_FINALIZAR) {
            finalizar(avisar = false)
            stopSelf()
            return START_NOT_STICKY
        }
        ServiceCompat.startForeground(
            this, NotificacionTransmision.ID, notificacion(),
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
        cortarRepeticion()
        val conVista = stream.isOnPreview
        if (conVista) stream.stopPreview()
        if (preparar(calidad) && conVista && vista != null) stream.startPreview(vista)
        capas.quitar()
        asegurarFiltros()
    }

    /** Al volver la vista (pantalla prendida) las capas pierden dibujos fijos como el logo: se ponen otra vez. */
    fun mostrarVista(vista: SurfaceView) {
        if (!stream.isOnPreview) { stream.startPreview(vista); capas.quitar() }
        asegurarFiltros()
    }

    fun ocultarVista() {
        if (stream.isOnPreview) stream.stopPreview()
    }

    /**
     * Empieza a enviar a [url] (servidor + clave) y, si viene, también a [url2]. [anunciosCada]: minutos entre
     * anuncios (0 = apagados). [presentar]: «La Cantera presenta» al conectar y «Gracias por ver» al finalizar.
     * [narrador]: su nombre sale al empezar (después de la presentación).
     */
    fun iniciarTransmision(
        url: String, anunciosCada: Int, guardarCopia: Boolean = false, url2: String? = null, presentar: Boolean = true, narrador: String = "",
    ) {
        if (stream.isStreaming) return
        avisos.quitar()
        conPresentacion = presentar
        faltaPresentar = presentar
        faltaNarrador = narrador.ifBlank { null }
        this.anunciosCada = anunciosCada
        finalizando = false
        adaptador.setMaxBitrate(_info.value.calidad.bitrate)
        adaptador.reset()
        _info.update { it.copy(estado = Estado.Conectando, error = null, segundos = 0, enviando = 0) }
        stream.startStream(MultiType.RTMP, 0, url)
        url2?.let(segundo::iniciar)
        if (guardarCopia) {
            val p = _info.value.partido
            val nombre = Transmision.nombreCopia(java.time.LocalDateTime.now(), p?.local, p?.visitor)
            val fallo = copia.iniciar(stream, nombre)
            _info.update { it.copy(grabandoCopia = copia.grabando, avisoCopia = fallo) }
        } else _info.update { it.copy(avisoCopia = null) }
        actualizarNotificacion()
    }

    /** Con presentación, primero la despedida y luego corta; si ya se está despidiendo, corta enseguida. */
    fun finalizar() {
        val i = _info.value
        if (conPresentacion && i.estado == Estado.EnVivo && i.despedida == null) {
            presentacion.despedida(i.partido, delPartido) { finalizar(avisar = true) }
        } else finalizar(avisar = true)
    }

    /** Vuelve a pasar la presentación (desde «Controles»). */
    fun presentar() = presentacion.entrada(_info.value.partido)

    /** [avisar] falso al cerrar el servicio: volver a publicar la notificación la dejaría pegada. */
    private fun finalizar(avisar: Boolean) {
        finalizando = true
        faltaPresentar = false
        presentacion.quitar()
        reloj?.cancel()
        cortarRepeticion()
        repeticion.memoria.vaciar()
        _info.update { it.copy(repeticionLista = false) }
        mostrarAnuncio(null)
        if (::stream.isInitialized) {
            // El segundo antes: el último en detenerse apaga el codificador
            segundo.detener()
            runCatching { stream.stopStream(MultiType.RTMP, 0) }
            if (stream.isStreaming) stream.stopStream()
        }
        if (::stream.isInitialized && copia.grabando) {
            copia.terminar(stream) { aviso -> _info.update { it.copy(avisoCopia = aviso) } }
            _info.update { it.copy(grabandoCopia = false, avisoCopia = "Guardando la copia del video…") }
        }
        _info.update { it.copy(estado = Estado.Lista, enviando = 0) }
        if (avisar) actualizarNotificacion()
    }

    fun silenciar(silenciar: Boolean) {
        val mic = stream.audioSource as? MicrophoneSource ?: return
        if (silenciar) mic.mute() else mic.unMute()
        _info.update { it.copy(silenciado = mic.isMuted()) }
    }

    // ---- Cámara (voltear, zoom con pellizco: multiplica por [factor], enfoque con toque) y micrófono ----
    fun cambiarCamara() = camara.cambiar()
    fun zoomGesto(factor: Float) = camara.zoom(factor)
    fun quitarZoom() = camara.quitarZoom()
    fun enfocar(vista: View, evento: MotionEvent) = camara.enfocar(vista, evento)
    fun elegirMicrofono(m: EquipoTransmision.Microfono) = microfonos.usar(m)

    // ---- Marcador encima del video ----

    /** Partido cuyo marcador va en el video; null para transmitir sin marcador. Se puede cambiar al aire. */
    fun elegirPartido(partido: PartidoElegido?) {
        _info.update { it.copy(partido = partido) }
        delPartido = partido?.let { p -> enVivo?.takeIf { AvisosVideo.esDelPartido(it, p.key, p.local, p.visitor) } }
        // Lo pendiente era del partido anterior
        avisos.quitar()
        _info.value.espera?.let(::ponerEspera)
        revisarTabla()
        if (partido == null) ponerTablero(null) else redibujarTablero()
        tiras.redibujarCinta()
        actualizarMarcador()
    }

    private fun escucharMarcador(cancha: Cancha) {
        canchaId = cancha.id
        escuchaCancha?.cancel()
        escuchaCancha = scope.launch {
            EnVivoRepository.instance.estadoVivo(cancha)
                .catch { emit(null) }
                .collect(::llegoEnVivo)
        }
    }

    /** Nueva lectura de `en_vivo`: avisos de lo que cambió, el final si terminó y el marcador. */
    private fun llegoEnVivo(e: AvisosVideo.EstadoVivo?) {
        val antes = enVivo
        enVivo = e
        val p = _info.value.partido ?: return
        if (AvisosVideo.esDelPartido(e, p.key, p.local, p.visitor)) {
            avisos.encolar(AvisosVideo.avisosNuevos(antes, e), e?.let(AnimacionVideo::marcadorCorto))
        }
        delPartido = AvisosVideo.ultimoDelPartido(delPartido, e, p.key, p.local, p.visitor)
        AvisosVideo.finalDe(e, p.key, p.local, p.visitor)?.let { f ->
            avisos.mostrarFinal(f, AnimacionVideo.detalleJugador(delPartido, f.mvp.orEmpty()))
        }
        actualizarMarcador()
        if (_info.value.tablero == PantallasVideo.Tablero.Resumen) redibujarTablero()
    }

    private fun actualizarMarcador() {
        val p = _info.value.partido
        val m = p?.let { AvisosVideo.marcadorDe(delPartido, it.local, it.visitor) }
        val reloj = _info.value.reloj
        val texto = reloj.texto(System.currentTimeMillis())
        _info.update { it.copy(marcador = m, relojTexto = texto) }
        val ahora = System.currentTimeMillis()
        capas.marcador(m, reloj.textoMarcador(ahora), pausado = reloj.enUso && !reloj.corriendo)
    }

    // ---- Reloj del partido ----

    /** Inicia o pausa el reloj del partido. */
    fun alternarReloj() = cambiarReloj(_info.value.reloj.alternar(System.currentTimeMillis()))

    /** Lo deja en 00:00 y en pausa (el tiempo sale en el marcador hasta que se inicie); conserva 1T a 4T. */
    fun reiniciarReloj() = cambiarReloj(_info.value.reloj.aCero())

    /** Tiempo en que van (1 a 4). */
    fun cambiarPeriodo(n: Int) = cambiarReloj(_info.value.reloj.conPeriodo(n))

    private fun cambiarReloj(reloj: RelojPartido) {
        _info.update { it.copy(reloj = reloj) }
        trabajoReloj?.cancel()
        // Mientras corre, el marcador del video se vuelve a dibujar cada segundo
        if (reloj.corriendo) {
            trabajoReloj = scope.launch {
                while (isActive) {
                    actualizarMarcador()
                    delay(1000 - _info.value.reloj.transcurridoMs(System.currentTimeMillis()) % 1000)
                }
            }
        }
        actualizarMarcador()
    }

    /** Pone una pantalla de espera encima del video, o la quita con null. Se puede al aire. */
    fun ponerEspera(espera: AvisosVideo.Espera?) {
        // Mientras hay pantalla de espera no se juega: el reloj se pausa solo (salvo en el tiempo fuera, que sigue)
        if (espera != null && espera.pausaReloj && _info.value.reloj.corriendo) cambiarReloj(_info.value.reloj.pausar(System.currentTimeMillis()))
        capas.espera(espera?.let { DibujosAvisos.espera(this, it, _info.value.partido) })
        _info.update { it.copy(espera = espera, tablero = if (espera != null) null else it.tablero) }
        if (espera == null) redibujarTablero()
    }

    /**
     * Pone una pantalla con datos del partido (alineaciones, resumen o tabla), o la quita con null. Usa la misma
     * capa que las pantallas de espera: una a la vez. No pausa el reloj. Sin partido elegido no hay nada que mostrar.
     */
    fun ponerTablero(tablero: PantallasVideo.Tablero?) {
        if (tablero != null && _info.value.partido == null) return
        _info.update { it.copy(tablero = tablero, espera = if (tablero != null) null else it.espera) }
        if (tablero == null && _info.value.espera == null) capas.espera(null) else redibujarTablero()
    }

    /** Un torneo de eliminación directa no lleva tabla: esconde su botón y la quita si estaba puesta. */
    private fun revisarTabla() {
        val con = PantallasVideo.conTabla(_info.value.partido?.let { PantallasVideo.torneoDe(torneos, it.torneoId, it.torneo) })
        _info.update { it.copy(conTabla = con) }
        if (!con && _info.value.tablero == PantallasVideo.Tablero.Tabla) ponerTablero(null)
    }

    /** Vuelve a dibujar la pantalla de datos puesta (llegó un gol, una tarjeta o cambió la tabla). */
    private fun redibujarTablero() {
        val t = _info.value.tablero ?: return
        val p = _info.value.partido ?: return
        capas.espera(DibujosPantallas.de(this, t, p, PantallasVideo.torneoDe(torneos, p.torneoId, p.torneo), delPartido))
    }

    /** Repite los últimos [segundos] a pantalla completa con la cámara en pequeño; [lenta] a media velocidad. */
    fun repetir(segundos: Int, lenta: Boolean) {
        val empezo = repeticion.empezar(segundos, lenta) { scope.launch { cortarRepeticion() } }
        if (!empezo) return
        mostrarAnuncio(null)
        _info.update { it.copy(repitiendo = true, repeticionLenta = lenta) }
    }

    /** Regresa a la cámara en vivo. */
    fun cortarRepeticion() = repeticion.cortar().also { _info.update { it.copy(repitiendo = false) } }

    /** Cambia cada cuántos minutos salen los anuncios; se puede al aire. */
    fun cambiarAnuncios(minutos: Int) {
        anunciosCada = minutos
        if (minutos <= 0) mostrarAnuncio(null)
    }

    // ---- Logo y anuncios ----

    /** Pone las capas en el video (una sola vez por calidad) y les vuelve a poner lo que tenían. */
    private fun asegurarFiltros() {
        if (capas.puestas || !capas.poner(stream.getGlInterface(), _info.value.calidad)) return
        anuncios.olvidar()
        _info.update { it.copy(anuncio = null, aviso = null, conFinal = false) }
        actualizarMarcador()
        _info.value.espera?.let(::ponerEspera)
        redibujarTablero()
        tiras.volver()
    }

    /** Muestra el anuncio [indice] de la lista, o lo quita con null. */
    private fun mostrarAnuncio(indice: Int?) = anuncios.mostrar(indice, capas) { n -> _info.update { it.copy(anuncio = n) } }

    // ---- ConnectChecker (llega desde hilos de la librería) ----

    override fun onConnectionStarted(url: String) = Unit

    override fun onConnectionSuccess() {
        val volvio = _info.value.estado == Estado.Reconectando
        _info.update { it.copy(estado = Estado.EnVivo, error = null, senalRecuperada = volvio) }
        if (volvio) {
            trabajoSenal?.cancel()
            trabajoSenal = scope.launch {
                delay(Transmision.DURACION_SENAL_RECUPERADA * 1000L)
                _info.update { it.copy(senalRecuperada = false) }
            }
        }
        if (reloj?.isActive != true) {
            reloj = scope.launch {
                while (isActive) {
                    delay(1000)
                    if (_info.value.estado == Estado.EnVivo) {
                        _info.update { it.copy(segundos = it.segundos + 1, repeticionLista = repeticion.lista()) }
                        // Durante la repetición no sale anuncio: abajo a la derecha está la cámara en pequeño
                        mostrarAnuncio(
                            if (repeticion.repitiendo) null
                            else Transmision.anuncioEnTurno(_info.value.segundos, anunciosCada, anuncios.lista.size),
                        )
                    }
                }
            }
        }
        scope.launch {
            val presento = faltaPresentar
            if (faltaPresentar) { faltaPresentar = false; presentacion.entrada(_info.value.partido) }
            // El narrador, ya que se quitó la presentación
            faltaNarrador?.let { tiras.narrador(it, if (presento) AnimacionVideo.DURACION_PRESENTACION * 1000L + 800 else 1500) }
            faltaNarrador = null
            actualizarNotificacion()
        }
    }

    override fun onConnectionFailed(reason: String) {
        if (finalizando) return
        val mensaje = Transmision.mensajeFallo(reason)
        if (principal().reTry(5000, reason)) {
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
        adaptador.adaptBitrate(bitrate, principal().hasCongestion() || segundo.congestion())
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

    private fun notificacion() = NotificacionTransmision.construir(this, _info.value)

    private fun actualizarNotificacion() = NotificacionTransmision.actualizar(this, _info.value)

    override fun onDestroy() {
        finalizar(avisar = false)
        microfonos.terminar()
        telefono.terminar()
        if (stream.isOnPreview) stream.stopPreview()
        stream.release()
        activo.value = null
        scope.cancel()
        super.onDestroy()
    }
}
