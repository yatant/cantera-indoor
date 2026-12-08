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
import androidx.compose.material.icons.filled.Inventory2
import androidx.compose.material.icons.filled.Search
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Checkbox
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ElevatedCard
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ExposedDropdownMenuAnchorType
import androidx.compose.material3.ExposedDropdownMenuBox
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
import com.blacklabs.cantera.admin.data.Categorias
import com.blacklabs.cantera.admin.data.Existencias
import com.blacklabs.cantera.admin.data.PuntoVenta
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import com.blacklabs.cantera.admin.ui.components.ChipAccion
import com.blacklabs.cantera.admin.data.ResultadoOff
import com.blacklabs.cantera.admin.data.SIN_CATEGORIA
import com.blacklabs.cantera.admin.data.Usuario
import com.blacklabs.cantera.admin.data.dinero
import com.blacklabs.cantera.admin.data.normalizarNombre
import com.blacklabs.cantera.admin.data.parseCentavos
import com.blacklabs.cantera.admin.ui.components.EmptyState
import com.blacklabs.cantera.admin.ui.components.ImagenProducto
import com.blacklabs.cantera.admin.ui.components.LoadingBox
import com.blacklabs.cantera.admin.ui.components.MaxWidth
import com.blacklabs.cantera.admin.ui.components.Pill
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import com.blacklabs.cantera.admin.ui.components.ChipFiltro
import com.blacklabs.cantera.admin.ui.components.BotonFlotante
import androidx.compose.runtime.getValue
import androidx.compose.runtime.setValue

@Composable
fun catalogoViewModel(usuario: Usuario): CatalogoViewModel =
    viewModel(key = "catalogo-${usuario.uid}") { CatalogoViewModel(usuario) }

internal fun Producto.coincide(q: String): Boolean {
    val n = normalizarNombre(q)
    return n.isEmpty() || normalizarNombre(nombre).contains(n) || codigo.contains(q.trim()) || normalizarNombre(categoria).contains(n)
}

@Composable
internal fun Buscador(texto: String, onTexto: (String) -> Unit, placeholder: String) {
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
    var verCategorias by remember { mutableStateOf(false) }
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
                    ChipAccion(onClick = { vm.limpiarError(); verCategorias = true }, label = { Text("Categorías") })
                    Spacer(Modifier.width(8.dp))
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
                        items(lista, key = { it.id }) { p -> Box(Modifier.animateItem()) {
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
                                            (if (state.variosPuntos) "TOTAL " else "STOCK ") + p.stock, style = MaterialTheme.typography.labelSmall,
                                            color = if (p.stockBajo) MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.onSurfaceVariant,
                                        )
                                    }
                                }
                            }
                        } }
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
            puntos = state.puntos,
            puntosTodos = state.puntosTodos,
            guardando = state.op.guardando,
            error = state.op.error,
            onGuardar = { nuevo, punto -> vm.guardar(nuevo, punto) { editar = null } },
            onDismiss = { editar = null },
        )
    }
    if (verCategorias) {
        CategoriasDialog(
            categorias = state.categorias,
            uso = { c -> Categorias.uso(state.productos, c) },
            guardando = state.op.guardando,
            error = state.op.error,
            onAgregar = { c, listo -> vm.agregarCategoria(c, listo) },
            onQuitar = vm::quitarCategoria,
            onDismiss = { verCategorias = false },
        )
    }
}

@OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)
@Composable
private fun ProductoDialog(
    producto: Producto,
    categorias: List<String>,
    puntos: List<PuntoVenta>,
    puntosTodos: List<PuntoVenta>,
    guardando: Boolean,
    error: String?,
    onGuardar: (Producto, PuntoVenta?) -> Unit,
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
    var puntoInicialId by rememberSaveable { mutableStateOf(puntos.first().id) }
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
                    val opciones = Categorias.filtrar(categorias, categoria)
                    if (opciones.isNotEmpty()) {
                        ExposedDropdownMenu(expanded = menuCat, onDismissRequest = { menuCat = false }) {
                            opciones.forEach { c -> DropdownMenuItem(text = { Text(c) }, onClick = { categoria = c; menuCat = false }) }
                        }
                    }
                }
                // Si no existe, se escribe a mano y queda guardada como categoría disponible
                val final = Categorias.paraGuardar(categorias, categoria)
                if (categoria.isNotBlank() && Categorias.esNueva(categorias, final)) {
                    Text(
                        "«$final» es nueva: se agregará al catálogo de categorías.",
                        style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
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
                if (nuevo && puntos.size > 1) {
                    Text("El stock inicial entra a:", style = MaterialTheme.typography.bodySmall)
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        puntos.forEach { pt -> ChipFiltro(selected = pt.id == puntoInicialId, onClick = { puntoInicialId = pt.id }, label = { Text(pt.nombre) }) }
                    }
                }
                if (!nuevo && puntosTodos.size > 1) {
                    val ex = Existencias.de(producto)
                    Text(
                        "Stock por punto: " + puntosTodos.filter { it.activo || (ex[it.id] ?: 0) != 0L }
                            .joinToString(" · ") { "${it.nombre} ${ex[it.id] ?: 0}" },
                        style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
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
                        ),
                        puntos.firstOrNull { it.id == puntoInicialId },
                    )
                }
            }) { Text(if (guardando) "Guardando…" else "Guardar") }
        },
        dismissButton = { TextButton(onClick = onDismiss, enabled = !guardando) { Text("Cancelar") } },
    )
}

internal fun centavosATexto(cent: Long) = "%d.%02d".format(cent / 100, cent % 100)

/** Catálogo de categorías: agregar nuevas y quitar las que ningún producto usa. */
@Composable
private fun CategoriasDialog(
    categorias: List<String>,
    uso: (String) -> Int,
    guardando: Boolean,
    error: String?,
    onAgregar: (String, () -> Unit) -> Unit,
    onQuitar: (String) -> Unit,
    onDismiss: () -> Unit,
) {
    var nueva by rememberSaveable { mutableStateOf("") }
    AlertDialog(
        onDismissRequest = { if (!guardando) onDismiss() },
        title = { Text("Categorías") },
        text = {
            Column(Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text(
                    "Las que se eligen al dar de alta un producto. Si escribes una que no está, se agrega sola.",
                    style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                categorias.forEach { c ->
                    val n = uso(c)
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text(c, style = MaterialTheme.typography.bodyMedium)
                            Text(
                                if (n == 0) "Sin productos" else "$n ${if (n == 1) "producto" else "productos"}",
                                style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        }
                        if (n == 0) IconButton(onClick = { onQuitar(c) }, enabled = !guardando) { Icon(Icons.Default.Close, "Quitar $c") }
                    }
                }
                OutlinedTextField(
                    nueva, { nueva = it }, label = { Text("Nueva categoría") }, singleLine = true,
                    keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Sentences), modifier = Modifier.fillMaxWidth(),
                )
                error?.let { Text(it, color = MaterialTheme.colorScheme.error) }
            }
        },
        confirmButton = {
            TextButton(enabled = !guardando && nueva.isNotBlank(), onClick = { onAgregar(nueva) { nueva = "" } }) { Text("Agregar") }
        },
        dismissButton = { TextButton(onClick = onDismiss, enabled = !guardando) { Text("Cerrar") } },
    )
}
