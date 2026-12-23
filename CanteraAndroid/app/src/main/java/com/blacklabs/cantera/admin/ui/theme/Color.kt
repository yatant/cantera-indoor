package com.blacklabs.cantera.admin.ui.theme

import androidx.compose.ui.graphics.Color

// Paleta de marca, tomada del logo de La Cantera Indoor: grises neutros y el rojo del escudo.
// Es la misma que usa la web (public/css/cantera.css). Cambia aquí los colores de marca.
val Neutral50 = Color(0xFFFAFAF9)
val Neutral100 = Color(0xFFF3F2F1)
val Neutral200 = Color(0xFFE7E4E2)
val Neutral300 = Color(0xFFD4D2D0)
val Neutral400 = Color(0xFFA3A19F)
val Neutral500 = Color(0xFF737170)
/** Texto secundario del tema claro (mismo gris que --text-3 de la web): AA sobre Neutral100. */
val Neutral600 = Color(0xFF6B6966)
val Neutral700 = Color(0xFF3F3E3D)
val Neutral800 = Color(0xFF262626)
val Neutral900 = Color(0xFF171717)
val Neutral950 = Color(0xFF0A0A0A)

val Rojo100 = Color(0xFFFDE3E3)
val Rojo200 = Color(0xFFFBC5C6)
val Rojo300 = Color(0xFFF59A9C)
val Rojo500 = Color(0xFFF0484C)
/** Rojo del logo. */
val Rojo600 = Color(0xFFD22A2D)
/**
 * Relleno de botones y píldoras con texto blanco (`--primary-fill` de la web), en los dos temas. El `primary` del tema
 * oscuro ([Rojo500]) está hecho para texto e íconos rojos sobre fondo oscuro: blanco encima no llega a AA.
 */
val RellenoPrimario = Rojo600
val Rojo900 = Color(0xFF5C0F11)

// Errores: un rojo más oscuro / más pálido que el de marca, para no confundirse con los botones.
val ErrorClaro = Color(0xFFA51D1D)
val ErrorOscuro = Color(0xFFFFB4AB)

val Emerald500 = Color(0xFF10B981)
val Emerald100 = Color(0xFFD1FAE5)
/** Texto sobre Emerald100 (estado "pagado" / "activo"). */
val Emerald700 = Color(0xFF047857)
val Amber400 = Color(0xFFFBBF24)
val Amber500 = Color(0xFFF59E0B)
val Amber100 = Color(0xFFFEF3C7)
val Red500 = Color(0xFFEF4444)
val Yellow400 = Color(0xFFFACC15)
val Amber900 = Color(0xFF78350F)
