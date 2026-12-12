package com.blacklabs.cantera.admin.ui.cobros

import com.blacklabs.cantera.admin.ui.components.Escudo
import android.content.Intent
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ExpandLess
import androidx.compose.material.icons.filled.ExpandMore
import androidx.compose.material.icons.filled.Groups
import androidx.compose.material.icons.filled.Share
import androidx.compose.material3.ElevatedCard
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import com.blacklabs.cantera.admin.data.Cobro
import com.blacklabs.cantera.admin.data.ConceptoCobro
import com.blacklabs.cantera.admin.data.Pagador
import com.blacklabs.cantera.admin.data.Usuario
import com.blacklabs.cantera.admin.data.dinero
import com.blacklabs.cantera.admin.domain.CobranzaEquipos
import com.blacklabs.cantera.admin.ui.components.EmptyState
import com.blacklabs.cantera.admin.ui.components.LoadingBox
import com.blacklabs.cantera.admin.ui.components.SectionCard
import com.blacklabs.cantera.admin.ui.components.ChipFiltro
import androidx.compose.runtime.getValue
import androidx.compose.runtime.setValue

/** Estado de cuenta de cada equipo del torneo elegido: lo que debe, lo que pagó y cobrar. */
@Composable
internal fun EquiposContenido(state: CobrosUiState, vm: CobrosViewModel, usuario: Usuario, modifier: Modifier) {
    val context = LocalContext.current
    var cobrarA by remember { mutableStateOf<CobranzaEquipos.EstadoCuenta?>(null) }
    var cancelar by remember { mutableStateOf<Cobro?>(null) }
    var abierto by rememberSaveable { mutableStateOf<String?>(null) }
    val torneo = state.torneo
    val estados = state.estados

    LazyColumn(
        contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 12.dp, bottom = 32.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        modifier = modifier,
    ) {
        if (state.torneos.isEmpty()) {
            item { EmptyState(Icons.Default.Groups, "No hay torneos activos", subtitle = "Las cuotas se configuran en cada torneo (Torneos → editar → Cobranza y refuerzos).") }
            return@LazyColumn
        }
        item {
            Row(Modifier.widthIn(max = 720.dp).fillMaxWidth().horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                state.torneos.forEach { t ->
                    ChipFiltro(selected = t.id == state.torneoId, onClick = { vm.elegirTorneo(t.id) }, label = { Text("${t.nombre} · ${t.cancha.corto}") })
                }
            }
        }
        when {
            torneo == null || estados == null -> item { LoadingBox(Modifier.padding(32.dp), "Cargando cobros…") }
            !torneo.cuotas.cobra -> item {
                EmptyState(
                    Icons.Default.Groups, "Este torneo no tiene cuotas",
                    subtitle = if (usuario.esAdmin) "Ponlas en Torneos → ${torneo.nombre} → Cobranza y refuerzos." else "Pídele al administrador que las configure.",
                )
            }
            else -> {
                item {
                    SectionCard(
                        "Por cobrar", Modifier.widthIn(max = 720.dp),
                        trailing = {
                            IconButton(onClick = {
                                val texto = CobranzaEquipos.mensajeAdeudos(torneo, estados, ::dinero)
                                context.startActivity(Intent.createChooser(Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, texto), "Compartir adeudos"))
                            }) { Icon(Icons.Default.Share, "Compartir adeudos") }
                        },
                    ) {
                        Text(dinero(CobranzaEquipos.porCobrar(estados)), style = MaterialTheme.typography.headlineMedium)
                        Text(
                            "Inscripción ${dinero(torneo.cuotas.inscripcionCent)} · arbitraje ${dinero(torneo.cuotas.arbitrajeCent)} por partido · " +
                                "${estados.count { it.debe }} de ${estados.size} equipos deben",
                            style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                }
                items(estados, key = { it.equipo }) { e -> Box(Modifier.animateItem()) {
                    EstadoCuentaCard(
                        e, abierto = abierto == e.equipo, esAdmin = usuario.esAdmin, puedeCobrar = vm.puedeCobrar,
                        onToggle = { abierto = if (abierto == e.equipo) null else e.equipo },
                        onCobrar = { vm.limpiarError(); cobrarA = e },
                        onCancelar = { vm.limpiarError(); cancelar = it },
                    )
                } }
            }
        }
    }

    cobrarA?.let { e ->
        val t = torneo ?: return@let
        CobroDialog(
            titulo = "Cobrar a ${e.equipo}",
            pagador = Pagador.DeEquipo(t.id, t.nombre, e.equipo),
            conceptos = if (e.pagos.none { it.concepto == ConceptoCobro.Inscripcion } && t.cuotas.inscripcionCent > 0)
                listOf(ConceptoCobro.Inscripcion, ConceptoCobro.Arbitraje, ConceptoCobro.Abono)
            else listOf(ConceptoCobro.Arbitraje, ConceptoCobro.Abono, ConceptoCobro.Inscripcion),
            sugeridoCent = e.saldoCent.coerceAtLeast(0),
            saldoDespues = { pagado -> e.saldoCent - pagado },
            state = state, vm = vm,
            onDismiss = { cobrarA = null },
        )
    }
    cancelar?.let { c -> CancelarCobroDialog(c, state, vm) { cancelar = null } }
}

@Composable
private fun EstadoCuentaCard(
    e: CobranzaEquipos.EstadoCuenta,
    abierto: Boolean,
    esAdmin: Boolean,
    puedeCobrar: Boolean,
    onToggle: () -> Unit,
    onCobrar: () -> Unit,
    onCancelar: (Cobro) -> Unit,
) {
    val c = MaterialTheme.colorScheme
    ElevatedCard(Modifier.widthIn(max = 720.dp).fillMaxWidth()) {
        Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Row(Modifier.clickable(onClick = onToggle), verticalAlignment = Alignment.CenterVertically) {
                Escudo(e.equipo, ancho = 34.dp, modifier = Modifier.padding(end = 12.dp))
                Column(Modifier.weight(1f)) {
                    Text(e.equipo, style = MaterialTheme.typography.titleMedium)
                    Text(
                        "${e.partidosJugados} ${if (e.partidosJugados == 1) "partido" else "partidos"} · cargos ${dinero(e.cargosCent)} · pagó ${dinero(e.pagadoCent)}",
                        style = MaterialTheme.typography.bodySmall, color = c.onSurfaceVariant,
                    )
                }
                Column(horizontalAlignment = Alignment.End) {
                    Text(
                        when {
                            e.saldoCent > 0 -> dinero(e.saldoCent)
                            e.saldoCent < 0 -> "A favor ${dinero(-e.saldoCent)}"
                            else -> "Al corriente"
                        },
                        style = MaterialTheme.typography.titleMedium,
                        color = if (e.debe) c.error else c.primary,
                    )
                    Icon(if (abierto) Icons.Default.ExpandLess else Icons.Default.ExpandMore, null, tint = c.onSurfaceVariant)
                }
            }
            if (abierto) {
                Text("Inscripción ${dinero(e.inscripcionCent)} + arbitraje ${dinero(e.arbitrajeCent)}", style = MaterialTheme.typography.bodySmall)
                if (e.pagos.isEmpty()) Text("Sin pagos registrados.", style = MaterialTheme.typography.bodySmall, color = c.onSurfaceVariant)
                e.pagos.forEach { p -> CobroCard(p, esAdmin, onCancelar = { onCancelar(p) }, mostrarDeQuien = false) }
            }
            FilledTonalButton(onClick = onCobrar, enabled = puedeCobrar, modifier = Modifier.align(Alignment.End)) { Text("Cobrar") }
        }
    }
}
