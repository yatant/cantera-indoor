package com.blacklabs.cantera.admin.ui.transmision

import androidx.activity.compose.BackHandler
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import com.blacklabs.cantera.admin.ui.components.PestanasPildora
import androidx.compose.material.icons.filled.RecordVoiceOver
import androidx.compose.material.icons.filled.Campaign
import androidx.compose.material.icons.filled.Subtitles
import androidx.compose.material.icons.filled.Tv
import androidx.compose.material.icons.filled.Cameraswitch
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.EmojiEvents
import androidx.compose.material.icons.filled.Groups
import androidx.compose.material.icons.filled.ViewDay
import androidx.compose.material.icons.filled.HourglassTop
import androidx.compose.material.icons.filled.Leaderboard
import androidx.compose.material.icons.filled.Summarize
import androidx.compose.material.icons.filled.Mic
import androidx.compose.material.icons.filled.Movie
import androidx.compose.material.icons.filled.MicOff
import androidx.compose.material.icons.filled.PanTool
import androidx.compose.material.icons.filled.Pause
import androidx.compose.material.icons.filled.PauseCircle
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.filled.Replay
import androidx.compose.material.icons.filled.RestartAlt
import androidx.compose.material.icons.filled.Schedule
import androidx.compose.material.icons.filled.SportsSoccer
import androidx.compose.material.icons.filled.SwapHoriz
import androidx.compose.material.icons.filled.Timer
import androidx.compose.material.icons.filled.Update
import androidx.compose.material.icons.filled.Videocam
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.LocalTextStyle
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.foundation.text.TextAutoSize
import com.blacklabs.cantera.admin.domain.AvisosVideo
import com.blacklabs.cantera.admin.ui.components.imePaddingVisible
import com.blacklabs.cantera.admin.domain.EquipoTransmision
import com.blacklabs.cantera.admin.domain.PantallasVideo
import com.blacklabs.cantera.admin.domain.RelojPartido
import com.blacklabs.cantera.admin.ui.components.ControlSegmentado
import com.blacklabs.cantera.admin.ui.components.BotonPrincipal
import com.blacklabs.cantera.admin.ui.components.Button
import com.blacklabs.cantera.admin.ui.components.botonRelleno
import com.blacklabs.cantera.admin.ui.theme.RellenoPrimario

/** Pestañas del panel, por momento del partido. */
internal enum class PestanaControles(val titulo: String, val icono: ImageVector) {
    EnJuego("En juego", Icons.Default.SportsSoccer),
    Pantallas("Pantallas", Icons.Default.Tv),
    Textos("Textos", Icons.Default.Subtitles),
    Equipo("Audio y cámara", Icons.Default.Videocam),
}

/**
 * Todos los controles de la transmisión en un panel ancho a la derecha, en pestañas por momento del partido
 * ([PestanaControles]); cada pestaña acomoda sus cajas en columnas para que quepan sin desplazarse. Cada parte va
 * en su propia caja con su icono en un círculo de color y un título chico en mayúsculas (no se confunde con un
 * botón); los botones van rellenos. El reloj se pinta de rojo con un punto que late mientras corre.
 * Se abre con «Controles» de la consola en la última pestaña usada ([pestana], la guarda la consola); tocar fuera,
 * la X o «atrás» lo cierra. Iniciar/Finalizar no está aquí: queda siempre a la vista en la consola.
 */
