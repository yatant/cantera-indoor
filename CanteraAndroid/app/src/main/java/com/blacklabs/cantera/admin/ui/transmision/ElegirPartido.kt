package com.blacklabs.cantera.admin.ui.transmision

import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.EventBusy
import androidx.compose.material.icons.filled.Videocam
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.blacklabs.cantera.admin.data.Cancha
import com.blacklabs.cantera.admin.data.Horarios
import com.blacklabs.cantera.admin.data.PartidoSemana
import com.blacklabs.cantera.admin.domain.Transmision
import com.blacklabs.cantera.admin.ui.components.ChipFiltro
import com.blacklabs.cantera.admin.ui.components.EmptyState
import com.blacklabs.cantera.admin.ui.components.Enfrentamiento
import com.blacklabs.cantera.admin.ui.components.FranjaTorneo
import com.blacklabs.cantera.admin.ui.components.LoadingBox
import com.blacklabs.cantera.admin.ui.components.TorneoEtiqueta

/**
 * Primer paso de la transmisión: elegir el partido cuyo marcador va encima del video. Muestra los partidos de la
 * semana de [cancha] con rival y sin finalizar, por día (abre en hoy o el siguiente día con partidos).
 * [partidos] null mientras carga. [elegido]: el actual, si se está cambiando de partido.
 */
@Composable
internal fun ElegirPartido(
    cancha: Cancha,
    partidos: Map<String, PartidoSemana>?,
    elegido: String?,
    onElegir: (PartidoSemana) -> Unit,
    onSinMarcador: () -> Unit,
    onAtras: () -> Unit,
) {
    Surface(Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.surface) {
        Column(Modifier.safeDrawingPadding().padding(horizontal = 16.dp, vertical = 8.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                IconButton(onClick = onAtras, modifier = Modifier.size(48.dp)) {
                    Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Atrás")
                }
                Column(Modifier.weight(1f).padding(start = 8.dp)) {
                    Text("¿Qué partido vas a transmitir?", style = MaterialTheme.typography.titleLarge)
                    Text(
                        "${cancha.nombre} · su marcador va encima del video",
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
                TextButton(onClick = onSinMarcador) { Text("Sin marcador") }
            }
            if (partidos == null) {
                LoadingBox(message = "Cargando partidos…")
                return@Column
            }
            val lista = partidos.values
            val dias = com.blacklabs.cantera.admin.domain.TorneoCorto.diasConPartidos(partidos)
            var dia by rememberSaveable(cancha.id) {
                mutableStateOf(
                    elegido?.let { Horarios.diaDe(it) }
                        ?: Transmision.diaInicial(lista, Horarios.diaDeJuego(partidos.keys), dias),
                )
            }
            Row(
                Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()).padding(vertical = 8.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                dias.forEach { d ->
                    val n = Transmision.partidosDelDia(lista, d).size
                    ChipFiltro(
                        selected = d == dia,
                        onClick = { dia = d },
                        label = { Text(if (n > 0) "$d · $n" else d) },
                    )
                }
            }
            val delDia = Transmision.partidosDelDia(lista, dia)
            if (delDia.isEmpty()) {
                EmptyState(
                    Icons.Default.EventBusy,
                    "No hay partidos por jugar el $dia",
                    subtitle = "Elige otro día, o transmite «Sin marcador».",
                )
                return@Column
            }
            LazyColumn(
                verticalArrangement = Arrangement.spacedBy(10.dp),
                modifier = Modifier.widthIn(max = 720.dp).fillMaxWidth().align(Alignment.CenterHorizontally),
            ) {
                items(delDia, key = { it.key }) { p ->
                    PartidoParaTransmitir(p, esElegido = p.key == elegido, onClick = { onElegir(p) })
                }
                item { Spacer(Modifier.height(16.dp)) }
            }
        }
    }
}

@Composable
private fun PartidoParaTransmitir(p: PartidoSemana, esElegido: Boolean, onClick: () -> Unit) {
    val colores = MaterialTheme.colorScheme
    Card(
        onClick = onClick,
        colors = CardDefaults.cardColors(
            containerColor = if (esElegido) colores.primaryContainer else colores.surfaceContainerLow,
        ),
        modifier = Modifier.fillMaxWidth(),
    ) {
        Row(Modifier.height(IntrinsicSize.Min), verticalAlignment = Alignment.CenterVertically) {
            FranjaTorneo(p.torneoId, Modifier.fillMaxHeight())
            Text(
                p.hora,
                style = MaterialTheme.typography.titleLarge,
                modifier = Modifier.width(88.dp).padding(start = 16.dp),
            )
            Column(Modifier.weight(1f).padding(vertical = 12.dp)) {
                TorneoEtiqueta(p.torneoId, p.nombreTorneo)
                Spacer(Modifier.height(4.dp))
                Enfrentamiento(p.local, p.visitor, grande = true)
            }
            Box(Modifier.padding(horizontal = 16.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Icon(Icons.Default.Videocam, contentDescription = null, tint = colores.primary)
                    Text(
                        if (esElegido) "Transmitiendo este" else "Transmitir",
                        style = MaterialTheme.typography.labelLarge,
                        color = colores.primary,
                        modifier = Modifier.padding(start = 6.dp),
                    )
                }
            }
        }
    }
}
