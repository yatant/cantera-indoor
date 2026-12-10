package com.blacklabs.cantera.admin.ui.components

import androidx.compose.animation.core.LinearEasing
import androidx.compose.material.icons.filled.Contrast
import androidx.compose.material.icons.filled.DarkMode
import androidx.compose.material.icons.filled.LightMode
import androidx.compose.material.icons.filled.WarningAmber
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.semantics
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

/** Tamaño de ancho disponible. Se calcula con BoxWithConstraints para que funcione también dentro de paneles. */
enum class WidthClass { Compact, Medium, Expanded }

fun widthClassOf(width: Dp): WidthClass = when {
    width < 600.dp -> WidthClass.Compact
    width < 840.dp -> WidthClass.Medium
    else -> WidthClass.Expanded
}

@Composable
fun StatusChip(status: TorneoStatus, modifier: Modifier = Modifier) {
    val (bg, fg) = when (status) {
        TorneoStatus.Liguilla -> Amber100 to Amber900
        TorneoStatus.Activo -> Emerald100 to Emerald700
        TorneoStatus.Inactivo -> Neutral200 to Neutral700
    }
    Pill(text = status.label, background = bg, content = fg, modifier = modifier)
}

@Composable
fun Pill(text: String, background: Color, content: Color, modifier: Modifier = Modifier) {
    Surface(color = background, contentColor = content, shape = CircleShape, modifier = modifier) {
        Text(
            text.uppercase(),
            style = MaterialTheme.typography.labelSmall,
            modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp),
        )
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

@Composable
fun EmptyState(icon: ImageVector, title: String, modifier: Modifier = Modifier, subtitle: String? = null) {
    Column(
        modifier = modifier.fillMaxSize().padding(32.dp),
        verticalArrangement = Arrangement.Center,
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        // Icono dentro de un círculo de color suave (igual que .empty i en la web)
        Box(
            Modifier.size(84.dp).clip(CircleShape).background(MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.6f)),
            contentAlignment = Alignment.Center,
        ) {
            Icon(icon, null, Modifier.size(38.dp), tint = MaterialTheme.colorScheme.primary)
        }
        Spacer(Modifier.padding(8.dp))
        Text(
            title.uppercase(),
            style = MaterialTheme.typography.labelLarge,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            textAlign = TextAlign.Center,
        )
        if (subtitle != null) {
            Text(
                subtitle,
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                textAlign = TextAlign.Center,
                modifier = Modifier.padding(top = 4.dp),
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
                    Modifier.fillMaxWidth().height(64.dp).clip(RoundedCornerShape(16.dp)).background(color.copy(alpha = 0.5f)).padding(12.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Box(Modifier.size(40.dp).clip(RoundedCornerShape(10.dp)).background(color))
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
    AlertDialog(
        onDismissRequest = onDismiss,
        // Icono en un círculo de color (rojo si borra algo), como .dialogo-icono en la web
        icon = (icon ?: if (destructive) Icons.Default.WarningAmber else null)?.let {
            {
                val c = if (destructive) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.primary
                Box(Modifier.size(52.dp).clip(CircleShape).background(c.copy(alpha = 0.14f)), contentAlignment = Alignment.Center) {
                    Icon(it, null, tint = c)
                }
            }
        },
        title = { Text(title) },
        text = { Text(text) },
        confirmButton = {
            // Lo destructivo va en botón rojo sólido; lo demás, en el rojo de marca
            Button(
                onClick = { onConfirm(); onDismiss() },
                colors = if (destructive) ButtonDefaults.buttonColors(
                    containerColor = MaterialTheme.colorScheme.error,
                    contentColor = MaterialTheme.colorScheme.onError,
                ) else ButtonDefaults.buttonColors(),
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
@Composable
fun AccountMenu(onLogout: () -> Unit) {
    var open by remember { mutableStateOf(false) }
    val usuario = LocalUsuario.current
    val nombre = usuario?.nombreVisible ?: Firebase.auth.currentUser?.email ?: "Administrador"
    val contexto = LocalContext.current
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