@Composable
internal fun PanelControles(
    info: InfoTransmision,
    pestana: PestanaControles,
    onPestana: (PestanaControles) -> Unit,
    onCerrar: () -> Unit,
    onReloj: () -> Unit,
    onReiniciarReloj: () -> Unit,
    /** Tiempo en que van (1 a 4). */
    onPeriodo: (Int) -> Unit,
    onEspera: (AvisosVideo.Espera?) -> Unit,
    /** Vuelve a pasar «La Cantera presenta» (unos segundos, se quita sola). */
    onPresentar: () -> Unit,
    /** Alineaciones, resumen, tabla del torneo o goleadores; null la quita. */
    onTablero: (PantallasVideo.Tablero?) -> Unit,
    onSilenciar: () -> Unit,
    onCambiarCamara: () -> Unit,
    /** Elige el micrófono (del teléfono, cable, USB o Bluetooth). */
    onMicrofono: (EquipoTransmision.Microfono) -> Unit,
    onCambiarPartido: () -> Unit,
    /** Segundos (10, 15 o 20) y cámara lenta de la repetición: los guarda la consola para su botón rápido. */
    segundosRepeticion: Int,
    repeticionLenta: Boolean,
    onSegundosRepeticion: (Int) -> Unit,
    onRepeticionLenta: (Boolean) -> Unit,
    onRepetir: (segundos: Int, lenta: Boolean) -> Unit,
    onCortarRepeticion: () -> Unit,
    /** Nombre del narrador guardado y las tiras: cinta de resultados, mensaje (null lo quita) y narrador. */
    narrador: String,
    onCinta: (Boolean) -> Unit,
    onMensaje: (String?) -> Unit,
    /** Guarda el nombre del narrador (con cada cambio). */
    onNombreNarrador: (String) -> Unit,
    onPresentarNarrador: () -> Unit,
) {
    val colores = MaterialTheme.colorScheme
    BackHandler(onBack = onCerrar)
    Box(
        Modifier.fillMaxSize()
            .background(colores.scrim.copy(alpha = 0.35f))
            .clickable(remember { MutableInteractionSource() }, indication = null, onClick = onCerrar),
    ) {
        Surface(
            color = colores.surface,
            shape = RoundedCornerShape(topStart = 28.dp, bottomStart = 28.dp),
            // Ancho: así caben tres columnas; a la izquierda queda a la vista una franja del video
            modifier = Modifier.align(Alignment.CenterEnd).fillMaxHeight().fillMaxWidth(0.86f).widthIn(max = 1080.dp)
                // Que tocar dentro del panel no lo cierre
                .clickable(remember { MutableInteractionSource() }, indication = null) {},
        ) {
            // Con el teclado abierto (mensaje, narrador) el panel se encoge y el campo queda a la vista
            Column(Modifier.safeDrawingPadding().imePaddingVisible().padding(start = 16.dp, end = 8.dp, top = 4.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    // Sin título a la vista: las pestañas ocupan el renglón (con él no cabían las cuatro); la franja roja
                    // de marca se queda y el título sigue para los lectores de pantalla
                    Box(
                        Modifier.size(width = 4.dp, height = 22.dp).background(RellenoPrimario, CircleShape)
                            .semantics { heading(); contentDescription = "Controles" },
                    )
                    PestanasPildora(
                        opciones = PestanaControles.entries,
                        seleccionada = pestana,
                        onSelect = onPestana,
                        etiqueta = { it.titulo },
                        icono = { it.icono },
                        modifier = Modifier.weight(1f),
                    )
                    IconButton(onClick = onCerrar, modifier = Modifier.size(48.dp)) {
                        Icon(Icons.Default.Close, contentDescription = "Cerrar controles")
                    }
                }
                // Las cajas de la pestaña lado a lado (se desplaza solo si no alcanza la altura)
                Row(
                    Modifier.verticalScroll(rememberScrollState()).padding(end = 8.dp, top = 4.dp, bottom = 16.dp),
                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    val columna = Modifier.weight(1f)
                    when (pestana) {
                        PestanaControles.EnJuego -> {
                            Caja(Icons.Default.Timer, "Reloj del partido", colores.primaryContainer, colores.onPrimaryContainer, columna) {
                                Reloj(info, onReloj, onReiniciarReloj, onPeriodo)
                            }
                            Caja(Icons.Default.Replay, "Repetición", colores.primaryContainer, colores.onPrimaryContainer, columna) {
                                CajaRepeticion(
                                    info, segundosRepeticion, repeticionLenta, onSegundosRepeticion, onRepeticionLenta,
                                    onRepetir, onCortarRepeticion,
                                )
                            }
                            Caja(Icons.Default.SportsSoccer, "Partido en el video", colores.tertiaryContainer, colores.onTertiaryContainer, columna) {
                                Partido(info, onCambiarPartido)
                            }
                        }
                        PestanaControles.Pantallas -> {
                            Caja(Icons.Default.PauseCircle, "Pantalla de espera", colores.primaryContainer, colores.onPrimaryContainer, columna) {
                                Esperas(info.espera, onEspera)
                            }
                            Caja(Icons.Default.Leaderboard, "Pantallas del partido", colores.tertiaryContainer, colores.onTertiaryContainer, columna) {
                                Tableros(info, onTablero)
                            }
                            Caja(Icons.Default.Movie, "Presentación", colores.secondaryContainer, colores.onSecondaryContainer, columna) {
                                BotonPantalla(Icons.Default.Movie, "Presentación", info.presentando, enabled = !info.presentando, onClick = onPresentar)
                                Text(
                                    "«La Cantera presenta» con los equipos por unos segundos; se quita sola. Sirve, por ejemplo, al empezar el segundo tiempo.",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = colores.onSurfaceVariant,
                                )
                            }
                        }
                        PestanaControles.Textos -> {
                            Caja(Icons.Default.ViewDay, "Resultados de hoy", colores.tertiaryContainer, colores.onTertiaryContainer, columna) {
                                ControlesCinta(info, onCinta)
                            }
                            Caja(Icons.Default.Campaign, "Mensaje", colores.primaryContainer, colores.onPrimaryContainer, columna) {
                                ControlesMensaje(info, onMensaje)
                            }
                            Caja(Icons.Default.RecordVoiceOver, "Narrador", colores.secondaryContainer, colores.onSecondaryContainer, columna) {
                                ControlesNarrador(info, narrador, onNombreNarrador, onPresentarNarrador)
                            }
                        }
                        PestanaControles.Equipo -> {
                            Caja(Icons.Default.Videocam, "Audio y cámara", colores.secondaryContainer, colores.onSecondaryContainer, columna) {
                                // Uno debajo del otro: lado a lado no caben con letra grande
                                BotonTonal(
                                    if (info.silenciado) Icons.Default.MicOff else Icons.Default.Mic,
                                    if (info.silenciado) "Activar micrófono" else "Silenciar micrófono",
                                    onSilenciar,
                                    Modifier.fillMaxWidth(),
                                    peligro = info.silenciado,
                                )
                                BotonTonal(Icons.Default.Cameraswitch, "Voltear cámara", onCambiarCamara, Modifier.fillMaxWidth())
                                Text(
                                    "Pellizca la imagen con dos dedos para acercar; tócala para enfocar ahí.",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = colores.onSurfaceVariant,
                                )
                            }
                            Caja(Icons.Default.Mic, "Micrófono", colores.secondaryContainer, colores.onSecondaryContainer, columna) {
                                ElegirMicrofono(info, onMicrofono)
                            }
                        }
                    }
                }
            }
        }
    }
}

