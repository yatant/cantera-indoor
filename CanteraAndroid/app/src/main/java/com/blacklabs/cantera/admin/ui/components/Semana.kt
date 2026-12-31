package com.blacklabs.cantera.admin.ui.components

import androidx.compose.animation.core.animateDpAsState
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.runtime.remember
import androidx.compose.ui.graphics.Brush
import androidx.compose.animation.animateColorAsState
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.snapshotFlow
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import com.blacklabs.cantera.admin.data.Horarios
import com.blacklabs.cantera.admin.ui.theme.TeamNameStyle
import com.blacklabs.cantera.admin.ui.theme.torneoColor

/*
 * Piezas visuales compartidas por Jornada y Partidos, para que ambas pantallas
 * se vean y se muevan igual (mismo selector de días, mismos colores por torneo).
 */

/** Avance de un día en la tira de días: [hechos] de [total], con aviso opcional. */
data class DiaResumen(val hechos: Int, val total: Int, val alerta: Boolean = false)

/** Selector de días con el avance de cada uno. Cabe completo en un teléfono, sin scroll. */
@Composable
fun DayStrip(
    seleccionado: String,
    resumen: Map<String, DiaResumen>,
    onSelect: (String) -> Unit,
    modifier: Modifier = Modifier,
    dias: List<String> = Horarios.dias,
) {
    val hoy = Horarios.diaDeJuego(dias.map { "$it-" })
    Row(
        modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 8.dp),
        horizontalArrangement = Arrangement.spacedBy(6.dp),
    ) {
        dias.forEach { dia ->
            DiaChip(
                dia = dia,
                resumen = resumen[dia],
                seleccionado = dia == seleccionado,
                esHoy = dia == hoy,
                onClick = { onSelect(dia) },
                modifier = Modifier.weight(1f),
            )
        }
    }
}

