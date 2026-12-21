package com.blacklabs.cantera.admin.ui.components

import androidx.compose.animation.animateColorAsState
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.automirrored.filled.ArrowForward
import androidx.compose.material.icons.filled.Check
import com.blacklabs.cantera.admin.ui.components.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties

/**
 * Formulario estándar de la app: vista previa arriba (siempre visible), pasos opcionales y botones abajo.
 * Espejo de `<form-vista>` del panel (public/js/admin/comun/formulario.js). Regla (BEST_PRACTICES.md): todo
 * formulario lleva vista previa; si tiene más de 5 campos, va por [pasos] con alto fijo (no cambia de tamaño
 * al cambiar de paso). Sin [pasos] es una sola pantalla y solo llama [onGuardar].
 *
 * «Siguiente» llama [onSiguiente]: el formulario revisa y decide el paso con [com.blacklabs.cantera.admin.domain.PasosFormulario].
 */
@Composable
fun FormularioVista(
    titulo: String,
    onCerrar: () -> Unit,
    onGuardar: () -> Unit,
    previa: @Composable () -> Unit,
    pasos: List<String>? = null,
    paso: Int = 1,
    onPaso: (Int) -> Unit = {},
    onSiguiente: () -> Unit = {},
    /** Error general (al pie); los de un campo van en su supportingText. */
    error: String? = null,
    enviando: Boolean = false,
    /** Al editar se puede guardar desde cualquier paso. */
    guardarSiempre: Boolean = false,
    textoGuardar: String = "Guardar",
    textoCancelar: String = "Cancelar",
    /** Acción que no se deshace (cancelar una venta o compra): botón rojo. */
    peligro: Boolean = false,
    /** Falso deshabilita Guardar (p. ej. una cortesía sin admins con PIN). Espejo de `puede-guardar`. */
    puedeGuardar: Boolean = true,
    /** Formulario con renglones (compra): más ancho en tableta. Espejo de `ancho`. */
    ancho: Boolean = false,
    contenido: @Composable ColumnScope.() -> Unit,
) {
    val ultimo = pasos == null || paso >= pasos.size
    Dialog(onDismissRequest = { if (!enviando) onCerrar() }, properties = DialogProperties(usePlatformDefaultWidth = false)) {
        Surface(
            shape = RoundedCornerShape(28.dp),
            color = MaterialTheme.colorScheme.surfaceContainerHigh,
            modifier = Modifier.padding(horizontal = 12.dp, vertical = 24.dp).widthIn(max = if (ancho) 760.dp else 560.dp).fillMaxWidth()
                .then(if (pasos != null) Modifier.fillMaxHeight(0.92f) else Modifier.heightIn(max = 720.dp))
                .imePadding(),
        ) {
            Column(Modifier.padding(top = 20.dp, start = 20.dp, end = 20.dp, bottom = 12.dp)) {
                Text(titulo, style = MaterialTheme.typography.headlineSmall)
                Spacer(Modifier.height(12.dp))
                Box(Modifier.semantics { liveRegion = LiveRegionMode.Polite }) { previa() }
                if (pasos != null) {
                    Spacer(Modifier.height(12.dp))
                    IndicadorPasos(pasos, paso, onPaso)
                }
                Spacer(Modifier.height(8.dp))
                Column(
                    Modifier.weight(1f, fill = pasos != null).verticalScroll(rememberScrollState()),
                    verticalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    contenido()
                    error?.let { Text(it, color = MaterialTheme.colorScheme.error) }
                }
                HorizontalDivider(Modifier.padding(vertical = 8.dp))
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp, Alignment.End), verticalAlignment = Alignment.CenterVertically) {
                    if (pasos == null || paso == 1) TextButton(onClick = onCerrar, enabled = !enviando) { Text(textoCancelar) }
                    else TextButton(onClick = { onPaso(paso - 1) }) {
                        Icon(Icons.AutoMirrored.Filled.ArrowBack, null, Modifier.size(18.dp)); Spacer(Modifier.width(4.dp)); Text("Atrás")
                    }
                    if (!ultimo) {
                        if (guardarSiempre) TextButton(onClick = onGuardar, enabled = !enviando) { Text(textoGuardar) }
                        Button(onClick = onSiguiente) {
                            Text("Siguiente"); Spacer(Modifier.width(4.dp)); Icon(Icons.AutoMirrored.Filled.ArrowForward, null, Modifier.size(18.dp))
                        }
                    } else {
                        Button(
                            onClick = onGuardar, enabled = !enviando && puedeGuardar,
                            colors = if (peligro) ButtonDefaults.buttonColors(containerColor = MaterialTheme.colorScheme.error) else botonRelleno(),
                        ) { Text(if (enviando) "Guardando…" else textoGuardar) }
                    }
                }
            }
        }
    }
}

