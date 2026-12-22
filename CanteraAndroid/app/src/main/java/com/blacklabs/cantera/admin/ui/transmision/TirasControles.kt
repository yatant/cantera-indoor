package com.blacklabs.cantera.admin.ui.transmision

import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Campaign
import androidx.compose.material.icons.filled.RecordVoiceOver
import androidx.compose.material.icons.filled.ViewDay
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import com.blacklabs.cantera.admin.domain.TirasVideo

/**
 * Contenido de la caja «Tiras en el video» de [PanelControles]: la cinta de resultados de hoy, el mensaje libre y
 * el nombre del narrador. [narrador]: el nombre guardado en este teléfono.
 */
@Composable
internal fun ControlesTiras(
    info: InfoTransmision,
    narrador: String,
    onCinta: (Boolean) -> Unit,
    /** Pone el mensaje, o lo quita con null. */
    onMensaje: (String?) -> Unit,
    /** Presenta al narrador con ese nombre (y lo guarda). */
    onNarrador: (String) -> Unit,
) {
    BotonPantalla(Icons.Default.ViewDay, "Resultados de hoy", info.cinta) { onCinta(!info.cinta) }
    Ayuda(
        if (info.cinta) "Corre abajo del video. Tócala otra vez para quitarla."
        else "Cinta abajo del video con los marcadores de los partidos que ya terminaron hoy.",
    )

    var mensaje by rememberSaveable { mutableStateOf(info.mensaje.orEmpty()) }
    OutlinedTextField(
        mensaje,
        { mensaje = it.take(TirasVideo.MAX_MENSAJE) },
        label = { Text("Mensaje") },
        placeholder = { Text("Ej. ¡Feliz cumpleaños, Juan!") },
        supportingText = { Text("${mensaje.length} de ${TirasVideo.MAX_MENSAJE} letras") },
        maxLines = 2,
        modifier = Modifier.fillMaxWidth(),
    )
    val puesto = info.mensaje
    // Si ya hay uno en el video y se escribió otro, el botón lo cambia; si es el mismo, lo quita
    val cambiado = puesto != null && TirasVideo.limpiar(mensaje, TirasVideo.MAX_MENSAJE) != puesto
    BotonPantalla(
        Icons.Default.Campaign,
        if (cambiado) "Cambiar mensaje" else "Mostrar mensaje",
        puesta = puesto != null && !cambiado,
        enabled = puesto != null || mensaje.isNotBlank(),
    ) { onMensaje(if (puesto != null && !cambiado) null else mensaje) }
    Ayuda(
        if (puesto != null) "En el video, abajo a la izquierda. Tócalo otra vez para quitarlo."
        else "Se queda abajo a la izquierda hasta que lo quites. Si sale un gol o una tarjeta, se hace a un lado y regresa.",
    )

    var nombre by rememberSaveable(narrador) { mutableStateOf(narrador) }
    OutlinedTextField(
        nombre,
        { nombre = it.take(TirasVideo.MAX_NARRADOR) },
        label = { Text("Narrador") },
        placeholder = { Text("Su nombre") },
        singleLine = true,
        modifier = Modifier.fillMaxWidth(),
    )
    BotonPantalla(
        Icons.Default.RecordVoiceOver,
        // Mientras sale, el título corto: con la palomita «Presentar narrador» no cabe
        if (info.narrando) "En el video" else "Presentar narrador",
        puesta = info.narrando,
        enabled = nombre.isNotBlank() && !info.narrando,
    ) { onNarrador(nombre) }
    Ayuda("Sale ${TirasVideo.DURACION_NARRADOR} segundos. Al iniciar la transmisión sale solo, después de la presentación.")
}

@Composable
private fun Ayuda(texto: String) {
    Text(texto, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
}
