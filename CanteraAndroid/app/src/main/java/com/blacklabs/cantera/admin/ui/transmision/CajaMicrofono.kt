package com.blacklabs.cantera.admin.ui.transmision

import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Bluetooth
import androidx.compose.material.icons.filled.Headset
import androidx.compose.material.icons.filled.Mic
import androidx.compose.material.icons.filled.Usb
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import com.blacklabs.cantera.admin.domain.EquipoTransmision
import com.blacklabs.cantera.admin.domain.EquipoTransmision.TipoMicrofono

/**
 * Elegir el micrófono de la transmisión: el del teléfono o uno conectado (cable, USB o Bluetooth). La lista se
 * actualiza sola al conectar o desconectar; el que se usa va en rojo con palomita. Se puede cambiar al aire.
 */
@Composable
internal fun ElegirMicrofono(info: InfoTransmision, onMicrofono: (EquipoTransmision.Microfono) -> Unit) {
    val lista = info.microfonos.ifEmpty { EquipoTransmision.ordenarMicrofonos(emptyList()) }
    val elegido = info.microfono ?: lista.first()
    lista.forEach { m ->
        val icono = when (m.tipo) {
            TipoMicrofono.Telefono -> Icons.Default.Mic
            TipoMicrofono.Cable -> Icons.Default.Headset
            TipoMicrofono.Usb -> Icons.Default.Usb
            TipoMicrofono.Bluetooth -> Icons.Default.Bluetooth
        }
        BotonPantalla(icono, m.nombre, puesta = m.id == elegido.id) { onMicrofono(m) }
    }
    Text(
        elegido.tipo.nota ?: if (lista.size == 1) "Conecta un micrófono de cable, USB o Bluetooth y aparece aquí." else "Se puede cambiar al aire.",
        style = MaterialTheme.typography.bodySmall,
        color = MaterialTheme.colorScheme.onSurfaceVariant,
    )
}