/** «1 Código · 2 Producto · …»: se puede tocar cualquier paso. Espejo de `.pasos` del panel. */
@Composable
private fun IndicadorPasos(pasos: List<String>, paso: Int, onPaso: (Int) -> Unit) {
    val c = MaterialTheme.colorScheme
    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        pasos.forEachIndexed { i, t ->
            val n = i + 1
            val on = n == paso
            val hecho = n < paso
            val linea by animateColorAsState(if (on) c.primary else if (hecho) c.primary.copy(alpha = .45f) else c.outlineVariant, label = "linea")
            Column(
                Modifier.weight(1f).clickable(role = Role.Tab) { onPaso(n) }.semantics { selected = on }.padding(top = 4.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
            ) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Box(
                        Modifier.size(22.dp).background(if (on) c.primary else if (hecho) c.primaryContainer else c.surfaceVariant, CircleShape),
                        contentAlignment = Alignment.Center,
                    ) {
                        if (hecho) Icon(Icons.Default.Check, null, Modifier.size(14.dp), tint = c.primary)
                        else Text("$n", style = MaterialTheme.typography.labelSmall, color = if (on) c.onPrimary else c.onSurfaceVariant)
                    }
                    Spacer(Modifier.width(4.dp))
                    Text(
                        t, style = MaterialTheme.typography.labelMedium, maxLines = 1, overflow = TextOverflow.Ellipsis,
                        fontWeight = if (on) FontWeight.Bold else FontWeight.Medium, color = if (on) c.onSurface else c.onSurfaceVariant,
                    )
                }
                Spacer(Modifier.height(6.dp))
                Box(Modifier.fillMaxWidth().height(3.dp).background(linea, RoundedCornerShape(2.dp)))
            }
        }
    }
}

/**
 * Tarjeta de vista previa estándar: icono, título (lo que se está creando), detalle y un dato grande a la
 * derecha (precio, monto…). [abajo] agrega algo debajo (p. ej. el código de barras). Espejo de `.previa` del panel.
 */
@Composable
fun TarjetaPrevia(
    icono: ImageVector?,
    titulo: String,
    vacio: Boolean,
    detalle: String? = null,
    dato: String? = null,
    /** Algo que baja o se pierde (merma, cancelar): la tarjeta va en rojo. */
    peligro: Boolean = false,
    imagen: (@Composable () -> Unit)? = null,
    abajo: (@Composable () -> Unit)? = null,
) {
    val c = MaterialTheme.colorScheme
    val acento = if (peligro) c.error else c.primary
    val fondo = if (peligro) c.errorContainer else c.primaryContainer
    Column(
        Modifier.fillMaxWidth()
            .background(Brush.linearGradient(listOf(fondo.copy(alpha = .55f), c.surfaceContainerHigh)), RoundedCornerShape(16.dp))
            .border(1.dp, acento.copy(alpha = .3f), RoundedCornerShape(16.dp))
            .padding(14.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            if (imagen != null) imagen()
            else if (icono != null) Box(Modifier.size(52.dp).background(c.surface, RoundedCornerShape(14.dp)), contentAlignment = Alignment.Center) {
                Icon(icono, null, tint = acento)
            }
            Spacer(Modifier.width(14.dp))
            Column(Modifier.weight(1f)) {
                Text(
                    titulo, style = MaterialTheme.typography.titleLarge, maxLines = 1, overflow = TextOverflow.Ellipsis,
                    color = if (vacio) c.onSurface.copy(alpha = .45f) else c.onSurface,
                )
                detalle?.let {
                    Text(it, style = MaterialTheme.typography.labelMedium, color = c.primary, maxLines = 1, overflow = TextOverflow.Ellipsis)
                }
            }
            dato?.let {
                Spacer(Modifier.width(8.dp))
                Text(it, style = MaterialTheme.typography.headlineSmall, color = if (vacio) acento.copy(alpha = .45f) else acento, maxLines = 1)
            }
        }
        abajo?.invoke()
    }
}

/** Chips debajo de la tarjeta de vista previa (contacto, categorías…); [nueva] sale marcada con «+». Espejo de `.previa-abajo .chip-cat`. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun ChipsPrevia(chips: List<String>, nueva: String? = null) {
    val c = MaterialTheme.colorScheme
    FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
        chips.forEach { t ->
            Text(
                t, style = MaterialTheme.typography.labelMedium, color = c.primary, maxLines = 1, overflow = TextOverflow.Ellipsis,
                modifier = Modifier.background(c.primary.copy(alpha = .12f), RoundedCornerShape(50)).padding(horizontal = 10.dp, vertical = 4.dp),
            )
        }
        nueva?.let { t ->
            Text(
                "+ $t", style = MaterialTheme.typography.labelMedium, color = c.primary, fontWeight = FontWeight.Bold,
                modifier = Modifier.border(1.dp, c.primary.copy(alpha = .6f), RoundedCornerShape(50)).padding(horizontal = 10.dp, vertical = 4.dp),
            )
        }
    }
}
