package com.blacklabs.cantera.admin.ui.partidos

import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.clearAndSetSemantics
import com.blacklabs.cantera.admin.domain.Interaccion
import com.blacklabs.cantera.admin.ui.components.Vibracion
import com.blacklabs.cantera.admin.ui.components.rememberVibrar
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.PersonAdd
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import com.blacklabs.cantera.admin.ui.theme.Neutral700
import com.blacklabs.cantera.admin.ui.theme.Neutral300
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.scale
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.blacklabs.cantera.admin.ui.theme.Red500
import com.blacklabs.cantera.admin.ui.theme.TeamNameStyle
import com.blacklabs.cantera.admin.ui.theme.Yellow400
import com.blacklabs.cantera.admin.ui.components.AltoBotonGrande
import androidx.compose.runtime.getValue
import androidx.compose.runtime.setValue

@Composable
internal fun ListaJugadores(
    lado: Lado,
    jugadores: List<JugadorPartido>,
    vm: MatchViewModel,
    onAbrir: (Int) -> Unit,
    onAgregar: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val vibrar = rememberVibrar()
    LazyColumn(
        modifier.fillMaxSize(),
        contentPadding = PaddingValues(12.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        if (jugadores.isEmpty()) {
            item {
                Text(
                    "Este equipo no tiene jugadores registrados. Agrégalos con el botón de abajo.",
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    textAlign = TextAlign.Center,
                    modifier = Modifier.fillMaxWidth().padding(vertical = 24.dp),
                )
            }
        }
        // Primero los que vinieron, luego los ausentes; cada grupo conserva el orden de la plantilla.
        // Se guarda el índice original porque el ViewModel edita por posición.
        val (presentes, ausentes) = jugadores.withIndex().partition { it.value.asistencia }
        val fila: LazyListScope.(IndexedValue<JugadorPartido>) -> Unit = { (i, jugador) ->
            item(key = "$i-${jugador.nombre}") {
                JugadorFila(
                    jugador = jugador,
                    color = colorDe(lado),
                    onAbrir = { onAbrir(i) },
                    onAsistencia = { vm.toggleAsistencia(lado, i) },
                    onGol = { vibrar(Vibracion.OK); vm.cambiarStat(lado, i, Stat.Goles, 1) },
                    onFalta = { vibrar(Vibracion.TOQUE); vm.cambiarStat(lado, i, Stat.Faltas, 1) },
                    modifier = Modifier.animateItem(),
                )
            }
        }
        if (presentes.isNotEmpty()) {
            item(key = "titulo-presentes") { TituloGrupo("Vinieron · ${presentes.size}", Modifier.animateItem()) }
            presentes.forEach { fila(it) }
        }
        if (ausentes.isNotEmpty()) {
            item(key = "titulo-ausentes") { TituloGrupo("No vinieron · ${ausentes.size}", Modifier.animateItem()) }
            ausentes.forEach { fila(it) }
        }
        item {
            OutlinedButton(
                onClick = onAgregar,
                modifier = Modifier.fillMaxWidth().height(AltoBotonGrande).padding(top = 4.dp),
            ) {
                Icon(Icons.Default.PersonAdd, null, Modifier.size(20.dp))
                Spacer(Modifier.width(8.dp))
                Text("Agregar jugador")
            }
        }
    }
}

@Composable
internal fun TituloGrupo(texto: String, modifier: Modifier = Modifier) {
    Text(
        texto.uppercase(),
        style = MaterialTheme.typography.labelSmall,
        color = Color.White.copy(alpha = 0.5f),
        modifier = modifier.padding(start = 4.dp, top = 4.dp),
    )
}

@Composable
internal fun JugadorFila(
    jugador: JugadorPartido,
    color: Color,
    onAbrir: () -> Unit,
    onAsistencia: () -> Unit,
    onGol: () -> Unit,
    onFalta: () -> Unit,
    modifier: Modifier = Modifier,
) {
    val expulsado = jugador.rojas > 0
    Surface(
        shape = MaterialTheme.shapes.medium,
        color = MaterialTheme.colorScheme.surfaceContainer,
        border = if (expulsado || jugador.suspendido) BorderStroke(1.dp, Red500.copy(alpha = 0.6f)) else null,
        modifier = modifier.fillMaxWidth(),
    ) {
        Row(Modifier.padding(8.dp), verticalAlignment = Alignment.CenterVertically) {
            Column(
                Modifier
                    .weight(1f)
                    .clip(MaterialTheme.shapes.small)
                    .clickable(onClick = onAbrir)
                    .padding(horizontal = 8.dp, vertical = 10.dp),
            ) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(
                        jugador.nombre,
                        style = MaterialTheme.typography.titleMedium.merge(TeamNameStyle),
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.weight(1f, fill = false).alpha(if (jugador.asistencia) 1f else 0.5f),
                    )
                    // Las tarjetas se dibujan en color y TalkBack las lee en palabras («2 amarillas y roja»)
                    if (jugador.amarillas > 0 || expulsado) {
                        val tarjetas = Interaccion.textoTarjetas(jugador.amarillas, jugador.rojas)
                        Row(Modifier.clearAndSetSemantics { contentDescription = tarjetas }) {
                            repeat(jugador.amarillas) { MarcaTarjeta(Yellow400) }
                            if (expulsado) MarcaTarjeta(Red500)
                        }
                    }
                }
                Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.padding(top = 4.dp)) {
                    // Asistencia a la mano, sin abrir las opciones del jugador
                    Switch(
                        checked = jugador.asistencia,
                        onCheckedChange = { onAsistencia() },
                        // Apagado con borde y riel visibles para que se lea como switch sobre fondo oscuro
                        colors = SwitchDefaults.colors(
                            checkedThumbColor = Color.White,
                            checkedTrackColor = color,
                            checkedBorderColor = color,
                            uncheckedThumbColor = Neutral300,
                            uncheckedTrackColor = Neutral700,
                            uncheckedBorderColor = Neutral300,
                        ),
                        // Tamaño completo (área táctil de 48 dp) y con nombre para TalkBack
                        modifier = Modifier.semantics { contentDescription = "Vino ${jugador.nombre}" },
                    )
                    Text(
                        when {
                            expulsado -> "Expulsado"
                            jugador.suspension != null -> jugador.suspension
                            jugador.refuerzo -> "Refuerzo · más opciones"
                            else -> "Más opciones"
                        },
                        style = MaterialTheme.typography.bodySmall,
                        color = when {
                            expulsado || jugador.suspendido -> Red500
                            jugador.refuerzo -> MaterialTheme.colorScheme.tertiary
                            else -> MaterialTheme.colorScheme.onSurfaceVariant
                        },
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.padding(start = 6.dp),
                    )
                }
            }
            BotonSumar(
                valor = jugador.faltas,
                etiqueta = "FALTA",
                descripcion = Interaccion.etiquetaSumar("falta", jugador.nombre, jugador.faltas),
                fondo = MaterialTheme.colorScheme.surfaceContainerHighest,
                texto = Color.White,
                onClick = onFalta,
            )
            Spacer(Modifier.width(8.dp))
            BotonSumar(
                valor = jugador.goles,
                etiqueta = "GOL",
                descripcion = Interaccion.etiquetaSumar("gol", jugador.nombre, jugador.goles),
                fondo = color.copy(alpha = 0.2f),
                texto = color,
                onClick = onGol,
            )
        }
    }
}

