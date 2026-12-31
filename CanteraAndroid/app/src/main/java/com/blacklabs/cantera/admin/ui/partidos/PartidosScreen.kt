package com.blacklabs.cantera.admin.ui.partidos

import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import com.blacklabs.cantera.admin.domain.TorneoCorto
import com.blacklabs.cantera.admin.ui.components.LocalAcento
import com.blacklabs.cantera.admin.ui.components.mezcla
import com.blacklabs.cantera.admin.data.Cancha
import com.blacklabs.cantera.admin.data.Canchas
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.grid.GridItemSpan
import androidx.compose.material.icons.filled.Scoreboard
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowForward
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.EventBusy
import androidx.compose.material.icons.filled.Lock
import androidx.compose.material.icons.filled.CalendarMonth
import androidx.compose.material.icons.filled.CloudUpload
import androidx.compose.material.icons.filled.EditCalendar
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.Surface
import com.blacklabs.cantera.admin.ui.components.DayStrip
import com.blacklabs.cantera.admin.ui.components.DiaResumen
import com.blacklabs.cantera.admin.ui.components.DiasPager
import com.blacklabs.cantera.admin.ui.components.Enfrentamiento
import com.blacklabs.cantera.admin.ui.components.FranjaTorneo
import com.blacklabs.cantera.admin.ui.components.TorneoEtiqueta
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.unit.dp
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.viewModel
import com.blacklabs.cantera.admin.data.CanteraRepository
import com.blacklabs.cantera.admin.data.Horarios
import com.blacklabs.cantera.admin.data.PartidoSemana
import com.blacklabs.cantera.admin.ui.components.AccountMenu
import com.blacklabs.cantera.admin.ui.components.EmptyState
import com.blacklabs.cantera.admin.ui.components.LoadingBox
import com.blacklabs.cantera.admin.ui.components.Pill
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.catch
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.stateIn
import com.blacklabs.cantera.admin.ui.components.BarraSuperior
import androidx.compose.material3.IconButton
import androidx.compose.material.icons.filled.Videocam
import androidx.compose.runtime.getValue

/** Partidos publicados de una cancha; hay una instancia por cancha. */
class PartidosViewModel(
    cancha: Cancha = Canchas.rapido,
    repo: CanteraRepository = CanteraRepository.instance,
) : ViewModel() {
    val semanaId = Horarios.semanaId()

    /** null mientras carga. */
    val partidos = repo.jornada(semanaId, cancha)
        .map<Map<String, PartidoSemana>, Map<String, PartidoSemana>?> { it }
        .catch { emit(emptyMap()) }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), null)
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun PartidosScreen(
    onLogout: () -> Unit,
    dia: String,
    onDiaChange: (String) -> Unit,
    /** Cambios hechos en Jornada que aún no se publican (aquí solo se ve lo publicado). */
    cambiosSinPublicar: Int,
    onIrAJornada: (slotKey: String?) -> Unit,
    onOpenMatch: (String) -> Unit,
    /** Abre la consola para transmitir en vivo a Facebook o YouTube (solo en la app, sin espejo en la web). */
    onTransmitir: (() -> Unit)? = null,
    /** Admin: puede ir a Jornada a programar. El árbitro solo ve y abre los partidos. */
    puedeProgramar: Boolean = true,
    vm: PartidosViewModel = viewModel(),
) {
    val partidos by vm.partidos.collectAsStateWithLifecycle()

    Scaffold(
        topBar = {
            BarraSuperior(
                titulo = "Partidos",
                subtitulo = "Semana ${vm.semanaId} · marcador y resultados",
            ) {
                if (onTransmitir != null) {
                    IconButton(onClick = onTransmitir) {
                        Icon(Icons.Default.Videocam, contentDescription = "Transmitir en vivo")
                    }
                }
                AccountMenu(onLogout)
            }
        },
    ) { padding ->
        val lista = partidos
        if (lista == null) {
            LoadingBox(Modifier.padding(padding))
            return@Scaffold
        }
        val dias = TorneoCorto.diasConPartidos(lista)
        val diaVista = dia.takeIf { it in dias } ?: dias.first()
        val resumen = dias.associateWith { d ->
            val delDia = lista.values.filter { it.dia == d }
            DiaResumen(delDia.count { it.finalizado }, delDia.size, alerta = delDia.any { it.visitor == null })
        }

        Column(Modifier.fillMaxSize().padding(padding)) {
            AnimatedVisibility(visible = puedeProgramar && cambiosSinPublicar > 0) {
                AvisoSinPublicar(cambiosSinPublicar, onIrAJornada = { onIrAJornada(null) })
            }
            DayStrip(seleccionado = diaVista, resumen = resumen, onSelect = onDiaChange, dias = dias)
            DiasPager(dia = diaVista, onDiaChange = onDiaChange, modifier = Modifier.fillMaxSize(), dias = dias) { d ->
                PartidosDelDia(
                    delDia = lista.values.filter { it.dia == d }.sortedBy { it.hora },
                    onOpenMatch = onOpenMatch,
                    onIrAJornada = onIrAJornada.takeIf { puedeProgramar },
                )
            }
        }
    }
}

