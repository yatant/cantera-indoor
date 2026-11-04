package com.blacklabs.cantera.admin.ui.theme

import androidx.compose.material3.Typography
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.sp

private val base = Typography()

/** Tipografía: títulos gruesos e itálicos, como el estilo de la web. */
val CanteraTypography = Typography(
    displayLarge = base.displayLarge.copy(fontWeight = FontWeight.Black, fontStyle = FontStyle.Italic),
    displayMedium = base.displayMedium.copy(fontWeight = FontWeight.Black, fontStyle = FontStyle.Italic),
    displaySmall = base.displaySmall.copy(fontWeight = FontWeight.Black, fontStyle = FontStyle.Italic),
    headlineLarge = base.headlineLarge.copy(fontWeight = FontWeight.Black, fontStyle = FontStyle.Italic, letterSpacing = (-0.5).sp),
    headlineMedium = base.headlineMedium.copy(fontWeight = FontWeight.Black, fontStyle = FontStyle.Italic, letterSpacing = (-0.5).sp),
    headlineSmall = base.headlineSmall.copy(fontWeight = FontWeight.Black, fontStyle = FontStyle.Italic),
    titleLarge = base.titleLarge.copy(fontWeight = FontWeight.ExtraBold),
    titleMedium = base.titleMedium.copy(fontWeight = FontWeight.Bold),
    titleSmall = base.titleSmall.copy(fontWeight = FontWeight.Bold),
    labelLarge = base.labelLarge.copy(fontWeight = FontWeight.Bold),
    labelMedium = base.labelMedium.copy(fontWeight = FontWeight.Bold),
    labelSmall = base.labelSmall.copy(fontWeight = FontWeight.Black, letterSpacing = 1.2.sp),
)

/** Estilo para nombres de equipos: mayúsculas, negrita e itálica. */
val TeamNameStyle = TextStyle(fontWeight = FontWeight.Black, fontStyle = FontStyle.Italic)
