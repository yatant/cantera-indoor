package com.blacklabs.cantera.admin.ui.components

import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.Animatable
import androidx.compose.foundation.Canvas
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.rotate
import com.blacklabs.cantera.admin.ui.theme.Amber500
import com.blacklabs.cantera.admin.ui.theme.Emerald500
import androidx.compose.material.icons.filled.Contrast
import androidx.compose.material.icons.filled.DarkMode
import androidx.compose.material.icons.filled.LightMode
import androidx.compose.material.icons.filled.WarningAmber
import com.blacklabs.cantera.admin.ui.components.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.material.icons.filled.ErrorOutline
import androidx.compose.foundation.layout.heightIn
import com.blacklabs.cantera.admin.data.Usuario
import com.blacklabs.cantera.admin.ui.theme.PreferenciaTema
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.Logout
import androidx.compose.material.icons.filled.AccountCircle
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ElevatedCard
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LocalContentColor
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.blacklabs.cantera.admin.data.TorneoStatus
import com.blacklabs.cantera.admin.ui.theme.Amber100
import com.blacklabs.cantera.admin.ui.theme.Amber900
import com.blacklabs.cantera.admin.ui.theme.Emerald100
import com.blacklabs.cantera.admin.ui.theme.Emerald700
import com.blacklabs.cantera.admin.ui.theme.Neutral200
import com.blacklabs.cantera.admin.ui.theme.Neutral700
import com.google.firebase.Firebase
import com.google.firebase.auth.auth
import androidx.compose.runtime.getValue
import androidx.compose.runtime.setValue
import kotlinx.coroutines.delay

/** Tamaño de ancho disponible. Se calcula con BoxWithConstraints para que funcione también dentro de paneles. */
enum class WidthClass { Compact, Medium, Expanded }

fun widthClassOf(width: Dp): WidthClass = when {
    width < 600.dp -> WidthClass.Compact
    width < 840.dp -> WidthClass.Medium
    else -> WidthClass.Expanded
}

@Composable
fun StatusChip(status: TorneoStatus, modifier: Modifier = Modifier, texto: String = status.label) {
    val (bg, fg) = when (status) {
        TorneoStatus.Liguilla -> Amber100 to Amber900
        TorneoStatus.Activo -> Emerald100 to Emerald700
        TorneoStatus.Inactivo -> Neutral200 to Neutral700
    }
    Pill(text = texto, background = bg, content = fg, modifier = modifier, punto = true, late = status == TorneoStatus.Activo)
}

@Composable
fun Pill(text: String, background: Color, content: Color, modifier: Modifier = Modifier, punto: Boolean = false, late: Boolean = false) {
    Surface(color = background, contentColor = content, shape = CircleShape, modifier = modifier) {
        Row(Modifier.padding(horizontal = 10.dp, vertical = 4.dp), verticalAlignment = Alignment.CenterVertically) {
            if (punto) {
                // Punto del estado; si [late], un halo que crece y se apaga (.estado-t.activo::before en la web)
                val halo by rememberInfiniteTransition(label = "punto").animateFloat(
                    0f, 1f, infiniteRepeatable(tween(900), RepeatMode.Reverse), label = "halo",
                )
                Box(
                    Modifier.padding(end = 6.dp).size(6.dp).drawBehind {
                        if (late) drawCircle(content.copy(alpha = 0.25f * halo), size.minDimension / 2 + 4.dp.toPx() * halo)
                        drawCircle(content)
                    },
                )
            }
            Text(text.uppercase(), style = MaterialTheme.typography.labelSmall)
        }
    }
}

/** Tarjeta de sección con título, usada en editores. */
@Composable
fun SectionCard(
    title: String,
    modifier: Modifier = Modifier,
    trailing: @Composable (() -> Unit)? = null,
    content: @Composable ColumnScope.() -> Unit,
) {
    ElevatedCard(modifier = modifier.fillMaxWidth()) {
        Column(Modifier.padding(20.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(
                    title.uppercase(),
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    modifier = Modifier.weight(1f),
                )
                trailing?.invoke()
            }
            content()
        }
    }
}