@Composable
private fun PartidosDelDia(
    delDia: List<PartidoSemana>,
    onOpenMatch: (String) -> Unit,
    /** null para el árbitro: no programa partidos. */
    onIrAJornada: ((String?) -> Unit)?,
) {
    if (delDia.isEmpty()) {
        Column(Modifier.fillMaxSize(), horizontalAlignment = Alignment.CenterHorizontally) {
            EmptyState(
                Icons.Default.EventBusy,
                "No hay partidos este día",
                subtitle = if (onIrAJornada != null) "Prográmalos en la pestaña Jornada." else "Todavía no hay partidos programados.",
                modifier = Modifier.weight(1f, fill = false),
            )
            if (onIrAJornada != null) {
                FilledTonalButton(onClick = { onIrAJornada(null) }) {
                    Icon(Icons.Default.CalendarMonth, null, Modifier.size(18.dp))
                    Spacer(Modifier.width(8.dp))
                    Text("Ir a Jornada")
                }
            }
        }
        return
    }
    val porJugar = delDia.filter { !it.finalizado }
    val jugados = delDia.filter { it.finalizado }
    val siguiente = porJugar.firstOrNull { it.visitor != null && !it.porDefinir }?.key

    LazyVerticalGrid(
        columns = GridCells.Adaptive(minSize = 340.dp),
        contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 4.dp, bottom = 24.dp),
        horizontalArrangement = Arrangement.spacedBy(12.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
        modifier = Modifier.fillMaxSize(),
    ) {
        if (porJugar.isNotEmpty()) {
            item(span = { GridItemSpan(maxLineSpan) }) { Encabezado("Por jugar", porJugar.size) }
            items(porJugar, key = { it.key }) { p ->
                PartidoCard(
                    p,
                    destacado = p.key == siguiente,
                    onClick = { if (p.visitor == null) onIrAJornada?.invoke(p.key) else onOpenMatch(p.key) },
                    puedeProgramar = onIrAJornada != null,
                    modifier = Modifier.animateItem(),
                )
            }
        }
        if (jugados.isNotEmpty()) {
            item(span = { GridItemSpan(maxLineSpan) }) { Encabezado("Jugados", jugados.size) }
            items(jugados, key = { it.key }) { p ->
                PartidoCard(p, destacado = false, onClick = {}, modifier = Modifier.animateItem())
            }
        }
    }
}

/** Avisa que Jornada tiene cambios sin publicar, que todavía no aparecen aquí ni en la web. */
@Composable
private fun AvisoSinPublicar(cambios: Int, onIrAJornada: () -> Unit) {
    val colores = MaterialTheme.colorScheme
    Surface(
        onClick = onIrAJornada,
        shape = MaterialTheme.shapes.medium,
        color = colores.tertiaryContainer,
        contentColor = colores.onTertiaryContainer,
        modifier = Modifier.fillMaxWidth().padding(start = 16.dp, end = 16.dp, top = 4.dp),
    ) {
        Row(Modifier.padding(horizontal = 14.dp, vertical = 10.dp), verticalAlignment = Alignment.CenterVertically) {
            Icon(Icons.Default.CloudUpload, null, Modifier.size(20.dp))
            Text(
                if (cambios == 1) "1 cambio en Jornada sin publicar" else "$cambios cambios en Jornada sin publicar",
                style = MaterialTheme.typography.labelLarge,
                modifier = Modifier.padding(start = 10.dp).weight(1f),
            )
            Text("PUBLICAR", style = MaterialTheme.typography.labelSmall)
            Icon(Icons.AutoMirrored.Filled.ArrowForward, null, Modifier.padding(start = 4.dp).size(16.dp))
        }
    }
}

