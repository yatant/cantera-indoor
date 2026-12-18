package com.blacklabs.cantera.admin.ui.components

import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.animateDpAsState
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.runtime.remember
import androidx.compose.ui.draw.drawWithContent
import androidx.compose.ui.graphics.Brush
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp

/**
 * Pestañas de una sección (Tienda, Cobros) en el mismo estilo que el selector de cancha: píldoras
 * sin bordes, la elegida en color sólido. Se desliza de lado si no caben y lleva la elegida a la vista.
 * [soloIcono]: esa opción sale solo con su icono (la etiqueta queda para lectores de pantalla).
 * [compacta]: segunda fila (pestañas de un grupo, como en Tienda): más baja y con la elegida en tono suave.
 */
@Composable
fun <T> PestanasPildora(
    opciones: List<T>,
    seleccionada: T,
    onSelect: (T) -> Unit,
    etiqueta: (T) -> String,
    modifier: Modifier = Modifier,
    icono: ((T) -> ImageVector)? = null,
    soloIcono: (T) -> Boolean = { false },
    compacta: Boolean = false,
) {
    val lista = rememberLazyListState()
    val indice = opciones.indexOf(seleccionada).coerceAtLeast(0)
    LaunchedEffect(indice) {
        val visible = lista.layoutInfo.visibleItemsInfo
        val completo = visible.any { it.index == indice && it.offset >= 0 && it.offset + it.size <= lista.layoutInfo.viewportEndOffset }
        if (!completo) lista.animateScrollToItem((indice - 1).coerceAtLeast(0))
    }
    val acento = LocalAcento.current
    val fondoBarra = MaterialTheme.colorScheme.surface
    LazyRow(
        state = lista,
        contentPadding = PaddingValues(horizontal = 16.dp, vertical = 6.dp),
        horizontalArrangement = Arrangement.spacedBy(6.dp),
        // Las que no caben se desvanecen en la orilla (.pestanas en la web)
        modifier = modifier.fillMaxWidth().drawWithContent {
            drawContent()
            if (lista.canScrollForward) {
                drawRect(Brush.horizontalGradient(listOf(Color.Transparent, fondoBarra), startX = size.width - 28.dp.toPx(), endX = size.width))
            }
            if (lista.canScrollBackward) {
                drawRect(Brush.horizontalGradient(listOf(fondoBarra, Color.Transparent), startX = 0f, endX = 20.dp.toPx()), size = size.copy(width = 20.dp.toPx()))
            }
        },
    ) {
        itemsIndexed(opciones) { _, op ->
            val elegida = op == seleccionada
            val colores = MaterialTheme.colorScheme
            val fondoElegida = if (compacta) colores.secondaryContainer else colores.inverseSurface
            val textoElegida = if (compacta) colores.onSecondaryContainer else colores.inverseOnSurface
            val fondo by animateColorAsState(if (elegida) fondoElegida else Color.Transparent, label = "fondo")
            val texto by animateColorAsState(if (elegida) textoElegida else colores.onSurfaceVariant, label = "texto")
            val sinTexto = icono != null && soloIcono(op)
            val interaccion = remember { MutableInteractionSource() }
            // La elegida flota con sombra; las demás llevan el icono en el acento (mejoras 32–34 del panel web)
            val sombra by animateDpAsState(if (elegida && !compacta) 4.dp else 0.dp, label = "sombra")
            Surface(
                onClick = { onSelect(op) },
                shape = CircleShape,
                color = fondo,
                contentColor = texto,
                shadowElevation = sombra,
                interactionSource = interaccion,
                modifier = Modifier.height(if (compacta) 30.dp else 36.dp).rebote(interaccion).semantics { selected = elegida; role = Role.Tab },
            ) {
                Row(
                    Modifier.padding(start = if (icono != null) 12.dp else 16.dp, end = if (sinTexto) 12.dp else 16.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    icono?.let {
                        Icon(
                            it(op), if (sinTexto) etiqueta(op) else null, Modifier.size(if (compacta) 16.dp else 18.dp),
                            tint = if (elegida) texto else acento,
                        )
                        if (!sinTexto) Spacer(Modifier.width(6.dp))
                    }
                    if (!sinTexto) Text(etiqueta(op), style = if (compacta) MaterialTheme.typography.labelMedium else MaterialTheme.typography.labelLarge)
                }
            }
        }
    }
}
