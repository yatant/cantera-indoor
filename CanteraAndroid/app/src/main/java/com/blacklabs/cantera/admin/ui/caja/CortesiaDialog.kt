package com.blacklabs.cantera.admin.ui.caja

import com.blacklabs.cantera.admin.ui.components.FormularioVista
import com.blacklabs.cantera.admin.ui.components.TarjetaPrevia
import com.blacklabs.cantera.admin.ui.components.ChipsPrevia
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.CardGiftcard
import com.blacklabs.cantera.admin.ui.components.rememberErrorCampo
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.AlertDialog
import com.blacklabs.cantera.admin.ui.components.Button
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import com.blacklabs.cantera.admin.data.PinAdmin
import com.blacklabs.cantera.admin.data.dinero
import com.blacklabs.cantera.admin.ui.components.ChipFiltro

/**
 * Cortesía: el ticket sale sin cobrarse con el PIN de un admin (p. ej. lo que toma el jefe). Baja del inventario,
 * no cuenta en el efectivo del corte y queda en la bitácora. Igual que el diálogo «Cortesía» de la caja web.
 */
@OptIn(androidx.compose.foundation.layout.ExperimentalLayoutApi::class)
@Composable
internal fun CortesiaDialog(
    unidades: Long,
    valorCent: Long,
    costoCent: Long,
    autorizadores: List<PinAdmin>,
    enviando: Boolean,
    error: String?,
    onRegistrar: (PinAdmin?, String, String) -> Unit,
    onDismiss: () -> Unit,
) {
    var autorizoId by remember { mutableStateOf(autorizadores.singleOrNull()?.uid) }
    // El PIN no se guarda al rotar la pantalla (no va en rememberSaveable)
    var pin by remember { mutableStateOf("") }
    var motivo by remember { mutableStateOf("") }
    // Si el PIN fue incorrecto, se borra para volver a escribirlo
    var ultimoError by remember { mutableStateOf<String?>(null) }
    if (error != ultimoError) {
        ultimoError = error
        if (error != null) pin = ""
    }
    val err = rememberErrorCampo(error, "pin")

    val quien = autorizadores.firstOrNull { it.uid == autorizoId }
    FormularioVista(
        titulo = "Cortesía · $unidades piezas",
        onCerrar = { if (!enviando) onDismiss() },
        onGuardar = { err.alEnviar(); onRegistrar(quien, pin, motivo) },
        error = err.pie,
        enviando = enviando,
        textoGuardar = "Registrar cortesía",
        puedeGuardar = autorizadores.isNotEmpty(),
        previa = {
            TarjetaPrevia(
                icono = Icons.Default.CardGiftcard,
                titulo = quien?.let { "Autoriza ${it.nombre}" } ?: "¿Quién autoriza?",
                vacio = quien == null,
                detalle = "$unidades piezas · costo ${dinero(costoCent)} · no cuenta en tu efectivo",
                dato = dinero(valorCent),
                abajo = motivo.trim().takeIf { it.isNotEmpty() }?.let { m -> { ChipsPrevia(listOf(m)) } },
            )
        },
    ) {
        Text(
            "Sale sin cobrarse: baja del inventario, no cuenta en tu efectivo y queda registrada con quién la autorizó.",
            style = MaterialTheme.typography.bodyMedium,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        if (autorizadores.isEmpty()) {
            Text("Ningún administrador tiene PIN. Cada admin lo crea en Cuenta → PIN de cortesías.", color = MaterialTheme.colorScheme.error)
        } else {
            Text("¿Quién autoriza?", style = MaterialTheme.typography.labelLarge)
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                autorizadores.forEach { a ->
                    ChipFiltro(selected = autorizoId == a.uid, onClick = { autorizoId = a.uid }, label = { Text(a.nombre) })
                }
            }
            OutlinedTextField(
                value = pin,
                onValueChange = { v -> pin = v.filter { it.isDigit() }.take(6); err.alEscribir("pin") },
                label = { Text("PIN del administrador") },
                singleLine = true,
                isError = err.es("pin"), supportingText = err.texto("pin"),
                visualTransformation = PasswordVisualTransformation(),
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.NumberPassword),
                modifier = Modifier.fillMaxWidth(),
            )
            OutlinedTextField(
                value = motivo,
                onValueChange = { motivo = it.take(120) },
                label = { Text("Motivo (opcional)") },
                placeholder = { Text("Consumo del jefe, premio al árbitro…") },
                singleLine = true,
                modifier = Modifier.fillMaxWidth(),
            )
        }
    }
}
