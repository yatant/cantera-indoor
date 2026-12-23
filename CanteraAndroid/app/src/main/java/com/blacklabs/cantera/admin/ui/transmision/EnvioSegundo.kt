package com.blacklabs.cantera.admin.ui.transmision

import com.blacklabs.cantera.admin.domain.EquipoTransmision.EstadoSegundo
import com.pedro.common.ConnectChecker
import com.pedro.library.multiple.MultiStream
import com.pedro.library.multiple.MultiType

/**
 * El segundo destino: el mismo video (ya codificado una vez) se manda también a otro servidor RTMP, con sus
 * propios reintentos. Si se cae, el primero sigue al aire; el estado se avisa con [alCambiar] (null: sin
 * segundo destino). Los avisos llegan desde hilos de la librería.
 */
internal class EnvioSegundo(private val alCambiar: (EstadoSegundo?) -> Unit) : ConnectChecker {

    companion object {
        const val INDICE = 1
        private const val REINTENTOS = 30
    }

    lateinit var stream: MultiStream
    @Volatile private var activo = false
    private val cliente get() = stream.getStreamClient(MultiType.RTMP, INDICE)

    /** Hay que llamarlo después de arrancar el primero (así el video ya se está codificando). */
    fun iniciar(url: String) {
        activo = true
        cliente.setReTries(REINTENTOS)
        alCambiar(EstadoSegundo.Conectando)
        stream.startStream(MultiType.RTMP, INDICE, url)
    }

    /** Hay que llamarlo antes de detener el primero: el último en detenerse apaga el codificador. */
    fun detener() {
        if (!activo) return
        activo = false
        runCatching { stream.stopStream(MultiType.RTMP, INDICE) }
        alCambiar(null)
    }

    /** El segundo destino no alcanza a mandar todo: el video debe bajar de calidad. */
    fun congestion(): Boolean = activo && runCatching { cliente.hasCongestion() }.getOrDefault(false)

    override fun onConnectionStarted(url: String) = Unit

    override fun onConnectionSuccess() {
        if (activo) alCambiar(EstadoSegundo.EnVivo)
    }

    override fun onConnectionFailed(reason: String) {
        if (!activo) return
        // Sin más reintentos se queda «cortado» hasta finalizar; se desconecta al final, junto con el primero
        alCambiar(if (cliente.reTry(5000, reason)) EstadoSegundo.Reconectando else EstadoSegundo.Cortado)
    }

    override fun onNewBitrate(bitrate: Long) = Unit

    override fun onDisconnect() = Unit

    override fun onAuthError() {
        if (activo) alCambiar(EstadoSegundo.Cortado)
    }

    override fun onAuthSuccess() = Unit
}
