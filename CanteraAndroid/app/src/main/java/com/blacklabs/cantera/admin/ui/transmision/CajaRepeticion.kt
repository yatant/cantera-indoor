package com.blacklabs.cantera.admin.ui.transmision

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Replay
import androidx.compose.material.icons.filled.Videocam
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.blacklabs.cantera.admin.domain.MemoriaRepeticion
import com.blacklabs.cantera.admin.ui.components.BotonPrincipal
import com.blacklabs.cantera.admin.ui.components.ControlSegmentado
import com.blacklabs.cantera.admin.ui.theme.RellenoPrimario

/**
 * Caja «Repetición» del panel de controles: cuántos segundos repetir (10, 15 o 20), si va en cámara lenta y el
 * botón para repetir. Mientras se ve la repetición, una etiqueta roja y «Volver a la cámara». Solo se puede al aire
 * y unos segundos después de empezar (antes no hay video guardado).
 */
@Composable
internal fun CajaRepeticion(info: InfoTransmision, onRepetir: (segundos: Int, lenta: Boolean) -> Unit, onCortar: () -> Unit) {
    var segundos by rememberSaveable { mutableIntStateOf(MemoriaRepeticion.DURACION_S) }
    var lenta by rememberSaveable { mutableStateOf(true) }
    if (info.repitiendo) {
        Row(
            Modifier.fillMaxWidth().background(RellenoPrimario, RoundedCornerShape(16.dp)).padding(horizontal = 14.dp, vertical = 10.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Icon(Icons.Default.Replay, null, Modifier.size(20.dp), tint = Color.White)
            Spacer(Modifier.width(8.dp))
            Text(
                if (info.repeticionLenta) "Al aire: repetición lenta" else "Al aire: repetición",
                color = Color.White,
                fontWeight = FontWeight.Bold,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
                modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite },
            )
        }
        BotonTonal(Icons.Default.Videocam, "Volver a la cámara", onCortar, Modifier.fillMaxWidth())
        return
    }
    // Cuántos segundos hacia atrás
    ControlSegmentado(
        opciones = MemoriaRepeticion.DURACIONES,
        seleccionada = segundos,
        onSelect = { segundos = it },
        etiqueta = { "$it s" },
        modifier = Modifier.fillMaxWidth(),
    )
    BotonPrincipal(
        onClick = { onRepetir(segundos, lenta) },
        enabled = info.repeticionLista,
        modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp),
    ) {
        Icon(Icons.Default.Replay, null, Modifier.size(20.dp), tint = Color.White)
        Spacer(Modifier.width(6.dp))
        TextoBoton("Repetir $segundos s", color = Color.White, fontWeight = FontWeight.Bold)
    }
    Row(
        Modifier.fillMaxWidth().heightIn(min = 48.dp).toggleable(lenta, role = Role.Switch) { lenta = it },
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Text("Cámara lenta", Modifier.weight(1f), style = MaterialTheme.typography.bodyLarge)
        Switch(checked = lenta, onCheckedChange = null)
    }
    Text(
        when {
            !info.repeticionLista -> "Se puede unos segundos después de iniciar la transmisión."
            lenta -> "En cámara lenta dura el doble: $segundos s se ven en ${segundos * 2} s."
            else -> "La jugada se ve en grande y la cámara en vivo en una pantallita."
        },
        style = MaterialTheme.typography.bodySmall,
        color = MaterialTheme.colorScheme.onSurfaceVariant,
    )
}
