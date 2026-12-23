package com.blacklabs.cantera.admin.ui.transmision

import android.annotation.SuppressLint
import android.os.SystemClock
import android.view.GestureDetector
import android.view.MotionEvent
import android.view.ScaleGestureDetector
import android.view.View
import android.view.WindowManager
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.ZoomIn
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.pointer.PointerEventPass
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import com.blacklabs.cantera.admin.domain.EquipoTransmision
import kotlinx.coroutines.delay
import kotlin.math.roundToInt

/**
 * Gestos sobre la vista previa: pellizcar con dos dedos hace zoom ([onZoom] con el factor del gesto) y tocar con
 * un dedo enfoca ahí ([onToque]). Van directo en la vista de la cámara para tener sus coordenadas.
 */
@SuppressLint("ClickableViewAccessibility")
internal fun View.escucharGestos(onZoom: (Float) -> Unit, onToque: (View, MotionEvent) -> Unit) {
    val escala = ScaleGestureDetector(context, object : ScaleGestureDetector.SimpleOnScaleGestureListener() {
        override fun onScale(d: ScaleGestureDetector): Boolean {
            onZoom(d.scaleFactor)
            return true
        }
    })
    val toque = GestureDetector(context, object : GestureDetector.SimpleOnGestureListener() {
        override fun onDown(e: MotionEvent) = true
        override fun onSingleTapUp(e: MotionEvent): Boolean {
            onToque(this@escucharGestos, e)
            return true
        }
    })
    setOnTouchListener { _, e ->
        escala.onTouchEvent(e)
        if (!escala.isInProgress) toque.onTouchEvent(e)
        true
    }
}

/**
 * Lo que se ve de los gestos: un aro donde se tocó para enfocar (un segundo) y, si hay zoom, cuánto con un botón
 * para quitarlo. [toque]: dónde se tocó en píxeles y un número que cambia en cada toque.
 */
@Composable
internal fun BoxScope.IndicadoresCamara(info: InfoTransmision, toque: Pair<Offset, Long>?, onQuitarZoom: () -> Unit) {
    var aro by remember { mutableStateOf<Offset?>(null) }
    LaunchedEffect(toque) {
        aro = toque?.first ?: return@LaunchedEffect
        delay(1000)
        aro = null
    }
    val densidad = LocalDensity.current
    val radio = with(densidad) { 32.dp.toPx() }
    AnimatedVisibility(aro != null, enter = fadeIn(), exit = fadeOut()) {
        val p = aro ?: Offset.Zero
        Box(
            Modifier.offset { IntOffset((p.x - radio).roundToInt(), (p.y - radio).roundToInt()) }
                .size(64.dp).border(2.dp, Color.White, CircleShape),
        )
    }
    if (EquipoTransmision.conZoom(info.zoom, info.zoomMinimo)) {
        Row(
            // Encima de la fila de abajo (partido y botones rápidos, 56 dp) y a la derecha del medidor del micrófono
            Modifier.align(Alignment.BottomStart).safeDrawingPadding().padding(start = 64.dp, bottom = 80.dp)
                .height(48.dp).background(velo(), CircleShape).clickable(onClick = onQuitarZoom)
                .padding(horizontal = 14.dp)
                .semantics { contentDescription = "Zoom ${EquipoTransmision.textoZoom(info.zoom)}. Quitar zoom" },
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Icon(Icons.Default.ZoomIn, null, Modifier.size(20.dp), tint = MaterialTheme.colorScheme.onSurface)
            Text(
                " ${EquipoTransmision.textoZoom(info.zoom)}",
                style = MaterialTheme.typography.labelLarge,
                fontWeight = FontWeight.Bold,
                color = MaterialTheme.colorScheme.onSurface,
            )
            Icon(Icons.Default.Close, null, Modifier.padding(start = 8.dp).size(18.dp), tint = MaterialTheme.colorScheme.onSurface)
        }
    }
}

/**
 * Ahorro de batería: con [ahorro] prendido y [alAire], si nadie toca la pantalla un rato se baja el brillo de esta
 * ventana (no el del sistema); cualquier toque lo regresa. El video que sale al aire no cambia.
 */
@Composable
internal fun Modifier.ahorroBrillo(ahorro: Boolean, alAire: Boolean): Modifier {
    val ventana = LocalContext.current.actividad()?.window
    var ultimoToque by remember { mutableLongStateOf(SystemClock.elapsedRealtime()) }
    var oscuro by remember { mutableStateOf(false) }
    LaunchedEffect(ahorro, alAire, ultimoToque) {
        oscuro = false
        delay(EquipoTransmision.SEGUNDOS_BRILLO * 1000L)
        oscuro = EquipoTransmision.bajarBrillo(ahorro, alAire, (SystemClock.elapsedRealtime() - ultimoToque) / 1000)
    }
    DisposableEffect(ventana, oscuro) {
        fun brillo(valor: Float) {
            val w = ventana ?: return
            w.attributes = w.attributes.apply { screenBrightness = valor }
        }
        brillo(if (oscuro) EquipoTransmision.BRILLO_AHORRO else WindowManager.LayoutParams.BRIGHTNESS_OVERRIDE_NONE)
        onDispose { brillo(WindowManager.LayoutParams.BRIGHTNESS_OVERRIDE_NONE) }
    }
    // Mira los toques sin quitárselos a nadie (pase inicial, sin consumir)
    return pointerInput(Unit) {
        awaitPointerEventScope {
            while (true) {
                awaitPointerEvent(PointerEventPass.Initial)
                ultimoToque = SystemClock.elapsedRealtime()
            }
        }
    }
}
