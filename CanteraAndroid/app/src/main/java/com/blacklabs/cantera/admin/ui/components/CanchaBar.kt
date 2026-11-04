package com.blacklabs.cantera.admin.ui.components

import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBars
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.SegmentedButton
import androidx.compose.material3.SegmentedButtonDefaults
import androidx.compose.material3.SingleChoiceSegmentedButtonRow
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.blacklabs.cantera.admin.data.Cancha
import com.blacklabs.cantera.admin.data.Canchas
import androidx.compose.foundation.layout.Box

/** Cancha elegida en el panel; Torneos, Jornada y Partidos muestran solo lo de esta cancha. */
val LocalCancha = staticCompositionLocalOf { Canchas.rapido }

/** Selector de cancha arriba del panel. Ocupa también el espacio de la barra de estado. */
@Composable
fun CanchaBar(seleccionada: Cancha, onSelect: (Cancha) -> Unit, modifier: Modifier = Modifier) {
    Surface(color = MaterialTheme.colorScheme.surfaceContainer, modifier = modifier.fillMaxWidth()) {
        Box(
            Modifier.windowInsetsPadding(WindowInsets.statusBars).padding(horizontal = 16.dp, vertical = 8.dp),
            contentAlignment = Alignment.Center,
        ) {
            SingleChoiceSegmentedButtonRow(Modifier.widthIn(max = 560.dp).fillMaxWidth()) {
                Canchas.todas.forEachIndexed { i, cancha ->
                    SegmentedButton(
                        selected = cancha == seleccionada,
                        onClick = { onSelect(cancha) },
                        shape = SegmentedButtonDefaults.itemShape(i, Canchas.todas.size),
                        label = { Text(cancha.corto.uppercase(), style = MaterialTheme.typography.labelLarge) },
                    )
                }
            }
        }
    }
}
