package com.blacklabs.cantera.admin.ui.transmision

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.Cameraswitch
import androidx.compose.material.icons.filled.FiberManualRecord
import androidx.compose.material.icons.filled.Mic
import androidx.compose.material.icons.filled.MicOff
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material.icons.filled.Stop
import androidx.compose.material.icons.filled.SwapHoriz
import androidx.compose.material.icons.filled.Warning
import androidx.compose.material3.FilledIconButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButtonDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.blacklabs.cantera.admin.data.ConfigTransmision
import com.blacklabs.cantera.admin.domain.Transmision
import com.blacklabs.cantera.admin.domain.Transmision.Estado
import com.blacklabs.cantera.admin.ui.theme.RellenoPrimario

/** Velo oscuro detrás de los controles para que se lean sobre cualquier imagen de la cámara. */
@Composable
private fun velo() = MaterialTheme.colorScheme.scrim.copy(alpha = 0.55f)

/**
 * Controles encima de la vista previa (sin estado): arriba el estado y la configuración, a la derecha
 * iniciar/finalizar, micrófono y cámara; abajo el medidor del micrófono y el marcador que lleva el video.
 */
@Composable
internal fun ConsolaControles(
    info: InfoTransmision,
    config: ConfigTransmision,
    onAtras: () -> Unit,
    onConfigurar: () -> Unit,
    onIniciar: () -> Unit,
    onFinalizar: () -> Unit,
    onSilenciar: () -> Unit,
    onCambiarCamara: () -> Unit,
    onCambiarPartido: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val alAire = info.estado != Estado.Lista
    Box(modifier.safeDrawingPadding().padding(12.dp)) {
        // Arriba: atrás, estado, destino y configuración
        Row(
            Modifier.align(Alignment.TopStart),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            BotonRedondo(Icons.AutoMirrored.Filled.ArrowBack, "Salir de la transmisión", onAtras)
            EstadoPildora(info)
            Pildora {
                Text(
                    "${config.destino.etiqueta} · ${info.calidad.etiqueta}" +
                        (if (alAire) " · ${Transmision.velocidad(info.enviando)}" else "") +
                        when {
                            info.anuncio != null -> " · Anuncio: ${info.anuncio}"
                            config.anunciosCada > 0 && info.patrocinadores > 0 -> " · Anuncios cada ${config.anunciosCada} min"
                            else -> ""
                        },
                    style = MaterialTheme.typography.labelLarge,
                    color = MaterialTheme.colorScheme.onSurface,
                )
            }
            BotonRedondo(Icons.Default.Settings, "Configurar transmisión", onConfigurar)
        }

        // Avisos: error o subida lenta
        val aviso = info.error ?: if (info.estado == Estado.EnVivo && Transmision.subidaLenta(info.enviando, info.calidad)) {
            "El internet no alcanza: el video puede verse cortado. Acércate al módem o baja a 720p."
        } else null
        if (aviso != null) {
            Surface(
                color = MaterialTheme.colorScheme.errorContainer,
                shape = RoundedCornerShape(12.dp),
                modifier = Modifier.align(Alignment.TopCenter).padding(top = 64.dp).widthIn(max = 520.dp)
                    .semantics { liveRegion = LiveRegionMode.Polite },
            ) {
                Row(Modifier.padding(horizontal = 14.dp, vertical = 10.dp), verticalAlignment = Alignment.CenterVertically) {
                    Icon(Icons.Default.Warning, null, tint = MaterialTheme.colorScheme.onErrorContainer)
                    Text(
                        aviso,
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onErrorContainer,
                        modifier = Modifier.padding(start = 10.dp),
                    )
                }
            }
        }

        // Derecha: iniciar/finalizar, micrófono y cámara
        Column(
            Modifier.align(Alignment.CenterEnd),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(16.dp),
        ) {
            BotonRedondo(
                if (info.silenciado) Icons.Default.MicOff else Icons.Default.Mic,
                if (info.silenciado) "Activar micrófono" else "Silenciar micrófono",
                onSilenciar,
                peligro = info.silenciado,
            )
            BotonAlAire(alAire = alAire, onIniciar = onIniciar, onFinalizar = onFinalizar)
            BotonRedondo(Icons.Default.Cameraswitch, "Cambiar de cámara", onCambiarCamara)
        }

        // Abajo: medidor del micrófono y marcador que va en el video
        Row(
            Modifier.align(Alignment.BottomStart),
            verticalAlignment = Alignment.Bottom,
            horizontalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            MedidorMicrofono(info.nivel, info.silenciado)
            // Partido elegido: tocarlo deja cambiarlo (también al aire, p. ej. para seguir con el siguiente)
            Row(
                Modifier.clip(CircleShape).background(velo()).clickable(onClick = onCambiarPartido)
                    .padding(start = 14.dp, end = 6.dp).height(48.dp)
                    .semantics(mergeDescendants = true) {
                        contentDescription = info.marcador?.let { "Partido en el video: ${it.texto}. Cambiar partido" }
                            ?: "Sin marcador en el video. Elegir partido"
                    },
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(
                    info.marcador?.let { "${it.abrevLocal} ${it.goles} ${it.abrevVisitor}" } ?: "Sin marcador",
                    style = MaterialTheme.typography.labelLarge,
                    fontWeight = FontWeight.Bold,
                    color = MaterialTheme.colorScheme.onSurface,
                )
                Text(
                    info.partido?.let { " · ${it.local} vs ${it.visitor}" }.orEmpty(),
                    style = MaterialTheme.typography.labelLarge,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    maxLines = 1,
                    modifier = Modifier.widthIn(max = 280.dp),
                    overflow = androidx.compose.ui.text.style.TextOverflow.Ellipsis,
                )
                Icon(Icons.Default.SwapHoriz, null, Modifier.padding(start = 8.dp).size(20.dp), tint = MaterialTheme.colorScheme.onSurface)
                Text("Cambiar", style = MaterialTheme.typography.labelLarge, color = MaterialTheme.colorScheme.onSurface, modifier = Modifier.padding(start = 4.dp, end = 8.dp))
            }
        }
    }
}

