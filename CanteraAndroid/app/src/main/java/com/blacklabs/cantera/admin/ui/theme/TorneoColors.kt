package com.blacklabs.cantera.admin.ui.theme

import androidx.compose.runtime.Composable
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color

/**
 * Color de identidad de cada torneo. Se usa igual en Torneos, Jornada y Partidos
 * para que un mismo torneo se reconozca de un vistazo en toda la app.
 */
private val PaletaTorneos = listOf(
    Color(0xFF6366F1), // indigo
    Color(0xFF10B981), // emerald
    Color(0xFFF59E0B), // amber
    Color(0xFFF43F5E), // rose
    Color(0xFF0EA5E9), // sky
    Color(0xFF8B5CF6), // violet
    Color(0xFF14B8A6), // teal
    Color(0xFFF97316), // orange
    Color(0xFFEC4899), // pink
    Color(0xFF84CC16), // lime
)

/** Asigna colores por orden de id (estable aunque cambie el nombre) para que no se repitan. */
fun coloresDeTorneos(ids: Collection<String>): Map<String, Color> =
    ids.sorted().mapIndexed { i, id -> id to PaletaTorneos[i % PaletaTorneos.size] }.toMap()

val LocalTorneoColores = staticCompositionLocalOf<Map<String, Color>> { emptyMap() }

@Composable
fun torneoColor(torneoId: String): Color =
    LocalTorneoColores.current[torneoId] ?: PaletaTorneos[Math.floorMod(torneoId.hashCode(), PaletaTorneos.size)]