/**
 * Estado vacío ilustrado (espejo de `.empty` en el panel web, mejoras 67–70): el icono va en una ficha con
 * degradado del acento de la sección, ladeada y flotando, con un halo, un anillo punteado que gira y confeti
 * de colores detrás (mismas piezas que la web). Con [ilustracion] se dibuja esa ilustración en su lugar.
 */
@Composable
fun EmptyState(
    icon: ImageVector,
    title: String,
    modifier: Modifier = Modifier,
    subtitle: String? = null,
    ilustracion: Dibujo? = null,
) {
    val acento = LocalAcento.current
    val colores = MaterialTheme.colorScheme
    val confeti = listOf(colores.primary, Color(0xFF0EA5E9), Emerald500, Color(0xFFD946EF), Amber500)
    val t = rememberInfiniteTransition(label = "vacio")
    val flota by t.animateFloat(0f, 1f, infiniteRepeatable(tween(1800), RepeatMode.Reverse), label = "flota")
    val giro by t.animateFloat(0f, 360f, infiniteRepeatable(tween(24000, easing = LinearEasing)), label = "giro")
    // Título y texto entran después de la ilustración
    val entrada = remember { Animatable(0f) }
    LaunchedEffect(Unit) { entrada.animateTo(1f, tween(450, delayMillis = 100)) }
    Column(
        modifier = modifier.fillMaxSize().padding(32.dp),
        verticalArrangement = Arrangement.Center,
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        if (ilustracion != null) {
            Ilustracion(ilustracion, Modifier.widthIn(max = 190.dp).fillMaxWidth())
        } else {
            Box(Modifier.size(200.dp, 150.dp), contentAlignment = Alignment.Center) {
                Canvas(Modifier.matchParentSize()) {
                    val w = size.width
                    val h = size.height
                    drawCircle(acento.copy(alpha = 0.16f), 58.dp.toPx(), Offset(w * 0.5f, h * 0.42f + 12.dp.toPx()))
                    rotate(giro, Offset(w * 0.5f, h * 0.42f + 12.dp.toPx())) {
                        drawCircle(
                            acento.copy(alpha = 0.35f), 60.dp.toPx(), Offset(w * 0.5f, h * 0.42f + 12.dp.toPx()),
                            style = Stroke(2.dp.toPx(), pathEffect = PathEffect.dashPathEffect(floatArrayOf(6.dp.toPx(), 6.dp.toPx()))),
                        )
                    }
                    // Mismas posiciones que los radial-gradient de .empty::before
                    listOf(Triple(0.22f, 0.22f, 4f), Triple(0.84f, 0.18f, 3f), Triple(0.88f, 0.72f, 4f), Triple(0.12f, 0.70f, 3f), Triple(0.70f, 0.92f, 2.5f))
                        .forEachIndexed { i, (x, y, r) -> drawCircle(confeti[i], r.dp.toPx(), Offset(w * x, h * y)) }
                }
                val fondo = Brush.linearGradient(listOf(acento.mezcla(Color.White, 0.3f), acento, acento.mezcla(Color.Black, 0.25f)))
                Box(
                    Modifier
                        .padding(top = 12.dp)
                        .graphicsLayer { rotationZ = -6f + 3f * flota; translationY = -6.dp.toPx() * flota }
                        .shadow(14.dp, RoundedCornerShape(28.dp), ambientColor = acento, spotColor = acento)
                        .size(88.dp)
                        .clip(RoundedCornerShape(28.dp))
                        .background(fondo),
                    contentAlignment = Alignment.Center,
                ) {
                    Icon(icon, null, Modifier.size(38.dp), tint = Color.White)
                }
            }
        }
        Spacer(Modifier.padding(8.dp))
        Text(
            title.uppercase(),
            style = MaterialTheme.typography.labelLarge,
            color = colores.onSurface,
            textAlign = TextAlign.Center,
            modifier = Modifier.graphicsLayer { alpha = entrada.value; translationY = (1f - entrada.value) * 12.dp.toPx() },
        )
        if (subtitle != null) {
            Text(
                subtitle,
                style = MaterialTheme.typography.bodySmall,
                color = colores.onSurfaceVariant,
                textAlign = TextAlign.Center,
                modifier = Modifier.padding(top = 4.dp).widthIn(max = 420.dp)
                    .graphicsLayer { alpha = entrada.value; translationY = (1f - entrada.value) * 16.dp.toPx() },
            )
        }
    }
}

