package com.blacklabs.cantera.admin.ui.components

import android.app.Activity
import android.content.Context
import android.content.ContextWrapper
import android.view.WindowManager
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.SnackbarDuration
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.SnackbarResult
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.hapticfeedback.HapticFeedback
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.withStyle
import com.blacklabs.cantera.admin.domain.Interaccion

/**
 * Ayudas de interacción de la app. Espejo del panel web: public/js/admin/comun/gestos.js (vibrar, pantalla
 * encendida) y el componente <resaltado> de comun/visual.js. Las reglas puras están en domain/Interaccion.kt.
 */

/** Tipo de vibración, igual que `vibrar(tipo)` en la web. */
enum class Vibracion { OK, ERROR, TOQUE }

/** Vibra según [tipo] (confirmación, error o un toque) con la retroalimentación háptica del sistema. */
fun HapticFeedback.vibrar(tipo: Vibracion = Vibracion.TOQUE) = performHapticFeedback(
    when (tipo) {
        Vibracion.OK -> HapticFeedbackType.Confirm
        Vibracion.ERROR -> HapticFeedbackType.Reject
        Vibracion.TOQUE -> HapticFeedbackType.VirtualKey
    },
)

/** Función para vibrar desde un composable: `val vibrar = rememberVibrar(); vibrar(Vibracion.OK)`. */
@Composable
fun rememberVibrar(): (Vibracion) -> Unit {
    val h = LocalHapticFeedback.current
    return remember(h) { { tipo -> h.vibrar(tipo) } }
}

private tailrec fun Context.actividad(): Activity? = when (this) {
    is Activity -> this
    is ContextWrapper -> baseContext.actividad()
    else -> null
}

/** Mantiene la pantalla encendida mientras este composable está en pantalla (marcador). Web: `mantenerPantalla()`. */
@Composable
fun MantenerPantallaEncendida() {
    val ventana = LocalContext.current.actividad()?.window
    DisposableEffect(ventana) {
        ventana?.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        onDispose { ventana?.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON) }
    }
}

/** [texto] con lo que coincide con [busqueda] resaltado (sin importar acentos ni mayúsculas). */
fun textoResaltado(texto: String, busqueda: String?, fondo: Color): AnnotatedString = buildAnnotatedString {
    Interaccion.tramosCoincidencia(texto, busqueda).forEach { tramo ->
        if (tramo.si) withStyle(SpanStyle(background = fondo, fontWeight = FontWeight.Black)) { append(tramo.t) } else append(tramo.t)
    }
}

/** Texto con la coincidencia de la búsqueda resaltada, como `<resaltado>` en el panel. */
@Composable
fun TextoResaltado(
    texto: String,
    busqueda: String?,
    modifier: Modifier = Modifier,
    style: TextStyle = MaterialTheme.typography.bodyMedium,
    color: Color = Color.Unspecified,
    maxLines: Int = Int.MAX_VALUE,
) {
    val fondo = Color(0xFFFBBF24).copy(alpha = 0.35f)
    Text(
        textoResaltado(texto, busqueda, fondo),
        modifier = modifier,
        style = style,
        color = color,
        maxLines = maxLines,
        overflow = TextOverflow.Ellipsis,
    )
}

/**
 * Aviso con «Deshacer» (5 s), en lugar de pedir confirmación antes de quitar algo. Espejo de
 * `avisar(texto, { deshacer })` en el panel. Llama a [deshacer] si el usuario toca el botón.
 */
suspend fun SnackbarHostState.avisarConDeshacer(texto: String, accion: String = "Deshacer", deshacer: () -> Unit) {
    val r = showSnackbar(texto, actionLabel = accion, withDismissAction = false, duration = SnackbarDuration.Short)
    if (r == SnackbarResult.ActionPerformed) deshacer()
}


// ----- Última forma de pago (Cobros y Escuela) -----
// Se recuerda en este teléfono; el panel guarda lo mismo en localStorage (gestos.js · ultimoMetodo).

fun ultimoMetodo(context: android.content.Context): com.blacklabs.cantera.admin.data.MetodoPago {
    val v = context.getSharedPreferences("preferencias", android.content.Context.MODE_PRIVATE).getString("metodo", null)
    return com.blacklabs.cantera.admin.data.MetodoPago.entries.firstOrNull { it.value == v } ?: com.blacklabs.cantera.admin.data.MetodoPago.Efectivo
}

fun guardarMetodo(context: android.content.Context, m: com.blacklabs.cantera.admin.data.MetodoPago) {
    context.getSharedPreferences("preferencias", android.content.Context.MODE_PRIVATE).edit().putString("metodo", m.value).apply()
}
