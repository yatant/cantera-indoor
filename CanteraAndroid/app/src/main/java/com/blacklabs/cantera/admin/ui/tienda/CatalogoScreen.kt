package com.blacklabs.cantera.admin.ui.tienda

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.automirrored.filled.FactCheck
import androidx.compose.material.icons.filled.Inventory2
import androidx.compose.material.icons.filled.Remove
import androidx.compose.material.icons.filled.Search
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Checkbox
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ElevatedCard
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ExposedDropdownMenuAnchorType
import androidx.compose.material3.ExposedDropdownMenuBox
import androidx.compose.material3.FilledTonalIconButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.blacklabs.cantera.admin.data.OpenFoodFacts
import com.blacklabs.cantera.admin.data.Producto
import com.blacklabs.cantera.admin.data.ResultadoOff
import com.blacklabs.cantera.admin.data.SIN_CATEGORIA
import com.blacklabs.cantera.admin.data.TipoMovimiento
import com.blacklabs.cantera.admin.data.Usuario
import com.blacklabs.cantera.admin.data.dinero
import com.blacklabs.cantera.admin.data.normalizarNombre
import com.blacklabs.cantera.admin.data.parseCentavos
import com.blacklabs.cantera.admin.ui.components.EmptyState
import com.blacklabs.cantera.admin.ui.components.ImagenProducto
import com.blacklabs.cantera.admin.ui.components.LoadingBox
import com.blacklabs.cantera.admin.ui.components.MaxWidth
import com.blacklabs.cantera.admin.ui.components.Pill
import com.blacklabs.cantera.admin.ui.components.SectionCard
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import java.text.SimpleDateFormat
import java.util.Locale
import com.blacklabs.cantera.admin.ui.components.ChipFiltro
import com.blacklabs.cantera.admin.ui.components.BotonFlotante
import androidx.compose.runtime.getValue
import androidx.compose.runtime.setValue

@Composable
fun catalogoViewModel(usuario: Usuario): CatalogoViewModel =
    viewModel(key = "catalogo-${usuario.uid}") { CatalogoViewModel(usuario) }

private fun Producto.coincide(q: String): Boolean {
    val n = normalizarNombre(q)
    return n.isEmpty() || normalizarNombre(nombre).contains(n) || codigo.contains(q.trim()) || normalizarNombre(categoria).contains(n)
}

@Composable
private fun Buscador(texto: String, onTexto: (String) -> Unit, placeholder: String) {
    OutlinedTextField(
        value = texto,
        onValueChange = onTexto,
        placeholder = { Text(placeholder) },
        leadingIcon = { Icon(Icons.Default.Search, null) },
        trailingIcon = { if (texto.isNotEmpty()) IconButton(onClick = { onTexto("") }) { Icon(Icons.Default.Close, "Borrar búsqueda") } },
        singleLine = true,
        modifier = Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 8.dp),
    )
}

// ---------- Catálogo ----------

