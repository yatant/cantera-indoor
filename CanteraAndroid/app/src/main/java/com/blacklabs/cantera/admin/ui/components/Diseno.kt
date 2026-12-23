package com.blacklabs.cantera.admin.ui.components

import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.tween
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.DeleteOutline
import androidx.compose.foundation.layout.heightIn
import com.blacklabs.cantera.admin.ui.components.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.FloatingActionButtonDefaults
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.graphicsLayer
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
import com.blacklabs.cantera.admin.ui.theme.RellenoPrimario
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
 *  - Quitar o borrar algo fuera de un ConfirmDialog .. BotonPeligro (rojo de error con icono; nunca el rojo de marca)
 *  - Botones: Button = acción principal, FilledTonalButton = acción dentro de tarjeta,
 *    OutlinedButton = secundaria, TextButton = terciaria y diálogos. Los botones de ancho
 *    completo al pie de un formulario u hoja miden AltoBotonGrande.
 *
 * Regla de color: lo "elegido" (pestaña, segmento, chip) va siempre en inverseSurface sólido;
 * el rojo de marca (primary) se reserva para acciones.
 */

/** Alto de los botones principales a todo lo ancho (pie de formularios, hojas y caja). */
val AltoBotonGrande = 56.dp

/** Alto de los segmentos: 48 dp, el mínimo cómodo para el pulgar (UX_AUDITORIA.md). En la web, .seg en pantalla táctil. */
private val AltoSelector = 48.dp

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
    val colores = MaterialTheme.colorScheme
    val acento = LocalAcento.current
    // Fondo con un velo muy suave del acento de la sección (mejora 1 del panel web)
    TopAppBar(
        modifier = modifier.background(Brush.verticalGradient(listOf(colores.surface.mezcla(acento, 0.07f), colores.surface))),
        colors = TopAppBarDefaults.topAppBarColors(containerColor = Color.Transparent, scrolledContainerColor = colores.surfaceContainer),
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
                // Barrita de color bajo el título que crece al abrir (.page-head h1::after en la web)
                val crece = remember { Animatable(0f) }
                LaunchedEffect(titulo) { crece.snapTo(0f); crece.animateTo(1f, tween(500)) }
                Box(
                    Modifier.padding(top = 2.dp, bottom = 2.dp).width(28.dp * crece.value).height(3.dp).clip(CircleShape)
                        .background(Brush.horizontalGradient(listOf(acento, colores.primary))),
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
            // Indicador con sombra que flota (.seg button.on en la web)
            Box(Modifier.offset(x = x).width(ancho).fillMaxHeight().shadow(4.dp, CircleShape).clip(CircleShape).background(colores.inverseSurface))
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
    // El elegido entra con un rebote y, si no trae icono, con palomita (.chips button.on en la web)
    val escala = remember { Animatable(1f) }
    var primera by remember { mutableStateOf(true) }
    LaunchedEffect(selected) {
        if (primera) { primera = false; return@LaunchedEffect }
        if (selected) { escala.snapTo(0.85f); escala.animateTo(1f, resorteRebote()) }
    }
    val interaccion = remember { MutableInteractionSource() }
    FilterChip(
        selected = selected,
        onClick = onClick,
        label = label,
        modifier = modifier.height(36.dp).graphicsLayer { scaleX = escala.value; scaleY = escala.value }.rebote(interaccion),
        enabled = enabled,
        interactionSource = interaccion,
        leadingIcon = leadingIcon ?: if (selected) {
            { Icon(Icons.Default.Check, null, Modifier.size(16.dp)) }
        } else null,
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
    // Degradado y sombra de su color, y se hunde al presionar (.btn.primary en la web, mejoras 11 y 14)
    val p = RellenoPrimario
    val forma = FloatingActionButtonDefaults.extendedFabShape
    val interaccion = remember { MutableInteractionSource() }
    ExtendedFloatingActionButton(
        onClick = onClick,
        icon = icon,
        text = text,
        modifier = modifier
            .rebote(interaccion)
            .shadow(10.dp, forma, ambientColor = p, spotColor = p)
            .clip(forma)
            .background(degradadoPrincipal(p)),
        expanded = expanded,
        shape = forma,
        containerColor = Color.Transparent,
        contentColor = MaterialTheme.colorScheme.onPrimary,
        elevation = FloatingActionButtonDefaults.elevation(0.dp, 0.dp, 0.dp, 0.dp),
        interactionSource = interaccion,
    )
}

/** Degradado del botón principal: el rojo más claro arriba a la izquierda y más oscuro abajo (como .btn.primary). */
fun degradadoPrincipal(p: Color): Brush = Brush.linearGradient(listOf(p.mezcla(Color.White, 0.12f), p, p.mezcla(Color.Black, 0.2f)))

/**
 * Botón principal a todo lo ancho con el degradado y la sombra del rojo de marca (inicio de sesión, pies de formulario).
 * Mismo aspecto que `.btn.primary` del panel web.
 */
@Composable
fun BotonPrincipal(
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    content: @Composable RowScope.() -> Unit,
) {
    val p = RellenoPrimario
    val forma = CircleShape
    val interaccion = remember { MutableInteractionSource() }
    Button(
        onClick = onClick,
        enabled = enabled,
        shape = forma,
        interactionSource = interaccion,
        colors = ButtonDefaults.buttonColors(containerColor = Color.Transparent, disabledContainerColor = Color.Transparent),
        contentPadding = ButtonDefaults.ContentPadding,
        modifier = modifier
            .rebote(interaccion)
            .shadow(if (enabled) 8.dp else 0.dp, forma, ambientColor = p, spotColor = p)
            .clip(forma)
            .background(if (enabled) degradadoPrincipal(p) else Brush.linearGradient(listOf(Color.Gray.copy(alpha = 0.3f), Color.Gray.copy(alpha = 0.3f)))),
        content = content,
    )
}

/**
 * Acción que quita o borra fuera de un [ConfirmDialog] (quitar PIN, quitar patrocinador, eliminar torneo): siempre
 * en el rojo de error y con icono, para que no se confunda con una acción normal ni con el rojo de marca.
 * Mide al menos 48 dp. Espejo de `.btn.peligro-suave` en el panel web.
 */
@Composable
fun BotonPeligro(
    texto: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    icono: ImageVector = Icons.Default.DeleteOutline,
) {
    val error = MaterialTheme.colorScheme.error
    androidx.compose.material3.OutlinedButton(
        onClick = onClick,
        enabled = enabled,
        modifier = modifier.heightIn(min = 48.dp),
        border = BorderStroke(1.dp, error.copy(alpha = if (enabled) 0.6f else 0.2f)),
        colors = ButtonDefaults.outlinedButtonColors(contentColor = error),
    ) {
        Icon(icono, null, Modifier.size(18.dp))
        Spacer(Modifier.width(8.dp))
        Text(texto)
    }
}
