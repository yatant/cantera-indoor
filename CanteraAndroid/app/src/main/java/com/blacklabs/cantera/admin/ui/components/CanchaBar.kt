package com.blacklabs.cantera.admin.ui.components

import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateDpAsState
import androidx.compose.animation.core.spring
import androidx.compose.foundation.background
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBars
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.dp
import com.blacklabs.cantera.admin.data.Cancha
import com.blacklabs.cantera.admin.data.Canchas
import com.blacklabs.cantera.admin.ui.theme.TeamNameStyle

/** Cancha elegida en el panel; Torneos, Jornada y Partidos muestran solo lo de esta cancha. */
val LocalCancha = staticCompositionLocalOf { Canchas.rapido }

/**
 * Selector de cancha arriba del panel: una píldora con la cancha elegida en color sólido que se
 * desliza. Mismo fondo que la barra superior de cada pantalla y la tipografía de los títulos.
 * Ocupa también el espacio de la barra de estado.
 */
@Composable
fun CanchaBar(seleccionada: Cancha, onSelect: (Cancha) -> Unit, modifier: Modifier = Modifier) {
    val colores = MaterialTheme.colorScheme
    val canchas = Canchas.todas
    val indice = canchas.indexOf(seleccionada).coerceAtLeast(0)
    Surface(color = colores.surface, modifier = modifier.fillMaxWidth()) {
        Box(
            Modifier.windowInsetsPadding(WindowInsets.statusBars).padding(start = 16.dp, end = 16.dp, top = 8.dp, bottom = 4.dp),
            contentAlignment = Alignment.Center,
        ) {
            BoxWithConstraints(
                Modifier
                    .widthIn(max = 480.dp)
                    .fillMaxWidth()
                    .height(40.dp)
                    .clip(CircleShape)
                    .background(colores.surfaceContainerHigh)
                    .padding(3.dp),
            ) {
                val ancho = maxWidth / canchas.size
                val x by animateDpAsState(
                    ancho * indice,
                    spring(dampingRatio = Spring.DampingRatioLowBouncy, stiffness = Spring.StiffnessMediumLow),
                    label = "indicador",
                )
                // Indicador
                Box(
                    Modifier.offset(x = x).width(ancho).fillMaxHeight()
                        .clip(CircleShape).background(colores.inverseSurface),
                )
                Row(Modifier.fillMaxWidth().fillMaxHeight().selectableGroup()) {
                    canchas.forEach { cancha ->
                        val elegida = cancha == seleccionada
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
                                    onClick = { onSelect(cancha) },
                                    role = Role.Tab,
                                    interactionSource = remember { MutableInteractionSource() },
                                    indication = null,
                                ),
                            contentAlignment = Alignment.Center,
                        ) {
                            Text(
                                cancha.corto.uppercase(),
                                style = MaterialTheme.typography.labelLarge.merge(TeamNameStyle),
                                color = color,
                            )
                        }
                    }
                }
            }
        }
    }
}
