package com.blacklabs.cantera.admin.ui.components

import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.ime
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.composed
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.layout.positionInWindow
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalView
import kotlin.math.roundToInt

/**
 * Como `imePadding()`, pero solo deja el espacio del teclado que de verdad tapa a este contenido.
 *
 * `imePadding()` suma la altura completa del teclado aunque el contenido ya esté encima de otras
 * barras (la de Guardar, la de navegación de la app). Esas barras quedan detrás del teclado, y su
 * altura se sumaba de más: aparecía un hueco en blanco entre el contenido y el teclado.
 */
fun Modifier.imePaddingVisible(): Modifier = composed {
    val density = LocalDensity.current
    val vista = LocalView.current
    val teclado = WindowInsets.ime.getBottom(density)
    var debajo by remember { mutableIntStateOf(0) }
    val extra = (teclado - debajo).coerceAtLeast(0)
    this
        .onGloballyPositioned { c ->
            val abajo = c.positionInWindow().y + c.size.height
            debajo = (vista.rootView.height - abajo).roundToInt().coerceAtLeast(0)
        }
        .padding(bottom = with(density) { extra.toDp() })
}
