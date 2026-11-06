package com.blacklabs.cantera.admin.ui.torneos

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.DatePicker
import androidx.compose.material3.DatePickerDialog
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberDatePickerState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import com.blacklabs.cantera.admin.data.parseCentavos
import com.blacklabs.cantera.admin.ui.components.SectionCard
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneOffset
import java.time.format.DateTimeFormatter
import java.util.Locale

/** Centavos → texto editable ("350", "350.50"); vacío si es 0. */
internal fun textoMonto(cent: Long): String = when {
    cent <= 0 -> ""
    cent % 100 == 0L -> (cent / 100).toString()
    else -> "%.2f".format(Locale.US, cent / 100.0)
}

/**
 * Cuotas del torneo (inscripción por equipo y arbitraje por partido jugado) y fecha límite para
 * agregar jugadores. Lo que debe cada equipo se ve en la sección Cobros.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
internal fun CobranzaSection(draft: TorneoDraft, vm: TorneosViewModel) {
    // Texto local para no perder lo escrito (p. ej. "350.") mientras se teclea
    var inscripcion by remember(draft.id) { mutableStateOf(textoMonto(draft.cuotas.inscripcionCent)) }
    var arbitraje by remember(draft.id) { mutableStateOf(textoMonto(draft.cuotas.arbitrajeCent)) }
    var calendario by remember { mutableStateOf(false) }

    SectionCard("Cobranza y refuerzos") {
        Text(
            "Cada equipo debe la inscripción más el arbitraje de cada partido que juegue. Se cobra en la sección Cobros.",
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            OutlinedTextField(
                value = inscripcion,
                onValueChange = { t ->
                    inscripcion = t
                    val c = if (t.isBlank()) 0L else parseCentavos(t)
                    if (c != null) vm.setCuotas(draft.cuotas.copy(inscripcionCent = c))
                },
                label = { Text("Inscripción") },
                prefix = { Text("$") },
                isError = inscripcion.isNotBlank() && parseCentavos(inscripcion) == null,
                singleLine = true,
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                modifier = Modifier.weight(1f),
            )
            OutlinedTextField(
                value = arbitraje,
                onValueChange = { t ->
                    arbitraje = t
                    val c = if (t.isBlank()) 0L else parseCentavos(t)
                    if (c != null) vm.setCuotas(draft.cuotas.copy(arbitrajeCent = c))
                },
                label = { Text("Arbitraje / partido") },
                prefix = { Text("$") },
                isError = arbitraje.isNotBlank() && parseCentavos(arbitraje) == null,
                singleLine = true,
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                modifier = Modifier.weight(1f),
            )
        }
        Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth()) {
            Text(
                draft.limiteRefuerzos?.let { "Refuerzos hasta el ${fechaLarga(it)}" } ?: "Sin fecha límite de refuerzos",
                style = MaterialTheme.typography.bodyMedium,
                modifier = Modifier.weight(1f),
            )
            OutlinedButton(onClick = { calendario = true }) { Text(if (draft.limiteRefuerzos == null) "Poner límite" else "Cambiar") }
            if (draft.limiteRefuerzos != null) TextButton(onClick = { vm.setLimiteRefuerzos(null) }) { Text("Quitar") }
        }
        if (draft.limiteRefuerzos != null) {
            Text(
                "Después de esa fecha la app no deja agregar jugadores a las plantillas (ni refuerzos en el marcador). Un administrador puede autorizarlo y queda en la bitácora.",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
    }

    if (calendario) {
        val inicial = draft.limiteRefuerzos?.let { runCatching { LocalDate.parse(it) }.getOrNull() } ?: LocalDate.now()
        val dp = rememberDatePickerState(initialSelectedDateMillis = inicial.atStartOfDay().toInstant(ZoneOffset.UTC).toEpochMilli())
        DatePickerDialog(
            onDismissRequest = { calendario = false },
            confirmButton = {
                TextButton(onClick = {
                    dp.selectedDateMillis?.let { vm.setLimiteRefuerzos(Instant.ofEpochMilli(it).atZone(ZoneOffset.UTC).toLocalDate().toString()) }
                    calendario = false
                }) { Text("Elegir") }
            },
            dismissButton = { TextButton(onClick = { calendario = false }) { Text("Cancelar") } },
        ) { DatePicker(dp) }
    }
}

private fun fechaLarga(dia: String) = runCatching {
    LocalDate.parse(dia).format(DateTimeFormatter.ofPattern("EEEE d 'de' MMMM", Locale.forLanguageTag("es-MX")))
}.getOrDefault(dia)