@Composable
private fun Encabezado(titulo: String, cantidad: Int) {
    // Título con el número en una pastilla, igual que h2.sec .cuenta-n en la web
    Row(Modifier.padding(top = 8.dp, start = 4.dp), verticalAlignment = Alignment.CenterVertically) {
        Text(titulo.uppercase(), style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        Pill(
            "$cantidad",
            background = MaterialTheme.colorScheme.surfaceContainerHighest,
            content = MaterialTheme.colorScheme.onSurface,
            modifier = Modifier.padding(start = 8.dp),
        )
    }
}

/** Tarjeta de partido (también la usa el Inicio). [enVivo]: la TV de la cancha lo está transmitiendo. */
@Composable
internal fun PartidoCard(
    p: PartidoSemana,
    destacado: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    puedeProgramar: Boolean = true,
    enVivo: Boolean = false,
) {
    val sinRival = p.visitor == null
    val colores = MaterialTheme.colorScheme
    val acento = LocalAcento.current
    val pulso = if (destacado) {
        rememberInfiniteTransition(label = "destacado").animateFloat(0f, 1f, infiniteRepeatable(tween(1300), RepeatMode.Reverse), label = "pulso").value
    } else 0f
    Card(
        onClick = onClick,
        enabled = !p.finalizado && !p.porDefinir,
        colors = CardDefaults.cardColors(
            containerColor = if (destacado) colores.primaryContainer else colores.surfaceContainerLow,
            disabledContainerColor = colores.surfaceContainer,
            disabledContentColor = colores.onSurface,
        ),
        border = when {
            destacado -> BorderStroke(2.dp, colores.primary)
            sinRival || p.porDefinir -> BorderStroke(1.5.dp, colores.tertiary)
            else -> BorderStroke(1.dp, colores.outlineVariant)
        },
        modifier = modifier.fillMaxWidth().alpha(if (p.finalizado) 0.7f else 1f)
            // Brillo que late alrededor del siguiente partido (.partido-card.destacado en la web)
            .drawBehind {
                if (pulso > 0f) {
                    val e = 6.dp.toPx() * pulso
                    drawRoundRect(colores.primary.copy(alpha = 0.16f * pulso), Offset(-e, -e), Size(size.width + 2 * e, size.height + 2 * e), CornerRadius(20.dp.toPx() + e))
                }
            },
    ) {
        Row(Modifier.height(IntrinsicSize.Min)) {
            FranjaTorneo(p.torneoId, Modifier.fillMaxHeight())
            // Hora
            Column(
                Modifier
                    .width(80.dp)
                    .fillMaxHeight()
                    .background(
                        if (destacado) Brush.verticalGradient(listOf(colores.primary.mezcla(Color.White, 0.15f), colores.primary))
                        else Brush.verticalGradient(listOf(colores.surfaceContainerHigh, colores.surfaceContainerHigh.mezcla(acento, 0.08f))),
                    )
                    .padding(vertical = 16.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.Center,
            ) {
                Text(
                    p.hora,
                    style = MaterialTheme.typography.titleLarge,
                    color = if (destacado) colores.onPrimary else colores.onSurface,
                )
                Text(
                    "HRS",
                    style = MaterialTheme.typography.labelSmall,
                    color = if (destacado) colores.onPrimary.copy(alpha = 0.7f) else colores.onSurfaceVariant,
                )
            }
            // Equipos
            Column(Modifier.weight(1f).padding(horizontal = 16.dp, vertical = 14.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    TorneoEtiqueta(p.torneoId, p.nombreTorneo, Modifier.weight(1f))
                    if (enVivo) {
                        Pill("En vivo", background = colores.primary, content = colores.onPrimary, punto = true, late = true)
                    } else if (destacado) {
                        Pill("Siguiente", background = colores.primary, content = colores.onPrimary)
                    }
                }
                Spacer(Modifier.height(6.dp))
                Enfrentamiento(p.local, p.visitor, grande = true)
                Spacer(Modifier.height(10.dp))
                Row(verticalAlignment = Alignment.CenterVertically) {
                    val (icono, texto, color) = when {
                        p.finalizado -> Triple(Icons.Default.CheckCircle, "Finalizado", colores.primary)
                        // De un torneo corto: se llena solo con los resultados de la ronda anterior
                        p.porDefinir -> Triple(Icons.Default.Lock, "Falta definir los equipos", colores.tertiary)
                        sinRival -> Triple(
                            Icons.Default.EditCalendar,
                            if (puedeProgramar) "Asignar rival en Jornada" else "Falta asignar rival",
                            colores.tertiary,
                        )
                        else -> Triple(Icons.Default.Scoreboard, "Abrir marcador", colores.primary)
                    }
                    Icon(icono, null, Modifier.size(18.dp), tint = color)
                    Text(
                        texto,
                        style = MaterialTheme.typography.labelLarge,
                        color = color,
                        modifier = Modifier.padding(start = 6.dp).weight(1f),
                    )
                    if (!p.finalizado && !p.porDefinir) Icon(Icons.AutoMirrored.Filled.ArrowForward, null, Modifier.size(18.dp), tint = color)
                }
            }
        }
    }
}
