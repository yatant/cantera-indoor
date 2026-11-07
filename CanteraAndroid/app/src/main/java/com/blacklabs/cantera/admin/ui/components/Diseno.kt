package com.blacklabs.cantera.admin.ui.components

import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateDpAsState
import androidx.compose.animation.core.spring
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.text.BasicText
import androidx.compose.foundation.text.TextAutoSize
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.ChevronLeft
import androidx.compose.material.icons.filled.ChevronRight
import androidx.compose.material3.AssistChip
import androidx.compose.material3.AssistChipDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ExtendedFloatingActionButton
import androidx.compose.material3.FilledTonalIconButton
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarScrollBehavior
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.blacklabs.cantera.admin.ui.theme.TeamNameStyle
import androidx.compose.runtime.getValue

/*
 * Sistema de diseño de la app. Antes de crear un control nuevo, usa uno de estos para que todas
 * las pantallas se vean y se comporten igual:
 *
 *  - Barra de cada pantalla ............ BarraSuperior (+ PestanasPildora si la sección tiene pestañas)
 *  - Pestañas de una sección ........... PestanasPildora
 *  - Elegir 1 de 2–4 opciones cortas ... ControlSegmentado (mismo estilo que el selector de cancha)
 *  - Filtros u opciones que no caben ... ChipFiltro (lo elegido va en color sólido, como las pestañas)
 *  - Atajos dentro de una tarjeta ...... ChipAccion
 *  - Mes / semana / día anterior-sig. .. NavegadorPeriodo
 *  - Crear algo nuevo en una lista ..... BotonFlotante
 *  - Botones: Button = acción principal, FilledTonalButton = acción dentro de tarjeta,
 *    OutlinedButton = secundaria, TextButton = terciaria y diálogos. Los botones de ancho
 *    completo al pie de un formulario u hoja miden AltoBotonGrande.
 *
 * Regla de color: lo "elegido" (pestaña, segmento, chip) va siempre en inverseSurface sólido;
 * el rojo de marca (primary) se reserva para acciones.
 */

/** Alto de los botones principales a todo lo ancho (pie de formularios, hojas y caja). */
val AltoBotonGrande = 56.dp

/** Alto de pestañas, segmentos y chips. */
private val AltoSelector = 40.dp

// ---------------------------------------------------------------------------------------------
// Barra superior
// ---------------------------------------------------------------------------------------------

/**
 * Barra superior de cada pantalla: título en mayúsculas con la tipografía de los equipos y un
 * subtítulo opcional. [onAtras] muestra la flecha para regresar o cerrar.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun BarraSuperior(
    titulo: String,
    modifier: Modifier = Modifier,
    subtitulo: String? = null,
    onAtras: (() -> Unit)? = null,
    descripcionAtras: String = "Atrás",
    scrollBehavior: TopAppBarScrollBehavior? = null,
    acciones: @Composable RowScope.() -> Unit = {},
) {
    TopAppBar(
        modifier = modifier,
        navigationIcon = {
            if (onAtras != null) IconButton(onClick = onAtras) { Icon(Icons.AutoMirrored.Filled.ArrowBack, descripcionAtras) }
        },
        title = {
            Column {
                Text(
                    titulo.uppercase(),
                    style = MaterialTheme.typography.titleLarge.merge(TeamNameStyle),
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
                if (subtitulo != null) {
                    Text(
                        subtitulo,
                        style = MaterialTheme.typography.labelMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                    )
                }
            }
        },
        actions = acciones,
        scrollBehavior = scrollBehavior,
    )
}

/** Línea fina bajo la barra superior cuando lleva pestañas u otro contenido fijo. */
@Composable
fun SeparadorBarra() {
    HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.6f))
}

// ---------------------------------------------------------------------------------------------
// Control segmentado
// ---------------------------------------------------------------------------------------------

/**
 * Elegir una de pocas opciones (2–4): un riel redondeado con la elegida en color sólido que se
 * desliza. Es el mismo control que el selector de cancha, así que se ve igual en toda la app.
 * [estiloEquipo] usa la tipografía itálica de los títulos (selector de cancha).
 */
@Composable
fun <T> ControlSegmentado(
    opciones: List<T>,
    seleccionada: T?,
    onSelect: (T) -> Unit,
    etiqueta: (T) -> String,
    modifier: Modifier = Modifier,
    estiloEquipo: Boolean = false,
) {
    val colores = MaterialTheme.colorScheme
    val indice = opciones.indexOf(seleccionada)
    val base = MaterialTheme.typography.labelLarge
    val estilo = if (estiloEquipo) base.merge(TeamNameStyle) else base
    BoxWithConstraints(
        modifier
            .fillMaxWidth()
            .height(AltoSelector)
            .clip(CircleShape)
            .background(colores.surfaceContainerHigh)
            .padding(3.dp),
    ) {
        val ancho = maxWidth / opciones.size.coerceAtLeast(1)
        val x by animateDpAsState(
            ancho * indice.coerceAtLeast(0),
            spring(dampingRatio = Spring.DampingRatioLowBouncy, stiffness = Spring.StiffnessMediumLow),
            label = "indicador",
        )
        if (indice >= 0) {
            Box(Modifier.offset(x = x).width(ancho).fillMaxHeight().clip(CircleShape).background(colores.inverseSurface))
        }
        Row(Modifier.fillMaxWidth().fillMaxHeight().selectableGroup()) {
            opciones.forEach { op ->
                val elegida = op == seleccionada
                val color by animateColorAsState(
                    if (elegida) colores.inverseOnSurface else colores.onSurfaceVariant,
                    label = "texto",
                )
                Box(
                    Modifier
                        .weight(1f)
                        .fillMaxHeight()
                        .clip(CircleShape)
                        .selectable(
                            selected = elegida,
                            onClick = { onSelect(op) },
                            role = Role.RadioButton,
                            interactionSource = remember { MutableInteractionSource() },
                            indication = null,
                        )
                        .padding(horizontal = 6.dp),
                    contentAlignment = Alignment.Center,
                ) {
                    val texto = etiqueta(op)
                    BasicText(
                        if (estiloEquipo) texto.uppercase() else texto,
                        style = estilo.merge(TextStyle(color = color, textAlign = TextAlign.Center)),
                        maxLines = 1,
                        autoSize = TextAutoSize.StepBased(minFontSize = 10.sp, maxFontSize = estilo.fontSize),
                    )
                }
            }
        }
    }
}