/** Caja de una sección: su icono en un círculo de color, título chico en mayúsculas y el contenido debajo. */
@Composable
private fun Caja(
    icono: ImageVector,
    titulo: String,
    fondoIcono: Color,
    colorIcono: Color,
    modifier: Modifier = Modifier,
    contenido: @Composable ColumnScope.() -> Unit,
) {
    val colores = MaterialTheme.colorScheme
    Surface(color = colores.surfaceContainerHigh, shape = RoundedCornerShape(20.dp), modifier = modifier.fillMaxWidth()) {
        Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.semantics(mergeDescendants = true) { heading() }) {
                Box(Modifier.size(30.dp).background(fondoIcono, CircleShape), contentAlignment = Alignment.Center) {
                    Icon(icono, null, Modifier.size(17.dp), tint = colorIcono)
                }
                Spacer(Modifier.width(10.dp))
                Text(
                    titulo.uppercase(),
                    style = MaterialTheme.typography.labelMedium,
                    fontWeight = FontWeight.Bold,
                    color = colores.onSurfaceVariant,
                    letterSpacing = MaterialTheme.typography.labelMedium.letterSpacing * 1.6f,
                )
            }
            contenido()
        }
    }
}

@Composable
private fun Reloj(info: InfoTransmision, onReloj: () -> Unit, onReiniciarReloj: () -> Unit, onPeriodo: (Int) -> Unit) {
    val colores = MaterialTheme.colorScheme
    val reloj = info.reloj
    // Rojo de marca mientras corre, amarillo en pausa y gris sin iniciar; cambia con una transición suave
    val fondo by animateColorAsState(
        when {
            reloj.corriendo -> RellenoPrimario
            reloj.enUso -> colores.tertiaryContainer
            else -> colores.surfaceContainerHighest
        },
        label = "fondoReloj",
    )
    val texto = when {
        reloj.corriendo -> Color.White
        reloj.enUso -> colores.onTertiaryContainer
        else -> colores.onSurface
    }
    Row(
        Modifier.fillMaxWidth().background(fondo, RoundedCornerShape(16.dp)).padding(horizontal = 14.dp, vertical = 4.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text(
            info.relojTexto,
            style = MaterialTheme.typography.headlineMedium,
            fontWeight = FontWeight.Black,
            color = texto,
            modifier = Modifier.weight(1f).semantics { liveRegion = LiveRegionMode.Polite },
        )
        if (reloj.corriendo) {
            // Punto que late, como el «EN VIVO»
            val latido by rememberInfiniteTransition(label = "latido").animateFloat(
                initialValue = 1f, targetValue = 0.25f,
                animationSpec = infiniteRepeatable(tween(700), RepeatMode.Reverse),
                label = "punto",
            )
            Box(Modifier.size(10.dp).alpha(latido).background(texto, CircleShape))
            Spacer(Modifier.width(6.dp))
        }
        Text(
            when {
                reloj.corriendo -> "CORRIENDO"
                reloj.enUso -> "EN PAUSA"
                else -> "SIN INICIAR"
            },
            style = MaterialTheme.typography.labelMedium,
            fontWeight = FontWeight.Bold,
            color = texto,
        )
    }
    // Tiempo en que van: sale en el marcador junto al reloj («2T · 12:34»)
    ControlSegmentado(
        opciones = (1..RelojPartido.PERIODOS).toList(),
        seleccionada = reloj.periodo,
        onSelect = onPeriodo,
        etiqueta = { "${it}T" },
        modifier = Modifier.fillMaxWidth(),
    )
    // Cada botón a todo lo ancho y uno debajo del otro: lado a lado el texto se partía con letra grande
    if (reloj.corriendo) {
        // Pausar no es la acción de marca: botón tonal para que se distinga de «Iniciar»
        BotonTonal(Icons.Default.Pause, "Pausar", onReloj, Modifier.fillMaxWidth())
    } else {
        BotonPrincipal(onClick = onReloj, modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp)) {
            Icon(Icons.Default.PlayArrow, null, Modifier.size(20.dp), tint = Color.White)
            Spacer(Modifier.width(6.dp))
            Text(
                if (reloj.enUso) "Seguir" else "Iniciar reloj",
                color = Color.White,
                fontWeight = FontWeight.Bold,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
        }
    }
    if (reloj.enUso) {
        TextButton(onClick = onReiniciarReloj, modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp)) {
            Icon(Icons.Default.RestartAlt, null, Modifier.size(18.dp))
            Spacer(Modifier.width(6.dp))
            Text("Poner en cero", maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
    }
}

@Composable
private fun Partido(info: InfoTransmision, onCambiarPartido: () -> Unit) {
    val m = info.marcador
    if (m != null) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text(m.abrevLocal, style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Black)
            Text(
                m.goles,
                style = MaterialTheme.typography.titleLarge,
                fontWeight = FontWeight.Black,
                color = MaterialTheme.colorScheme.inverseOnSurface,
                modifier = Modifier.padding(horizontal = 10.dp)
                    .background(MaterialTheme.colorScheme.inverseSurface, RoundedCornerShape(8.dp))
                    .padding(horizontal = 10.dp, vertical = 2.dp),
            )
            Text(m.abrevVisitor, style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Black)
        }
    }
    if (m == null) Text(
        "Sin partido: el video va sin marcador",
        style = MaterialTheme.typography.bodyMedium,
        color = MaterialTheme.colorScheme.onSurfaceVariant,
        maxLines = 1,
        overflow = TextOverflow.Ellipsis,
    )
    BotonTonal(
        Icons.Default.SwapHoriz,
        if (info.partido != null) "Cambiar partido" else "Elegir partido",
        onCambiarPartido,
        Modifier.fillMaxWidth(),
    )
}

