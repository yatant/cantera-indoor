package com.blacklabs.cantera.admin.ui.transmision

import android.content.Context
import com.blacklabs.cantera.admin.domain.AvisosVideo
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

/**
 * Avisos de gol y tarjeta (uno a la vez, abajo a la izquierda) y la tarjeta del resultado final (al centro).
 * [actualizar] cambia lo que ve la consola.
 */
internal class AvisosEnPantalla(
    private val context: Context,
    private val capas: CapasVideo,
    private val scope: CoroutineScope,
    private val actualizar: ((InfoTransmision) -> InfoTransmision) -> Unit,
) {
    private val colaAvisos = ArrayDeque<AvisosVideo.Aviso>()
    private var trabajoAvisos: Job? = null
    private var trabajoFinal: Job? = null
    /** El último final que ya se mostró, para no repetirlo si la lectura llega otra vez. */
    private var finalMostrado: AvisosVideo.EstadoVivo? = null

    /** Agrega avisos a la cola y empieza a sacarlos. */
    fun encolar(nuevos: List<AvisosVideo.Aviso>) {
        if (nuevos.isEmpty()) return
        colaAvisos.addAll(nuevos)
        sacar()
    }

    /** Saca los avisos de la cola uno por uno, cada uno [AvisosVideo.DURACION_AVISO] segundos. */
    private fun sacar() {
        if (trabajoAvisos?.isActive == true) return
        trabajoAvisos = scope.launch {
            while (colaAvisos.isNotEmpty()) {
                val a = colaAvisos.removeFirst()
                capas.aviso(DibujosAvisos.aviso(context, a))
                actualizar { it.copy(aviso = a.texto) }
                delay(AvisosVideo.DURACION_AVISO * 1000L)
                capas.aviso(null)
                actualizar { it.copy(aviso = null) }
                delay(500)
            }
        }
    }

    /** Tarjeta del resultado al centro durante [AvisosVideo.DURACION_FINAL] segundos. */
    fun mostrarFinal(f: AvisosVideo.EstadoVivo) {
        if (f == finalMostrado) return
        finalMostrado = f
        trabajoFinal?.cancel()
        trabajoFinal = scope.launch {
            capas.final(DibujosAvisos.final(context, f))
            actualizar { it.copy(conFinal = true) }
            delay(AvisosVideo.DURACION_FINAL * 1000L)
            capas.final(null)
            actualizar { it.copy(conFinal = false) }
        }
    }

    /** Quita los avisos y el final que se ven o están por salir. */
    fun quitar() {
        colaAvisos.clear()
        trabajoAvisos?.cancel()
        trabajoFinal?.cancel()
        capas.aviso(null)
        capas.final(null)
        actualizar { it.copy(aviso = null, conFinal = false) }
    }
}
