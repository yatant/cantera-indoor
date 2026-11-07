package com.blacklabs.cantera.admin.ui.components

import androidx.compose.animation.animateColorAsState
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
 */
@Composable
fun <T> PestanasPildora(
    opciones: List<T>,
    seleccionada: T,
    onSelect: (T) -> Unit,
    etiqueta: (T) -> String,
    modifier: Modifier = Modifier,
    icono: ((T) -> ImageVector)? = null,
) {
    val lista = rememberLazyListState()
    val indice = opciones.indexOf(seleccionada).coerceAtLeast(0)
    LaunchedEffect(indice) {
        val visible = lista.layoutInfo.visibleItemsInfo
        val completo = visible.any { it.index == indice && it.offset >= 0 && it.offset + it.size <= lista.layoutInfo.viewportEndOffset }
        if (!completo) lista.animateScrollToItem((indice - 1).coerceAtLeast(0))
    }
    LazyRow(
        state = lista,
        contentPadding = PaddingValues(horizontal = 16.dp, vertical = 6.dp),
        horizontalArrangement = Arrangement.spacedBy(6.dp),
        modifier = modifier.fillMaxWidth(),
    ) {
        itemsIndexed(opciones) { _, op ->
            val elegida = op == seleccionada
            val colores = MaterialTheme.colorScheme
            val fondo by animateColorAsState(if (elegida) colores.inverseSurface else Color.Transparent, label = "fondo")
            val texto by animateColorAsState(if (elegida) colores.inverseOnSurface else colores.onSurfaceVariant, label = "texto")
            Surface(
                onClick = { onSelect(op) },
                shape = CircleShape,
                color = fondo,
                contentColor = texto,
                modifier = Modifier.height(36.dp).semantics { selected = elegida; role = Role.Tab },
            ) {
                Row(
                    Modifier.padding(start = if (icono != null) 12.dp else 16.dp, end = 16.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    icono?.let {
                        Icon(it(op), null, Modifier.size(18.dp))
                        Spacer(Modifier.width(6.dp))
                    }
                    Text(etiqueta(op), style = MaterialTheme.typography.labelLarge)
                }
            }
        }
    }
}