/** Productos: alta y edición (precio, costo, código de barras, categoría, activo). */
@Composable
fun CatalogoContenido(usuario: Usuario, snackbar: SnackbarHostState, modifier: Modifier = Modifier) {
    val vm = catalogoViewModel(usuario)
    val state by vm.state.collectAsStateWithLifecycle()
    var texto by rememberSaveable { mutableStateOf("") }
    var inactivos by rememberSaveable { mutableStateOf(false) }
    var editar by remember { mutableStateOf<Producto?>(null) }
    val lista = remember(state.productos, texto, inactivos) { state.productos.filter { (inactivos || it.activo) && it.coincide(texto) } }

    LaunchedEffect(Unit) { vm.mensajes.collect { snackbar.showSnackbar(it) } }

    Box(modifier.fillMaxSize()) {
        MaxWidth(max = 900.dp) {
            Column(Modifier.fillMaxSize()) {
                Buscador(texto, { texto = it }, "Buscar por nombre, código o categoría…")
                Row(Modifier.padding(horizontal = 16.dp), verticalAlignment = Alignment.CenterVertically) {
                    Text(
                        "${state.activos.size} PRODUCTOS ACTIVOS",
                        style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        modifier = Modifier.weight(1f),
                    )
                    ChipFiltro(selected = inactivos, onClick = { inactivos = !inactivos }, label = { Text("Ver inactivos") })
                }
                when {
                    state.cargando -> LoadingBox(message = "Cargando catálogo…")
                    lista.isEmpty() -> EmptyState(
                        Icons.Default.Inventory2,
                        if (state.productos.isEmpty()) "Aún no hay productos" else "Sin coincidencias",
                        subtitle = if (state.productos.isEmpty()) "Da de alta el primero con el botón Nuevo." else null,
                    )
                    else -> LazyColumn(
                        contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 8.dp, bottom = 96.dp),
                        verticalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        items(lista, key = { it.id }) { p ->
                            ElevatedCard(onClick = { vm.limpiarError(); editar = p }, modifier = Modifier.fillMaxWidth()) {
                                Row(Modifier.padding(14.dp), verticalAlignment = Alignment.CenterVertically) {
                                    ImagenProducto(p.imagenUrl, 48.dp)
                                    Spacer(Modifier.width(12.dp))
                                    Column(Modifier.weight(1f)) {
                                        Row(verticalAlignment = Alignment.CenterVertically) {
                                            Text(p.nombre, style = MaterialTheme.typography.titleSmall, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f, fill = false))
                                            if (!p.activo) Pill("Inactivo", MaterialTheme.colorScheme.surfaceContainerHighest, MaterialTheme.colorScheme.onSurfaceVariant, Modifier.padding(start = 8.dp))
                                        }
                                        Text(
                                            listOf(p.categoria, p.codigo.ifEmpty { null }, "costo ${dinero(p.costoCent)}").filterNotNull().joinToString(" · "),
                                            style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 1, overflow = TextOverflow.Ellipsis,
                                        )
                                    }
                                    Column(horizontalAlignment = Alignment.End) {
                                        Text(dinero(p.precioCent), style = MaterialTheme.typography.titleMedium)
                                        Text(
                                            "STOCK ${p.stock}", style = MaterialTheme.typography.labelSmall,
                                            color = if (p.stockBajo) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.onSurfaceVariant,
                                        )
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
        BotonFlotante(
            onClick = { vm.limpiarError(); editar = Producto(id = "", nombre = "", categoria = "") },
            icon = { Icon(Icons.Default.Add, null) },
            text = { Text("Nuevo") },
            modifier = Modifier.align(Alignment.BottomEnd).padding(16.dp),
        )
    }

    editar?.let { p ->
        ProductoDialog(
            producto = p,
            categorias = state.categorias,
            guardando = state.op.guardando,
            error = state.op.error,
            onGuardar = { nuevo -> vm.guardar(nuevo) { editar = null } },
            onDismiss = { editar = null },
        )
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun ProductoDialog(
    producto: Producto,
    categorias: List<String>,
    guardando: Boolean,
    error: String?,
    onGuardar: (Producto) -> Unit,
    onDismiss: () -> Unit,
) {
    val nuevo = producto.id.isEmpty()
    var nombre by rememberSaveable { mutableStateOf(producto.nombre) }
    var codigo by rememberSaveable { mutableStateOf(producto.codigo) }
    var categoria by rememberSaveable { mutableStateOf(producto.categoria.takeIf { it != SIN_CATEGORIA }.orEmpty()) }
    var precio by rememberSaveable { mutableStateOf(if (nuevo) "" else centavosATexto(producto.precioCent)) }
    var costo by rememberSaveable { mutableStateOf(if (nuevo) "" else centavosATexto(producto.costoCent)) }
    var stock by rememberSaveable { mutableStateOf("0") }
    var minimo by rememberSaveable { mutableStateOf(producto.stockMinimo.toString()) }
    var activo by rememberSaveable { mutableStateOf(producto.activo) }
    var imagenUrl by rememberSaveable { mutableStateOf(producto.imagenUrl) }
    var errorLocal by remember { mutableStateOf<String?>(null) }
    var menuCat by remember { mutableStateOf(false) }
    var buscando by remember { mutableStateOf(false) }
    var avisoOff by remember { mutableStateOf<String?>(null) }
    val scope = rememberCoroutineScope()

    // Open Food Facts: llena solo lo que sigue vacío (no pisa lo que el admin ya escribió)
    suspend fun buscarEnOff(c: String) {
        buscando = true
        avisoOff = when (val r = OpenFoodFacts.buscar(c)) {
            is ResultadoOff.Encontrado -> {
                val off = r.producto
                if (nombre.isBlank()) nombre = off.nombre
                if (imagenUrl.isBlank()) imagenUrl = off.imagenUrl
                if (categoria.isBlank() && off.categoria != null) categoria = off.categoria
                "Encontrado en Open Food Facts: ${off.nombre}"
            }
            ResultadoOff.NoEncontrado -> "No está en Open Food Facts; llénalo a mano."
            ResultadoOff.SinConexion -> "No se pudo consultar Open Food Facts. Revisa la conexión."
        }
        buscando = false
    }
    // Al escanear o terminar de escribir un código nuevo se busca solo
    LaunchedEffect(codigo) {
        avisoOff = null
        if (OpenFoodFacts.codigoValido(codigo) && codigo != producto.codigo) {
            delay(400)
            buscarEnOff(codigo)
        }
    }

    AlertDialog(
        onDismissRequest = { if (!guardando) onDismiss() },
        title = { Text(if (nuevo) "Nuevo producto" else "Editar producto") },
        text = {
            Column(Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                OutlinedTextField(
                    nombre, { nombre = it }, label = { Text("Nombre") }, singleLine = true,
                    keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Sentences), modifier = Modifier.fillMaxWidth(),
                )
                OutlinedTextField(
                    codigo, { codigo = it.trim() }, label = { Text("Código de barras (opcional)") }, singleLine = true,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number), modifier = Modifier.fillMaxWidth(),
                    trailingIcon = {
                        if (buscando) CircularProgressIndicator(Modifier.size(20.dp), strokeWidth = 2.dp)
                        else IconButton(onClick = { scope.launch { buscarEnOff(codigo) } }, enabled = OpenFoodFacts.codigoValido(codigo)) {
                            Icon(Icons.Default.Search, "Buscar en Open Food Facts")
                        }
                    },
                    supportingText = avisoOff?.let { { Text(it) } },
                )
                Row(verticalAlignment = Alignment.CenterVertically) {
                    ImagenProducto(imagenUrl, 56.dp)
                    Spacer(Modifier.width(10.dp))
                    OutlinedTextField(
                        imagenUrl, { imagenUrl = it.trim() }, label = { Text("Foto (enlace, opcional)") }, singleLine = true,
                        placeholder = { Text("https://…") },
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Uri),
                        trailingIcon = { if (imagenUrl.isNotEmpty()) IconButton(onClick = { imagenUrl = "" }) { Icon(Icons.Default.Close, "Quitar foto") } },
                        modifier = Modifier.weight(1f),
                    )
                }
                ExposedDropdownMenuBox(expanded = menuCat && categorias.isNotEmpty(), onExpandedChange = { menuCat = it }) {
                    OutlinedTextField(
                        categoria, { categoria = it; menuCat = true }, label = { Text("Categoría") }, singleLine = true,
                        placeholder = { Text("Bebidas, Botanas…") },
                        modifier = Modifier.fillMaxWidth().menuAnchor(ExposedDropdownMenuAnchorType.PrimaryEditable),
                    )
                    val opciones = categorias.filter { it != SIN_CATEGORIA && normalizarNombre(it).contains(normalizarNombre(categoria)) }
                    if (opciones.isNotEmpty()) {
                        ExposedDropdownMenu(expanded = menuCat, onDismissRequest = { menuCat = false }) {
                            opciones.forEach { c -> DropdownMenuItem(text = { Text(c) }, onClick = { categoria = c; menuCat = false }) }
                        }
                    }
                }
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    OutlinedTextField(precio, { precio = it }, label = { Text("Precio") }, singleLine = true, prefix = { Text("$") },
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal), modifier = Modifier.weight(1f))
                    OutlinedTextField(costo, { costo = it }, label = { Text("Costo") }, singleLine = true, prefix = { Text("$") },
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal), modifier = Modifier.weight(1f))
                }
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    if (nuevo) {
                        OutlinedTextField(stock, { stock = it }, label = { Text("Stock inicial") }, singleLine = true,
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number), modifier = Modifier.weight(1f))
                    }
                    OutlinedTextField(minimo, { minimo = it }, label = { Text("Stock mínimo") }, singleLine = true,
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number), modifier = Modifier.weight(1f))
                }
                if (!nuevo) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Checkbox(activo, { activo = it })
                        Text("Activo (se vende en la caja)")
                    }
                    Text(
                        "El stock se cambia desde Inventario (entradas, mermas y ajustes) para que quede en el historial.",
                        style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
                (errorLocal ?: error)?.let { Text(it, color = MaterialTheme.colorScheme.error) }
            }
        },
        confirmButton = {
            TextButton(enabled = !guardando, onClick = {
                val precioCent = parseCentavos(precio)
                val costoCent = if (costo.isBlank()) 0L else parseCentavos(costo)
                val stockN = stock.trim().toLongOrNull()
                val minimoN = minimo.trim().toLongOrNull()
                errorLocal = when {
                    precioCent == null -> "Escribe un precio válido (por ejemplo 25 o 25.50)."
                    costoCent == null -> "El costo no es válido."
                    nuevo && (stockN == null || stockN < 0) -> "El stock inicial debe ser un número entero."
                    minimoN == null || minimoN < 0 -> "El stock mínimo debe ser un número entero."
                    imagenUrl.isNotEmpty() && !imagenUrl.startsWith("https://") -> "La foto debe ser un enlace que empiece con https://"
                    else -> null
                }
                if (errorLocal == null) {
                    onGuardar(
                        producto.copy(
                            nombre = nombre, codigo = codigo, categoria = categoria.ifBlank { SIN_CATEGORIA },
                            precioCent = precioCent!!, costoCent = costoCent!!, stockMinimo = minimoN!!,
                            stock = if (nuevo) stockN!! else producto.stock, activo = activo, imagenUrl = imagenUrl,
                        )
                    )
                }
            }) { Text(if (guardando) "Guardando…" else "Guardar") }
        },
        dismissButton = { TextButton(onClick = onDismiss, enabled = !guardando) { Text("Cancelar") } },
    )
}

