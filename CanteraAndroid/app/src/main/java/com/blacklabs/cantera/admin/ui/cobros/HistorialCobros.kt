package com.blacklabs.cantera.admin.ui.cobros

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ChevronLeft
import androidx.compose.material.icons.filled.ChevronRight
import androidx.compose.material.icons.filled.History
import androidx.compose.material3.FilledTonalIconButton
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.style.TextAlign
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

/** Todos los cobros del mes (equipos y rentas), con totales por concepto. El admin puede cancelar. */
@Composable
internal fun HistorialContenido(state: CobrosUiState, vm: CobrosViewModel, usuario: Usuario, modifier: Modifier) {
    var cancelar by remember { mutableStateOf<Cobro?>(null) }
    LazyColumn(
        contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 12.dp, bottom = 32.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        modifier = modifier,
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
        val lista = state.cobrosMes
        when {
            lista == null -> item { LoadingBox(Modifier.padding(32.dp), "Cargando cobros…") }
            lista.isEmpty() -> item { EmptyState(Icons.Default.History, "Sin cobros este mes") }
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
                items(lista, key = { it.id }) { c ->
                    androidx.compose.foundation.layout.Box(Modifier.widthIn(max = 720.dp)) {
                        CobroCard(c, usuario.esAdmin, onCancelar = { vm.limpiarError(); cancelar = c })
                    }
                }
            }
        }
    }
    cancelar?.let { c -> CancelarCobroDialog(c, state, vm) { cancelar = null } }
}
