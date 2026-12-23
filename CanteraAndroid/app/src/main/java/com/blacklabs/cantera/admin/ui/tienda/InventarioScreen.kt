package com.blacklabs.cantera.admin.ui.tienda

import com.blacklabs.cantera.admin.ui.components.FormularioVista
import com.blacklabs.cantera.admin.ui.components.ImagenProducto
import com.blacklabs.cantera.admin.ui.components.TarjetaPrevia
import com.blacklabs.cantera.admin.ui.components.ChipsPrevia
import com.blacklabs.cantera.admin.ui.components.rememberErrorCampo
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.FactCheck
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Inventory2
import androidx.compose.material.icons.filled.Remove
import androidx.compose.material.icons.filled.SwapHoriz
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.ElevatedCard
import androidx.compose.material3.FilledTonalIconButton
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.blacklabs.cantera.admin.data.Existencias
import com.blacklabs.cantera.admin.data.Producto
import com.blacklabs.cantera.admin.data.PuntoVenta
import com.blacklabs.cantera.admin.data.TipoMovimiento
import com.blacklabs.cantera.admin.data.Usuario
import com.blacklabs.cantera.admin.data.dinero
import com.blacklabs.cantera.admin.data.parseCentavos
import com.blacklabs.cantera.admin.ui.components.ChipFiltro
import com.blacklabs.cantera.admin.ui.components.EmptyState
import com.blacklabs.cantera.admin.ui.components.LoadingBox
import com.blacklabs.cantera.admin.ui.components.MaxWidth
import com.blacklabs.cantera.admin.ui.components.SectionCard
import java.text.SimpleDateFormat
import java.util.Locale

// Inventario por punto de venta: stock, entradas, mermas, ajustes, traspasos entre puntos y el historial.
// Igual que public/admin/tienda/inventario.html. Ver POS.md → «Puntos de venta».

