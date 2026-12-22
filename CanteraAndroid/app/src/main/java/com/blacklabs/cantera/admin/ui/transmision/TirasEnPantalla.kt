package com.blacklabs.cantera.admin.ui.transmision

import android.content.Context
import com.blacklabs.cantera.admin.data.Torneo
import com.blacklabs.cantera.admin.domain.AnimacionVideo
import com.blacklabs.cantera.admin.domain.TirasVideo
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import java.time.Instant
import java.time.ZoneId

/**
 * Las tiras del video ([TirasVideo]):
 * - Mensaje libre abajo a la izquierda, hasta que se quite.
 * - Nombre del narrador en el mismo lugar por [TirasVideo.DURACION_NARRADOR] segundos; luego regresa el mensaje.
 * - Cinta de resultados de hoy, de [torneos] (sin el [partido] que se transmite). Solo se vuelve a dibujar si
 *   cambian los resultados: así no brinca cada vez que la escucha de torneos trae otro cambio.
 * [actualizar] cambia lo que ve la consola.
 */
internal class TirasEnPantalla(
    private val context: Context,
    private val capas: CapasVideo,
    private val scope: CoroutineScope,
    private val torneos: () -> List<Torneo>,
    private val partido: () -> PartidoElegido?,
    private val actualizar: ((InfoTransmision) -> InfoTransmision) -> Unit,
) {
    private var mensaje: String? = null
    private var trabajoNarrador: Job? = null
    private var conCinta = false
    /** Los resultados que ya están dibujados en la cinta; null para dibujarla otra vez. */
    private var resultados: List<TirasVideo.Resultado>? = null

    private fun dibujoMensaje() = mensaje?.let { DibujosTiras.mensaje(context, it) }

    /** Pone el mensaje (o lo quita con null o vacío). Si está el narrador, sale cuando él se vaya. */
    fun mensaje(texto: String?) {
        mensaje = texto?.let { TirasVideo.limpiar(it, TirasVideo.MAX_MENSAJE) }?.ifEmpty { null }
        actualizar { it.copy(mensaje = mensaje) }
        if (trabajoNarrador?.isActive != true) capas.texto(dibujoMensaje())
    }

    /** Presenta al narrador [nombre] después de [retrasoMs]; si se pide otra vez, empieza de nuevo. */
    fun narrador(nombre: String, retrasoMs: Long = 0) {
        val limpio = TirasVideo.limpiar(nombre, TirasVideo.MAX_NARRADOR)
        if (limpio.isEmpty()) return
        trabajoNarrador?.cancel()
        trabajoNarrador = scope.launch {
            try {
                delay(retrasoMs)
                actualizar { it.copy(narrando = true) }
                capas.texto(DibujosTiras.narrador(context, limpio))
                delay(TirasVideo.DURACION_NARRADOR * 1000L)
                capas.texto(null)
                val siguiente = dibujoMensaje() ?: return@launch
                delay(AnimacionVideo.SALE_MS + 200L)
                capas.texto(siguiente)
            } finally {
                actualizar { it.copy(narrando = false) }
            }
        }
    }

    /** Prende o apaga la cinta de resultados. */
    fun cinta(poner: Boolean) {
        conCinta = poner
        actualizar { it.copy(cinta = poner) }
        resultados = null
        redibujarCinta()
    }

    /** Vuelve a revisar los resultados (cambiaron los torneos o el partido) y redibuja la cinta si hace falta. */
    fun redibujarCinta() {
        if (!conCinta) { capas.cinta(null, null); return }
        val p = partido()
        val nuevos = TirasVideo.resultadosDeHoy(torneos(), Instant.now(), ZoneId.systemDefault(), p?.local, p?.visitor)
        if (nuevos == resultados) return
        resultados = nuevos
        capas.cinta(DibujosTiras.cinta(context, nuevos), DibujosTiras.etiquetaCinta(context))
    }

    /** Las capas se volvieron a poner (cambió la calidad): les regresa el mensaje y la cinta. */
    fun volver() {
        trabajoNarrador?.cancel()
        capas.texto(dibujoMensaje())
        resultados = null
        redibujarCinta()
    }
}
