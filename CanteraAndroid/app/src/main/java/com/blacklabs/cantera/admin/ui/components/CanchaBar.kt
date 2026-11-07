package com.blacklabs.cantera.admin.ui.components

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBars
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.runtime.Composable
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.blacklabs.cantera.admin.data.Cancha
import com.blacklabs.cantera.admin.data.Canchas

/** Cancha elegida en el panel; Torneos, Jornada y Partidos muestran solo lo de esta cancha. */
val LocalCancha = staticCompositionLocalOf { Canchas.rapido }

/**
 * Selector de cancha arriba del panel: un [ControlSegmentado] con la tipografía de los títulos.
 * Mismo fondo que la barra superior de cada pantalla. Ocupa también el espacio de la barra de estado.
 */
@Composable
fun CanchaBar(seleccionada: Cancha, onSelect: (Cancha) -> Unit, modifier: Modifier = Modifier) {
    Surface(color = MaterialTheme.colorScheme.surface, modifier = modifier.fillMaxWidth()) {
        Box(
            Modifier.windowInsetsPadding(WindowInsets.statusBars).padding(start = 16.dp, end = 16.dp, top = 8.dp, bottom = 4.dp),
            contentAlignment = Alignment.Center,
        ) {
            ControlSegmentado(
                opciones = Canchas.todas,
                seleccionada = seleccionada,
                onSelect = onSelect,
                etiqueta = { it.corto },
                estiloEquipo = true,
                modifier = Modifier.widthIn(max = 480.dp),
            )
        }
    }
}