/**
 * Lo que se ve mientras llegan los datos. Por omisión es un esqueleto: tarjetas grises que laten con la forma
 * de la lista, así la pantalla no salta al llegar los datos. [esqueleto] = false muestra la ruedita (para cargas
 * que no son una lista, como la sesión). Espejo en la web: `.esqueleto` en public/css/admin.css.
 */
@Composable
fun LoadingBox(modifier: Modifier = Modifier, message: String = "Sincronizando base de datos…", esqueleto: Boolean = true) {
    // Solo aparece si la carga tarda más de 300 ms (Interaccion.mostrarCarga): una carga rápida no parpadea.
    // Espejo de `.esqueleto` con animation-delay en admin.css.
    var mostrar by remember { mutableStateOf(false) }
    LaunchedEffect(Unit) { delay(300); mostrar = true }
    if (!mostrar) {
        Box(modifier.fillMaxSize())
        return
    }
    if (esqueleto) {
        Esqueleto(modifier, message)
        return
    }
    Column(
        modifier.fillMaxSize(),
        verticalArrangement = Arrangement.Center,
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        CircularProgressIndicator()
        Text(
            message.uppercase(),
            style = MaterialTheme.typography.labelSmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            modifier = Modifier.padding(top = 16.dp),
        )
    }
}