private fun iconoEspera(e: AvisosVideo.Espera) = when (e) {
    AvisosVideo.Espera.EmpiezaEnBreve -> Icons.Default.Schedule
    AvisosVideo.Espera.MedioTiempo -> Icons.Default.HourglassTop
    AvisosVideo.Espera.TiempoFuera -> Icons.Default.PanTool
    AvisosVideo.Espera.VolvemosEnseguida -> Icons.Default.Update
}

/** Las pantallas de espera como botones con su icono: la puesta va en rojo de marca con «Puesta»; tocarla la quita. */
@Composable
private fun Esperas(espera: AvisosVideo.Espera?, onEspera: (AvisosVideo.Espera?) -> Unit) {
    AvisosVideo.Espera.entries.forEach { e ->
        val puesta = e == espera
        BotonPantalla(iconoEspera(e), e.titulo, puesta) { onEspera(if (puesta) null else e) }
    }
    Text(
        if (espera != null) "En el video. Tócala otra vez para quitarla." else "Tapa la cámara con el logo y el partido. El reloj se pausa solo, salvo en el tiempo fuera.",
        style = MaterialTheme.typography.bodySmall,
        color = MaterialTheme.colorScheme.onSurfaceVariant,
    )
}

private fun iconoTablero(t: PantallasVideo.Tablero) = when (t) {
    PantallasVideo.Tablero.Alineaciones -> Icons.Default.Groups
    PantallasVideo.Tablero.Resumen -> Icons.Default.Summarize
    PantallasVideo.Tablero.Tabla -> Icons.Default.Leaderboard
    PantallasVideo.Tablero.Goleadores -> Icons.Default.EmojiEvents
}

/** Alineaciones, resumen, tabla del torneo y goleadores: igual que las pantallas de espera, una a la vez. */
@Composable
private fun Tableros(info: InfoTransmision, onTablero: (PantallasVideo.Tablero?) -> Unit) {
    val hayPartido = info.partido != null
    PantallasVideo.Tablero.entries.filter { it != PantallasVideo.Tablero.Tabla || info.conTabla }.forEach { t ->
        val puesta = t == info.tablero
        BotonPantalla(iconoTablero(t), t.boton, puesta, enabled = hayPartido) { onTablero(if (puesta) null else t) }
    }
    Text(
        when {
            !hayPartido -> "Elige un partido para mostrar sus datos."
            info.tablero != null -> "En el video. Se actualiza sola con cada gol o tarjeta; tócala otra vez para quitarla."
            else -> "Datos del partido en pantalla completa. El reloj no se pausa."
        },
        style = MaterialTheme.typography.bodySmall,
        color = MaterialTheme.colorScheme.onSurfaceVariant,
    )
}
