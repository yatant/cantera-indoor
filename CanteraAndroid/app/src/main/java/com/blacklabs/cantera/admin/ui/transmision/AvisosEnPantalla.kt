package com.blacklabs.cantera.admin.ui.transmision

import android.content.Context
import com.blacklabs.cantera.admin.domain.AnimacionVideo
import com.blacklabs.cantera.admin.domain.AvisosVideo
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

/**
 * Avisos animados del partido, uno a la vez:
 * - Gol: «¡GOL!» grande al centro con el color del equipo y luego la franja de abajo a la izquierda con el marcador.
 * - Tarjeta: franja de abajo a la izquierda con la tarjeta amarilla o roja dibujada.
 * - Final: el resultado crece al centro y después entra el jugador del partido abajo a la izquierda.
 * [actualizar] cambia lo que ve la consola.
 */
internal class AvisosEnPantalla(
    private val context: Context,
    private val capas: CapasVideo,
    private val scope: CoroutineScope,
    private val actualizar: ((InfoTransmision) -> InfoTransmision) -> Unit,
) {
    /** Aviso y el marcador corto de ese momento («AMA 2 - 1 FER»), para los goles. */
    private val colaAvisos = ArrayDeque<Pair<AvisosVideo.Aviso, String?>>()
    private var trabajoAvisos: Job? = null
    private var trabajoFinal: Job? = null
    /** El último final que ya se mostró, para no repetirlo si la lectura llega otra vez. */
    private var finalMostrado: AvisosVideo.EstadoVivo? = null

    /** Agrega avisos a la cola y empieza a sacarlos. [marcador]: cómo quedó el partido con ellos. */
    fun encolar(nuevos: List<AvisosVideo.Aviso>, marcador: String?) {
        if (nuevos.isEmpty()) return
        nuevos.forEach { colaAvisos.addLast(it to marcador) }
        sacar()
    }

    /** Saca los avisos de la cola uno por uno, cada uno [AvisosVideo.DURACION_AVISO] segundos. */
    private fun sacar() {
        if (trabajoAvisos?.isActive == true) return
        trabajoAvisos = scope.launch {
            while (colaAvisos.isNotEmpty()) {
                val (a, marcador) = colaAvisos.removeFirst()
                actualizar { it.copy(aviso = a.texto) }
                var restante = AvisosVideo.DURACION_AVISO * 1000L
                if (a.tipo == AvisosVideo.Tipo.Gol) {
                    capas.celebracion(DibujosPresentacion.gol(context, a, marcador))
                    delay(AnimacionVideo.GOL_GRANDE_MS)
                    capas.celebracion(null)
                    delay(AnimacionVideo.SALE_MS)
                    capas.aviso(DibujosPresentacion.golChico(context, a, marcador))
                    restante -= AnimacionVideo.GOL_GRANDE_MS / 2
                } else {
                    capas.aviso(DibujosPresentacion.tarjeta(context, a))
                }
                delay(restante)
                capas.aviso(null)
                actualizar { it.copy(aviso = null) }
                delay(AnimacionVideo.SALE_MS + 300)
            }
        }
    }

    /**
     * El resultado al centro durante [AvisosVideo.DURACION_FINAL] segundos y luego, si ya lo hay, el jugador del
     * partido abajo a la izquierda con lo que hizo ([detalleMvp]).
     */
    fun mostrarFinal(f: AvisosVideo.EstadoVivo, detalleMvp: String) {
        if (f == finalMostrado) return
        finalMostrado = f
        trabajoFinal?.cancel()
        trabajoFinal = scope.launch {
            capas.final(DibujosAvisos.final(context, f))
            actualizar { it.copy(conFinal = true) }
            delay(AvisosVideo.DURACION_FINAL * 1000L)
            capas.final(null)
            actualizar { it.copy(conFinal = false) }
            val mvp = f.mvp ?: return@launch
            // Los avisos del partido ya salieron todos: la franja de abajo queda libre
            trabajoAvisos?.cancel()
            delay(AnimacionVideo.SALE_MS + 300)
            capas.aviso(DibujosPresentacion.mvp(context, mvp, f.mvpEquipo, detalleMvp))
            actualizar { it.copy(aviso = "Jugador del partido · $mvp") }
            delay(AnimacionVideo.DURACION_MVP * 1000L)
            capas.aviso(null)
            actualizar { it.copy(aviso = null) }
        }
    }

    /** Quita los avisos y el final que se ven o están por salir. */
    fun quitar() {
        colaAvisos.clear()
        trabajoAvisos?.cancel()
        trabajoFinal?.cancel()
        capas.aviso(null)
        capas.celebracion(null)
        capas.final(null)
        actualizar { it.copy(aviso = null, conFinal = false) }
    }
}