// ---------------------------------------------------------------------------------------------
// Chips
// ---------------------------------------------------------------------------------------------

/**
 * Chip para filtros y opciones que no caben en un [ControlSegmentado]. Redondo como las pestañas;
 * el elegido en color sólido. Con [colorTorneo] el elegido se tiñe del color del torneo, para que
 * se reconozca igual que en el resto de la app.
 */
@Composable
fun ChipFiltro(
    selected: Boolean,
    onClick: () -> Unit,
    label: @Composable () -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    leadingIcon: @Composable (() -> Unit)? = null,
    colorTorneo: Color? = null,
) {
    val colores = MaterialTheme.colorScheme
    val fondo = colorTorneo?.copy(alpha = 0.18f) ?: colores.inverseSurface
    val texto = if (colorTorneo != null) colores.onSurface else colores.inverseOnSurface
    FilterChip(
        selected = selected,
        onClick = onClick,
        label = label,
        modifier = modifier.height(36.dp),
        enabled = enabled,
        leadingIcon = leadingIcon,
        shape = CircleShape,
        colors = FilterChipDefaults.filterChipColors(
            labelColor = colores.onSurfaceVariant,
            iconColor = colores.onSurfaceVariant,
            selectedContainerColor = fondo,
            selectedLabelColor = texto,
            selectedLeadingIconColor = texto,
            selectedTrailingIconColor = texto,
        ),
        border = FilterChipDefaults.filterChipBorder(
            enabled = enabled,
            selected = selected,
            borderColor = colores.outline,
            selectedBorderColor = colorTorneo ?: Color.Transparent,
            selectedBorderWidth = if (colorTorneo != null) 1.5.dp else 0.dp,
        ),
    )
}

/** Chip de acción rápida (atajos, "Copiar de…", "Limpiar"). Misma forma que [ChipFiltro]. */
@Composable
fun ChipAccion(
    onClick: () -> Unit,
    label: @Composable () -> Unit,
    modifier: Modifier = Modifier,
    leadingIcon: @Composable (() -> Unit)? = null,
    border: BorderStroke? = null,
) {
    AssistChip(
        onClick = onClick,
        label = label,
        modifier = modifier.height(36.dp),
        leadingIcon = leadingIcon,
        shape = CircleShape,
        border = border ?: AssistChipDefaults.assistChipBorder(enabled = true, borderColor = MaterialTheme.colorScheme.outline),
    )
}

// ---------------------------------------------------------------------------------------------
// Navegador de periodo
// ---------------------------------------------------------------------------------------------

/**
 * Encabezado "‹ Noviembre 2026 ›" para moverse entre meses, semanas o días. [onEtiqueta] hace
 * que la etiqueta abra un calendario. [extra] va a la derecha (p. ej. "Hoy" o un ajuste).
 */
@Composable
fun NavegadorPeriodo(
    etiqueta: String,
    onAnterior: () -> Unit,
    onSiguiente: () -> Unit,
    modifier: Modifier = Modifier,
    siguienteHabilitado: Boolean = true,
    descripcionAnterior: String = "Anterior",
    descripcionSiguiente: String = "Siguiente",
    onEtiqueta: (() -> Unit)? = null,
    iconoEtiqueta: ImageVector? = null,
    extra: @Composable RowScope.() -> Unit = {},
) {
    Row(modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
        FilledTonalIconButton(onClick = onAnterior) { Icon(Icons.Default.ChevronLeft, descripcionAnterior) }
        val texto: @Composable () -> Unit = {
            Text(
                etiqueta,
                style = MaterialTheme.typography.titleMedium,
                textAlign = TextAlign.Center,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
        }
        if (onEtiqueta != null) {
            TextButton(onClick = onEtiqueta, modifier = Modifier.weight(1f)) {
                iconoEtiqueta?.let {
                    Icon(it, null, Modifier.size(18.dp))
                    Spacer(Modifier.width(8.dp))
                }
                texto()
            }
        } else {
            Box(Modifier.weight(1f).padding(horizontal = 8.dp), contentAlignment = Alignment.Center) { texto() }
        }
        extra()
        FilledTonalIconButton(onClick = onSiguiente, enabled = siguienteHabilitado) { Icon(Icons.Default.ChevronRight, descripcionSiguiente) }
    }
}

// ---------------------------------------------------------------------------------------------
// Botón flotante
// ---------------------------------------------------------------------------------------------

/** Botón flotante para crear o publicar. Siempre en el rojo de marca. */
@Composable
fun BotonFlotante(
    onClick: () -> Unit,
    icon: @Composable () -> Unit,
    text: @Composable () -> Unit,
    modifier: Modifier = Modifier,
    expanded: Boolean = true,
) {
    ExtendedFloatingActionButton(
        onClick = onClick,
        icon = icon,
        text = text,
        modifier = modifier,
        expanded = expanded,
        containerColor = MaterialTheme.colorScheme.primary,
        contentColor = MaterialTheme.colorScheme.onPrimary,
    )
}
