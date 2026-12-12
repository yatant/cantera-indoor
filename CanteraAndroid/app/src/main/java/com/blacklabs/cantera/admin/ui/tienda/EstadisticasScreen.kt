package com.blacklabs.cantera.admin.ui.tienda

import androidx.compose.foundation.lazy.grid.itemsIndexed
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import com.blacklabs.cantera.admin.ui.components.LocalAcento
import com.blacklabs.cantera.admin.ui.theme.Amber500
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.GridItemSpan
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.TrendingDown
import androidx.compose.material.icons.automirrored.filled.TrendingUp
import androidx.compose.material.icons.filled.BarChart
import androidx.compose.material3.ElevatedCard
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.blacklabs.cantera.admin.data.dinero
import com.blacklabs.cantera.admin.domain.Calor
import com.blacklabs.cantera.admin.domain.EstadisticasPos
import com.blacklabs.cantera.admin.domain.Kpi
import com.blacklabs.cantera.admin.domain.PuntoSerie
import com.blacklabs.cantera.admin.domain.Reparto
import com.blacklabs.cantera.admin.domain.TipoPeriodo
import com.blacklabs.cantera.admin.ui.components.EmptyState
import com.blacklabs.cantera.admin.ui.components.LoadingBox
import com.blacklabs.cantera.admin.ui.components.MaxWidth
import com.blacklabs.cantera.admin.ui.components.Pill
import com.blacklabs.cantera.admin.ui.components.RefrescarAlDeslizar
import com.blacklabs.cantera.admin.ui.components.SectionCard
import com.blacklabs.cantera.admin.ui.theme.Emerald500
import kotlin.math.roundToInt
import com.blacklabs.cantera.admin.ui.components.NavegadorPeriodo
import com.blacklabs.cantera.admin.ui.components.ControlSegmentado
import androidx.compose.runtime.getValue
import androidx.compose.runtime.setValue

