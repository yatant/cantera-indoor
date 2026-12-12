package com.blacklabs.cantera.admin.ui.theme

import androidx.compose.material3.Typography
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.sp
import com.blacklabs.cantera.admin.R

/**
 * Tipografía de Cantera: Saira, la misma que la web (`public/css/fuentes.css`).
 * - [Saira]: texto normal (ancho 100 %).
 * - [SairaCondensada]: títulos, marcadores y nombres de equipo (ancho 75 %), como `'Saira Condensed'` en la web.
 *
 * Van archivos fijos por peso (`res/font/saira[_condensada]_<peso>[_italica].ttf`), sacados de la fuente
 * variable: algunos teléfonos (p. ej. Xiaomi con Android 16) ignoran los ajustes de la fuente variable y
 * pintaban todo con su peso por omisión, 100 (Thin), casi invisible.
 */
private fun familia(vararg archivos: Pair<Pair<FontWeight, FontStyle>, Int>) =
    FontFamily(archivos.map { (pesoEstilo, res) -> Font(res, pesoEstilo.first, pesoEstilo.second) })

private val N = FontStyle.Normal
private val I = FontStyle.Italic

val Saira = familia(
    (FontWeight.Normal to N) to R.font.saira_400, (FontWeight.Normal to I) to R.font.saira_400_italica,
    (FontWeight.Medium to N) to R.font.saira_500, (FontWeight.Medium to I) to R.font.saira_500_italica,
    (FontWeight.SemiBold to N) to R.font.saira_600, (FontWeight.SemiBold to I) to R.font.saira_600_italica,
    (FontWeight.Bold to N) to R.font.saira_700, (FontWeight.Bold to I) to R.font.saira_700_italica,
    (FontWeight.ExtraBold to N) to R.font.saira_800, (FontWeight.ExtraBold to I) to R.font.saira_800_italica,
    (FontWeight.Black to N) to R.font.saira_900, (FontWeight.Black to I) to R.font.saira_900_italica,
)

val SairaCondensada = familia(
    (FontWeight.Normal to N) to R.font.saira_condensada_400, (FontWeight.Normal to I) to R.font.saira_condensada_400_italica,
    (FontWeight.Medium to N) to R.font.saira_condensada_500, (FontWeight.Medium to I) to R.font.saira_condensada_500_italica,
    (FontWeight.SemiBold to N) to R.font.saira_condensada_600, (FontWeight.SemiBold to I) to R.font.saira_condensada_600_italica,
    (FontWeight.Bold to N) to R.font.saira_condensada_700, (FontWeight.Bold to I) to R.font.saira_condensada_700_italica,
    (FontWeight.ExtraBold to N) to R.font.saira_condensada_800, (FontWeight.ExtraBold to I) to R.font.saira_condensada_800_italica,
    (FontWeight.Black to N) to R.font.saira_condensada_900, (FontWeight.Black to I) to R.font.saira_condensada_900_italica,
)

private val base = Typography()

private fun TextStyle.titulo() = copy(fontFamily = SairaCondensada, fontWeight = FontWeight.Black, fontStyle = FontStyle.Italic)

/** Números del mismo ancho (montos, marcadores y tablas alineados), como `font-variant-numeric: tabular-nums` en la web. */
private fun Typography.numerosAlineados() = Typography(
    displayLarge = displayLarge.copy(fontFeatureSettings = "tnum"), displayMedium = displayMedium.copy(fontFeatureSettings = "tnum"),
    displaySmall = displaySmall.copy(fontFeatureSettings = "tnum"), headlineLarge = headlineLarge.copy(fontFeatureSettings = "tnum"),
    headlineMedium = headlineMedium.copy(fontFeatureSettings = "tnum"), headlineSmall = headlineSmall.copy(fontFeatureSettings = "tnum"),
    titleLarge = titleLarge.copy(fontFeatureSettings = "tnum"), titleMedium = titleMedium.copy(fontFeatureSettings = "tnum"),
    titleSmall = titleSmall.copy(fontFeatureSettings = "tnum"), bodyLarge = bodyLarge.copy(fontFeatureSettings = "tnum"),
    bodyMedium = bodyMedium.copy(fontFeatureSettings = "tnum"), bodySmall = bodySmall.copy(fontFeatureSettings = "tnum"),
    labelLarge = labelLarge.copy(fontFeatureSettings = "tnum"), labelMedium = labelMedium.copy(fontFeatureSettings = "tnum"),
    labelSmall = labelSmall.copy(fontFeatureSettings = "tnum"),
)

/** Tipografía: títulos condensados, gruesos e itálicos, como el estilo de la web. */
val CanteraTypography = Typography(
    displayLarge = base.displayLarge.titulo(),
    displayMedium = base.displayMedium.titulo(),
    displaySmall = base.displaySmall.titulo(),
    headlineLarge = base.headlineLarge.titulo(),
    headlineMedium = base.headlineMedium.titulo(),
    headlineSmall = base.headlineSmall.titulo(),
    titleLarge = base.titleLarge.copy(fontFamily = Saira, fontWeight = FontWeight.ExtraBold),
    titleMedium = base.titleMedium.copy(fontFamily = Saira, fontWeight = FontWeight.Bold),
    titleSmall = base.titleSmall.copy(fontFamily = Saira, fontWeight = FontWeight.Bold),
    // El texto normal va en peso medio (500): en pantalla de teléfono el 400 de Saira se ve delgado.
    bodyLarge = base.bodyLarge.copy(fontFamily = Saira, fontWeight = FontWeight.Medium),
    bodyMedium = base.bodyMedium.copy(fontFamily = Saira, fontWeight = FontWeight.Medium),
    bodySmall = base.bodySmall.copy(fontFamily = Saira, fontWeight = FontWeight.Medium),
    labelLarge = base.labelLarge.copy(fontFamily = Saira, fontWeight = FontWeight.Bold),
    labelMedium = base.labelMedium.copy(fontFamily = Saira, fontWeight = FontWeight.Bold),
    labelSmall = base.labelSmall.copy(fontFamily = Saira, fontWeight = FontWeight.Black, letterSpacing = 1.2.sp),
).numerosAlineados()

/** Estilo para nombres de equipos: condensada, negrita e itálica (como `.team` en la web). */
val TeamNameStyle = TextStyle(fontFamily = SairaCondensada, fontWeight = FontWeight.Black, fontStyle = FontStyle.Italic)