/** Tarjetas de relleno que laten mientras carga una lista. Lectores de pantalla oyen [message]. */
@Composable
fun Esqueleto(modifier: Modifier = Modifier, message: String = "Cargando…", filas: Int = 5) {
    // Brillo que barre de izquierda a derecha (mismo efecto que .esqueleto::after en la web)
    val transicion = rememberInfiniteTransition(label = "esqueleto")
    val latido by transicion.animateFloat(
        initialValue = 0.7f,
        targetValue = 1f,
        animationSpec = infiniteRepeatable(tween(800), RepeatMode.Reverse),
        label = "latido",
    )
    val barrido by transicion.animateFloat(
        initialValue = -0.4f,
        targetValue = 1.4f,
        animationSpec = infiniteRepeatable(tween(1300, easing = LinearEasing), RepeatMode.Restart),
        label = "barrido",
    )
    val color = MaterialTheme.colorScheme.surfaceContainerHighest
    val acento = LocalAcento.current
    val brillo = MaterialTheme.colorScheme.surface.copy(alpha = 0.55f)
    Box(modifier.fillMaxWidth().clearAndSetSemantics { contentDescription = message }, contentAlignment = Alignment.TopCenter) {
        Column(
            Modifier.widthIn(max = 720.dp).fillMaxWidth().padding(16.dp).graphicsLayer { alpha = latido }
                .drawWithContent {
                    drawContent()
                    val x = size.width * barrido
                    drawRect(Brush.horizontalGradient(listOf(Color.Transparent, brillo, Color.Transparent), startX = x - 160f, endX = x + 160f))
                },
            verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            repeat(filas) { i ->
                Row(
                    Modifier.fillMaxWidth().height(64.dp).clip(RoundedCornerShape(16.dp)).background(color.copy(alpha = 0.5f).mezcla(acento, 0.05f)).padding(12.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Box(Modifier.size(40.dp).clip(RoundedCornerShape(10.dp)).background(color.mezcla(acento, 0.18f)))
                    Column(Modifier.padding(start = 12.dp).weight(1f), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        // Anchos distintos por fila para que parezca texto
                        Box(Modifier.fillMaxWidth(if (i % 2 == 0) 0.6f else 0.45f).height(12.dp).clip(CircleShape).background(color))
                        Box(Modifier.fillMaxWidth(if (i % 2 == 0) 0.35f else 0.5f).height(10.dp).clip(CircleShape).background(color))
                    }
                }
            }
        }
    }
}

/**
 * Algo no se pudo leer o calcular: icono de alerta en rojo, qué pasó en palabras y «Reintentar» (si hay cómo).
 * Lectores de pantalla lo oyen como un aviso. Espejo de `.empty.estado-error` en el panel web.
 */
@Composable
fun EstadoError(
    titulo: String,
    mensaje: String?,
    modifier: Modifier = Modifier,
    onReintentar: (() -> Unit)? = null,
    reintentando: Boolean = false,
) {
    Column(
        modifier.fillMaxWidth().padding(32.dp).semantics(mergeDescendants = true) { liveRegion = LiveRegionMode.Polite },
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        Box(Modifier.size(72.dp).clip(CircleShape).background(MaterialTheme.colorScheme.error.copy(alpha = 0.14f)), contentAlignment = Alignment.Center) {
            Icon(Icons.Default.ErrorOutline, null, Modifier.size(34.dp), tint = MaterialTheme.colorScheme.error)
        }
        Text(titulo.uppercase(), style = MaterialTheme.typography.labelLarge, textAlign = TextAlign.Center)
        if (!mensaje.isNullOrBlank()) {
            Text(mensaje, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant, textAlign = TextAlign.Center, modifier = Modifier.widthIn(max = 420.dp))
        }
        if (onReintentar != null) {
            Button(onClick = onReintentar, enabled = !reintentando, modifier = Modifier.padding(top = 8.dp).heightIn(min = 48.dp)) {
                Text(if (reintentando) "Leyendo…" else "Reintentar")
            }
        }
    }
}

@Composable
fun ConfirmDialog(
    title: String,
    text: String,
    confirmLabel: String,
    onConfirm: () -> Unit,
    onDismiss: () -> Unit,
    icon: ImageVector? = null,
    destructive: Boolean = false,
) {
    val vibrar = rememberVibrar()
    AlertDialog(
        onDismissRequest = onDismiss,
        // Icono en un círculo de color (rojo si borra algo), como .dialogo-icono en la web
        icon = (icon ?: if (destructive) Icons.Default.WarningAmber else null)?.let {
            {
                val c = if (destructive) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.primary
                val aro by rememberInfiniteTransition(label = "aro").animateFloat(
                    0f, 1f, infiniteRepeatable(tween(1800, delayMillis = 200)), label = "aro",
                )
                Box(
                    Modifier.size(64.dp).drawBehind {
                        // Aro que se expande y se desvanece (.dialogo-icono::after en la web)
                        drawCircle(c.copy(alpha = 0.5f * (1f - aro)), (26.dp.toPx() + 6.dp.toPx()) * (0.8f + 0.55f * aro), style = Stroke(2.dp.toPx()))
                    },
                    contentAlignment = Alignment.Center,
                ) {
                    Box(Modifier.size(52.dp).clip(CircleShape).background(c.copy(alpha = 0.14f)), contentAlignment = Alignment.Center) {
                        Icon(it, null, tint = c)
                    }
                }
            }
        },
        title = { Text(title) },
        text = { Text(text) },
        confirmButton = {
            // Lo destructivo va en botón rojo sólido; lo demás, en el rojo de marca
            Button(
                onClick = { vibrar(Vibracion.OK); onConfirm(); onDismiss() },
                colors = if (destructive) ButtonDefaults.buttonColors(
                    containerColor = MaterialTheme.colorScheme.error,
                    contentColor = MaterialTheme.colorScheme.onError,
                ) else botonRelleno(),
            ) { Text(confirmLabel) }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Cancelar") } },
    )
}

/** Usuario con sesión, para el menú de cuenta de las barras. Lo pone AdminApp. */
val LocalUsuario = staticCompositionLocalOf<Usuario?> { null }

/**
 * Botón de cuenta de las barras superiores: avatar con iniciales; el menú muestra nombre, correo y rol,
 * cambia el tema (automático → oscuro → claro) y cierra sesión. Espejo de .menu-cuenta en el panel web.
 */
/**
 * Botón de tema a la vista: automático → oscuro → claro. Va junto al avatar en las barras superiores
 * y en la esquina de «Iniciar sesión» y «Sin acceso». Espejo de .boton-tema en el panel web (marco.js).
 */
@Composable
fun BotonTema(modifier: Modifier = Modifier, color: Color = LocalContentColor.current) {
    val contexto = LocalContext.current
    val nombre = Visual.nombreTema(PreferenciaTema.tema)
    IconButton(onClick = { PreferenciaTema.cambiar(contexto) }, modifier = modifier) {
        Icon(
            when (PreferenciaTema.tema) { "dark" -> Icons.Default.DarkMode; "light" -> Icons.Default.LightMode; else -> Icons.Default.Contrast },
            contentDescription = "$nombre. Cambiar tema",
            tint = color,
        )
    }
}

@Composable
fun AccountMenu(onLogout: () -> Unit) {
    var open by remember { mutableStateOf(false) }
    val usuario = LocalUsuario.current
    val nombre = usuario?.nombreVisible ?: Firebase.auth.currentUser?.email ?: "Administrador"
    val contexto = LocalContext.current
    BotonTema()
    Box {
        IconButton(onClick = { open = true }) { Avatar(nombre, tamano = 32.dp, modifier = Modifier.semantics { contentDescription = "Cuenta" }) }
        DropdownMenu(expanded = open, onDismissRequest = { open = false }) {
            Row(Modifier.padding(horizontal = 16.dp, vertical = 10.dp), verticalAlignment = Alignment.CenterVertically) {
                Avatar(nombre, tamano = 44.dp)
                Column(Modifier.padding(start = 12.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Text(nombre, style = MaterialTheme.typography.titleSmall)
                    Text(
                        usuario?.email ?: Firebase.auth.currentUser?.email.orEmpty(),
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                    if (usuario != null) ChipRol(usuario.rol.value, Modifier.padding(top = 4.dp))
                }
            }
            HorizontalDivider()
            DropdownMenuItem(
                text = { Text(Visual.nombreTema(PreferenciaTema.tema)) },
                leadingIcon = {
                    Icon(
                        when (PreferenciaTema.tema) { "dark" -> Icons.Default.DarkMode; "light" -> Icons.Default.LightMode; else -> Icons.Default.Contrast },
                        null,
                    )
                },
                onClick = { PreferenciaTema.cambiar(contexto) },
            )
            DropdownMenuItem(
                text = { Text("Cerrar sesión") },
                leadingIcon = { Icon(Icons.AutoMirrored.Filled.Logout, null) },
                onClick = { open = false; onLogout() },
            )
        }
    }
}

/** Contenedor que limita el ancho del contenido en pantallas grandes y lo centra. */
@Composable
fun MaxWidth(max: Dp = 1200.dp, modifier: Modifier = Modifier, content: @Composable () -> Unit) {
    Box(modifier.fillMaxWidth(), contentAlignment = Alignment.TopCenter) {
        Box(Modifier.widthIn(max = max).fillMaxWidth()) { content() }
    }
}