/** Estadísticas de ventas por día, semana, mes o año, a partir de los resúmenes (pocas lecturas). */
@Composable
fun EstadisticasContenido(modifier: Modifier = Modifier, vm: EstadisticasViewModel = viewModel()) {
    val state by vm.state.collectAsStateWithLifecycle()
    val stats = state.stats

    MaxWidth(max = 1100.dp, modifier = modifier) {
        RefrescarAlDeslizar(state.cargando, vm::recargar, Modifier.fillMaxSize()) {
            LazyVerticalGrid(
                columns = GridCells.Adaptive(160.dp),
                contentPadding = PaddingValues(16.dp),
                horizontalArrangement = Arrangement.spacedBy(12.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp),
                modifier = Modifier.fillMaxSize(),
            ) {
                item(span = { GridItemSpan(maxLineSpan) }) {
                    SelectorPeriodo(
                        tipo = state.tipo,
                        titulo = state.periodo.titulo,
                        esActual = state.esActual,
                        onTipo = vm::elegirTipo,
                        onMover = vm::mover,
                        onHoy = vm::irAHoy,
                    )
                }
                when {
                    state.error != null -> item(span = { GridItemSpan(maxLineSpan) }) {
                        Column(horizontalAlignment = Alignment.CenterHorizontally, modifier = Modifier.fillMaxWidth().padding(32.dp)) {
                            Text("No se pudieron cargar las estadísticas", style = MaterialTheme.typography.titleSmall)
                            Text(state.error.orEmpty(), style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant, textAlign = TextAlign.Center)
                            TextButton(onClick = vm::recargar) { Text("Reintentar") }
                        }
                    }
                    stats == null -> item(span = { GridItemSpan(maxLineSpan) }) { LoadingBox(Modifier.height(300.dp), "Cargando estadísticas…") }
                    else -> {
                        if (state.cargando) item(span = { GridItemSpan(maxLineSpan) }) { LinearProgressIndicator(Modifier.fillMaxWidth()) }
                        itemsIndexed(stats.kpis, key = { _, k -> k.label }) { i, k -> KpiCard(k, state.periodo.vsTexto, i) }
                        state.gastos?.let { g ->
                            item(key = "gastos") { KpiCard(Kpi("Gastos", dinero(g.totalCent), sinVs = true, nota = "Sueldos, renta, compras…"), state.periodo.vsTexto, stats.kpis.size) }
                            item(key = "neta") {
                                KpiCard(
                                    Kpi(
                                        "Ganancia real", dinero(state.gananciaNetaCent), sinVs = true,
                                        nota = if (stats.cortesiasCostoCent > 0) "Ventas − costo − gastos − cortesías" else "Ventas − costo − gastos",
                                    ),
                                    state.periodo.vsTexto,
                                    stats.kpis.size + 1,
                                )
                            }
                        }
                        if (stats.numTickets == 0L) {
                            item(span = { GridItemSpan(maxLineSpan) }) {
                                EmptyState(
                                    Icons.Default.BarChart, "Sin ventas en este periodo",
                                    Modifier.height(260.dp),
                                    subtitle = "Las ventas se cobran en la pestaña Caja y aparecen aquí al momento.",
                                )
                            }
                        } else {
                            item(span = { GridItemSpan(maxLineSpan) }) { GraficaSerie(stats, state.tipo) }
                            stats.calor?.let { c -> item(span = { GridItemSpan(maxLineSpan) }) { MapaCalor(c) } }
                            item(span = { GridItemSpan(maxLineSpan) }) { MasVendidos(stats) }
                            item(span = { GridItemSpan(maxLineSpan) }) {
                                SectionCard("Formas de pago") { stats.metodos.forEach { BarraReparto(it) } }
                            }
                            item(span = { GridItemSpan(maxLineSpan) }) {
                                SectionCard("Categorías") { stats.categorias.forEach { BarraReparto(it) } }
                            }
                            state.gastos?.takeIf { it.totalCent > 0 }?.let { g ->
                                item(span = { GridItemSpan(maxLineSpan) }) {
                                    SectionCard("Gastos por categoría") {
                                        g.porCategoria.forEach { (c, cent) ->
                                            BarraReparto(Reparto(c.label, cent, "", cent.toDouble() / g.totalCent))
                                        }
                                    }
                                }
                            }
                            if (stats.puntos.size > 1) item(span = { GridItemSpan(maxLineSpan) }) {
                                SectionCard("Por punto de venta") { stats.puntos.forEach { BarraReparto(it) } }
                            }
                            if (stats.cajeros.size > 1) item(span = { GridItemSpan(maxLineSpan) }) {
                                SectionCard("Por cajero") { stats.cajeros.forEach { BarraReparto(it) } }
                            }
                            if (stats.cortesiasPor.isNotEmpty()) item(span = { GridItemSpan(maxLineSpan) }) {
                                SectionCard("Cortesías por quién autorizó") { stats.cortesiasPor.forEach { BarraReparto(it) } }
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun SelectorPeriodo(
    tipo: TipoPeriodo,
    titulo: String,
    esActual: Boolean,
    onTipo: (TipoPeriodo) -> Unit,
    onMover: (Long) -> Unit,
    onHoy: () -> Unit,
) {
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        ControlSegmentado(TipoPeriodo.entries, tipo, onTipo, { it.label })
        NavegadorPeriodo(
            etiqueta = titulo,
            onAnterior = { onMover(-1) },
            onSiguiente = { onMover(1) },
            siguienteHabilitado = !esActual,
            descripcionAnterior = "Periodo anterior",
            descripcionSiguiente = "Periodo siguiente",
        ) {
            if (!esActual) TextButton(onClick = onHoy) { Text("Hoy") }
        }
    }
}

@Composable
private fun KpiCard(k: Kpi, vsTexto: String, indice: Int = 0) {
    // Franja superior y halo de un color distinto por indicador: acento, azul, verde, oro (.kpi::before en la web)
    val franja = listOf(LocalAcento.current, Color(0xFF0EA5E9), Emerald500, Amber500)[indice % 4]
    ElevatedCard(Modifier.fillMaxWidth()) {
        Column(
            Modifier
                .drawBehind {
                    drawRect(Brush.horizontalGradient(listOf(franja, franja.copy(alpha = 0.3f))), size = size.copy(height = 3.dp.toPx()))
                    drawCircle(Brush.radialGradient(listOf(franja.copy(alpha = 0.18f), Color.Transparent), center = Offset(size.width + 15.dp.toPx(), -15.dp.toPx()), radius = 45.dp.toPx()), 45.dp.toPx(), Offset(size.width + 15.dp.toPx(), -15.dp.toPx()))
                }
                .padding(14.dp),
        ) {
            Text(k.label.uppercase(), style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 1)
            Text(k.valor, style = MaterialTheme.typography.headlineSmall, maxLines = 1, modifier = Modifier.padding(vertical = 4.dp))
            val c = MaterialTheme.colorScheme
            if (!k.sinVs) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    if (k.vs != null) {
                        val sube = k.vs >= 0
                        Icon(
                            if (sube) Icons.AutoMirrored.Filled.TrendingUp else Icons.AutoMirrored.Filled.TrendingDown, null,
                            Modifier.size(16.dp), tint = if (sube) Emerald500 else c.error,
                        )
                        Text(
                            " ${if (sube) "+" else ""}${(k.vs * 100).roundToInt()}% ",
                            style = MaterialTheme.typography.labelMedium,
                            color = if (sube) Emerald500 else c.error,
                        )
                    } else Text("Sin datos ", style = MaterialTheme.typography.labelMedium, color = c.onSurfaceVariant)
                    Text(vsTexto, style = MaterialTheme.typography.bodySmall, color = c.onSurfaceVariant, maxLines = 1, overflow = TextOverflow.Ellipsis)
                }
            }
            if (k.nota.isNotEmpty()) Text(k.nota, style = MaterialTheme.typography.bodySmall, color = c.onSurfaceVariant)
        }
    }
}

/** Barras verticales; al tocar una barra se ve su detalle arriba. */
@Composable
private fun GraficaSerie(stats: EstadisticasPos, tipo: TipoPeriodo) {
    var sel by remember(stats) { mutableStateOf<PuntoSerie?>(null) }
    val max = (stats.serie.maxOfOrNull { it.cent } ?: 0L).coerceAtLeast(1)
    val c = MaterialTheme.colorScheme
    SectionCard(stats.serieTitulo) {
        val detalle = sel ?: stats.mejor
        if (detalle != null) {
            Text(
                (if (sel == null) "Mejor ${when (tipo) { TipoPeriodo.Dia -> "hora"; TipoPeriodo.Anio -> "mes"; else -> "día" }}: " else "") +
                    "${detalle.largo} · ${dinero(detalle.cent)} · ${detalle.tickets} tickets",
                style = MaterialTheme.typography.bodyMedium,
            )
        }
        Row(Modifier.fillMaxWidth().height(180.dp), verticalAlignment = Alignment.Bottom) {
            Column(Modifier.fillMaxHeight().width(56.dp), verticalArrangement = Arrangement.SpaceBetween) {
                listOf(max, max / 2, 0L).forEach {
                    Text(dineroCorto(it), style = MaterialTheme.typography.labelSmall, color = c.onSurfaceVariant)
                }
            }
            Row(Modifier.weight(1f).fillMaxHeight(), horizontalArrangement = Arrangement.spacedBy(2.dp), verticalAlignment = Alignment.Bottom) {
                stats.serie.forEach { p ->
                    Box(
                        Modifier.weight(1f).fillMaxHeight().clickable { sel = if (sel == p) null else p },
                        contentAlignment = Alignment.BottomCenter,
                    ) {
                        val frac = p.cent.toFloat() / max
                        if (frac > 0f) {
                            Box(
                                Modifier.fillMaxWidth().fillMaxHeight(frac)
                                    .clip(RoundedCornerShape(topStart = 4.dp, topEnd = 4.dp))
                                    .background(if (sel == null || sel == p) c.primary else c.primary.copy(alpha = .35f)),
                            )
                        }
                    }
                }
            }
        }
        Row(Modifier.fillMaxWidth().padding(start = 56.dp), horizontalArrangement = Arrangement.spacedBy(2.dp)) {
            val densa = stats.serie.size > 14
            stats.serie.forEachIndexed { i, p ->
                Text(
                    if (densa && i % 3 != 0) "" else p.etiqueta.substringBefore(' '),
                    style = MaterialTheme.typography.labelSmall,
                    color = c.onSurfaceVariant,
                    textAlign = TextAlign.Center,
                    maxLines = 1,
                    softWrap = false,
                    modifier = Modifier.weight(1f),
                )
            }
        }
    }
}

private fun dineroCorto(cent: Long): String = dinero((cent / 100) * 100).substringBefore('.')

/** Tickets por día de la semana y hora. Tocar una celda muestra su detalle. */
@Composable
private fun MapaCalor(calor: Calor) {
    val c = MaterialTheme.colorScheme
    var sel by remember(calor) { mutableStateOf<String?>(null) }
    fun color(nivel: Int): Color = if (nivel == 0) c.surfaceContainerHighest else lerp(c.surfaceContainerHighest, c.primary, 0.15f + nivel * 0.17f)
    SectionCard("Tickets por día y hora") {
        Text(sel ?: "Toca una celda para ver sus ventas", style = MaterialTheme.typography.bodyMedium, color = if (sel == null) c.onSurfaceVariant else c.onSurface)
        Column(Modifier.horizontalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(3.dp)) {
            Row(horizontalArrangement = Arrangement.spacedBy(3.dp)) {
                Spacer(Modifier.width(34.dp))
                calor.horas.forEach { h ->
                    Text("$h", style = MaterialTheme.typography.labelSmall, color = c.onSurfaceVariant, textAlign = TextAlign.Center, modifier = Modifier.width(26.dp))
                }
            }
            calor.filas.forEach { (dia, celdas) ->
                Row(horizontalArrangement = Arrangement.spacedBy(3.dp), verticalAlignment = Alignment.CenterVertically) {
                    Text(dia, style = MaterialTheme.typography.labelSmall, color = c.onSurfaceVariant, modifier = Modifier.width(34.dp))
                    celdas.forEach { celda ->
                        Box(
                            Modifier.size(26.dp).clip(RoundedCornerShape(6.dp)).background(color(celda.nivel))
                                .clickable { sel = "${celda.dia} ${celda.hora}:00 · ${celda.tickets} tickets · ${dinero(celda.cent)}" },
                        )
                    }
                }
            }
        }
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
            Text("Menos", style = MaterialTheme.typography.labelSmall, color = c.onSurfaceVariant)
            (0..5).forEach { Box(Modifier.size(14.dp).clip(RoundedCornerShape(3.dp)).background(color(it))) }
            Text("Más", style = MaterialTheme.typography.labelSmall, color = c.onSurfaceVariant)
        }
        if (calor.flojas.isNotEmpty()) {
            Text("Más flojas: " + calor.flojas.joinToString { "${it.dia} ${it.hora}:00" }, style = MaterialTheme.typography.bodySmall)
            Text("Más fuertes: " + calor.fuertes.joinToString { "${it.dia} ${it.hora}:00" }, style = MaterialTheme.typography.bodySmall)
        }
    }
}

private enum class OrdenProductos(val label: String) { Piezas("Piezas"), Dinero("Dinero"), Ganancia("Ganancia") }

@Composable
private fun MasVendidos(stats: EstadisticasPos) {
    var orden by rememberSaveable { mutableStateOf(OrdenProductos.Piezas) }
    var verSinVentas by remember { mutableStateOf(false) }
    val valor: (com.blacklabs.cantera.admin.domain.ProductoVendido) -> Long = when (orden) {
        OrdenProductos.Piezas -> { p -> p.unidades }
        OrdenProductos.Dinero -> { p -> p.cent }
        OrdenProductos.Ganancia -> { p -> p.ganancia }
    }
    val lista = stats.productos.sortedByDescending(valor).take(10)
    val max = (lista.maxOfOrNull(valor) ?: 0L).coerceAtLeast(1)
    SectionCard("Productos más vendidos") {
        ControlSegmentado(OrdenProductos.entries, orden, { orden = it }, { it.label })
        lista.forEachIndexed { i, p ->
            Barra(
                titulo = "${i + 1}. ${p.nombre}",
                detalle = p.categoria,
                valor = if (orden == OrdenProductos.Piezas) "${p.unidades} pzas" else dinero(valor(p)),
                fraccion = valor(p).toFloat() / max,
            )
        }
        if (stats.sinVentas.isNotEmpty()) {
            HorizontalDivider()
            OutlinedButton(onClick = { verSinVentas = !verSinVentas }) {
                Text("${stats.sinVentas.size} productos sin ventas en el periodo")
            }
            if (verSinVentas) {
                FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    stats.sinVentas.forEach { Pill(it.nombre, MaterialTheme.colorScheme.surfaceContainerHighest, MaterialTheme.colorScheme.onSurfaceVariant) }
                }
            }
        }
    }
}

@Composable
private fun BarraReparto(r: Reparto) =
    Barra(r.etiqueta, r.detalle, "${dinero(r.cent)} · ${(r.pct * 100).roundToInt()}%", r.pct.toFloat())

@Composable
private fun Barra(titulo: String, detalle: String, valor: String, fraccion: Float) {
    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Row(verticalAlignment = Alignment.Bottom) {
            Text(titulo, style = MaterialTheme.typography.bodyMedium, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f, fill = false))
            Text(
                "  $detalle", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant,
                maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f),
            )
            Text(valor, style = MaterialTheme.typography.titleSmall, maxLines = 1)
        }
        LinearProgressIndicator(
            progress = { fraccion.coerceIn(0f, 1f) },
            modifier = Modifier.fillMaxWidth().height(6.dp),
            drawStopIndicator = {},
            gapSize = 0.dp,
        )
    }
}
