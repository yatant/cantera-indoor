package com.blacklabs.cantera.admin.ui.theme

import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.tween
import androidx.compose.material3.ColorScheme
import androidx.compose.ui.graphics.Color
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Shapes
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import android.content.Context
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import com.blacklabs.cantera.admin.ui.components.Visual
import androidx.compose.ui.unit.dp

private val LightColors = lightColorScheme(
    primary = Rojo600,
    onPrimary = Neutral50,
    primaryContainer = Rojo100,
    onPrimaryContainer = Rojo900,
    secondary = Neutral800,
    onSecondary = Neutral50,
    secondaryContainer = Neutral200,
    onSecondaryContainer = Neutral900,
    tertiary = Amber500,
    tertiaryContainer = Amber100,
    onTertiaryContainer = Amber900,
    error = ErrorClaro,
    background = Neutral50,
    onBackground = Neutral900,
    surface = Neutral50,
    onSurface = Neutral900,
    surfaceVariant = Neutral100,
    onSurfaceVariant = Neutral600,
    surfaceContainerLowest = androidx.compose.ui.graphics.Color.White,
    surfaceContainerLow = androidx.compose.ui.graphics.Color.White,
    surfaceContainer = Neutral100,
    surfaceContainerHigh = Neutral100,
    surfaceContainerHighest = Neutral200,
    outline = Neutral300,
    outlineVariant = Neutral200,
    inverseSurface = Neutral900,
    inverseOnSurface = Neutral50,
)

private val DarkColors = darkColorScheme(
    primary = Rojo500,
    onPrimary = Neutral50,
    primaryContainer = Rojo900,
    onPrimaryContainer = Rojo100,
    secondary = Neutral300,
    onSecondary = Neutral900,
    secondaryContainer = Neutral700,
    onSecondaryContainer = Neutral100,
    tertiary = Amber400,
    tertiaryContainer = Amber900,
    onTertiaryContainer = Amber100,
    error = ErrorOscuro,
    onError = Neutral950,
    background = Neutral950,
    onBackground = Neutral100,
    surface = Neutral950,
    onSurface = Neutral100,
    surfaceVariant = Neutral800,
    onSurfaceVariant = Neutral400,
    surfaceContainerLowest = Neutral950,
    surfaceContainerLow = Neutral900,
    surfaceContainer = Neutral900,
    surfaceContainerHigh = Neutral800,
    surfaceContainerHighest = Neutral700,
    outline = Neutral700,
    outlineVariant = Neutral800,
    inverseSurface = Neutral100,
    inverseOnSurface = Neutral900,
)

private val CanteraShapes = Shapes(
    extraSmall = RoundedCornerShape(8.dp),
    small = RoundedCornerShape(12.dp),
    medium = RoundedCornerShape(20.dp),
    large = RoundedCornerShape(28.dp),
    extraLarge = RoundedCornerShape(36.dp),
)

/**
 * Tema elegido en el menú de cuenta: null (el del teléfono), "dark" o "light". Se guarda en el teléfono.
 * Mismos valores y mismo orden que el panel web (localStorage 'tema', comun/visual.js · siguienteTema).
 */
object PreferenciaTema {
    private const val ARCHIVO = "preferencias"
    private const val CLAVE = "tema"
    var tema by mutableStateOf<String?>(null)
        private set

    fun cargar(contexto: Context) {
        tema = contexto.getSharedPreferences(ARCHIVO, Context.MODE_PRIVATE).getString(CLAVE, null)
    }

    fun cambiar(contexto: Context) {
        tema = Visual.siguienteTema(tema)
        contexto.getSharedPreferences(ARCHIVO, Context.MODE_PRIVATE).edit().putString(CLAVE, tema).apply()
    }

    @Composable
    fun oscuro(): Boolean = when (tema) {
        "dark" -> true
        "light" -> false
        else -> isSystemInDarkTheme()
    }
}

@Composable
fun CanteraTheme(
    darkTheme: Boolean = PreferenciaTema.oscuro(),
    content: @Composable () -> Unit,
) {
    MaterialTheme(
        colorScheme = animarEsquema(if (darkTheme) DarkColors else LightColors),
        typography = CanteraTypography,
        shapes = CanteraShapes,
        content = content,
    )
}

/**
 * Al cambiar de tema los colores principales se funden en 250 ms en vez de cambiar de golpe
 * (mejora 10 del panel web: transición de colores en body, tarjetas y barras).
 */
@Composable
private fun animarEsquema(destino: ColorScheme): ColorScheme {
    @Composable fun a(c: Color, nombre: String) = animateColorAsState(c, tween(250), label = nombre).value
    return destino.copy(
        background = a(destino.background, "background"),
        surface = a(destino.surface, "surface"),
        onSurface = a(destino.onSurface, "onSurface"),
        onBackground = a(destino.onBackground, "onBackground"),
        surfaceContainer = a(destino.surfaceContainer, "surfaceContainer"),
        surfaceContainerLow = a(destino.surfaceContainerLow, "surfaceContainerLow"),
        surfaceContainerHigh = a(destino.surfaceContainerHigh, "surfaceContainerHigh"),
        onSurfaceVariant = a(destino.onSurfaceVariant, "onSurfaceVariant"),
        outlineVariant = a(destino.outlineVariant, "outlineVariant"),
        inverseSurface = a(destino.inverseSurface, "inverseSurface"),
    )
}
