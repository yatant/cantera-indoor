package com.blacklabs.cantera.admin.ui.transmision

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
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
import androidx.compose.material.icons.filled.FiberManualRecord
import androidx.compose.material.icons.filled.Mic
import androidx.compose.material.icons.filled.MicOff
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material.icons.filled.Stop
import androidx.compose.material.icons.filled.Tune
import androidx.compose.material.icons.filled.SwapHoriz
import androidx.compose.material.icons.filled.Warning
import androidx.compose.material.icons.filled.SaveAlt
import androidx.compose.material.icons.filled.Thermostat
import androidx.compose.material.icons.filled.Timer
import androidx.compose.material.icons.filled.BatteryAlert
import androidx.compose.material.icons.filled.Wifi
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
import com.blacklabs.cantera.admin.domain.EquipoTransmision
import com.blacklabs.cantera.admin.domain.Transmision
import com.blacklabs.cantera.admin.domain.Transmision.Estado
import com.blacklabs.cantera.admin.ui.theme.RellenoPrimario
import com.blacklabs.cantera.admin.ui.theme.Emerald500
import com.blacklabs.cantera.admin.ui.theme.Amber400
import com.blacklabs.cantera.admin.ui.theme.Red500

/** Velo oscuro detrás de los controles para que se lean sobre cualquier imagen de la cámara. */
@Composable
internal fun velo() = MaterialTheme.colorScheme.scrim.copy(alpha = 0.55f)

/**
 * Controles encima de la vista previa (sin estado): arriba el estado y la configuración, a la derecha
 * «Controles» (abre [PanelControles]) e iniciar/finalizar; abajo a la izquierda el medidor del micrófono y el
 * marcador que lleva el video y, en el mismo renglón, los [BotonesRapidos] (reloj, repetir y tiempo fuera).
 */
