package com.blacklabs.cantera.admin.ui.cobros

import com.blacklabs.cantera.admin.ui.components.ChipFiltro
import com.blacklabs.cantera.admin.domain.Interaccion
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.History
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.blacklabs.cantera.admin.data.Cobro
import com.blacklabs.cantera.admin.data.ConceptoCobro
import com.blacklabs.cantera.admin.data.Usuario
import com.blacklabs.cantera.admin.data.dinero
import com.blacklabs.cantera.admin.ui.components.EmptyState
import com.blacklabs.cantera.admin.ui.components.LoadingBox
import com.blacklabs.cantera.admin.ui.components.SectionCard
import java.time.YearMonth
import java.time.format.DateTimeFormatter
import com.blacklabs.cantera.admin.ui.components.NavegadorPeriodo
import androidx.compose.runtime.getValue
import androidx.compose.runtime.setValue

/** Todos los cobros del mes (equipos y rentas), con totales por concepto. El admin puede cancelar. */
@OptIn(androidx.compose.foundation.layout.ExperimentalLayoutApi::class)
@Composable
internal fun HistorialContenido(state: CobrosUiState, vm: CobrosViewModel, usuario: Usuario, modifier: Modifier) {
    var cancelar by remember { mutableStateOf<Cobro?>(null) }
    // Atajos Hoy / Esta semana: solo en el mes actual (igual que el panel)
    var rango by androidx.compose.runtime.saveable.rememberSaveable { mutableStateOf("mes") }
    val esActual = state.mes == YearMonth.now()
    val hoy = java.time.LocalDate.now().toString()
    LazyColumn(
        contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 12.dp, bottom = 32.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        modifier = modifier,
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
        if (esActual) item {
            androidx.compose.foundation.layout.FlowRow(Modifier.widthIn(max = 720.dp).fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                listOf("mes" to "Todo el mes", "semana" to "Esta semana", "hoy" to "Hoy").forEach { (k, n) ->
                    ChipFiltro(selected = rango == k, onClick = { rango = k }, label = { Text(n) })
                }
            }
        }
        val lista = state.cobrosMes?.filter { !esActual || Interaccion.enRango(it.dia, rango, hoy) }
        when {
            lista == null -> item { LoadingBox(Modifier.padding(32.dp), "Cargando cobros…") }
            lista.isEmpty() -> item {
                EmptyState(Icons.Default.History, when { !esActual -> "Sin cobros este mes"; rango == "hoy" -> "Sin cobros hoy"; rango == "semana" -> "Sin cobros esta semana"; else -> "Sin cobros este mes" })
            }
            else -> {
                item {
                    val ok = lista.filterNot { it.cancelado }
                    SectionCard("Cobrado en el mes", Modifier.widthIn(max = 720.dp)) {
                        Text(dinero(ok.sumOf { it.montoCent }), style = MaterialTheme.typography.headlineMedium)
                        ConceptoCobro.entries.forEach { c ->
                            val cent = ok.filter { it.concepto == c }.sumOf { it.montoCent }
                            if (cent > 0) Row(Modifier.fillMaxWidth()) {
                                Text(c.label, style = MaterialTheme.typography.bodyMedium, modifier = Modifier.weight(1f))
                                Text(dinero(cent), style = MaterialTheme.typography.titleSmall)
                            }
                        }
                    }
                }
                items(lista, key = { it.id }) { c -> Box(Modifier.animateItem()) {
                    androidx.compose.foundation.layout.Box(Modifier.widthIn(max = 720.dp)) {
                        CobroCard(c, usuario.esAdmin, onCancelar = { vm.limpiarError(); cancelar = c })
                    }
                } }
            }
        }
    }
    cancelar?.let { c -> CancelarCobroDialog(c, state, vm) { cancelar = null } }
}
