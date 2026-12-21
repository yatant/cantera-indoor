package com.blacklabs.cantera.admin.ui.tienda

import com.blacklabs.cantera.admin.ui.components.EstadoError
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ErrorOutline
import androidx.compose.material3.ElevatedCard
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.viewModel
import com.blacklabs.cantera.admin.data.CobrosRepository
import com.blacklabs.cantera.admin.data.EscuelaRepository
import com.blacklabs.cantera.admin.data.PosRepository
import com.blacklabs.cantera.admin.data.dinero
import com.blacklabs.cantera.admin.data.mensajeDeError
import com.blacklabs.cantera.admin.domain.Tablero
import com.blacklabs.cantera.admin.ui.components.EmptyState
import com.blacklabs.cantera.admin.ui.components.LoadingBox
import com.blacklabs.cantera.admin.ui.components.NavegadorPeriodo
import com.blacklabs.cantera.admin.ui.components.RefrescarAlDeslizar
import com.blacklabs.cantera.admin.ui.components.SectionCard
import kotlinx.coroutines.Job
import kotlinx.coroutines.async
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import java.time.LocalDate
import java.time.YearMonth
import java.time.format.DateTimeFormatter
import java.util.Locale

data class TableroUiState(
    val mes: YearMonth = YearMonth.now(),
    val tablero: Tablero.Resultado? = null,
    val error: String? = null,
    val cargando: Boolean = false,
)

/**
 * Tablero del dueño (Tienda → Dinero → Tablero, solo admin). Igual que admin/tienda/tablero.js en el panel web.
 * Cuesta lo mismo que Resultados (resumen mensual + cobros + gastos + escuelita del mes) más, del mes anterior,
 * su resumen mensual, sus cobros y su documento de la escuelita. Se lee una vez (deslizar para actualizar).
 */
class TableroViewModel(
    private val pos: PosRepository = PosRepository.instance,
    private val cobros: CobrosRepository = CobrosRepository.instance,
    private val escuela: EscuelaRepository = EscuelaRepository.instance,
) : ViewModel() {
    private val _state = MutableStateFlow(TableroUiState())
    val state = _state.asStateFlow()
    private var carga: Job? = null

    init { cargar() }

    fun moverMes(paso: Long) {
        val nuevo = _state.value.mes.plusMonths(paso)
        if (nuevo.isAfter(YearMonth.now())) return
        _state.update { it.copy(mes = nuevo, tablero = null, error = null) }
        cargar()
    }

    /** Lo leído de un mes. [completo] false: el mes anterior (sin gastos). */
    private suspend fun leerMes(mes: YearMonth, completo: Boolean): Tablero.Mes = kotlinx.coroutines.coroutineScope {
        val m = mes.toString()
        val resumen = async { pos.leerResumenes(true, m, m).firstOrNull()?.datos.orEmpty() }
        val cobrosMes = async { cobros.leerCobrosDelMes(m) }
        val pagos = async { escuela.leerPagos(mes) }
        val gastos = async { if (completo) pos.gastosEntre(true, m, m) else emptyList() }
        val r = resumen.await()
        val porMetodo = (r["metodos"] as? Map<*, *>).orEmpty().mapNotNull { (k, v) ->
            val cent = ((v as? Map<*, *>)?.get("cent") as? Number)?.toLong() ?: return@mapNotNull null
            (k as? String)?.let { it to cent }
        }.toMap()
        Tablero.Mes(
            mes = m,
            ventasCent = (r["ventasCent"] as? Number)?.toLong() ?: 0,
            costoCent = (r["costoCent"] as? Number)?.toLong() ?: 0,
            cortesiasCostoCent = ((r["cortesias"] as? Map<*, *>)?.get("costoCent") as? Number)?.toLong() ?: 0,
            ventasPorMetodo = porMetodo,
            ventasPorDia = Tablero.ventasPorDia(r),
            productos = Tablero.productos(r),
            cobros = cobrosMes.await(),
            pagosEscuela = pagos.await().values,
            gastos = gastos.await(),
        )
    }

    fun cargar() {
        val mes = _state.value.mes
        carga?.cancel()
        _state.update { it.copy(cargando = true) }
        carga = viewModelScope.launch {
            runCatching {
                val actual = async { leerMes(mes, true) }
                val anterior = async { leerMes(mes.minusMonths(1), false) }
                Tablero.calcular(actual.await(), anterior.await(), LocalDate.now().toString())
            }.onSuccess { t -> _state.update { if (it.mes == mes) it.copy(tablero = t, error = null, cargando = false) else it } }
                .onFailure { e -> _state.update { if (it.mes == mes) it.copy(error = mensajeDeError(e), cargando = false) else it } }
        }
    }
}