@Composable
internal fun ConsolaControles(
    info: InfoTransmision,
    config: ConfigTransmision,
    onAtras: () -> Unit,
    onConfigurar: () -> Unit,
    onIniciar: () -> Unit,
    onFinalizar: () -> Unit,
    /** Abre el panel con todos los controles (reloj, pantallas de espera, micrófono, cámara y partido). */
    onControles: () -> Unit,
    onCambiarPartido: () -> Unit,
    /** Botones rápidos: segundos que repite, reloj, repetir, volver a la cámara y tiempo fuera. */
    segundosRepeticion: Int,
    onReloj: () -> Unit,
    onRepetir: () -> Unit,
    onCortarRepeticion: () -> Unit,
    onTiempoFuera: () -> Unit,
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
                Row(verticalAlignment = Alignment.CenterVertically) {
                    // Foco de la señal: verde, amarillo o rojo según lo que de verdad sale
                    Transmision.senal(info.estado, info.enviando, info.calidad)?.let { senal ->
                        Icon(Icons.Default.FiberManualRecord, null, Modifier.size(12.dp), tint = colorSenal(senal))
                        Spacer(Modifier.width(6.dp))
                        Text("${senal.etiqueta} · ", style = MaterialTheme.typography.labelLarge, color = MaterialTheme.colorScheme.onSurface)
                    }
                    if (info.grabandoCopia) {
                        Icon(Icons.Default.SaveAlt, null, Modifier.size(16.dp), tint = MaterialTheme.colorScheme.onSurface)
                        Text(" Copia · ", style = MaterialTheme.typography.labelLarge, color = MaterialTheme.colorScheme.onSurface)
                    }
                    Text(
                        // Con dos destinos, cómo va el segundo («Facebook y YouTube: en vivo»)
                        (info.segundo?.let { "${config.destinos}: ${it.etiqueta}" } ?: config.destinos) +
                            " · ${info.calidad.etiqueta}" +
                            (if (alAire) " · ${Transmision.velocidad(info.enviando)}" else "") +
                            when {
                                info.espera != null -> " · En pantalla: ${info.espera.titulo}"
                                info.tablero != null -> " · En pantalla: ${info.tablero.titulo}"
                                info.anuncio != null -> " · Anuncio: ${info.anuncio}"
                                config.anunciosCada > 0 && info.patrocinadores > 0 -> " · Anuncios cada ${config.anunciosCada} min"
                                else -> ""
                            },
                        style = MaterialTheme.typography.labelLarge,
                        color = MaterialTheme.colorScheme.onSurface,
                    )
                }
            }
            BotonRedondo(Icons.Default.Settings, "Configurar transmisión", onConfigurar)
        }

        // Avisos: error, lo urgente del teléfono, subida lenta o el segundo destino caído
        val telefono = info.avisoTelefono
        val aviso = info.error ?: telefono?.takeIf { it.urgente }?.texto
            ?: if (info.estado == Estado.EnVivo && Transmision.subidaLenta(info.enviando, info.calidad)) {
                "El internet no alcanza: el video puede verse cortado. Acércate al módem o baja a 720p."
            } else if (info.segundo == EquipoTransmision.EstadoSegundo.Cortado) {
                "No se pudo seguir mandando a ${config.destino2.etiqueta}; ${config.destino.etiqueta} sigue al aire."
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

        // Avisos que no urgen: volvió la señal, batería o calor, o dónde quedó la copia (si no hay un error)
        val notaTelefono = telefono?.takeUnless { it.urgente }
        val nota = when {
            info.despedida != null -> "Despedida al aire: la transmisión se corta en ${info.despedida} s. «Cortar ya» la corta ahora."
            aviso != null -> null
            info.senalRecuperada -> "Volvió la señal: el video sigue al aire."
            notaTelefono != null -> notaTelefono.texto
            else -> info.avisoCopia
        }
        if (nota != null) {
            Surface(
                color = MaterialTheme.colorScheme.secondaryContainer,
                shape = RoundedCornerShape(12.dp),
                modifier = Modifier.align(Alignment.TopCenter).padding(top = 64.dp).widthIn(max = 520.dp)
                    .semantics { liveRegion = LiveRegionMode.Polite },
            ) {
                Row(Modifier.padding(horizontal = 14.dp, vertical = 10.dp), verticalAlignment = Alignment.CenterVertically) {
                    Icon(
                        when {
                            info.despedida != null -> Icons.Default.Timer
                            info.senalRecuperada -> Icons.Default.Wifi
                            notaTelefono?.calor == true -> Icons.Default.Thermostat
                            notaTelefono != null -> Icons.Default.BatteryAlert
                            else -> Icons.Default.SaveAlt
                        },
                        null,
                        tint = MaterialTheme.colorScheme.onSecondaryContainer,
                    )
                    Text(
                        nota,
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSecondaryContainer,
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
            BotonControles(onControles)
            BotonAlAire(alAire = alAire, despedida = info.despedida, onIniciar = onIniciar, onFinalizar = onFinalizar)
        }

        // Abajo: medidor del micrófono y marcador que va en el video
        // En un solo renglón con los botones rápidos: si no cabe, se recorta el nombre de los equipos
        Row(
            Modifier.align(Alignment.BottomStart).fillMaxWidth(),
            verticalAlignment = Alignment.Bottom,
            horizontalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            // Izquierda: medidor y partido en lo que sobra; los botones rápidos siempre completos a la derecha
            Row(Modifier.weight(1f), verticalAlignment = Alignment.Bottom, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                MedidorMicrofono(info.nivel, info.silenciado)
                // Partido elegido: tocarlo deja cambiarlo (también al aire, p. ej. para seguir con el siguiente)
                Row(
                    Modifier.weight(1f, fill = false).clip(CircleShape).background(velo()).clickable(onClick = onCambiarPartido)
                        .padding(start = 14.dp, end = 6.dp).height(48.dp)
                        .semantics(mergeDescendants = true) {
                            contentDescription = info.marcador?.let { "Partido en el video: ${it.texto}. Cambiar partido" }
                                ?: "Sin marcador en el video. Elegir partido"
                        },
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Text(
                        (info.marcador?.let { "${it.abrevLocal} ${it.goles} ${it.abrevVisitor}" } ?: "Sin marcador") +
                            " · ${info.reloj.etiquetaPeriodo}" +
                            (if (info.reloj.enUso) " ${info.relojTexto}" + (if (info.reloj.corriendo) "" else " (pausa)") else ""),
                        style = MaterialTheme.typography.labelLarge,
                        fontWeight = FontWeight.Bold,
                        color = MaterialTheme.colorScheme.onSurface,
                    )
                    Text(
                        info.partido?.let { " · ${it.local} vs ${it.visitor}" }.orEmpty(),
                        style = MaterialTheme.typography.labelLarge,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        maxLines = 1,
                        modifier = Modifier.weight(1f, fill = false).widthIn(max = 280.dp),
                        overflow = androidx.compose.ui.text.style.TextOverflow.Ellipsis,
                    )
                    Icon(Icons.Default.SwapHoriz, null, Modifier.padding(start = 8.dp).size(20.dp), tint = MaterialTheme.colorScheme.onSurface)
                    Text("Cambiar", style = MaterialTheme.typography.labelLarge, color = MaterialTheme.colorScheme.onSurface, modifier = Modifier.padding(start = 4.dp, end = 8.dp))
                }
            }
            BotonesRapidos(info, segundosRepeticion, onReloj, onRepetir, onCortarRepeticion, onTiempoFuera)
        }
    }
}

/** Verde, amarillo o rojo del tema para el foco de la señal. */
private fun colorSenal(s: Transmision.Senal) = when (s) {
    Transmision.Senal.Buena -> Emerald500
    Transmision.Senal.Regular -> Amber400
    Transmision.Senal.Debil, Transmision.Senal.Cortada -> Red500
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

/** Botón «Controles» con su texto, para que se entienda a la primera. */
@Composable
private fun BotonControles(onClick: () -> Unit) {
    val colores = MaterialTheme.colorScheme
    FilledIconButton(
        onClick = onClick,
        modifier = Modifier.size(72.dp),
        colors = IconButtonDefaults.filledIconButtonColors(containerColor = velo(), contentColor = colores.onSurface),
    ) {
        Column(horizontalAlignment = Alignment.CenterHorizontally) {
            Icon(Icons.Default.Tune, contentDescription = null, Modifier.size(26.dp))
            Text("Controles", style = MaterialTheme.typography.labelSmall, fontWeight = FontWeight.Bold)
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
private fun BotonAlAire(alAire: Boolean, despedida: Int?, onIniciar: () -> Unit, onFinalizar: () -> Unit) {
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
            Text(
                when {
                    !alAire -> "Iniciar"
                    despedida != null -> "Cortar ya"
                    else -> "Finalizar"
                },
                style = MaterialTheme.typography.labelMedium,
                fontWeight = FontWeight.Bold,
            )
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
