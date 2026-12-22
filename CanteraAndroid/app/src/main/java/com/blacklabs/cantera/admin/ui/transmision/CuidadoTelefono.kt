package com.blacklabs.cantera.admin.ui.transmision

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.os.BatteryManager
import androidx.core.content.ContextCompat
import com.blacklabs.cantera.admin.domain.EquipoTransmision

/**
 * Escucha la batería y la temperatura del teléfono (Android avisa solo cuando cambian; no gasta) y entrega el
 * aviso que toca, o null si todo está bien.
 */
internal class CuidadoTelefono(
    private val context: Context,
    private val alCambiar: (bateria: Int?, aviso: EquipoTransmision.AvisoTelefono?) -> Unit,
) {
    private val receptor = object : BroadcastReceiver() {
        override fun onReceive(c: Context?, i: Intent?) {
            i ?: return
            val nivel = i.getIntExtra(BatteryManager.EXTRA_LEVEL, -1)
            val escala = i.getIntExtra(BatteryManager.EXTRA_SCALE, -1)
            val bateria = if (nivel >= 0 && escala > 0) nivel * 100 / escala else null
            val estado = i.getIntExtra(BatteryManager.EXTRA_STATUS, -1)
            val cargando = estado == BatteryManager.BATTERY_STATUS_CHARGING || estado == BatteryManager.BATTERY_STATUS_FULL
            // Viene en décimas de grado
            val temperatura = i.getIntExtra(BatteryManager.EXTRA_TEMPERATURE, Int.MIN_VALUE)
                .takeIf { it != Int.MIN_VALUE }?.let { it / 10.0 }
            alCambiar(bateria, EquipoTransmision.avisoTelefono(bateria, cargando, temperatura))
        }
    }
    private var escuchando = false

    fun empezar() {
        if (escuchando) return
        escuchando = true
        ContextCompat.registerReceiver(
            context, receptor, IntentFilter(Intent.ACTION_BATTERY_CHANGED), ContextCompat.RECEIVER_NOT_EXPORTED,
        )
    }

    fun terminar() {
        if (!escuchando) return
        escuchando = false
        runCatching { context.unregisterReceiver(receptor) }
    }
}
