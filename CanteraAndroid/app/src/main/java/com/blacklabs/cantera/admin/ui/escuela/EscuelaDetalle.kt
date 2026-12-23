package com.blacklabs.cantera.admin.ui.escuela

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.blacklabs.cantera.admin.data.Alumno
import com.blacklabs.cantera.admin.data.MetodoPago
import java.time.YearMonth
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Call
import androidx.compose.material.icons.filled.Edit
import com.blacklabs.cantera.admin.ui.components.Button
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.OutlinedButton
import androidx.compose.runtime.remember
import androidx.compose.ui.platform.LocalContext
import com.blacklabs.cantera.admin.data.EstadoPago
import com.blacklabs.cantera.admin.data.SituacionAlumno
import com.blacklabs.cantera.admin.data.dinero
import com.blacklabs.cantera.admin.ui.components.Recibo
import com.blacklabs.cantera.admin.ui.components.compartirRecibo
import com.blacklabs.cantera.admin.ui.theme.TeamNameStyle

/** Hoja de un alumno: datos de contacto, pago del mes, recibo y meses que debe. */
@Composable
internal fun DetalleAlumno(
    s: SituacionAlumno,
    mes: YearMonth,
    onPagar: (YearMonth) -> Unit,
    onQuitarPago: () -> Unit,
    onEditar: () -> Unit,
    onLlamar: () -> Unit,
    onWhatsApp: () -> Unit = {},
) {
    val a = s.alumno
    var confirmarQuitar by remember { mutableStateOf(false) }
    Column(
        Modifier.fillMaxWidth().navigationBarsPadding().padding(start = 24.dp, end = 24.dp, bottom = 24.dp).verticalScroll(rememberScrollState()),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                Text(a.nombre, style = MaterialTheme.typography.titleLarge.merge(TeamNameStyle))
                Text(
                    "Nació en ${a.anioNacimiento} · inscrito desde ${mesCorto(a.mesAlta)}",
                    style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
            IconButton(onClick = onEditar) { Icon(Icons.Default.Edit, "Editar alumno") }
        }
        if (a.tutor.isNotBlank() || a.telefono.isNotBlank()) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(listOf(a.tutor, a.telefono).filter { it.isNotBlank() }.joinToString(" · "), style = MaterialTheme.typography.bodyMedium, modifier = Modifier.weight(1f))
                if (a.telefono.isNotBlank()) OutlinedButton(onClick = onLlamar) { Icon(Icons.Default.Call, null); Text("  Llamar") }
                if (a.telefono.isNotBlank()) OutlinedButton(onClick = onWhatsApp) { Text(if (s.mesesQueDebe.isNotEmpty()) "Recordar pago" else "WhatsApp") }
            }
        }
        HorizontalDivider()
        Text(nombreMes(mes).uppercase(), style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        when {
            !a.activo -> Text("Dado de baja: no se le cobra.", style = MaterialTheme.typography.bodyMedium)
            s.estado == EstadoPago.NoAplica -> Text("Todavía no estaba inscrito este mes.", style = MaterialTheme.typography.bodyMedium)
            s.pago != null -> {
                Text(
                    "Pagó ${dinero(s.pago.montoCent)} · ${MetodoPago.etiqueta(s.pago.metodo)} · ${s.pago.fecha}" +
                        (if (s.pago.registradoPor.isNotBlank()) " · registró ${s.pago.registradoPor}" else "") +
                        (if (s.pago.nota.isNotBlank()) "\n${s.pago.nota}" else ""),
                    style = MaterialTheme.typography.bodyMedium,
                )
                val context = LocalContext.current
                OutlinedButton(
                    onClick = {
                        val p = s.pago
                        compartirRecibo(
                            context,
                            Recibo(
                                // Folio estable: mes + alumno (un pago por alumno y mes)
                                folio = "E${mes.toString().replace("-", "")}-${a.id.take(4).uppercase()}",
                                dia = p.fecha, hora = "",
                                deQuien = a.tutor.ifBlank { a.nombre },
                                concepto = "Escuelita · ${nombreMes(mes)}",
                                detalle = if (a.tutor.isNotBlank()) "Alumno: ${a.nombre}" else "",
                                montoCent = p.montoCent,
                                metodo = MetodoPago.etiqueta(p.metodo),
                                recibio = p.registradoPor.ifBlank { "La Cantera Indoor" },
                            ),
                        )
                    },
                    modifier = Modifier.fillMaxWidth(),
                ) { Text("Enviar recibo") }
                if (confirmarQuitar) {
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                        Text("¿Quitar este pago?", modifier = Modifier.weight(1f))
                        TextButton(onClick = { confirmarQuitar = false }) { Text("No") }
                        TextButton(onClick = { confirmarQuitar = false; onQuitarPago() }) { Text("Sí, quitar", color = MaterialTheme.colorScheme.error) }
                    }
                } else TextButton(onClick = { confirmarQuitar = true }) { Text("Quitar pago (si fue un error)", color = MaterialTheme.colorScheme.error) }
            }
            else -> Button(onClick = { onPagar(mes) }, modifier = Modifier.fillMaxWidth()) { Text("Registrar pago de ${nombreMes(mes)}") }
        }
        val otros = s.mesesQueDebe.filter { it != mes.toString() }
        if (otros.isNotEmpty()) {
            HorizontalDivider()
            Text("TAMBIÉN DEBE", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.error)
            otros.forEach { m ->
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(nombreMes(YearMonth.parse(m)).replaceFirstChar { it.uppercase() }, modifier = Modifier.weight(1f))
                    TextButton(onClick = { onPagar(YearMonth.parse(m)) }) { Text("Registrar pago") }
                }
            }
        }
    }
}
