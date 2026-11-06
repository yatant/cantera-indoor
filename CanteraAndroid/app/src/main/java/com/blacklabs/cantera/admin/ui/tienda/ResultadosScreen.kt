package com.blacklabs.cantera.admin.ui.tienda

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ChevronLeft
import androidx.compose.material.icons.filled.ChevronRight
import androidx.compose.material.icons.filled.ErrorOutline
import androidx.compose.material3.FilledTonalIconButton
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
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
import com.blacklabs.cantera.admin.domain.EstadoResultados
import com.blacklabs.cantera.admin.ui.components.EmptyState
import com.blacklabs.cantera.admin.ui.components.LoadingBox
import com.blacklabs.cantera.admin.ui.components.SectionCard
import kotlinx.coroutines.Job
import kotlinx.coroutines.async
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import java.time.YearMonth
import java.time.format.DateTimeFormatter
import java.util.Locale

data class ResultadosUiState(
    val mes: YearMonth = YearMonth.now(),
    val resultado: EstadoResultados.Resultado? = null,
    val error: String? = null,
)

/**
 * Estado de resultados del mes (admin): tienda + cuotas + rentas + escuelita − costo − gastos.
 * Cuesta 1 resumen mensual + los cobros y gastos del mes + 1 documento de la escuelita.
 */
class ResultadosViewModel(
    private val pos: PosRepository = PosRepository.instance,
    private val cobros: CobrosRepository = CobrosRepository.instance,
    private val escuela: EscuelaRepository = EscuelaRepository.instance,
) : ViewModel() {
    private val _state = MutableStateFlow(ResultadosUiState())
    val state = _state.asStateFlow()
    private var carga: Job? = null

    init { cargar() }

    fun moverMes(paso: Long) {
        val nuevo = _state.value.mes.plusMonths(paso)
        if (nuevo.isAfter(YearMonth.now())) return
        _state.update { it.copy(mes = nuevo, resultado = null, error = null) }
        cargar()
    }

    fun cargar() {
        val mes = _state.value.mes
        carga?.cancel()
        carga = viewModelScope.launch {
            runCatching {
                val m = mes.toString()
                val resumen = async { pos.leerResumenes(true, m, m).firstOrNull()?.datos.orEmpty() }
                val cobrosMes = async { cobros.leerCobrosDelMes(m) }
                val pagos = async { escuela.leerPagos(mes) }
                val gastos = async { pos.gastosEntre(true, m, m) }
                val r = resumen.await()
                EstadoResultados.calcular(
                    ventasCent = (r["ventasCent"] as? Number)?.toLong() ?: 0,
                    costoCent = (r["costoCent"] as? Number)?.toLong() ?: 0,
                    cobros = cobrosMes.await(),
                    pagosEscuela = pagos.await().values,
                    gastos = gastos.await(),
                )
            }.onSuccess { res -> _state.update { if (it.mes == mes) it.copy(resultado = res) else it } }
                .onFailure { e -> _state.update { if (it.mes == mes) it.copy(error = mensajeDeError(e)) else it } }
        }
    }
}

private val ES = Locale.forLanguageTag("es-MX")

@Composable
fun ResultadosContenido(modifier: Modifier = Modifier, vm: ResultadosViewModel = viewModel()) {
    val state by vm.state.collectAsStateWithLifecycle()
    LazyColumn(
        contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 12.dp, bottom = 32.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        modifier = modifier.fillMaxSize(),
    ) {
        item {
            Row(Modifier.widthIn(max = 720.dp).fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                FilledTonalIconButton(onClick = { vm.moverMes(-1) }) { Icon(Icons.Default.ChevronLeft, "Mes anterior") }
                Text(
                    state.mes.format(DateTimeFormatter.ofPattern("MMMM yyyy", ES)).replaceFirstChar { it.uppercase() },
                    style = MaterialTheme.typography.titleMedium, textAlign = TextAlign.Center, modifier = Modifier.weight(1f),
                )
                FilledTonalIconButton(onClick = { vm.moverMes(1) }, enabled = state.mes != YearMonth.now()) { Icon(Icons.Default.ChevronRight, "Mes siguiente") }
            }
        }
        val r = state.resultado
        when {
            state.error != null -> item { EmptyState(Icons.Default.ErrorOutline, "No se pudo calcular", subtitle = state.error) }
            r == null -> item { LoadingBox(Modifier.padding(32.dp), "Sumando el mes…") }
            else -> {
                item {
                    val ganancia = r.utilidadCent >= 0
                    SectionCard(if (ganancia) "Utilidad del mes" else "Pérdida del mes", Modifier.widthIn(max = 720.dp)) {
                        Text(
                            dinero(r.utilidadCent),
                            style = MaterialTheme.typography.headlineLarge.copy(fontWeight = FontWeight.Black),
                            color = if (ganancia) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.error,
                        )
                        r.margenPct?.let {
                            Text("Margen ${"%.1f".format(ES, it)}% sobre ${dinero(r.ingresosCent)} de ingresos", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                    }
                }
                item {
                    SectionCard("Ingresos", Modifier.widthIn(max = 720.dp)) {
                        r.ingresos.forEach { Renglon(it.etiqueta, dinero(it.cent)) }
                        HorizontalDivider()
                        Renglon("Total ingresos", dinero(r.ingresosCent), fuerte = true)
                    }
                }
                item {
                    SectionCard("Costos y gastos", Modifier.widthIn(max = 720.dp)) {
                        Renglon("Costo de lo vendido en la tienda", dinero(r.costoVentasCent))
                        r.gastos.forEach { (cat, cent) -> Renglon(cat.label, dinero(cent)) }
                        HorizontalDivider()
                        Renglon("Total", dinero(r.costoVentasCent + r.gastosCent), fuerte = true)
                    }
                }
                item {
                    Column(Modifier.widthIn(max = 720.dp)) {
                        Text(
                            "Tienda: ventas del mes ya sin cancelaciones. Cuotas y rentas: cobros registrados en el mes. " +
                                "Escuelita: pagos de la cuota de ese mes. Gastos: los registrados en Gastos (sin cancelados).",
                            style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun Renglon(etiqueta: String, valor: String, fuerte: Boolean = false) {
    val estilo = if (fuerte) MaterialTheme.typography.titleSmall else MaterialTheme.typography.bodyMedium
    Row(Modifier.fillMaxWidth()) {
        Text(etiqueta, style = estilo, modifier = Modifier.weight(1f))
        Text(valor, style = if (fuerte) MaterialTheme.typography.titleMedium else MaterialTheme.typography.titleSmall)
    }
}