/** Stock de cada producto en el punto elegido, entradas/mermas/ajustes/traspasos y el historial de movimientos. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun InventarioContenido(usuario: Usuario, snackbar: SnackbarHostState, modifier: Modifier = Modifier) {
    val vm = catalogoViewModel(usuario)
    val state by vm.state.collectAsStateWithLifecycle()
    val movimientos by vm.movimientos.collectAsStateWithLifecycle()
    var texto by rememberSaveable { mutableStateOf("") }
    var soloBajo by rememberSaveable { mutableStateOf(false) }
    var mover by remember { mutableStateOf<Pair<Producto, TipoMovimiento>?>(null) }
    var traspaso by remember { mutableStateOf<Producto?>(null) }
    val lista = remember(state.productos, state.puntoId, state.puntosGuardados, texto, soloBajo) {
        // Los de stock bajo van primero (igual que el panel)
        state.enPunto.filter { (!soloBajo || it.stockBajo) && it.coincide(texto) }.sortedByDescending { it.stockBajo }
    }
    val fmt = remember { SimpleDateFormat("d MMM HH:mm", Locale.forLanguageTag("es-MX")) }

    LaunchedEffect(Unit) { vm.mensajes.collect { snackbar.showSnackbar(it) } }

    MaxWidth(max = 900.dp, modifier = modifier) {
        LazyColumn(contentPadding = PaddingValues(bottom = 32.dp), modifier = Modifier.fillMaxSize()) {
            if (state.variosPuntos) {
                item {
                    FlowRow(Modifier.padding(start = 16.dp, end = 16.dp, top = 8.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        state.puntos.forEach { p ->
                            ChipFiltro(selected = p.id == state.punto.id, onClick = { vm.elegirPunto(p.id) }, label = { Text(p.nombre) })
                        }
                    }
                }
            }
            item { Buscador(texto, { texto = it }, "Buscar producto o código…") }
            item {
                Row(Modifier.padding(horizontal = 16.dp), verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        Text(
                            (if (state.variosPuntos) "${state.punto.nombre.uppercase()} · " else "") + "VALOR A COSTO ${dinero(state.valorInventario)}",
                            style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                        Text(
                            "${state.stockBajo} CON STOCK BAJO", style = MaterialTheme.typography.labelSmall,
                            color = if (state.stockBajo > 0) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                    ChipFiltro(selected = soloBajo, onClick = { soloBajo = !soloBajo }, label = { Text("Solo stock bajo") })
                }
            }
            when {
                state.cargando -> item { LoadingBox(Modifier.padding(32.dp), "Cargando inventario…") }
                lista.isEmpty() -> item { EmptyState(Icons.Default.Inventory2, if (soloBajo) "Ningún producto con stock bajo" else "Sin productos", Modifier.padding(16.dp)) }
                else -> items(lista, key = { it.id }) { p -> Box(Modifier.animateItem()) {
                    ElevatedCard(Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 4.dp)) {
                        Row(Modifier.padding(start = 14.dp, end = 6.dp, top = 8.dp, bottom = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                            Column(Modifier.weight(1f)) {
                                Text(p.nombre, style = MaterialTheme.typography.titleSmall, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                Text(
                                    "Stock ${p.stock} · mínimo ${p.stockMinimo}" + (if (state.variosPuntos) " · total ${Existencias.total(p)}" else ""),
                                    style = MaterialTheme.typography.bodySmall,
                                    color = if (p.stockBajo) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.onSurfaceVariant,
                                )
                            }
                            FilledTonalIconButton(onClick = { vm.limpiarError(); mover = p to TipoMovimiento.Entrada }) { Icon(Icons.Default.Add, "Entrada") }
                            FilledTonalIconButton(onClick = { vm.limpiarError(); mover = p to TipoMovimiento.Merma }) { Icon(Icons.Default.Remove, "Merma") }
                            FilledTonalIconButton(onClick = { vm.limpiarError(); mover = p to TipoMovimiento.Ajuste }) { Icon(Icons.AutoMirrored.Filled.FactCheck, "Ajuste por conteo") }
                            if (state.puntos.size > 1) {
                                FilledTonalIconButton(onClick = { vm.limpiarError(); traspaso = p }) { Icon(Icons.Default.SwapHoriz, "Traspaso a otro punto") }
                            }
                        }
                    }
                } }
            }
            item {
                SectionCard("Últimos movimientos", Modifier.padding(16.dp)) {
                    val lm = movimientos
                    when {
                        lm == null -> Text("Cargando…", style = MaterialTheme.typography.bodySmall)
                        lm.isEmpty() -> Text(
                            "Entradas, mermas, ajustes y traspasos aparecerán aquí. Las ventas descuentan stock solas.",
                            style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                        else -> lm.forEach { m ->
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Column(Modifier.weight(1f)) {
                                    Text("${TipoMovimiento.etiqueta(m.tipo)} · ${m.nombre}", style = MaterialTheme.typography.bodyMedium, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                    Text(
                                        listOf(
                                            m.fecha?.let { fmt.format(it) } ?: "…",
                                            m.puntoNombre.ifBlank { null }?.takeIf { state.variosPuntos },
                                            "${m.stockAntes} → ${m.stockDespues}", m.nota.ifBlank { null }, m.usuarioNombre.ifBlank { null },
                                        ).filterNotNull().joinToString(" · "),
                                        style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 1, overflow = TextOverflow.Ellipsis,
                                    )
                                }
                                Text("${if (m.cantidad > 0) "+" else ""}${m.cantidad}", style = MaterialTheme.typography.titleSmall)
                            }
                        }
                    }
                }
            }
        }
    }

    mover?.let { (p, tipo) ->
        MovimientoDialog(
            producto = p, tipo = tipo, punto = state.punto.nombre.takeIf { state.variosPuntos },
            guardando = state.op.guardando, error = state.op.error,
            onGuardar = { cant, nota, costo -> vm.mover(p, tipo, cant, nota, costo) { mover = null } },
            onDismiss = { mover = null },
        )
    }
    traspaso?.let { p ->
        TraspasoDialog(
            producto = p, puntos = state.puntos, origenInicial = state.punto,
            guardando = state.op.guardando, error = state.op.error,
            onGuardar = { o, d, cant, nota -> vm.traspasar(p, o, d, cant, nota) { traspaso = null } },
            onDismiss = { traspaso = null },
        )
    }
}

@Composable
private fun MovimientoDialog(
    producto: Producto,
    tipo: TipoMovimiento,
    /** Nombre del punto (solo si hay más de uno). */
    punto: String?,
    guardando: Boolean,
    error: String?,
    onGuardar: (Long?, String, Long?) -> Unit,
    onDismiss: () -> Unit,
) {
    var cantidad by rememberSaveable { mutableStateOf(if (tipo == TipoMovimiento.Ajuste) producto.stock.toString() else "") }
    var costo by rememberSaveable { mutableStateOf("") }
    var nota by rememberSaveable { mutableStateOf("") }
    var errorCosto by remember { mutableStateOf(false) }
    val err = rememberErrorCampo(if (errorCosto) "El costo no es válido." else error, "cantidad", "costo")
    // Vista previa: stock antes → después (igual que previaMovimiento del panel)
    val antes = producto.stock
    val n = cantidad.trim().toLongOrNull()?.takeIf { it >= 0 }
    val despues = n?.let { antes + Existencias.delta(tipo, it, antes) }
    val costoCent = if (tipo == TipoMovimiento.Entrada) (if (costo.isBlank()) producto.costoCent else parseCentavos(costo)) else null
    FormularioVista(
        titulo = if (tipo == TipoMovimiento.Ajuste) "Ajuste de stock" else tipo.label,
        onCerrar = onDismiss,
        onGuardar = {
            err.alEnviar()
            val c = if (costo.isBlank()) null else parseCentavos(costo)
            if (costo.isNotBlank() && c == null) errorCosto = true
            else onGuardar(cantidad.trim().toLongOrNull(), nota, c)
        },
        error = err.pie,
        enviando = guardando,
        previa = {
            TarjetaPrevia(
                icono = Icons.Default.Inventory2,
                titulo = producto.nombre,
                vacio = false,
                detalle = (punto?.let { "$it · " } ?: "") + "stock actual $antes",
                dato = "$antes → ${despues ?: "?"}",
                peligro = despues != null && despues < antes,
                imagen = { ImagenProducto(producto.imagenUrl, 52.dp) },
                abajo = buildList {
                    if (n != null && costoCent != null) add("${dinero(costoCent)} c/u · ${dinero(costoCent * n)} en total")
                    if (despues != null && despues == antes) add("Sin cambio")
                }.takeIf { it.isNotEmpty() }?.let { chips -> { ChipsPrevia(chips) } },
            )
        },
    ) {
        OutlinedTextField(
            cantidad, { cantidad = it; err.alEscribir("cantidad") }, singleLine = true,
            isError = err.es("cantidad"), supportingText = err.texto("cantidad"),
            label = { Text(when (tipo) { TipoMovimiento.Ajuste -> "Stock contado"; TipoMovimiento.Entrada -> "Piezas que entran"; else -> "Piezas perdidas" }) },
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number), modifier = Modifier.fillMaxWidth(),
        )
        if (tipo == TipoMovimiento.Entrada) {
            OutlinedTextField(
                costo, { costo = it; errorCosto = false }, singleLine = true, prefix = { Text("$") },
                label = { Text("Costo por pieza (opcional)") }, placeholder = { Text(dinero(producto.costoCent).removePrefix("$")) },
                isError = err.es("costo"), supportingText = err.texto("costo"),
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal), modifier = Modifier.fillMaxWidth(),
            )
            Text(
                "¿Te lo surtió un proveedor? Mejor regístralo en Compras: así queda lo que se le pagó o se le debe.",
                style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
        OutlinedTextField(
            nota, { nota = it }, singleLine = true, label = { Text("Nota (opcional)") },
            placeholder = { Text(when (tipo) { TipoMovimiento.Entrada -> "Proveedor, factura…"; TipoMovimiento.Merma -> "Caducado, roto…"; else -> "Conteo de fin de mes…" }) },
            modifier = Modifier.fillMaxWidth(),
        )
    }
}

