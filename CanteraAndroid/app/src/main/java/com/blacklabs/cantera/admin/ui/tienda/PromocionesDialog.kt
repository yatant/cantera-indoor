package com.blacklabs.cantera.admin.ui.tienda

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Percent
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Checkbox
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ExposedDropdownMenuAnchorType
import androidx.compose.material3.ExposedDropdownMenuBox
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import com.blacklabs.cantera.admin.data.AplicaPromocion
import com.blacklabs.cantera.admin.data.Promocion
import com.blacklabs.cantera.admin.data.TipoPromocion
import com.blacklabs.cantera.admin.ui.components.Button
import com.blacklabs.cantera.admin.ui.components.ChipFiltro
import com.blacklabs.cantera.admin.ui.components.ConfirmDialog
import com.blacklabs.cantera.admin.ui.components.ControlSegmentado
import com.blacklabs.cantera.admin.ui.components.FormularioVista
import com.blacklabs.cantera.admin.ui.components.Pill
import com.blacklabs.cantera.admin.ui.components.TarjetaPrevia
import com.blacklabs.cantera.admin.ui.components.rememberErrorCampo

/** Lista de promociones y, al tocar una o «Nueva promoción», su formulario. Igual que «Promociones» en el catálogo del panel. */
@Composable
internal fun PromocionesDialog(state: CatalogoUiState, vm: CatalogoViewModel, onDismiss: () -> Unit) {
    var editor by remember { mutableStateOf<Promocion?>(null) }
    val abrir: (Promocion) -> Unit = { vm.limpiarError(); editor = it }
    editor?.let { p ->
        PromocionForm(p, state, onGuardar = { vm.guardarPromocion(it) { editor = null } }, onQuitar = { vm.quitarPromocion(p) { editor = null } }, onVolver = { editor = null })
        return
    }
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Promociones") },
        text = {
            Column(Modifier.verticalScroll(rememberScrollState())) {
                Text(
                    "La caja las aplica sola. Si a un producto le tocan varias, usa la que más descuenta.",
                    style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                if (state.promociones.isEmpty()) Text("Aún no hay promociones.", Modifier.padding(vertical = 16.dp))
                state.promociones.forEach { p ->
                    Row(
                        Modifier.fillMaxWidth().clickable { abrir(p) }.heightIn(min = 48.dp).padding(vertical = 10.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Column(Modifier.weight(1f).padding(end = 8.dp)) {
                            Text(p.nombre, style = MaterialTheme.typography.titleSmall)
                            Text(p.describir(state.nombreProducto(p.valor)), style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                        Pill(if (p.activo) "Activa" else "Apagada", MaterialTheme.colorScheme.surfaceContainerHighest, MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                }
            }
        },
        confirmButton = { Button(onClick = { abrir(Promocion(lleva = 2, paga = 1)) }) { Text("Nueva promoción") } },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Cerrar") } },
    )
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun PromocionForm(p: Promocion, state: CatalogoUiState, onGuardar: (Promocion) -> Unit, onQuitar: () -> Unit, onVolver: () -> Unit) {
    var e by remember { mutableStateOf(if (p.id.isEmpty()) p.copy(porcentaje = null) else p) }
    var quitar by remember { mutableStateOf(false) }
    val err = rememberErrorCampo(state.op.error, "nombre", "lleva", "paga", "porcentaje")
    val guardando = state.op.guardando
    FormularioVista(
        titulo = if (p.id.isEmpty()) "Nueva promoción" else "Editar promoción",
        onCerrar = { if (!guardando) onVolver() },
        onGuardar = { err.alEnviar(); onGuardar(e) },
        error = err.pie,
        enviando = guardando,
        textoCancelar = "Volver",
        previa = {
            TarjetaPrevia(
                icono = Icons.Default.Percent, titulo = e.nombre.trim().ifEmpty { "Nombre de la promoción" }, vacio = e.nombre.isBlank(),
                detalle = e.describir(state.nombreProducto(e.valor)), dato = if (e.activo) "Activa" else "Apagada",
            )
        },
    ) {
        OutlinedTextField(
            e.nombre, { e = e.copy(nombre = it.take(40)); err.alEscribir("nombre") }, label = { Text("Nombre (sale en el ticket)") },
            placeholder = { Text("Ej. 2x1 en refrescos") }, singleLine = true, isError = err.es("nombre"), supportingText = err.texto("nombre"),
            keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Sentences), modifier = Modifier.fillMaxWidth(),
        )
        ControlSegmentado(TipoPromocion.entries, e.tipo, { e = e.copy(tipo = it) }, { it.label })
        if (e.tipo == TipoPromocion.NxM) {
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                CampoEntero("Lleva (piezas)", e.lleva, 2, err.es("lleva"), err.texto("lleva"), Modifier.weight(1f)) { e = e.copy(lleva = it); err.alEscribir("lleva") }
                CampoEntero("Paga (piezas)", e.paga, 2, err.es("paga"), err.texto("paga"), Modifier.weight(1f)) { e = e.copy(paga = it); err.alEscribir("paga") }
            }
            Nota("Cuenta piezas del mismo producto; no mezcla productos distintos.")
        } else {
            CampoEntero("Porcentaje de descuento", e.porcentaje, 3, err.es("porcentaje"), err.texto("porcentaje"), Modifier.fillMaxWidth()) {
                e = e.copy(porcentaje = it); err.alEscribir("porcentaje")
            }
            Nota("Se redondea a 50 centavos.")
        }
        Text("Aplica a", style = MaterialTheme.typography.labelLarge)
        ControlSegmentado(AplicaPromocion.entries, e.aplica, { e = e.copy(aplica = it, valor = "") }, { it.label })
        when (e.aplica) {
            AplicaPromocion.Todo -> Unit
            AplicaPromocion.Categoria -> Selector("Categoría", e.valor, state.categorias.map { it to it }) { e = e.copy(valor = it) }
            AplicaPromocion.Producto -> Selector("Producto", state.nombreProducto(e.valor), state.activos.sortedBy { it.nombre.lowercase() }.map { it.id to it.nombre }) { e = e.copy(valor = it) }
        }
        Text("Días (ninguno = todos)", style = MaterialTheme.typography.labelLarge)
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Promocion.DIAS.forEachIndexed { d, n ->
                ChipFiltro(selected = d in e.dias, onClick = { e = e.copy(dias = if (d in e.dias) e.dias - d else (e.dias + d).sorted()) }, label = { Text(n) })
            }
        }
        Row(verticalAlignment = Alignment.CenterVertically) {
            Checkbox(e.activo, { e = e.copy(activo = it) })
            Text("Activa (la caja la aplica)")
        }
        if (p.id.isNotEmpty()) TextButton(onClick = { quitar = true }, enabled = !guardando) { Text("Quitar promoción", color = MaterialTheme.colorScheme.error) }
    }
    if (quitar) ConfirmDialog(
        title = "¿Quitar «${p.nombre}»?",
        text = "La caja deja de aplicarla. Las ventas ya cobradas no cambian.",
        confirmLabel = "Quitar",
        onConfirm = { quitar = false; onQuitar() },
        onDismiss = { quitar = false },
        destructive = true,
    )
}

private fun CatalogoUiState.nombreProducto(id: String): String = productos.firstOrNull { it.id == id }?.nombre.orEmpty()

@Composable
private fun Nota(texto: String) = Text(texto, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)

@Composable
private fun CampoEntero(etiqueta: String, valor: Int?, digitos: Int, error: Boolean, ayuda: (@Composable () -> Unit)?, modifier: Modifier, onCambio: (Int?) -> Unit) {
    OutlinedTextField(
        valor?.toString().orEmpty(), { t -> onCambio(t.filter { it.isDigit() }.take(digitos).toIntOrNull()) }, label = { Text(etiqueta) }, singleLine = true,
        isError = error, supportingText = ayuda, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number), modifier = modifier,
    )
}

/** Campo que se elige de una lista: [opciones] son (valor, texto). */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun Selector(etiqueta: String, elegido: String, opciones: List<Pair<String, String>>, onElegir: (String) -> Unit) {
    var abierto by remember { mutableStateOf(false) }
    ExposedDropdownMenuBox(expanded = abierto, onExpandedChange = { abierto = it }) {
        OutlinedTextField(
            elegido, {}, readOnly = true, label = { Text(etiqueta) }, placeholder = { Text("Elige…") }, singleLine = true,
            modifier = Modifier.fillMaxWidth().menuAnchor(ExposedDropdownMenuAnchorType.PrimaryNotEditable),
        )
        ExposedDropdownMenu(expanded = abierto, onDismissRequest = { abierto = false }) {
            opciones.forEach { (v, t) -> DropdownMenuItem(text = { Text(t) }, onClick = { onElegir(v); abierto = false }) }
        }
    }
}
