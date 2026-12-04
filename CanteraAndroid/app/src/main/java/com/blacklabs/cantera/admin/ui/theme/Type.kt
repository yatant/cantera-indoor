package com.blacklabs.cantera.admin.ui.theme

import androidx.compose.material3.Typography
import androidx.compose.ui.text.ExperimentalTextApi
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontVariation
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.sp
import com.blacklabs.cantera.admin.R

/**
 * Tipografía de Cantera: Saira (fuente variable, `res/font`), la misma que la web (`public/css/fuentes.css`).
 * - [Saira]: texto normal (ancho 100 %).
 * - [SairaCondensada]: títulos, marcadores y nombres de equipo (ancho 75 %), como `'Saira Condensed'` en la web.
 */
private val pesos = listOf(
    FontWeight.Normal, FontWeight.Medium, FontWeight.SemiBold,
    FontWeight.Bold, FontWeight.ExtraBold, FontWeight.Black,
)

@OptIn(ExperimentalTextApi::class)
private fun familiaSaira(ancho: Float) = FontFamily(
    pesos.flatMap { peso ->
        listOf(FontStyle.Normal, FontStyle.Italic).map { estilo ->
            Font(
                resId = if (estilo == FontStyle.Italic) R.font.saira_italica else R.font.saira,
                weight = peso,
                style = estilo,
                variationSettings = FontVariation.Settings(peso, estilo, FontVariation.width(ancho)),
            )
        }
    }
)

val Saira = familiaSaira(100f)
val SairaCondensada = familiaSaira(75f)

private val base = Typography()

private fun TextStyle.titulo() = copy(fontFamily = SairaCondensada, fontWeight = FontWeight.Black, fontStyle = FontStyle.Italic)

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
    bodyLarge = base.bodyLarge.copy(fontFamily = Saira),
    bodyMedium = base.bodyMedium.copy(fontFamily = Saira),
    bodySmall = base.bodySmall.copy(fontFamily = Saira),
    labelLarge = base.labelLarge.copy(fontFamily = Saira, fontWeight = FontWeight.Bold),
    labelMedium = base.labelMedium.copy(fontFamily = Saira, fontWeight = FontWeight.Bold),
    labelSmall = base.labelSmall.copy(fontFamily = Saira, fontWeight = FontWeight.Black, letterSpacing = 1.2.sp),
)

/** Estilo para nombres de equipos: condensada, negrita e itálica (como `.team` en la web). */
val TeamNameStyle = TextStyle(fontFamily = SairaCondensada, fontWeight = FontWeight.Black, fontStyle = FontStyle.Italic)
