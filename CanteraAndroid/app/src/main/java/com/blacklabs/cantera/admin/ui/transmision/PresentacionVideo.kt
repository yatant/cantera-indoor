package com.blacklabs.cantera.admin.ui.transmision

import android.content.Context
import com.blacklabs.cantera.admin.domain.AnimacionVideo
import com.blacklabs.cantera.admin.domain.AvisosVideo
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

/**
 * Presentación («La Cantera presenta», al empezar a transmitir o desde «Controles») y despedida («Gracias por
 * ver», al finalizar: cuenta [AnimacionVideo.DURACION_DESPEDIDA] segundos y luego corta). Las dos tapan todo el
 * video y entran acercándose poco a poco. [actualizar] cambia lo que ve la consola.
 */
internal class PresentacionVideo(
    private val context: Context,
    private val capas: CapasVideo,
    private val scope: CoroutineScope,
    private val actualizar: ((InfoTransmision) -> InfoTransmision) -> Unit,
) {
    private var trabajo: Job? = null

    fun entrada(partido: PartidoElegido?) {
        trabajo?.cancel()
        trabajo = scope.launch {
            capas.portada(DibujosPresentacion.presentacion(context, partido))
            actualizar { it.copy(presentando = true) }
            delay(AnimacionVideo.DURACION_PRESENTACION * 1000L)
            capas.portada(null)
            actualizar { it.copy(presentando = false) }
        }
    }

    /** Muestra la despedida, cuenta los segundos en la consola y al final llama a [alTerminar] (cortar). */
    fun despedida(partido: PartidoElegido?, ultimo: AvisosVideo.EstadoVivo?, alTerminar: () -> Unit) {
        trabajo?.cancel()
        trabajo = scope.launch {
            capas.portada(DibujosPresentacion.despedida(context, partido, ultimo, ultimo?.mvp))
            actualizar { it.copy(presentando = false) }
            for (s in AnimacionVideo.DURACION_DESPEDIDA downTo 1) {
                actualizar { it.copy(despedida = s) }
                delay(1000)
            }
            alTerminar()
        }
    }

    /** Quita la presentación o la despedida (se llama al cortar la transmisión). */
    fun quitar() {
        val job = trabajo
        trabajo = null
        capas.portada(null)
        actualizar { it.copy(presentando = false, despedida = null) }
        job?.cancel()
    }
}