/** Pasar piezas de un punto de venta a otro (sale de uno y entra al otro, con su historial). */
@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun TraspasoDialog(
    producto: Producto,
    puntos: List<PuntoVenta>,
    origenInicial: PuntoVenta,
    guardando: Boolean,
    error: String?,
    onGuardar: (PuntoVenta?, PuntoVenta?, Long?, String) -> Unit,
    onDismiss: () -> Unit,
) {
    var origenId by rememberSaveable { mutableStateOf(origenInicial.id) }
    var destinoId by rememberSaveable { mutableStateOf(puntos.firstOrNull { it.id != origenInicial.id }?.id) }
    var cantidad by rememberSaveable { mutableStateOf("") }
    var nota by rememberSaveable { mutableStateOf("") }
    val origen = puntos.firstOrNull { it.id == origenId }
    val destino = puntos.firstOrNull { it.id == destinoId }
    val err = rememberErrorCampo(error, "cantidad")
    // Vista previa: cómo quedan los dos puntos (igual que previaTraspaso del panel)
    val n = cantidad.trim().toLongOrNull()?.takeIf { it > 0 }
    val enOrigen = origen?.let { Existencias.en(producto, it.id) } ?: 0L
    val enDestino = destino?.let { Existencias.en(producto, it.id) } ?: 0L
    FormularioVista(
        titulo = "Traspaso",
        onCerrar = onDismiss,
        onGuardar = { err.alEnviar(); onGuardar(origen, destino, cantidad.trim().toLongOrNull(), nota) },
        error = err.pie,
        enviando = guardando,
        textoGuardar = "Pasar",
        previa = {
            TarjetaPrevia(
                icono = Icons.Default.SwapHoriz,
                titulo = producto.nombre,
                vacio = n == null,
                detalle = "${origen?.nombre ?: "¿De dónde?"} → ${destino?.nombre ?: "¿A dónde?"}",
                dato = "${n ?: 0} ${if (n == 1L) "pza" else "pzas"}",
                imagen = { ImagenProducto(producto.imagenUrl, 52.dp) },
                abajo = {
                    ChipsPrevia(listOfNotNull(
                        origen?.let { "${it.nombre}: $enOrigen → ${enOrigen - (n ?: 0)}" },
                        destino?.let { "${it.nombre}: $enDestino → ${enDestino + (n ?: 0)}" },
                    ))
                },
            )
        },
    ) {
        Text("Sale de:", style = MaterialTheme.typography.bodySmall)
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            puntos.forEach { p ->
                ChipFiltro(selected = p.id == origenId, onClick = { origenId = p.id }, label = { Text("${p.nombre} (${Existencias.en(producto, p.id)})") })
            }
        }
        Text("Entra a:", style = MaterialTheme.typography.bodySmall)
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            puntos.forEach { p ->
                ChipFiltro(selected = p.id == destinoId, onClick = { destinoId = p.id }, label = { Text(p.nombre) }, enabled = p.id != origenId)
            }
        }
        OutlinedTextField(
            cantidad, { cantidad = it; err.alEscribir("cantidad") }, singleLine = true, label = { Text("Piezas que pasan") },
            isError = err.es("cantidad"), supportingText = err.texto("cantidad"),
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number), modifier = Modifier.fillMaxWidth(),
        )
        OutlinedTextField(nota, { nota = it }, singleLine = true, label = { Text("Nota (opcional)") }, modifier = Modifier.fillMaxWidth())
    }
}
