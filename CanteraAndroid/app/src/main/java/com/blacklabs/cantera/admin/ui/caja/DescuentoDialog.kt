package com.blacklabs.cantera.admin.ui.caja

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Percent
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import com.blacklabs.cantera.admin.data.DescuentoManual
import com.blacklabs.cantera.admin.data.Descuentos
import com.blacklabs.cantera.admin.data.PinAdmin
import com.blacklabs.cantera.admin.data.dinero
import com.blacklabs.cantera.admin.data.parseCentavos
import com.blacklabs.cantera.admin.ui.components.ChipFiltro
import com.blacklabs.cantera.admin.ui.components.ChipsPrevia
import com.blacklabs.cantera.admin.ui.components.ControlSegmentado
import com.blacklabs.cantera.admin.ui.components.FormularioVista
import com.blacklabs.cantera.admin.ui.components.TarjetaPrevia
import com.blacklabs.cantera.admin.ui.components.rememberErrorCampo

/** Descuento al ticket con el PIN de un admin. Igual que el diálogo «Descuento al ticket» de la caja web. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun DescuentoDialog(
    state: CajaUiState,
    onAplicar: (porcentaje: Boolean, valor: Long?, admin: PinAdmin?, pin: String, motivo: String) -> Unit,
    onDismiss: () -> Unit,
) {
    var porcentaje by remember { mutableStateOf(true) }
    var texto by remember { mutableStateOf("") }
    var autorizoId by remember { mutableStateOf(state.autorizadores.singleOrNull()?.uid) }
    // El PIN no se guarda al rotar la pantalla (no va en rememberSaveable)
    var pin by remember { mutableStateOf("") }
    var motivo by remember { mutableStateOf("") }
    val error = state.errorDescuento
    // Si el PIN fue incorrecto, se borra para volver a escribirlo
    var ultimoError by remember { mutableStateOf<String?>(null) }
    if (error != ultimoError) {
        ultimoError = error
        if (error?.startsWith("PIN incorrecto") == true) pin = ""
    }
    val err = rememberErrorCampo(error, "valor", "pin")
    val valor = if (porcentaje) texto.trim().toLongOrNull() else parseCentavos(texto)
    val base = state.cuenta.baseCent
    val previa = valor?.takeIf { Descuentos.error(porcentaje, it, base) == null }?.let { state.cuentaCon(DescuentoManual(porcentaje, it)) }

    FormularioVista(
        titulo = "Descuento al ticket",
        onCerrar = { if (!state.revisandoDescuento) onDismiss() },
        onGuardar = { err.alEnviar(); onAplicar(porcentaje, valor, state.autorizadores.firstOrNull { it.uid == autorizoId }, pin, motivo) },
        error = err.pie,
        enviando = state.revisandoDescuento,
        textoGuardar = "Aplicar descuento",
        puedeGuardar = state.autorizadores.isNotEmpty(),
        previa = {
            TarjetaPrevia(
                icono = Icons.Default.Percent,
                titulo = previa?.let { "Descuento de ${dinero(it.manualCent)}" } ?: "¿De cuánto es el descuento?",
                vacio = previa == null,
                detalle = "Ticket de ${dinero(base)}",
                dato = dinero(previa?.totalCent ?: base),
                abajo = motivo.trim().takeIf { it.isNotEmpty() }?.let { m -> { ChipsPrevia(listOf(m)) } },
            )
        },
    ) {
        if (state.autorizadores.isEmpty()) {
            Text("Ningún administrador tiene PIN. Cada admin lo crea en Cuenta → PIN de cortesías.", color = MaterialTheme.colorScheme.error)
            return@FormularioVista
        }
        ControlSegmentado(listOf(true, false), porcentaje, { porcentaje = it; err.alEscribir("valor") }, { if (it) "Porcentaje" else "Cantidad en pesos" })
        OutlinedTextField(
            value = texto,
            onValueChange = { texto = it; err.alEscribir("valor") },
            label = { Text(if (porcentaje) "Porcentaje de descuento" else "Pesos de descuento") },
            placeholder = { Text(if (porcentaje) "10" else "$20.00") },
            singleLine = true,
            isError = err.es("valor"), supportingText = err.texto("valor"),
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
            modifier = Modifier.fillMaxWidth(),
        )
        Text("¿Quién autoriza?", style = MaterialTheme.typography.labelLarge)
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            state.autorizadores.forEach { a ->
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
            placeholder = { Text("Cliente frecuente, producto golpeado…") },
            singleLine = true,
            modifier = Modifier.fillMaxWidth(),
        )
        Text(
            "Si después cambias el ticket, el descuento se quita y hay que autorizarlo otra vez.",
            style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
    }
}