private fun centavosATexto(cent: Long) = "%d.%02d".format(cent / 100, cent % 100)

// ---------- Inventario ----------

/** Stock de cada producto, entradas/mermas/ajustes y el historial de movimientos. */
@Composable
fun InventarioContenido(usuario: Usuario, snackbar: SnackbarHostState, modifier: Modifier = Modifier) {
    val vm = catalogoViewModel(usuario)
    val state by vm.state.collectAsStateWithLifecycle()
    val movimientos by vm.movimientos.collectAsStateWithLifecycle()
    var texto by rememberSaveable { mutableStateOf("") }
    var soloBajo by rememberSaveable { mutableStateOf(false) }
    var mover by remember { mutableStateOf<Pair<Producto, TipoMovimiento>?>(null) }
    val lista = remember(state.productos, texto, soloBajo) { state.activos.filter { (!soloBajo || it.stockBajo) && it.coincide(texto) } }
    val fmt = remember { SimpleDateFormat("d MMM HH:mm", Locale.forLanguageTag("es-MX")) }

    LaunchedEffect(Unit) { vm.mensajes.collect { snackbar.showSnackbar(it) } }

    MaxWidth(max = 900.dp, modifier = modifier) {
        LazyColumn(contentPadding = PaddingValues(bottom = 32.dp), modifier = Modifier.fillMaxSize()) {
            item { Buscador(texto, { texto = it }, "Buscar producto o código…") }
            item {
                Row(Modifier.padding(horizontal = 16.dp), verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        Text("VALOR A COSTO ${dinero(state.valorInventario)}", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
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
                else -> items(lista, key = { it.id }) { p ->
                    ElevatedCard(Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 4.dp)) {
                        Row(Modifier.padding(start = 14.dp, end = 6.dp, top = 8.dp, bottom = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                            Column(Modifier.weight(1f)) {
                                Text(p.nombre, style = MaterialTheme.typography.titleSmall, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                Text(
                                    "Stock ${p.stock} · mínimo ${p.stockMinimo}", style = MaterialTheme.typography.bodySmall,
                                    color = if (p.stockBajo) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.onSurfaceVariant,
                                )
                            }
                            FilledTonalIconButton(onClick = { vm.limpiarError(); mover = p to TipoMovimiento.Entrada }) { Icon(Icons.Default.Add, "Entrada") }
                            FilledTonalIconButton(onClick = { vm.limpiarError(); mover = p to TipoMovimiento.Merma }) { Icon(Icons.Default.Remove, "Merma") }
                            FilledTonalIconButton(onClick = { vm.limpiarError(); mover = p to TipoMovimiento.Ajuste }) { Icon(Icons.AutoMirrored.Filled.FactCheck, "Ajuste por conteo") }
                        }
                    }
                }
            }
            item {
                SectionCard("Últimos movimientos", Modifier.padding(16.dp)) {
                    val lm = movimientos
                    when {
                        lm == null -> Text("Cargando…", style = MaterialTheme.typography.bodySmall)
                        lm.isEmpty() -> Text(
                            "Entradas, mermas y ajustes aparecerán aquí. Las ventas descuentan stock solas.",
                            style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                        else -> lm.forEach { m ->
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Column(Modifier.weight(1f)) {
                                    Text("${TipoMovimiento.etiqueta(m.tipo)} · ${m.nombre}", style = MaterialTheme.typography.bodyMedium, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                    Text(
                                        listOf(m.fecha?.let { fmt.format(it) } ?: "…", "${m.stockAntes} → ${m.stockDespues}", m.nota.ifBlank { null }, m.usuarioNombre.ifBlank { null })
                                            .filterNotNull().joinToString(" · "),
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
            producto = p, tipo = tipo, guardando = state.op.guardando, error = state.op.error,
            onGuardar = { cant, nota, costo -> vm.mover(p, tipo, cant, nota, costo) { mover = null } },
            onDismiss = { mover = null },
        )
    }
}

@Composable
private fun MovimientoDialog(
    producto: Producto,
    tipo: TipoMovimiento,
    guardando: Boolean,
    error: String?,
    onGuardar: (Long?, String, Long?) -> Unit,
    onDismiss: () -> Unit,
) {
    var cantidad by rememberSaveable { mutableStateOf(if (tipo == TipoMovimiento.Ajuste) producto.stock.toString() else "") }
    var costo by rememberSaveable { mutableStateOf("") }
    var nota by rememberSaveable { mutableStateOf("") }
    var errorCosto by remember { mutableStateOf(false) }
    AlertDialog(
        onDismissRequest = { if (!guardando) onDismiss() },
        title = { Text(if (tipo == TipoMovimiento.Ajuste) "Ajuste de stock" else tipo.label) },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text("${producto.nombre} · stock actual ${producto.stock}", style = MaterialTheme.typography.bodyMedium)
                OutlinedTextField(
                    cantidad, { cantidad = it }, singleLine = true,
                    label = { Text(when (tipo) { TipoMovimiento.Ajuste -> "Stock contado"; TipoMovimiento.Entrada -> "Piezas que entran"; else -> "Piezas perdidas" }) },
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number), modifier = Modifier.fillMaxWidth(),
                )
                if (tipo == TipoMovimiento.Entrada) {
                    OutlinedTextField(
                        costo, { costo = it; errorCosto = false }, singleLine = true, prefix = { Text("$") },
                        label = { Text("Costo por pieza (opcional)") }, placeholder = { Text(dinero(producto.costoCent).removePrefix("$")) },
                        isError = errorCosto,
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal), modifier = Modifier.fillMaxWidth(),
                    )
                }
                OutlinedTextField(
                    nota, { nota = it }, singleLine = true, label = { Text("Nota (opcional)") },
                    placeholder = { Text(when (tipo) { TipoMovimiento.Entrada -> "Proveedor, factura…"; TipoMovimiento.Merma -> "Caducado, roto…"; else -> "Conteo de fin de mes…" }) },
                    modifier = Modifier.fillMaxWidth(),
                )
                (if (errorCosto) "El costo no es válido." else error)?.let { Text(it, color = MaterialTheme.colorScheme.error) }
            }
        },
        confirmButton = {
            TextButton(enabled = !guardando, onClick = {
                val costoCent = if (costo.isBlank()) null else parseCentavos(costo)
                if (costo.isNotBlank() && costoCent == null) errorCosto = true
                else onGuardar(cantidad.trim().toLongOrNull(), nota, costoCent)
            }) { Text(if (guardando) "Guardando…" else "Guardar") }
        },
        dismissButton = { TextButton(onClick = onDismiss, enabled = !guardando) { Text("Cancelar") } },
    )
}
