package com.blacklabs.cantera.admin.ui.transmision

import android.media.MediaCodec
import android.media.MediaFormat
import android.view.Surface
import com.blacklabs.cantera.admin.domain.MemoriaRepeticion
import com.pedro.library.base.recording.RecordController
import com.pedro.library.util.AndroidMuxerRecordController
import java.nio.ByteBuffer
import kotlin.concurrent.thread

/**
 * Grabador del video que, además de hacer lo de siempre (la copia del video, si se pidió), guarda en [memoria]
 * cada cuadro comprimido que sale al aire. La librería le pasa todos los cuadros aunque no se esté grabando.
 */
internal class GrabadorRepeticion(
    val memoria: MemoriaRepeticion,
    private val base: RecordController = AndroidMuxerRecordController(),
) : RecordController by base {

    /** Formato del video (trae la configuración del H.264 que necesita el decodificador). */
    @Volatile
    var formato: MediaFormat? = null
        private set

    override fun setVideoFormat(videoFormat: MediaFormat) {
        formato = videoFormat
        memoria.vaciar()
        base.setVideoFormat(videoFormat)
    }

    override fun recordVideo(videoBuffer: ByteBuffer, videoInfo: MediaCodec.BufferInfo) {
        if (videoInfo.size > 0 && videoInfo.flags and MediaCodec.BUFFER_FLAG_CODEC_CONFIG == 0) {
            runCatching {
                val b = videoBuffer.duplicate()
                if (b.remaining() != videoInfo.size) b.position(videoInfo.offset)
                val datos = ByteArray(videoInfo.size)
                b.get(datos)
                val clave = videoInfo.flags and MediaCodec.BUFFER_FLAG_KEY_FRAME != 0
                memoria.agregar(MemoriaRepeticion.Cuadro(datos, videoInfo.presentationTimeUs, clave))
            }
        }
        base.recordVideo(videoBuffer, videoInfo)
    }
}

/**
 * Decodifica unos cuadros guardados hacia la superficie de [FiltroRepeticion], a su ritmo original multiplicado
 * por la velocidad (0.5 = cámara lenta). Corre en su propio hilo para no trabar la transmisión.
 */
internal class ReproductorRepeticion {
    private var hilo: Thread? = null

    @Volatile
    private var seguir = false

    /** [alTerminar] llega desde el hilo del reproductor cuando se acabó sola (no si se cortó con [detener]). */
    fun reproducir(formato: MediaFormat, cuadros: List<MemoriaRepeticion.Cuadro>, superficie: Surface, velocidad: Float, alTerminar: () -> Unit) {
        detener()
        if (cuadros.isEmpty()) return
        seguir = true
        hilo = thread(name = "repeticion") {
            var terminoSola = false
            var codec: MediaCodec? = null
            try {
                codec = decodificador(formato, cuadros, superficie)
                terminoSola = decodificar(codec, cuadros, velocidad)
            } catch (_: Exception) {
                terminoSola = seguir
            } finally {
                runCatching { codec?.stop() }
                runCatching { codec?.release() }
            }
            if (terminoSola && seguir) alTerminar()
        }
    }

    fun detener() {
        seguir = false
        hilo?.join(1_000)
        hilo = null
    }

    private fun decodificador(f: MediaFormat, cuadros: List<MemoriaRepeticion.Cuadro>, superficie: Surface): MediaCodec {
        val tipo = f.getString(MediaFormat.KEY_MIME) ?: MediaFormat.MIMETYPE_VIDEO_AVC
        // Formato limpio con lo indispensable: el de salida del codificador trae claves que algunos decodificadores rechazan
        val formato = MediaFormat.createVideoFormat(tipo, f.getInteger(MediaFormat.KEY_WIDTH), f.getInteger(MediaFormat.KEY_HEIGHT))
        listOf("csd-0", "csd-1", "csd-2").forEach { k -> f.getByteBuffer(k)?.let { formato.setByteBuffer(k, it.duplicate()) } }
        formato.setInteger(MediaFormat.KEY_MAX_INPUT_SIZE, cuadros.maxOf { it.datos.size } + 1024)
        return MediaCodec.createDecoderByType(tipo).apply {
            configure(formato, superficie, null, 0)
            start()
        }
    }

    /** Regresa verdadero si llegó al final. */
    private fun decodificar(codec: MediaCodec, cuadros: List<MemoriaRepeticion.Cuadro>, velocidad: Float): Boolean {
        val info = MediaCodec.BufferInfo()
        val inicioUs = cuadros.first().tiempoUs
        var siguiente = 0
        var sinEntrada = false
        var relojInicio = -1L
        while (seguir) {
            if (!sinEntrada) {
                val i = codec.dequeueInputBuffer(5_000)
                if (i >= 0) {
                    if (siguiente < cuadros.size) {
                        val c = cuadros[siguiente++]
                        codec.getInputBuffer(i)!!.apply { clear(); put(c.datos) }
                        codec.queueInputBuffer(i, 0, c.datos.size, c.tiempoUs, if (c.clave) MediaCodec.BUFFER_FLAG_KEY_FRAME else 0)
                    } else {
                        codec.queueInputBuffer(i, 0, 0, 0, MediaCodec.BUFFER_FLAG_END_OF_STREAM)
                        sinEntrada = true
                    }
                }
            }
            val o = codec.dequeueOutputBuffer(info, 5_000)
            if (o < 0) continue
            if (info.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM != 0) {
                codec.releaseOutputBuffer(o, false)
                return true
            }
            if (relojInicio < 0) relojInicio = System.nanoTime()
            // Esperar a que le toque al cuadro, a la velocidad pedida
            val tocaNs = ((info.presentationTimeUs - inicioUs) * 1_000 / velocidad).toLong()
            val faltaMs = (tocaNs - (System.nanoTime() - relojInicio)) / 1_000_000
            if (faltaMs > 0) Thread.sleep(faltaMs.coerceAtMost(500))
            codec.releaseOutputBuffer(o, seguir)
        }
        return false
    }
}

/**
 * La repetición completa: [grabador] va guardando lo que sale al aire y [empezar] pone los últimos 10, 15 o 20
 * segundos a pantalla completa con la cámara en vivo en pequeño y el letrero
 * «REPETICIÓN». Solo hay video guardado mientras se transmite (antes el codificador no trabaja).
 */
internal class RepeticionEnVivo(private val context: android.content.Context, private val capas: CapasVideo) {
    val memoria = MemoriaRepeticion()
    val grabador = GrabadorRepeticion(memoria)
    private val reproductor = ReproductorRepeticion()

    @Volatile
    var repitiendo = false
        private set

    /** Ya hay suficiente video guardado para repetir. */
    fun lista() = grabador.formato != null && memoria.lista() && capas.puestas

    /** Empieza la repetición; falso si todavía no hay video. [alTerminar] llega desde otro hilo al acabar sola. */
    fun empezar(segundos: Int, lenta: Boolean, alTerminar: () -> Unit): Boolean {
        val formato = grabador.formato ?: return false
        val superficie = capas.repeticion.superficie ?: return false
        if (!memoria.lista()) return false
        val cuadros = memoria.ultimos(segundos)
        cortar()
        capas.repeticion.activo = true
        capas.letrero(DibujosPantallas.letreroRepeticion(context, lenta))
        repitiendo = true
        reproductor.reproducir(formato, cuadros, superficie, if (lenta) MemoriaRepeticion.LENTA else 1f, alTerminar)
        return true
    }

    /** Regresa a la cámara en vivo. */
    fun cortar() {
        reproductor.detener()
        capas.repeticion.activo = false
        capas.letrero(null)
        repitiendo = false
    }
}
