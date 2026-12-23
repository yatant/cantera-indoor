package com.blacklabs.cantera.admin.ui.tienda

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
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Calculate
import androidx.compose.material3.ElevatedCard
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.blacklabs.cantera.admin.data.PosRepository
import com.blacklabs.cantera.admin.data.Turno
import com.blacklabs.cantera.admin.data.dinero
import com.blacklabs.cantera.admin.domain.CortesCajeros
import androidx.compose.material3.HorizontalDivider
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.foundation.layout.width
import com.blacklabs.cantera.admin.ui.components.EmptyState
import com.blacklabs.cantera.admin.ui.components.LoadingBox
import com.blacklabs.cantera.admin.ui.theme.Emerald500
import kotlinx.coroutines.flow.catch
import com.blacklabs.cantera.admin.ui.theme.Amber500
import com.blacklabs.cantera.admin.ui.components.Pill
import androidx.compose.runtime.getValue

/** Turnos de caja de todos los cajeros con su corte: lo esperado, lo contado y la diferencia. */
@Composable
fun CortesContenido(modifier: Modifier = Modifier, repo: PosRepository = PosRepository.instance) {
    val flujo = remember { repo.turnos(60).catch { emit(emptyList()) } }
    val turnos by flujo.collectAsStateWithLifecycle(initialValue = null)
    val lista = turnos
    when {
        lista == null -> LoadingBox(modifier, message = "Cargando cortes…")
        lista.isEmpty() -> EmptyState(
            Icons.Default.Calculate, "Aún no hay turnos", modifier,
            subtitle = "Cada cajero abre su turno en la Caja y al terminar hace el corte.",
        )
        else -> LazyColumn(
            modifier,
            contentPadding = PaddingValues(16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            // Totales y por cajero de los cortes cargados (igual que «Por cajero» en el panel)
            val totales = CortesCajeros.totales(lista)
            val porCajero = CortesCajeros.porCajero(lista)
            if (totales.cerrados > 0) item(key = "resumen") { ResumenCortes(totales, porCajero) }
            items(lista, key = { it.id }) { Box(Modifier.animateItem()) { TurnoCard(it) } }
        }
    }
}

@Composable
private fun ResumenCortes(totales: CortesCajeros.Totales, porCajero: List<CortesCajeros.Cajero>) {
    val c = MaterialTheme.colorScheme
    ElevatedCard(Modifier.widthIn(max = 720.dp).fillMaxWidth()) {
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Row(horizontalArrangement = Arrangement.spacedBy(16.dp)) {
                Dato("Últimos cortes", "${totales.cerrados}", Modifier.weight(1f))
                Dato("Faltantes", dinero(totales.faltanteCent), Modifier.weight(1f))
                Dato("Sobrantes", dinero(totales.sobranteCent), Modifier.weight(1f))
            }
            // Solo si aporta: más de un cajero, o uno con diferencias
            if (porCajero.size > 1 || porCajero.any { it.cortes != it.cuadraron }) {
                HorizontalDivider()
                Text("Por cajero", style = MaterialTheme.typography.titleSmall)
                Row {
                    Text("Cajero", style = MaterialTheme.typography.labelSmall, color = c.onSurfaceVariant, modifier = Modifier.weight(1f))
                    listOf("Cuadró", "Faltó", "Sobró", "Neto").forEach {
                        Text(it, style = MaterialTheme.typography.labelSmall, color = c.onSurfaceVariant, textAlign = TextAlign.End, modifier = Modifier.width(72.dp))
                    }
                }
                porCajero.forEach { x ->
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text(x.nombre, style = MaterialTheme.typography.bodyMedium, modifier = Modifier.weight(1f))
                        Text("${x.cuadraron}/${x.cortes}", style = MaterialTheme.typography.bodySmall, textAlign = TextAlign.End, modifier = Modifier.width(72.dp))
                        Text(if (x.faltanteCent > 0) dinero(x.faltanteCent) else "—", style = MaterialTheme.typography.bodySmall, color = if (x.faltanteCent > 0) c.error else c.onSurfaceVariant, textAlign = TextAlign.End, modifier = Modifier.width(72.dp))
                        Text(if (x.sobranteCent > 0) dinero(x.sobranteCent) else "—", style = MaterialTheme.typography.bodySmall, color = if (x.sobranteCent > 0) Amber500 else c.onSurfaceVariant, textAlign = TextAlign.End, modifier = Modifier.width(72.dp))
                        Text(dinero(x.netoCent), style = MaterialTheme.typography.bodySmall, color = if (x.netoCent < 0) c.error else c.onSurface, textAlign = TextAlign.End, modifier = Modifier.width(72.dp))
                    }
                }
            }
        }
    }
}

