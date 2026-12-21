package com.blacklabs.cantera.admin.ui.partidos

import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.Undo
import androidx.compose.material.icons.filled.Close
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material.icons.filled.Print
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.blacklabs.cantera.admin.ui.theme.Rojo900
import com.blacklabs.cantera.admin.ui.theme.Red500
import com.blacklabs.cantera.admin.ui.theme.Neutral900
import com.blacklabs.cantera.admin.ui.theme.TeamNameStyle

@Composable
internal fun Scoreboard(
    state: MatchUiState,
    ladoVisible: Lado?,
    onLado: (Lado) -> Unit,
    onClose: () -> Unit,
    onDeshacer: () -> Unit,
    onImprimir: () -> Unit = {},
) {
    val p = state.partido
    Column(
        Modifier
            .fillMaxWidth()
            .background(Brush.verticalGradient(listOf(Rojo900, Neutral900)))
            // Halos de local (azul) y visitante (fucsia) y líneas de cancha muy tenues (.marcador en la web)
            .drawBehind {
                val r = size.height * 0.9f
                drawCircle(Brush.radialGradient(listOf(Color(0x4D0EA5E9), Color.Transparent), Offset(0f, size.height / 2), r), r, Offset(0f, size.height / 2))
                drawCircle(Brush.radialGradient(listOf(Color(0x4DD946EF), Color.Transparent), Offset(size.width, size.height / 2), r), r, Offset(size.width, size.height / 2))
                val linea = Color.White.copy(alpha = 0.07f)
                val m = 10.dp.toPx()
                drawRoundRect(linea, Offset(m, m), Size(size.width - 2 * m, size.height - 2 * m), CornerRadius(12.dp.toPx()), style = Stroke(1.5.dp.toPx()))
                drawLine(linea, Offset(size.width / 2, m), Offset(size.width / 2, size.height - m), 1.5.dp.toPx())
                drawCircle(linea, 45.dp.toPx(), Offset(size.width / 2, size.height / 2), style = Stroke(1.5.dp.toPx()))
            }
            .statusBarsPadding()
            .padding(start = 4.dp, end = 4.dp, bottom = 8.dp),
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            IconButton(onClick = onClose) { Icon(Icons.Default.Close, "Salir", tint = Color.White) }
            Column(Modifier.weight(1f), horizontalAlignment = Alignment.CenterHorizontally) {
                Text(
                    p?.nombreTorneo.orEmpty().uppercase(),
                    style = MaterialTheme.typography.labelSmall,
                    color = Color.White.copy(alpha = 0.7f),
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
                if (state.enVivo) {
                    LivePill()
                } else if (p != null) {
                    Text("${p.dia} · ${p.hora}", style = MaterialTheme.typography.labelMedium, color = Color.White.copy(alpha = 0.5f))
                }
            }
            IconButton(onClick = onImprimir, enabled = p != null) { Icon(Icons.Default.Print, "Imprimir cédula", tint = Color.White) }
            IconButton(onClick = onDeshacer, enabled = state.puedeDeshacer) {
                Icon(
                    Icons.AutoMirrored.Filled.Undo,
                    "Deshacer",
                    tint = if (state.puedeDeshacer) Color.White else Color.White.copy(alpha = 0.25f),
                )
            }
        }
        // Región viva: al cambiar el marcador, TalkBack lo anuncia (aria-live en el panel)
        Row(
            Modifier.fillMaxWidth().padding(horizontal = 8.dp).semantics { liveRegion = LiveRegionMode.Polite },
            verticalAlignment = Alignment.CenterVertically,
        ) {
            EquipoMarcador(
                lado = Lado.Local,
                nombre = p?.local.orEmpty(),
                goles = state.golesLocal,
                faltas = state.faltasEquipo(Lado.Local),
                seleccionado = ladoVisible == Lado.Local,
                seleccionable = ladoVisible != null,
                onClick = { onLado(Lado.Local) },
                modifier = Modifier.weight(1f),
            )
            Text(
                "–",
                style = MaterialTheme.typography.titleLarge,
                color = Color.White.copy(alpha = 0.3f),
                modifier = Modifier.padding(horizontal = 4.dp),
            )
            EquipoMarcador(
                lado = Lado.Visitor,
                nombre = p?.visitor.orEmpty(),
                goles = state.golesVisitor,
                faltas = state.faltasEquipo(Lado.Visitor),
                seleccionado = ladoVisible == Lado.Visitor,
                seleccionable = ladoVisible != null,
                onClick = { onLado(Lado.Visitor) },
                modifier = Modifier.weight(1f),
            )
        }
    }
}

/** Un lado del marcador. En teléfono también sirve para elegir qué equipo se edita. */
@Composable
internal fun EquipoMarcador(
    lado: Lado,
    nombre: String,
    goles: Int,
    faltas: Int,
    seleccionado: Boolean,
    seleccionable: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val color = colorDe(lado)
    val local = lado == Lado.Local
    Surface(
        onClick = onClick,
        enabled = seleccionable,
        shape = MaterialTheme.shapes.medium,
        color = if (seleccionado) color.copy(alpha = 0.14f) else Color.White.copy(alpha = 0.04f),
        border = if (seleccionado) BorderStroke(2.dp, color) else null,
        modifier = modifier,
    ) {
        // Compacto: nombre y faltas a un lado, goles grandes hacia el centro del marcador
        Row(
            Modifier.fillMaxWidth().padding(horizontal = 10.dp, vertical = 6.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            val goleador: @Composable () -> Unit = {
                Text("$goles", style = MaterialTheme.typography.headlineLarge, color = Color.White)
            }
            if (!local) goleador()
            Column(
                Modifier.weight(1f).padding(horizontal = 6.dp),
                horizontalAlignment = if (local) Alignment.Start else Alignment.End,
            ) {
                Text(
                    if (local) "LOCAL" else "VISITANTE",
                    style = MaterialTheme.typography.labelSmall,
                    color = color,
                )
                Text(
                    nombre,
                    style = MaterialTheme.typography.titleSmall.merge(TeamNameStyle),
                    color = Color.White,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
                Text(
                    "$faltas ${if (faltas == 1) "falta" else "faltas"}",
                    style = MaterialTheme.typography.labelSmall.copy(fontWeight = FontWeight.Medium, letterSpacing = 0.sp),
                    color = Color.White.copy(alpha = 0.55f),
                )
            }
            if (local) goleador()
        }
    }
}

@Composable
internal fun LivePill() {
    Surface(color = Red500, shape = CircleShape, modifier = Modifier.padding(top = 2.dp)) {
        Row(Modifier.padding(horizontal = 10.dp, vertical = 3.dp), verticalAlignment = Alignment.CenterVertically) {
            Box(Modifier.size(7.dp).background(Color.White, CircleShape))
            Text("EN VIVO EN TV", style = MaterialTheme.typography.labelSmall, color = Color.White, modifier = Modifier.padding(start = 6.dp))
        }
    }
}

// ---------- Lista de jugadores ----------