@Composable
private fun Pildora(contenido: @Composable () -> Unit) {
    Box(Modifier.clip(CircleShape).background(velo()).padding(horizontal = 14.dp, vertical = 10.dp)) { contenido() }
}

/** «EN VIVO 04:09» en rojo, «Conectando…» o «Lista para transmitir». */
@Composable
private fun EstadoPildora(info: InfoTransmision) {
    val colores = MaterialTheme.colorScheme
    val vivo = info.estado == Estado.EnVivo
    // Rojo de marca con texto blanco, como el «EN VIVO» de la TV (RellenoPrimario sí pasa AA con blanco)
    val fondo = if (vivo) RellenoPrimario else velo()
    val texto = if (vivo) Color.White else colores.onSurface
    Row(
        Modifier.clip(CircleShape).background(fondo).padding(horizontal = 14.dp, vertical = 10.dp)
            .semantics { liveRegion = LiveRegionMode.Polite },
        verticalAlignment = Alignment.CenterVertically,
    ) {
        if (vivo) {
            Icon(Icons.Default.FiberManualRecord, null, Modifier.size(12.dp), tint = texto)
            Spacer(Modifier.width(6.dp))
            Text("EN VIVO · ${Transmision.duracion(info.segundos)}", style = MaterialTheme.typography.labelLarge, fontWeight = FontWeight.Black, color = texto)
        } else {
            Text(Transmision.textoEstado(info.estado, info.segundos), style = MaterialTheme.typography.labelLarge, color = texto)
        }
    }
}

@Composable
private fun BotonRedondo(
    icono: androidx.compose.ui.graphics.vector.ImageVector,
    descripcion: String,
    onClick: () -> Unit,
    peligro: Boolean = false,
) {
    val colores = MaterialTheme.colorScheme
    FilledIconButton(
        onClick = onClick,
        modifier = Modifier.size(56.dp),
        colors = IconButtonDefaults.filledIconButtonColors(
            containerColor = if (peligro) colores.error else velo(),
            contentColor = if (peligro) colores.onError else colores.onSurface,
        ),
    ) { Icon(icono, contentDescription = descripcion) }
}

/** Botón grande para salir al aire (rojo de marca, es la acción) o finalizar. */
@Composable
private fun BotonAlAire(alAire: Boolean, onIniciar: () -> Unit, onFinalizar: () -> Unit) {
    val colores = MaterialTheme.colorScheme
    FilledIconButton(
        onClick = if (alAire) onFinalizar else onIniciar,
        modifier = Modifier.size(88.dp),
        colors = IconButtonDefaults.filledIconButtonColors(
            containerColor = if (alAire) colores.inverseSurface else RellenoPrimario,
            contentColor = if (alAire) colores.inverseOnSurface else Color.White,
        ),
    ) {
        Column(horizontalAlignment = Alignment.CenterHorizontally) {
            Icon(if (alAire) Icons.Default.Stop else Icons.Default.FiberManualRecord, contentDescription = null, Modifier.size(32.dp))
            Text(if (alAire) "Finalizar" else "Iniciar", style = MaterialTheme.typography.labelMedium, fontWeight = FontWeight.Bold)
        }
    }
}

/** Medidor del micrófono: 10 barras que se encienden con el volumen. */
@Composable
private fun MedidorMicrofono(nivel: Float, silenciado: Boolean) {
    val colores = MaterialTheme.colorScheme
    val encendidas = if (silenciado) 0 else Transmision.barrasEncendidas(nivel)
    Column(
        Modifier.clip(RoundedCornerShape(12.dp)).background(velo()).padding(8.dp)
            .semantics(mergeDescendants = true) {
                contentDescription = if (silenciado) "Micrófono silenciado" else "Nivel del micrófono: $encendidas de 10"
            },
        verticalArrangement = Arrangement.spacedBy(3.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        for (i in 10 downTo 1) {
            val color = when {
                i > encendidas -> colores.onSurface.copy(alpha = 0.15f)
                i >= 9 -> colores.error
                i >= 7 -> colores.tertiary
                else -> colores.primary
            }
            Box(Modifier.width(18.dp).height(5.dp).clip(RoundedCornerShape(2.dp)).background(color))
        }
        Spacer(Modifier.height(4.dp))
        Icon(if (silenciado) Icons.Default.MicOff else Icons.Default.Mic, null, Modifier.size(18.dp), tint = colores.onSurface)
    }
}