private val ES = Locale.forLanguageTag("es-MX")
private fun nombreMes(mes: String) = YearMonth.parse(mes).format(DateTimeFormatter.ofPattern("MMMM yyyy", ES))
private fun pct(v: Double) = "${if (v >= 0) "+" else ""}${"%.0f".format(ES, v)}%"

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun TableroContenido(modifier: Modifier = Modifier, vm: TableroViewModel = viewModel(), onIr: (PestanaTienda) -> Unit = {}) {
    val state by vm.state.collectAsStateWithLifecycle()
    val col = MaterialTheme.colorScheme
    val verde = col.primary
    RefrescarAlDeslizar(state.cargando, { vm.cargar() }, modifier.fillMaxSize()) {
        LazyColumn(
            contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 12.dp, bottom = 32.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            modifier = Modifier.fillMaxSize(),
        ) {
            item {
                NavegadorPeriodo(
                    etiqueta = state.mes.format(DateTimeFormatter.ofPattern("MMMM yyyy", ES)).replaceFirstChar { it.uppercase() },
                    onAnterior = { vm.moverMes(-1) },
                    onSiguiente = { vm.moverMes(1) },
                    siguienteHabilitado = state.mes != YearMonth.now(),
                    descripcionAnterior = "Mes anterior",
                    descripcionSiguiente = "Mes siguiente",
                    modifier = Modifier.widthIn(max = 720.dp),
                )
            }
            val t = state.tablero
            when {
                state.error != null -> item { EstadoError("No se pudo calcular", state.error, onReintentar = { vm.cargar() }, reintentando = state.cargando) }
                t == null -> item { LoadingBox(Modifier.padding(32.dp), "Sumando el mes…") }
                else -> {
                    val anterior = nombreMes(YearMonth.parse(t.mes).minusMonths(1).toString())
                    item {
                        FlowRow(
                            Modifier.widthIn(max = 720.dp).fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(12.dp),
                            verticalArrangement = Arrangement.spacedBy(12.dp),
                            maxItemsInEachRow = 2,
                        ) {
                            val tarjeta = Modifier.weight(1f)
                            Cifra(
                                "Ingresos del mes", dinero(t.ingresosCent),
                                (t.variacionPct?.let { "${pct(it)} " }.orEmpty()) + "vs. $anterior al día ${t.diaCorte} (${dinero(t.anteriorMismoDiaCent)})",
                                tarjeta, colorDetalle = t.variacionPct?.let { if (it >= 0) verde else col.error },
                                onClick = { onIr(PestanaTienda.Resultados) },
                            )
                            Cifra(
                                if (t.utilidadCent >= 0) "Utilidad" else "Pérdida", dinero(t.utilidadCent),
                                (t.margenPct?.let { "Margen ${"%.1f".format(ES, it)}% · " }.orEmpty()) + "gastos ${dinero(t.gastosCent)}",
                                tarjeta, colorValor = if (t.utilidadCent >= 0) verde else col.error,
                                onClick = { onIr(PestanaTienda.Gastos) },
                            )
                            if (t.proyeccionCent != null) {
                                Cifra("Proyección al cierre", dinero(t.proyeccionCent), "${dinero(t.promedioDiarioCent)} por día · $anterior cerró en ${dinero(t.anteriorCompletoCent)}", tarjeta)
                            } else {
                                Cifra("Promedio por día", dinero(t.promedioDiarioCent), "${t.diaCorte} días", tarjeta)
                            }
                            if (t.hoyCent != null) {
                                Cifra(
                                    "Hoy", dinero(t.hoyCent),
                                    t.hoyPorFuente.joinToString(" · ") { "${it.etiqueta} ${dinero(it.cent)}" }.ifEmpty { "Aún no entra nada" },
                                    tarjeta,
                                    onClick = { onIr(PestanaTienda.Ventas) },
                                )
                            }
                        }
                    }
                    item {
                        val max = maxOf(1L, t.fuentes.maxOfOrNull { maxOf(it.cent, it.anteriorMismoDiaCent) } ?: 1L)
                        SectionCard("De dónde entra el dinero", Modifier.widthIn(max = 720.dp)) {
                            t.fuentes.forEach { f ->
                                Column(verticalArrangement = Arrangement.spacedBy(3.dp)) {
                                    Row(Modifier.fillMaxWidth()) {
                                        Text(f.etiqueta, style = MaterialTheme.typography.bodyMedium, modifier = Modifier.weight(1f))
                                        Text(dinero(f.cent), style = MaterialTheme.typography.titleSmall)
                                    }
                                    Barra(f.mismoDiaCent.toFloat() / max, verde)
                                    Barra(f.anteriorMismoDiaCent.toFloat() / max, col.outlineVariant)
                                    Text(
                                        "Al día ${t.diaCorte}: ${dinero(f.mismoDiaCent)} vs. ${dinero(f.anteriorMismoDiaCent)}" + (f.variacionPct?.let { " (${pct(it)})" }.orEmpty()),
                                        style = MaterialTheme.typography.bodySmall, color = col.onSurfaceVariant,
                                    )
                                }
                            }
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Box(Modifier.size(10.dp).background(verde, RoundedCornerShape(3.dp)))
                                Text(" Este mes   ", style = MaterialTheme.typography.bodySmall, color = col.onSurfaceVariant)
                                Box(Modifier.size(10.dp).background(col.outlineVariant, RoundedCornerShape(3.dp)))
                                Text(" Mes anterior, mismo día", style = MaterialTheme.typography.bodySmall, color = col.onSurfaceVariant)
                            }
                        }
                    }
                    item {
                        SectionCard("Productos que más ganancia dejan", Modifier.widthIn(max = 720.dp)) {
                            if (t.topProductos.isEmpty()) {
                                Text("Sin ventas en la tienda este mes.", style = MaterialTheme.typography.bodyMedium, color = col.onSurfaceVariant)
                            }
                            t.topProductos.forEach { p ->
                                Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                                    Column(Modifier.weight(1f)) {
                                        Text(p.nombre, style = MaterialTheme.typography.bodyMedium)
                                        Text("${p.unidades} pzas · margen ${"%.0f".format(ES, p.margenPct)}%", style = MaterialTheme.typography.bodySmall, color = col.onSurfaceVariant)
                                    }
                                    Text(dinero(p.gananciaCent), style = MaterialTheme.typography.titleSmall)
                                }
                            }
                        }
                    }
                    item {
                        Text(
                            "Mismas cuentas que Resultados. La comparación es contra el mes anterior hasta el mismo día; la proyección supone que el resto del mes sigue al mismo ritmo.",
                            style = MaterialTheme.typography.bodySmall, color = col.onSurfaceVariant, modifier = Modifier.widthIn(max = 720.dp),
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun Cifra(titulo: String, valor: String, detalle: String, modifier: Modifier, colorValor: Color? = null, colorDetalle: Color? = null, onClick: (() -> Unit)? = null) {
    // Las que tienen a dónde ir se pueden tocar (en el panel son enlaces)
    if (onClick != null) ElevatedCard(onClick = onClick, modifier = modifier) { CifraContenido(titulo, valor, detalle, colorValor, colorDetalle) }
    else ElevatedCard(modifier) { CifraContenido(titulo, valor, detalle, colorValor, colorDetalle) }
}

@Composable
private fun CifraContenido(titulo: String, valor: String, detalle: String, colorValor: Color?, colorDetalle: Color?) {
    run {
        Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Text(titulo, style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
            Text(valor, style = MaterialTheme.typography.headlineSmall.copy(fontWeight = FontWeight.Black), color = colorValor ?: MaterialTheme.colorScheme.onSurface)
            // Subida o bajada sobre un fondo de su color (igual que .kpi .vs .up/.down del panel)
            Text(
                detalle, style = MaterialTheme.typography.bodySmall, color = colorDetalle ?: MaterialTheme.colorScheme.onSurfaceVariant,
                modifier = if (colorDetalle != null) Modifier.background(colorDetalle.copy(alpha = 0.12f), RoundedCornerShape(8.dp)).padding(horizontal = 6.dp, vertical = 2.dp) else Modifier,
            )
        }
    }
}

@Composable
private fun Barra(fraccion: Float, color: Color) {
    Box(Modifier.fillMaxWidth(fraccion.coerceIn(0.005f, 1f)).height(8.dp).background(color, RoundedCornerShape(4.dp)))
}
