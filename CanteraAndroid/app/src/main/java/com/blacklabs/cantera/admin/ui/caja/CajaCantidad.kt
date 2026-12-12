package com.blacklabs.cantera.admin.ui.caja

import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import com.blacklabs.cantera.admin.data.Producto

/** Cantidad escrita a mano al mantener presionado un producto (igual que el cuadro del panel). 0 lo quita. */
@Composable
internal fun CantidadDialog(p: Producto, actual: Long, onListo: (Long) -> Unit, onCancelar: () -> Unit) {
    var texto by remember { mutableStateOf(actual.toString()) }
    val n = texto.trim().toLongOrNull()
    val valido = n != null && n in 0..999
    AlertDialog(
        onDismissRequest = onCancelar,
        title = { Text(p.nombre) },
        text = {
            OutlinedTextField(
                value = texto, onValueChange = { texto = it.filter(Char::isDigit).take(3) },
                label = { Text("Cantidad en el ticket") }, singleLine = true, isError = !valido,
                supportingText = { Text("0 lo quita del ticket.") },
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number, imeAction = ImeAction.Done),
            )
        },
        confirmButton = { Button(onClick = { onListo(n ?: 0) }, enabled = valido) { Text("Listo") } },
        dismissButton = { TextButton(onClick = onCancelar) { Text("Cancelar") } },
    )
}
