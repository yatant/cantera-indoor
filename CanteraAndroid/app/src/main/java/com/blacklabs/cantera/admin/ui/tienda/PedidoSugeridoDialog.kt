package com.blacklabs.cantera.admin.ui.tienda

import com.blacklabs.cantera.admin.ui.components.TarjetaPrevia
import androidx.compose.material.icons.automirrored.filled.Assignment
import androidx.compose.material.icons.filled.Remove
import androidx.compose.material.icons.filled.Add
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Close
import com.blacklabs.cantera.admin.ui.components.Button
import androidx.compose.material3.Checkbox
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ExposedDropdownMenuAnchorType
import androidx.compose.material3.ExposedDropdownMenuBox
import androidx.compose.material3.ExposedDropdownMenuDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedCard
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import com.blacklabs.cantera.admin.data.PedidoSugerido
import com.blacklabs.cantera.admin.data.Producto
import com.blacklabs.cantera.admin.data.Proveedor
import com.blacklabs.cantera.admin.data.dinero
import com.blacklabs.cantera.admin.ui.components.EmptyState
import com.blacklabs.cantera.admin.ui.components.LoadingBox

/**
 * Pedido sugerido (Tienda → Compras): lo que conviene comprar según lo vendido el mes pasado y este,
 * más el stock mínimo de cada punto. Igual que el panel web. Al aceptar abre la nueva compra ya llena.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
internal fun PedidoSugeridoDialog(
    state: ComprasUiState,
    onReintentar: () -> Unit,
    onCrear: (Proveedor?, List<Pair<Producto, Long>>) -> Unit,
    onDismiss: () -> Unit,
) {
    val activos = state.proveedoresActivos
    var proveedor by remember { mutableStateOf(activos.singleOrNull()) }
    var menu by remember { mutableStateOf(false) }
    var cobertura by remember { mutableStateOf(PedidoSugerido.DIAS_COBERTURA_DEFAULT.toString()) }
    // Lo que el admin cambió: qué no se pide y piezas a mano
    val quitados = remember { mutableStateMapOf<String, Boolean>() }
    val piezas = remember { mutableStateMapOf<String, String>() }
    // Al cambiar los días se recalculan las piezas (se conserva qué está palomeado)
    LaunchedEffect(cobertura) { piezas.clear() }

    val ventas = state.ventasPedido
    val ultimo = remember(state.compras, state.pendientes) { PedidoSugerido.ultimoProveedor(state.compras.orEmpty() + state.pendientes) }
    val lista = if (ventas == null) emptyList() else PedidoSugerido.calcular(
        productos = state.productos, ventas = ventas, diasCobertura = cobertura.toIntOrNull() ?: 0,
        numPuntos = state.puntos.size, ultimoProveedor = ultimo, proveedorId = proveedor?.id.orEmpty(),
    )
    fun cantidad(r: PedidoSugerido.Renglon) = piezas[r.productoId]?.let { it.toLongOrNull() ?: 0L } ?: r.cantidad
    val elegidos = lista.filter { quitados[it.productoId] != true && cantidad(it) > 0 }.map { it.copy(cantidad = cantidad(it)) }
    val total = PedidoSugerido.total(elegidos)
    val nombreProveedor = { id: String -> state.proveedores.orEmpty().firstOrNull { it.id == id }?.nombre.orEmpty() }

    Dialog(onDismissRequest = onDismiss, properties = DialogProperties(usePlatformDefaultWidth = false)) {
        Surface(Modifier.fillMaxSize()) {
            Column(Modifier.fillMaxSize().imePadding()) {
                Row(Modifier.fillMaxWidth().padding(horizontal = 4.dp, vertical = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                    IconButton(onClick = onDismiss) { Icon(Icons.Default.Close, "Cerrar") }
                    Text("Pedido sugerido", style = MaterialTheme.typography.titleLarge, modifier = Modifier.weight(1f))
                    Button(
                        onClick = {
                            val porId = state.productos.associateBy { it.id }
                            onCrear(proveedor, elegidos.mapNotNull { r -> porId[r.productoId]?.let { it to r.cantidad } })
                        },
                        enabled = elegidos.isNotEmpty(), modifier = Modifier.padding(end = 8.dp),
                    ) { Text("Crear compra") }
                }
                HorizontalDivider()
                Column(
                    Modifier.weight(1f).verticalScroll(rememberScrollState()).padding(16.dp).widthIn(max = 720.dp).align(Alignment.CenterHorizontally),
                    verticalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    // Vista previa del pedido (↔ tarjeta de «Pedido sugerido» del panel)
                    TarjetaPrevia(
                        icono = Icons.AutoMirrored.Filled.Assignment,
                        titulo = proveedor?.nombre ?: "Todos los proveedores",
                        vacio = elegidos.isEmpty(),
                        detalle = "${elegidos.size} ${if (elegidos.size == 1) "producto" else "productos"} para ${cobertura.toIntOrNull() ?: 0} días",
                        dato = dinero(total),
                    )
                    Text(
                        "Lo que conviene comprar para aguantar los días que pongas, según lo que se vendió el mes pasado y este, más el stock mínimo de cada punto de venta. Palomea lo que vas a pedir y ajusta las piezas.",
                        style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                    Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                        ExposedDropdownMenuBox(expanded = menu, onExpandedChange = { menu = it }, modifier = Modifier.weight(1f)) {
                            OutlinedTextField(
                                value = proveedor?.nombre ?: "Todos", onValueChange = {}, readOnly = true, label = { Text("Proveedor") },
                                trailingIcon = { ExposedDropdownMenuDefaults.TrailingIcon(menu) },
                                modifier = Modifier.fillMaxWidth().menuAnchor(ExposedDropdownMenuAnchorType.PrimaryNotEditable),
                            )
                            ExposedDropdownMenu(expanded = menu, onDismissRequest = { menu = false }) {
                                DropdownMenuItem(text = { Text("Todos") }, onClick = { proveedor = null; menu = false })
                                activos.forEach { p -> DropdownMenuItem(text = { Text(p.nombre) }, onClick = { proveedor = p; menu = false }) }
                            }
                        }
                        OutlinedTextField(
                            cobertura, { cobertura = it.filter(Char::isDigit).take(2) }, label = { Text("Días que debe alcanzar") },
                            singleLine = true, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number), modifier = Modifier.width(170.dp),
                        )
                    }
                    if (state.puntos.size > 1) {
                        Text(
                            "Se calcula con el stock de todos los puntos. La compra entra al punto que elijas; después puedes traspasar en Inventario.",
                            style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                    when {
                        state.errorPedido != null -> {
                            Text(state.errorPedido, color = MaterialTheme.colorScheme.error)
                            Button(onClick = onReintentar) { Text("Reintentar") }
                        }
                        ventas == null -> LoadingBox(Modifier.padding(32.dp), "Leyendo ventas…")
                        lista.isEmpty() -> EmptyState(
                            Icons.Default.CheckCircle, "No hace falta comprar nada",
                            subtitle = "Con lo que hay alcanza para esos días y nada está bajo su mínimo.",
                        )
                        else -> {
                            val urgentes = PedidoSugerido.cuantosUrgentes(lista)
                            if (urgentes > 0) Text(
                                "${if (urgentes == 1) "1 producto se acaba" else "$urgentes productos se acaban"} en menos de una semana",
                                style = MaterialTheme.typography.labelLarge, color = MaterialTheme.colorScheme.error,
                            )
                            OutlinedCard(Modifier.fillMaxWidth()) {
                                lista.forEachIndexed { i, r ->
                                    if (i > 0) HorizontalDivider()
                                    val elegido = quitados[r.productoId] != true
                                    Row(Modifier.fillMaxWidth().padding(end = 12.dp, top = 6.dp, bottom = 6.dp), verticalAlignment = Alignment.CenterVertically) {
                                        Checkbox(checked = elegido, onCheckedChange = { quitados[r.productoId] = !it })
                                        Column(Modifier.weight(1f)) {
                                            Text(r.nombre, style = MaterialTheme.typography.bodyLarge)
                                            val detalle = buildList {
                                                add("stock ${r.stock}")
                                                add(r.alcanzaDias?.let { "alcanza $it ${if (it == 1L) "día" else "días"}" } ?: "no se ha vendido")
                                                if (r.vendidas > 0) add("vende %.1f al día".format(r.porDiaDecimas / 10.0))
                                                if (r.minimo > 0) add("mínimo ${r.minimo}")
                                                if (r.proveedorId.isNotEmpty() && r.proveedorId != proveedor?.id) add("la última vez a ${nombreProveedor(r.proveedorId)}")
                                            }.joinToString(" · ")
                                            Text(
                                                detalle, style = MaterialTheme.typography.bodySmall,
                                                color = if (PedidoSugerido.urgente(r)) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.onSurfaceVariant,
                                            )
                                            Text(dinero(cantidad(r) * r.costoCent), style = MaterialTheme.typography.bodySmall)
                                        }
                                        // − y + junto a las piezas (igual que el panel)
                                        androidx.compose.material3.IconButton(onClick = { piezas[r.productoId] = (cantidad(r) - 1).coerceAtLeast(0).toString() }, enabled = elegido) {
                                            androidx.compose.material3.Icon(Icons.Default.Remove, "Una pieza menos de ${r.nombre}")
                                        }
                                        OutlinedTextField(
                                            value = piezas[r.productoId] ?: r.cantidad.toString(),
                                            onValueChange = { piezas[r.productoId] = it.filter(Char::isDigit).take(5) },
                                            label = { Text("Piezas") }, singleLine = true, enabled = elegido,
                                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number), modifier = Modifier.width(80.dp),
                                        )
                                        androidx.compose.material3.IconButton(onClick = { piezas[r.productoId] = (cantidad(r) + 1).toString() }, enabled = elegido) {
                                            androidx.compose.material3.Icon(Icons.Default.Add, "Una pieza más de ${r.nombre}")
                                        }
                                    }
                                }
                            }
                            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.End, verticalAlignment = Alignment.CenterVertically) {
                                Text("${elegidos.size} ${if (elegidos.size == 1) "producto" else "productos"} · total  ", style = MaterialTheme.typography.titleSmall)
                                Text(dinero(total), style = MaterialTheme.typography.headlineSmall)
                            }
                        }
                    }
                }
            }
        }
    }
}
