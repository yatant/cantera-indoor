package com.blacklabs.cantera.admin.ui.components

import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import com.blacklabs.cantera.admin.domain.CamposError

/**
 * Error de un formulario repartido en sus campos (ver [CamposError]). Espejo de `<error-campo>` +
 * `limpiarCampo` del panel (comun/campos.js):
 *
 * ```
 * val err = rememberErrorCampo(state.op.error, "nombre", "precio")
 * OutlinedTextField(nombre, { nombre = it; err.alEscribir("nombre") }, isError = err.es("nombre"), supportingText = err.texto("nombre"))
 * err.pie?.let { Text(it, color = MaterialTheme.colorScheme.error) }
 * TextButton(onClick = { err.alEnviar(); vm.guardar(…) }) { … }
 * ```
 */
class ErrorCampo internal constructor(private val error: String?, val campo: String?) {
    /** El usuario ya corrigió el campo con error: deja de marcarse (como en el panel). */
    internal var limpio by mutableStateOf(false)

    /** ¿[c] tiene el error? Para `isError`. */
    fun es(c: String) = !limpio && campo == c

    /** `supportingText` del campo [c]: su error, o [otro] (una ayuda) si no lo tiene. */
    fun texto(c: String, otro: (@Composable () -> Unit)? = null): (@Composable () -> Unit)? =
        if (es(c)) { { Text(error.orEmpty()) } } else otro

    /** El texto del error (para campos sin supportingText, como una fila de chips). */
    val mensaje: String? get() = error

    /** Error general, al pie del diálogo: solo si no es de un campo. */
    val pie: String? get() = if (campo == null) error else null

    /** Llamar al escribir en [c]: si el error era suyo, se quita. */
    fun alEscribir(c: String) { if (campo == c) limpio = true }

    /** Llamar al tocar Guardar: si vuelve el mismo error, se vuelve a marcar. */
    fun alEnviar() { limpio = false }
}

@Composable
fun rememberErrorCampo(error: String?, vararg campos: String): ErrorCampo {
    val lista = campos.toList()
    return remember(error, lista) { ErrorCampo(error, CamposError.campo(error, lista)) }
}
