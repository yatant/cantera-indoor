package com.blacklabs.cantera.admin.ui.transmision

import android.content.Context
import android.media.AudioDeviceCallback
import android.media.AudioDeviceInfo
import android.media.AudioManager
import android.os.Build
import android.os.Handler
import android.os.Looper
import com.blacklabs.cantera.admin.domain.EquipoTransmision
import com.blacklabs.cantera.admin.domain.EquipoTransmision.Microfono
import com.blacklabs.cantera.admin.domain.EquipoTransmision.TipoMicrofono
import com.blacklabs.cantera.admin.domain.Transmision
import com.pedro.encoder.input.audio.AmplitudeEffect
import com.pedro.encoder.input.sources.audio.MicrophoneSource

/**
 * Micrófonos conectados al teléfono (el suyo, de cable, USB o Bluetooth) y cuál usa la transmisión. Avisa con
 * [alCambiar] cada vez que se conecta o desconecta uno; si se desconecta el elegido, regresa al del teléfono.
 * El Bluetooth necesita encender la vía de llamada (SCO): suena con menos calidad que uno de cable.
 */
internal class MicrofonosTransmision(
    context: Context,
    private val alCambiar: (lista: List<Microfono>, elegido: Microfono) -> Unit,
) {
    private val audio = context.getSystemService(AudioManager::class.java)
    private val dispositivos = mutableMapOf<Int, AudioDeviceInfo>()
    private var lista: List<Microfono> = EquipoTransmision.ordenarMicrofonos(emptyList())
    private var elegido: Microfono = lista.first()
    private var fuente: MicrophoneSource? = null
    private var bluetoothEncendido = false

    private val escucha = object : AudioDeviceCallback() {
        override fun onAudioDevicesAdded(agregados: Array<out AudioDeviceInfo>?) = refrescar()
        override fun onAudioDevicesRemoved(quitados: Array<out AudioDeviceInfo>?) = refrescar()
    }

    fun empezar(fuente: MicrophoneSource?) {
        this.fuente = fuente
        audio.registerAudioDeviceCallback(escucha, Handler(Looper.getMainLooper()))
        refrescar()
    }

    /** Usa el micrófono [m] (de la lista que se avisó). */
    fun usar(m: Microfono) {
        val dispositivo = m.id?.let(dispositivos::get)
        apagarBluetooth()
        if (m.tipo == TipoMicrofono.Bluetooth) encenderBluetooth()
        runCatching { fuente?.setPreferredDevice(dispositivo) }
        elegido = m
        alCambiar(lista, elegido)
    }

    fun terminar() {
        runCatching { audio.unregisterAudioDeviceCallback(escucha) }
        apagarBluetooth()
    }

    private fun refrescar() {
        dispositivos.clear()
        val encontrados = audio.getDevices(AudioManager.GET_DEVICES_INPUTS).mapNotNull { d ->
            val tipo = tipoDe(d.type) ?: return@mapNotNull null
            dispositivos[d.id] = d
            Microfono(d.id, tipo, EquipoTransmision.nombreMicrofono(tipo, d.productName?.toString()))
        }
        lista = EquipoTransmision.ordenarMicrofonos(encontrados)
        // Se desconectó el que estaba en uso: de vuelta al del teléfono
        if (elegido.id != null && elegido.id !in dispositivos) usar(lista.first())
        else {
            elegido = lista.firstOrNull { it.id == elegido.id } ?: lista.first()
            alCambiar(lista, elegido)
        }
    }

    private fun tipoDe(tipo: Int): TipoMicrofono? = when (tipo) {
        AudioDeviceInfo.TYPE_BUILTIN_MIC -> TipoMicrofono.Telefono
        AudioDeviceInfo.TYPE_WIRED_HEADSET -> TipoMicrofono.Cable
        AudioDeviceInfo.TYPE_USB_DEVICE, AudioDeviceInfo.TYPE_USB_HEADSET, AudioDeviceInfo.TYPE_USB_ACCESSORY -> TipoMicrofono.Usb
        AudioDeviceInfo.TYPE_BLUETOOTH_SCO -> TipoMicrofono.Bluetooth
        else -> if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && tipo == AudioDeviceInfo.TYPE_BLE_HEADSET) TipoMicrofono.Bluetooth else null
    }

    @Suppress("DEPRECATION")
    private fun encenderBluetooth() {
        runCatching {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                val salida = audio.availableCommunicationDevices.firstOrNull {
                    it.type == AudioDeviceInfo.TYPE_BLUETOOTH_SCO || it.type == AudioDeviceInfo.TYPE_BLE_HEADSET
                }
                if (salida != null) audio.setCommunicationDevice(salida)
            } else {
                audio.startBluetoothSco()
                audio.isBluetoothScoOn = true
            }
            bluetoothEncendido = true
        }
    }

    @Suppress("DEPRECATION")
    private fun apagarBluetooth() {
        if (!bluetoothEncendido) return
        bluetoothEncendido = false
        runCatching {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) audio.clearCommunicationDevice()
            else {
                audio.isBluetoothScoOn = false
                audio.stopBluetoothSco()
            }
        }
    }
}

/**
 * Avisa el nivel del micrófono (0 a 1, ver [Transmision.nivelMicrofono]) para el medidor de la consola, a lo más
 * ~10 veces por segundo para no repintar de más.
 */
internal fun MicrophoneSource.medirNivel(alNivel: (Float) -> Unit) {
    var ultimo = 0L
    setAudioEffect(
        AmplitudeEffect(object : AmplitudeEffect.Listener {
            override fun onAmplitude(amplitude: Float) {
                val ahora = System.currentTimeMillis()
                if (ahora - ultimo >= 100) {
                    ultimo = ahora
                    alNivel(Transmision.nivelMicrofono(amplitude))
                }
            }
        }).also { it.start() },
    )
}
