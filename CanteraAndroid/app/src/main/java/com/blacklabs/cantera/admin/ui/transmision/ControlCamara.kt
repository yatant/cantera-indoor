package com.blacklabs.cantera.admin.ui.transmision

import android.view.MotionEvent
import android.view.View
import com.blacklabs.cantera.admin.domain.EquipoTransmision
import com.pedro.encoder.input.sources.video.Camera2Source
import com.pedro.encoder.input.video.CameraHelper

/**
 * Zoom con dos dedos, tocar para enfocar y cambiar de cámara, sobre la cámara de la transmisión ([camara]: null
 * si aún no está). Avisa con [alCambiar] el zoom de ahora, el mínimo y si es la cámara frontal.
 */
internal class ControlCamara(
    private val camara: () -> Camera2Source?,
    private val alCambiar: (zoom: Float, minimo: Float, frontal: Boolean) -> Unit,
) {
    /** Pellizco sobre la vista previa: multiplica el zoom por [factor], sin salirse de lo que deja la cámara. */
    fun zoom(factor: Float) {
        val c = camara() ?: return
        val rango = runCatching { c.getZoomRange() }.getOrNull() ?: return
        runCatching { c.setZoom(EquipoTransmision.zoom(c.getZoom(), factor, rango.lower, rango.upper)) }
        avisar(c)
    }

    fun quitarZoom() {
        val c = camara() ?: return
        runCatching { c.setZoom(c.getZoomRange().lower) }
        avisar(c)
    }

    /** Toque sobre la vista previa: enfoca ahí. */
    fun enfocar(vista: View, evento: MotionEvent) {
        runCatching { camara()?.tapToFocus(vista, evento) }
    }

    /** Pasa de la cámara trasera a la frontal o al revés (el zoom vuelve a empezar). */
    fun cambiar() {
        val c = camara() ?: return
        c.switchCamera()
        avisar(c)
    }

    private fun avisar(c: Camera2Source) {
        val zoom = runCatching { c.getZoom() }.getOrDefault(1f)
        val minimo = runCatching { c.getZoomRange().lower }.getOrDefault(1f)
        alCambiar(zoom, minimo, c.getCameraFacing() == CameraHelper.Facing.FRONT)
    }
}
