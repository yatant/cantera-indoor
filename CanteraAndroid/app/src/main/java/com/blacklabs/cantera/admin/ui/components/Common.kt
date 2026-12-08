package com.blacklabs.cantera.admin.ui.components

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
        Icon(icon, null, Modifier.size(56.dp), tint = MaterialTheme.colorScheme.outline)
        Spacer(Modifier.padding(6.dp))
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
    val latido by rememberInfiniteTransition(label = "esqueleto").animateFloat(
        initialValue = 0.45f,
        targetValue = 1f,
        animationSpec = infiniteRepeatable(tween(800), RepeatMode.Reverse),
        label = "latido",
    )
    val color = MaterialTheme.colorScheme.surfaceContainerHighest
    Box(modifier.fillMaxWidth().clearAndSetSemantics { contentDescription = message }, contentAlignment = Alignment.TopCenter) {
        Column(
            Modifier.widthIn(max = 720.dp).fillMaxWidth().padding(16.dp).graphicsLayer { alpha = latido },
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
        icon = icon?.let { { Icon(it, null) } },
        title = { Text(title) },
        text = { Text(text) },
        confirmButton = {
            TextButton(onClick = { onConfirm(); onDismiss() }) {
                Text(
                    confirmLabel,
                    color = if (destructive) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.primary,
                )
            }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Cancelar") } },
    )
}

/** Botón de cuenta para las barras superiores: muestra el correo y permite cerrar sesión. */
@Composable
fun AccountMenu(onLogout: () -> Unit) {
    var open by remember { mutableStateOf(false) }
    Box {
        IconButton(onClick = { open = true }) { Icon(Icons.Default.AccountCircle, "Cuenta") }
        DropdownMenu(expanded = open, onDismissRequest = { open = false }) {
            Text(
                Firebase.auth.currentUser?.email ?: "Administrador",
                style = MaterialTheme.typography.labelLarge,
                modifier = Modifier.padding(horizontal = 16.dp, vertical = 8.dp),
            )
            HorizontalDivider()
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
