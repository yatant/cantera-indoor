package com.blacklabs.cantera.admin.ui.escuela

import com.blacklabs.cantera.admin.ui.components.guardarMetodo
import com.blacklabs.cantera.admin.ui.components.ultimoMetodo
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
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Checkbox
import androidx.compose.material3.OutlinedTextField
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import com.blacklabs.cantera.admin.data.parseCentavos
import com.blacklabs.cantera.admin.ui.components.ChipFiltro
import com.blacklabs.cantera.admin.ui.components.ControlSegmentado

// Diálogos de la escuelita: registrar pago, inscribir o editar alumno, y cuota mensual.

@Composable
internal fun PagoDialog(
    alumno: Alumno,
    mes: YearMonth,
    cuotaCent: Long,
    guardando: Boolean,
    error: String?,
    onGuardar: (Long?, String, String) -> Unit,
    campo: String? = null,
    onDismiss: () -> Unit,
) {
    var monto by rememberSaveable { mutableStateOf(if (cuotaCent > 0) "%d.%02d".format(cuotaCent / 100, cuotaCent % 100) else "") }
    val context = androidx.compose.ui.platform.LocalContext.current
    var metodo by rememberSaveable { mutableStateOf(ultimoMetodo(context)) }
    var nota by rememberSaveable { mutableStateOf("") }
    AlertDialog(
        onDismissRequest = { if (!guardando) onDismiss() },
        title = { Text("Pago de ${nombreMes(mes)}") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Text(alumno.nombre, style = MaterialTheme.typography.titleSmall)
                OutlinedTextField(
                    monto, { monto = it }, label = { Text("Monto") }, prefix = { Text("$") }, singleLine = true,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal), isError = campo == "monto", supportingText = if (campo == "monto") { { Text(error.orEmpty()) } } else null, modifier = Modifier.fillMaxWidth(),
                )
                ControlSegmentado(MetodoPago.entries, metodo, { metodo = it }, { it.label })
                OutlinedTextField(nota, { nota = it }, label = { Text("Nota (opcional)") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                if (campo == null) error?.let { Text(it, color = MaterialTheme.colorScheme.error) }
            }
        },
        confirmButton = {
            TextButton(onClick = { guardarMetodo(context, metodo); onGuardar(parseCentavos(monto), metodo.value, nota) }, enabled = !guardando) {
                Text(if (guardando) "Guardando…" else "Registrar")
            }
        },
        dismissButton = { TextButton(onClick = onDismiss, enabled = !guardando) { Text("Cancelar") } },
    )
}

@Composable
internal fun AlumnoDialog(alumno: Alumno, guardando: Boolean, error: String?, onGuardar: (Alumno) -> Unit, onDismiss: () -> Unit, campo: String? = null) {
    val nuevo = alumno.id.isEmpty()
    var nombre by rememberSaveable { mutableStateOf(alumno.nombre) }
    var anio by rememberSaveable { mutableStateOf(if (alumno.anioNacimiento > 0) alumno.anioNacimiento.toString() else "") }
    var tutor by rememberSaveable { mutableStateOf(alumno.tutor) }
    var telefono by rememberSaveable { mutableStateOf(alumno.telefono) }
    var activo by rememberSaveable { mutableStateOf(alumno.activo) }
    // Mes desde el que se cobra: el actual o el siguiente (para quien se inscribe a fin de mes)
    val actual = YearMonth.now()
    var alta by rememberSaveable { mutableStateOf(alumno.mesAlta.ifBlank { actual.toString() }) }
    AlertDialog(
        onDismissRequest = { if (!guardando) onDismiss() },
        title = { Text(if (nuevo) "Inscribir alumno" else "Editar alumno") },
        text = {
            Column(Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                OutlinedTextField(
                    nombre, { nombre = it }, label = { Text("Nombre completo") }, singleLine = true,
                    keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Words), isError = campo == "nombre", supportingText = if (campo == "nombre") { { Text(error.orEmpty()) } } else null, modifier = Modifier.fillMaxWidth(),
                )
                OutlinedTextField(
                    anio, { anio = it.filter(Char::isDigit).take(4) }, label = { Text("Año de nacimiento") }, singleLine = true,
                    placeholder = { Text("2016") },
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number), isError = campo == "anio", supportingText = if (campo == "anio") { { Text(error.orEmpty()) } } else null, modifier = Modifier.fillMaxWidth(),
                )
                OutlinedTextField(
                    tutor, { tutor = it }, label = { Text("Mamá, papá o tutor (opcional)") }, singleLine = true,
                    keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Words), modifier = Modifier.fillMaxWidth(),
                )
                OutlinedTextField(
                    telefono, { telefono = it }, label = { Text("Teléfono (opcional)") }, singleLine = true,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Phone), modifier = Modifier.fillMaxWidth(),
                )
                Text("SE LE COBRA DESDE", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                val opciones = (listOf(alta) + (-2L..1L).map { actual.plusMonths(it).toString() }).distinct().sorted()
                LazyRow(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    items(opciones, key = { it }) { m -> ChipFiltro(selected = alta == m, onClick = { alta = m }, label = { Text(mesCorto(m)) }) }
                }
                if (!nuevo) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Checkbox(activo, { activo = it })
                        Text("Inscrito (si se da de baja ya no se le cobra)")
                    }
                }
                if (campo == null) error?.let { Text(it, color = MaterialTheme.colorScheme.error) }
            }
        },
        confirmButton = {
            TextButton(enabled = !guardando, onClick = {
                onGuardar(alumno.copy(nombre = nombre, anioNacimiento = anio.toIntOrNull() ?: 0, tutor = tutor, telefono = telefono, activo = activo, mesAlta = alta))
            }) { Text(if (guardando) "Guardando…" else "Guardar") }
        },
        dismissButton = { TextButton(onClick = onDismiss, enabled = !guardando) { Text("Cancelar") } },
    )
}

@Composable
internal fun ConfigDialog(cuotaCent: Long, diaLimite: Int, guardando: Boolean, error: String?, onGuardar: (Long?, Int?) -> Unit, onDismiss: () -> Unit, campo: String? = null) {
    var cuota by rememberSaveable { mutableStateOf(if (cuotaCent > 0) "%d.%02d".format(cuotaCent / 100, cuotaCent % 100) else "") }
    var dia by rememberSaveable { mutableStateOf(diaLimite.toString()) }
    AlertDialog(
        onDismissRequest = { if (!guardando) onDismiss() },
        title = { Text("Cuota de la escuelita") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                OutlinedTextField(
                    cuota, { cuota = it }, label = { Text("Cuota mensual") }, prefix = { Text("$") }, singleLine = true,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal), isError = campo == "monto", supportingText = if (campo == "monto") { { Text(error.orEmpty()) } } else null, modifier = Modifier.fillMaxWidth(),
                )
                OutlinedTextField(
                    dia, { dia = it.filter(Char::isDigit).take(2) }, label = { Text("Día límite de pago") }, singleLine = true,
                    supportingText = { if (campo == "dia") Text(error.orEmpty()) else Text("Después de este día, quien no ha pagado aparece como vencido.") },
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number), isError = campo == "dia", modifier = Modifier.fillMaxWidth(),
                )
                if (campo == null) error?.let { Text(it, color = MaterialTheme.colorScheme.error) }
            }
        },
        confirmButton = {
            TextButton(onClick = { onGuardar(parseCentavos(cuota), dia.toIntOrNull()) }, enabled = !guardando) { Text(if (guardando) "Guardando…" else "Guardar") }
        },
        dismissButton = { TextButton(onClick = onDismiss, enabled = !guardando) { Text("Cancelar") } },
    )
}