/**
 * Botón grande que suma 1 y muestra el total actual: 76×72 dp para tocarlo con el pulgar sin mirar. TalkBack lee
 * [descripcion] («Sumar gol a JUAN. Lleva 2»). Espejo de `.contador` en el marcador del panel.
 */
@Composable
internal fun BotonSumar(valor: Int, etiqueta: String, fondo: Color, texto: Color, onClick: () -> Unit, descripcion: String? = null) {
    Surface(
        onClick = onClick,
        shape = MaterialTheme.shapes.small,
        color = fondo,
        contentColor = texto,
        modifier = Modifier.size(width = 76.dp, height = 72.dp)
            .then(if (descripcion != null) Modifier.clearAndSetSemantics { contentDescription = descripcion; role = Role.Button } else Modifier),
    ) {
        Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center) {
            Text("$valor", style = MaterialTheme.typography.headlineSmall)
            Text("+ $etiqueta", style = MaterialTheme.typography.labelSmall)
        }
    }
}

@Composable
internal fun MarcaTarjeta(color: Color) {
    Box(
        Modifier
            .padding(start = 6.dp)
            .size(width = 12.dp, height = 17.dp)
            .background(color, RoundedCornerShape(2.dp)),
    )
}

// ---------- Opciones de un jugador ----------
