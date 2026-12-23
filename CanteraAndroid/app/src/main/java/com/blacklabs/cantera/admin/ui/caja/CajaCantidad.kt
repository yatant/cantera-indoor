package com.blacklabs.cantera.admin.ui.caja

import com.blacklabs.cantera.admin.ui.components.FormularioVista
import com.blacklabs.cantera.admin.ui.components.TarjetaPrevia
import com.blacklabs.cantera.admin.ui.components.ImagenProducto
import com.blacklabs.cantera.admin.data.dinero
import androidx.compose.ui.Modifier
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.ui.unit.dp
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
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
    FormularioVista(
        titulo = p.nombre,
        onCerrar = onCancelar,
        onGuardar = { if (valido) onListo(n ?: 0) },
        textoGuardar = "Listo",
        previa = {
            TarjetaPrevia(
                icono = null, titulo = p.nombre, vacio = false, peligro = n == 0L,
                detalle = if (n == 0L) "Se quita del ticket" else "${n ?: 0} × ${dinero(p.precioCent)}",
                dato = dinero((n ?: 0) * p.precioCent),
                imagen = { ImagenProducto(p.imagenUrl, 52.dp) },
            )
        },
    ) {
        OutlinedTextField(
            value = texto, onValueChange = { texto = it.filter(Char::isDigit).take(3) },
            label = { Text("Cantidad en el ticket") }, singleLine = true, isError = !valido,
            supportingText = { Text("0 lo quita del ticket.") },
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number, imeAction = ImeAction.Done),
            modifier = Modifier.fillMaxWidth(),
        )
    }
}