@Composable
private fun DiaChip(
    dia: String,
    resumen: DiaResumen?,
    seleccionado: Boolean,
    esHoy: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val colores = MaterialTheme.colorScheme
    val fondo by animateColorAsState(if (seleccionado) colores.primary else colores.surfaceContainerLow, label = "dia")
    val sombra by animateDpAsState(if (seleccionado) 6.dp else 0.dp, label = "sombraDia")
    val interaccion = remember { MutableInteractionSource() }
    val texto = if (seleccionado) colores.onPrimary else colores.onSurface
    Surface(
        onClick = onClick,
        shape = MaterialTheme.shapes.small,
        color = fondo,
        contentColor = texto,
        shadowElevation = sombra,
        interactionSource = interaccion,
        border = when {
            seleccionado -> null
            esHoy -> BorderStroke(1.5.dp, colores.primary)
            else -> BorderStroke(1.dp, colores.outlineVariant)
        },
        modifier = modifier.height(64.dp).rebote(interaccion),
    ) {
        Box(
            if (seleccionado) {
                Modifier.background(Brush.verticalGradient(listOf(fondo.mezcla(Color.White, 0.14f), fondo.mezcla(Color.Black, 0.12f))))
            } else Modifier,
        ) {
            Column(
                Modifier.fillMaxWidth().padding(horizontal = 6.dp, vertical = 8.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.SpaceBetween,
            ) {
                Text(
                    if (esHoy) "HOY" else dia.take(3).uppercase(),
                    style = MaterialTheme.typography.labelSmall,
                    color = when {
                        seleccionado -> colores.onPrimary.copy(alpha = 0.85f)
                        esHoy -> colores.primary
                        else -> colores.onSurfaceVariant
                    },
                    maxLines = 1,
                )
                Text(
                    resumen?.let { "${it.hechos}/${it.total}" } ?: "–",
                    style = MaterialTheme.typography.titleSmall,
                    maxLines = 1,
                )
                val progreso = resumen?.takeIf { it.total > 0 }?.let { it.hechos / it.total.toFloat() } ?: 0f
                LinearProgressIndicator(
                    progress = { progreso },
                    strokeCap = StrokeCap.Round,
                    gapSize = 0.dp,
                    drawStopIndicator = {},
                    color = if (seleccionado) colores.onPrimary else colores.primary,
                    trackColor = if (seleccionado) colores.onPrimary.copy(alpha = 0.25f) else colores.outlineVariant,
                    modifier = Modifier.fillMaxWidth().height(3.dp),
                )
            }
            if (resumen?.alerta == true) {
                Box(
                    Modifier
                        .align(Alignment.TopEnd)
                        .padding(5.dp)
                        .size(7.dp)
                        .background(colores.tertiary, CircleShape),
                )
            }
        }
    }
}

/**
 * Páginas deslizables, una por día, sincronizadas con [dia]:
 * deslizar cambia el día y tocar la tira de días mueve el carrusel.
 */
@Composable
fun DiasPager(
    dia: String,
    onDiaChange: (String) -> Unit,
    modifier: Modifier = Modifier,
    dias: List<String> = Horarios.dias,
    content: @Composable (String) -> Unit,
) {
    // Si el domingo aparece o desaparece, el carrusel se arma de nuevo en el día elegido
    androidx.compose.runtime.key(dias) {
    val pagerState = rememberPagerState(initialPage = dias.indexOf(dia).coerceAtLeast(0)) { dias.size }
    val alCambiar by rememberUpdatedState(onDiaChange)

    LaunchedEffect(dia) {
        val i = dias.indexOf(dia)
        if (i >= 0 && pagerState.currentPage != i) pagerState.animateScrollToPage(i)
    }
    LaunchedEffect(pagerState) {
        snapshotFlow { pagerState.settledPage }.collect { alCambiar(dias[it]) }
    }

    HorizontalPager(
        state = pagerState,
        beyondViewportPageCount = 1,
        key = { dias[it] },
        modifier = modifier,
    ) { page -> content(dias[page]) }
    }
}

/** Punto de color de un torneo. */
@Composable
fun TorneoDot(torneoId: String, modifier: Modifier = Modifier, size: Dp = 8.dp) {
    Box(modifier.size(size).background(torneoColor(torneoId), CircleShape))
}

/** Nombre del torneo con su punto de color, en una línea. */
@Composable
fun TorneoEtiqueta(torneoId: String, nombre: String, modifier: Modifier = Modifier, color: Color = torneoColor(torneoId)) {
    Row(modifier, verticalAlignment = Alignment.CenterVertically) {
        TorneoDot(torneoId)
        Spacer(Modifier.width(6.dp))
        Text(
            nombre.uppercase(),
            style = MaterialTheme.typography.labelSmall,
            color = color,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
        )
    }
}

/** Local contra visitante, uno debajo del otro. Sin visitante muestra el aviso en color de alerta. [renglones]: máximo por nombre. */
@Composable
fun Enfrentamiento(local: String, visitor: String?, modifier: Modifier = Modifier, grande: Boolean = false, renglones: Int = 1) {
    val estilo = (if (grande) MaterialTheme.typography.titleMedium else MaterialTheme.typography.titleSmall).merge(TeamNameStyle)
    val escudo = if (grande) 22.dp else 18.dp
    // Cada equipo con su escudo de color (Escudo en Identidad.kt; en la web, .escudo.chico)
    Column(modifier, verticalArrangement = Arrangement.spacedBy(3.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Escudo(local, ancho = escudo)
            Text(local, style = estilo, maxLines = renglones, overflow = TextOverflow.Ellipsis, modifier = Modifier.padding(start = 8.dp))
        }
        Row(verticalAlignment = Alignment.CenterVertically) {
            Escudo(visitor, ancho = escudo)
            Text(
                "vs ",
                style = MaterialTheme.typography.labelSmall,
                color = MaterialTheme.colorScheme.outline,
                modifier = Modifier.padding(start = 8.dp),
            )
            Text(
                visitor ?: "Falta rival",
                style = estilo,
                color = if (visitor == null) MaterialTheme.colorScheme.tertiary else Color.Unspecified,
                maxLines = renglones,
                overflow = TextOverflow.Ellipsis,
            )
        }
    }
}

/** Franja vertical con el color del torneo, para el borde izquierdo de las tarjetas de partido. */
@Composable
fun FranjaTorneo(torneoId: String?, modifier: Modifier = Modifier) {
    Box(
        modifier
            .width(5.dp)
            .background(torneoId?.let { torneoColor(it) } ?: MaterialTheme.colorScheme.outlineVariant),
    )
}
