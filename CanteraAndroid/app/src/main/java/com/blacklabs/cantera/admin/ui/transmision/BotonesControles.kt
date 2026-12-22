package com.blacklabs.cantera.admin.ui.transmision

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.TextAutoSize
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.PanTool
import androidx.compose.material.icons.filled.Pause
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.filled.Replay
import androidx.compose.material.icons.filled.Videocam
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.Icon
import androidx.compose.material3.LocalTextStyle
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.blacklabs.cantera.admin.domain.AvisosVideo
import com.blacklabs.cantera.admin.ui.components.Button
import com.blacklabs.cantera.admin.ui.components.botonRelleno
import com.blacklabs.cantera.admin.ui.theme.RellenoPrimario

/**
 * Botones rápidos de la consola, siempre a la vista junto al video para lo que se usa a cada rato en pleno
 * partido (sin abrir «Controles»): iniciar o pausar el reloj, repetir los últimos [segundos] (o volver a la
 * cámara si se está repitiendo) y poner o quitar el tiempo fuera. Lo puesto va en rojo de marca.
 */
@Composable
internal fun BotonesRapidos(
    info: InfoTransmision,
    segundos: Int,
    onReloj: () -> Unit,
    onRepetir: () -> Unit,
    onCortarRepeticion: () -> Unit,
    onTiempoFuera: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val reloj = info.reloj
    Row(modifier, horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
        BotonRapido(
            if (reloj.corriendo) Icons.Default.Pause else Icons.Default.PlayArrow,
            if (reloj.enUso) info.relojTexto else "Reloj",
            descripcion = if (reloj.corriendo) "Pausar reloj, va en ${info.relojTexto}" else "Iniciar reloj",
            puesto = reloj.corriendo,
            onClick = onReloj,
        )
        if (info.repitiendo) {
            BotonRapido(Icons.Default.Videocam, "Volver", "Volver a la cámara", puesto = true, onClick = onCortarRepeticion)
        } else {
            BotonRapido(
                Icons.Default.Replay, "Repetir $segundos s",
                descripcion = if (info.repeticionLista) "Repetir los últimos $segundos segundos"
                else "Repetir: se puede unos segundos después de iniciar la transmisión",
                enabled = info.repeticionLista,
                onClick = onRepetir,
            )
        }
        val fuera = info.espera == AvisosVideo.Espera.TiempoFuera
        BotonRapido(
            Icons.Default.PanTool, "Tiempo fuera",
            descripcion = if (fuera) "Quitar tiempo fuera" else "Poner tiempo fuera",
            puesto = fuera,
            onClick = onTiempoFuera,
        )
    }
}

/** Píldora de un botón rápido: icono y texto corto sobre el velo de la consola, o en rojo si está puesto. */
@Composable
private fun BotonRapido(
    icono: ImageVector,
    texto: String,
    descripcion: String,
    puesto: Boolean = false,
    enabled: Boolean = true,
    onClick: () -> Unit,
) {
    val colores = MaterialTheme.colorScheme
    val color = if (puesto) Color.White else colores.onSurface
    Row(
        Modifier.clip(CircleShape).background(if (puesto) RellenoPrimario else velo())
            .clickable(enabled = enabled, role = Role.Button, onClick = onClick)
            .alpha(if (enabled) 1f else 0.45f)
            .height(56.dp).padding(horizontal = 16.dp)
            .semantics(mergeDescendants = true) {
                contentDescription = descripcion
                if (puesto) stateDescription = "Puesto"
            },
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Icon(icono, null, Modifier.size(22.dp), tint = color)
        Spacer(Modifier.width(8.dp))
        Text(texto, style = MaterialTheme.typography.labelLarge, fontWeight = FontWeight.Bold, color = color, maxLines = 1)
    }
}

/** Botón de una pantalla completa: la puesta va en rojo de marca con una palomita. */
@Composable
internal fun BotonPantalla(icono: ImageVector, titulo: String, puesta: Boolean, enabled: Boolean = true, onClick: () -> Unit) {
    Button(
        onClick = onClick,
        enabled = enabled,
        modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp),
        shape = RoundedCornerShape(14.dp),
        colors = if (puesta) botonRelleno() else ButtonDefaults.filledTonalButtonColors(),
        // Menos relleno a los lados que el de Material: con letra grande el título no cabía
        contentPadding = PaddingValues(horizontal = 14.dp, vertical = 8.dp),
    ) {
        Icon(icono, null, Modifier.size(20.dp))
        Spacer(Modifier.width(8.dp))
        TextoBoton(titulo, Modifier.weight(1f), fontWeight = if (puesta) FontWeight.Bold else FontWeight.Normal)
        // Solo la palomita: con la palabra «Puesta» el título no cabe en una línea con letra grande
        if (puesta) Icon(Icons.Default.CheckCircle, contentDescription = "Puesta", modifier = Modifier.size(20.dp))
    }
}

@Composable
internal fun BotonTonal(
    icono: ImageVector,
    texto: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    peligro: Boolean = false,
) {
    val colores = MaterialTheme.colorScheme
    FilledTonalButton(
        onClick = onClick,
        modifier = modifier.heightIn(min = 48.dp),
        contentPadding = PaddingValues(horizontal = 14.dp, vertical = 8.dp),
        colors = if (peligro) ButtonDefaults.filledTonalButtonColors(containerColor = colores.errorContainer, contentColor = colores.onErrorContainer)
        else ButtonDefaults.filledTonalButtonColors(),
    ) {
        Icon(icono, null, Modifier.size(18.dp))
        Spacer(Modifier.width(6.dp))
        TextoBoton(texto)
    }
}

/**
 * Texto de un botón en un solo renglón: si con la letra del teléfono no cabe, se achica un poco (hasta 12 sp) en vez
 * de cortarse con «…» o pasarse a otro renglón.
 */
@Composable
internal fun TextoBoton(
    texto: String,
    modifier: Modifier = Modifier,
    fontWeight: FontWeight? = null,
    color: Color = Color.Unspecified,
) {
    val tamano = LocalTextStyle.current.fontSize
    Text(
        texto,
        modifier = modifier,
        color = color,
        fontWeight = fontWeight,
        maxLines = 1,
        autoSize = TextAutoSize.StepBased(minFontSize = 12.sp, maxFontSize = if (tamano.isSp) tamano else 14.sp),
    )
}