@Composable
private fun TurnoCard(t: Turno) {
    val c = MaterialTheme.colorScheme
    ElevatedCard(Modifier.widthIn(max = 720.dp).fillMaxWidth()) {
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Text(t.cajeroNombre, style = MaterialTheme.typography.titleMedium)
                    Text(
                        (t.puntoNombre.ifBlank { null }?.let { "$it · " } ?: "") +
                            "${t.diaApertura} · ${t.horaApertura}" + if (t.abierto) " · abierto" else " a ${t.horaCierre}",
                        style = MaterialTheme.typography.bodySmall,
                        color = c.onSurfaceVariant,
                    )
                }
                val dif = t.diferenciaCent
                when {
                    t.abierto -> Pill("En curso", c.secondaryContainer, c.onSecondaryContainer)
                    dif == null -> Unit
                    dif == 0L -> Text("Cuadra", style = MaterialTheme.typography.titleMedium, color = Emerald500)
                    dif > 0 -> Text("Sobran ${dinero(dif)}", style = MaterialTheme.typography.titleMedium, color = Amber500)
                    else -> Text("Faltan ${dinero(-dif)}", style = MaterialTheme.typography.titleMedium, color = c.error)
                }
            }
            if (t.abierto) {
                Dato("Fondo inicial", dinero(t.fondoCent))
            } else {
                Row(horizontalArrangement = Arrangement.spacedBy(16.dp)) {
                    Dato("Debía haber", dinero(t.esperadoEfectivoCent ?: 0), Modifier.weight(1f))
                    Dato("Contado", dinero(t.contadoCent ?: 0), Modifier.weight(1f))
                    Dato("Fondo", dinero(t.fondoCent), Modifier.weight(1f))
                }
                t.corte?.let { v ->
                    Row(horizontalArrangement = Arrangement.spacedBy(16.dp)) {
                        Dato("Ventas (${v.tickets})", dinero(v.ventasCent), Modifier.weight(1f))
                        Dato("Efectivo", dinero(v.efectivoCent), Modifier.weight(1f))
                        Dato("Tarjeta / transf.", dinero(v.tarjetaCent + v.transferenciaCent), Modifier.weight(1f))
                    }
                    if (v.cobros > 0) {
                        Text("${v.cobros} cobros de cuotas y rentas por ${dinero(v.cobrosCent)} (${dinero(v.cobrosEfectivoCent)} en efectivo, ya sumados a lo que debía haber)", style = MaterialTheme.typography.bodySmall, color = c.onSurfaceVariant)
                    }
                    if (v.pagosProveedor > 0) {
                        Text("${v.pagosProveedor} pagos a proveedores del cajón por ${dinero(v.pagosProveedorCent)} (ya restados de lo que debía haber)", style = MaterialTheme.typography.bodySmall, color = c.onSurfaceVariant)
                    }
                    if (v.salidas > 0) {
                        Text("${v.salidas} salidas de efectivo por ${dinero(v.salidasCent)} (ya restadas de lo que debía haber)", style = MaterialTheme.typography.bodySmall, color = c.onSurfaceVariant)
                    }
                    if (v.cortesias > 0) {
                        Text("${v.cortesias} cortesías (${v.cortesiasUnidades} pzas, costo ${dinero(v.cortesiasCostoCent)}) salieron sin cobrar con PIN de admin; no cuentan en el efectivo", style = MaterialTheme.typography.bodySmall, color = c.onSurfaceVariant)
                    }
                    if (v.canceladas > 0) {
                        Text("${v.canceladas} canceladas (${dinero(v.canceladasCent)}) no cuentan", style = MaterialTheme.typography.bodySmall, color = c.onSurfaceVariant)
                    }
                }
                if (t.nota.isNotBlank()) Text("“${t.nota}”", style = MaterialTheme.typography.bodyMedium)
            }
        }
    }
}

@Composable
private fun Dato(etiqueta: String, valor: String, modifier: Modifier = Modifier) {
    Column(modifier) {
        Text(etiqueta.uppercase(), style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        Text(valor, style = MaterialTheme.typography.titleSmall)
    }
}
