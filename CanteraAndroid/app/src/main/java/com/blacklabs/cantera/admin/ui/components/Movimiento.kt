package com.blacklabs.cantera.admin.ui.components

import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.foundation.interaction.InteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.lerp

/*
 * Color y movimiento compartidos por los controles de la app.
 * Espejo del panel web: --acento y las curvas --curva / --curva-rebote en public/css/admin.css
 * («Cien mejoras visuales»).
 */

/** Color de acento de la sección abierta (Visual.colorSeccion). Lo pone AdminApp; gris fuera de una sección. */
val LocalAcento = staticCompositionLocalOf { Color(0xFF737373) }

/** Acento de una sección por su id ("torneos", "tienda"…), como Color de Compose. */
fun colorDeSeccion(id: String?): Color = Color(0xFF000000 or Visual.colorSeccion(id))

/** Mezcla [otro] sobre este color en la proporción [cuanto] (como color-mix de la web). */
fun Color.mezcla(otro: Color, cuanto: Float): Color = lerp(this, otro, cuanto)

/** Resorte con rebote corto: el mismo «--curva-rebote» del panel web. */
fun <T> resorteRebote() = spring<T>(dampingRatio = 0.55f, stiffness = Spring.StiffnessMediumLow)

/**
 * Se hunde un poco al presionar y regresa con rebote (mejora 14 del panel: `.btn:active { scale(.96) }`).
 * Úsalo con el mismo [interaccion] que el control para que siga al dedo.
 */
@Composable
fun Modifier.rebote(interaccion: InteractionSource, escala: Float = 0.96f): Modifier {
    val presionado by interaccion.collectIsPressedAsState()
    val s by animateFloatAsState(if (presionado) escala else 1f, resorteRebote(), label = "rebote")
    return graphicsLayer { scaleX = s; scaleY = s }
}
