package com.blacklabs.cantera.admin.ui.tienda

import com.blacklabs.cantera.admin.ui.components.ChipsPrevia
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.automirrored.filled.TrendingUp
import androidx.compose.material.icons.filled.AttachMoney
import androidx.compose.material.icons.filled.AutoAwesome
import androidx.compose.material.icons.filled.Inventory
import androidx.compose.material.icons.filled.LocalOffer
import androidx.compose.material.icons.filled.QrCodeScanner
import androidx.compose.material.icons.filled.Warning
import androidx.compose.material3.FilledTonalButton
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.unit.sp
import com.blacklabs.cantera.admin.data.ProductoForm
import com.blacklabs.cantera.admin.domain.CamposError
import com.blacklabs.cantera.admin.domain.PasosFormulario
import com.blacklabs.cantera.admin.ui.components.FormularioVista
import com.blacklabs.cantera.admin.ui.components.TarjetaPrevia
import com.blacklabs.cantera.admin.ui.theme.Amber500
import com.blacklabs.cantera.admin.ui.theme.Emerald500
import com.blacklabs.cantera.admin.ui.components.rememberErrorCampo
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
import com.blacklabs.cantera.admin.ui.components.BotonCamara
import androidx.compose.foundation.horizontalScroll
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
    var verPromociones by remember { mutableStateOf(false) }
    val lista = remember(state.productos, texto, inactivos) { state.productos.filter { (inactivos || it.activo) && it.coincide(texto) } }

    LaunchedEffect(Unit) { vm.mensajes.collect { snackbar.showSnackbar(it) } }

    Box(modifier.fillMaxSize()) {
        MaxWidth(max = 900.dp) {
            Column(Modifier.fillMaxSize()) {
                Buscador(texto, { texto = it }, "Buscar por nombre, código o categoría…")
                Text(
                    "${state.activos.size} PRODUCTOS ACTIVOS",
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    modifier = Modifier.padding(horizontal = 16.dp),
                )
                Row(Modifier.horizontalScroll(rememberScrollState()).padding(horizontal = 16.dp), horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                    ChipAccion(onClick = { vm.limpiarError(); verCategorias = true }, label = { Text("Categorías") })
                    ChipAccion(onClick = { vm.limpiarError(); verPromociones = true }, label = { Text("Promociones") })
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
            otrosCodigos = state.productos.filter { it.id != p.id }.map { it.codigo }.filter { it.isNotBlank() },
            guardando = state.op.guardando,
            error = state.op.error,
            onGuardar = { nuevo, punto -> vm.guardar(nuevo, punto) { editar = null } },
            onDismiss = { editar = null },
        )
    }
    if (verPromociones) PromocionesDialog(state, vm, onDismiss = { verPromociones = false })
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
    /** Códigos de barras de los demás productos (para no repetir y para generar uno nuevo). */
    otrosCodigos: List<String>,
    guardando: Boolean,
    error: String?,
    onGuardar: (Producto, PuntoVenta?) -> Unit,
    onDismiss: () -> Unit,
) {
    val nuevo = producto.id.isEmpty()
    var paso by rememberSaveable { mutableStateOf(1) }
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
    val campos = arrayOf("nombre", "precio", "costo", "stock", "stockMinimo", "codigo", "imagenUrl")
    val err = rememberErrorCampo(errorLocal ?: error, *campos)
    // Al haber error en un campo, se va a su paso
    LaunchedEffect(err.campo) { err.campo?.let { paso = ProductoForm.pasoDeCampo(it) } }

    fun datos() = ProductoForm.Datos(nombre, precio, costo, stock, minimo, codigo, imagenUrl)
    fun revisar(): String? = ProductoForm.error(datos(), nuevo) { c -> c in otrosCodigos }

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
    // Al escanear o terminar de escribir un código nuevo se busca solo (los internos, que empiezan con 2, no)
    LaunchedEffect(codigo) {
        avisoOff = null
        if (OpenFoodFacts.codigoValido(codigo) && !ProductoForm.esCodigoInterno(codigo) && codigo != producto.codigo) {
            delay(400)
            buscarEnOff(codigo)
        }
    }

    fun guardar() {
        err.alEnviar()
        errorLocal = revisar()
        if (errorLocal != null) return
        // Sin código de barras se le genera uno interno (empieza con 2) para su etiqueta y la caja
        val cod = codigo.trim().ifEmpty { ProductoForm.generarCodigoInterno(otrosCodigos) }
        onGuardar(
            producto.copy(
                nombre = nombre, codigo = cod, categoria = categoria.ifBlank { SIN_CATEGORIA },
                precioCent = parseCentavos(precio)!!, costoCent = if (costo.isBlank()) 0L else parseCentavos(costo)!!,
                stockMinimo = minimo.trim().toLong(), stock = if (nuevo) stock.trim().toLong() else producto.stock,
                activo = activo, imagenUrl = imagenUrl.trim(),
            ),
            puntos.firstOrNull { it.id == puntoInicialId },
        )
    }

    val precioCent = parseCentavos(precio)
    val final = Categorias.paraGuardar(categorias, categoria)
    FormularioVista(
        titulo = if (nuevo) "Nuevo producto" else "Editar producto",
        onCerrar = onDismiss,
        onGuardar = ::guardar,
        pasos = ProductoForm.PASOS,
        paso = paso,
        onPaso = { paso = it },
        onSiguiente = {
            err.alEnviar()
            val e = revisar()
            val ir = PasosFormulario.siguiente(paso, ProductoForm.PASOS.size, e, CamposError.campo(e, campos.toList())?.let(ProductoForm::pasoDeCampo) ?: 0)
            errorLocal = if (ir > paso) null else e
            paso = ir
        },
        error = err.pie,
        enviando = guardando,
        guardarSiempre = !nuevo,
        previa = {
            // Así se verá en la caja (cambia mientras escribes), con el código de barras dibujado
            TarjetaPrevia(
                icono = Icons.Default.Inventory2,
                titulo = nombre.trim().ifEmpty { "Nombre del producto" },
                vacio = nombre.isBlank(),
                detalle = categoria.takeIf { it.isNotBlank() }?.let { final } ?: "Sin categoría",
                dato = precioCent?.let { dinero(it) } ?: "$—",
                imagen = { ImagenProducto(imagenUrl, 52.dp) },
                abajo = { CodigoBarras(codigo.trim()) },
            )
        },
    ) {
        when (paso) {
            1 -> {
                BloqueTitulo(Icons.Default.QrCodeScanner, "Código de barras")
                OutlinedTextField(
                    codigo, { codigo = it.trim(); err.alEscribir("codigo") }, label = { Text("Escanéalo o escríbelo") }, singleLine = true,
                    placeholder = { Text("Pasa el lector aquí") },
                    textStyle = MaterialTheme.typography.titleMedium.copy(fontFamily = FontFamily.Monospace, letterSpacing = 1.5.sp),
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number), modifier = Modifier.fillMaxWidth(),
                    isError = err.es("codigo"),
                    supportingText = err.texto("codigo", (avisoOff ?: if (codigo.isBlank()) "¿No tiene? Toca «Generar» o déjalo vacío y se crea uno al guardar." else null)?.let { t -> { Text(t) } }),
                    trailingIcon = {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            BotonCamara(onCodigo = { codigo = it; err.alEscribir("codigo") }, onError = { avisoOff = it })
                            if (buscando) CircularProgressIndicator(Modifier.size(20.dp), strokeWidth = 2.dp)
                            else IconButton(onClick = { scope.launch { buscarEnOff(codigo) } }, enabled = OpenFoodFacts.codigoValido(codigo) && !ProductoForm.esCodigoInterno(codigo)) {
                                Icon(Icons.Default.Search, "Buscar en Open Food Facts")
                            }
                        }
                    },
                )
                FilledTonalButton(onClick = { codigo = ProductoForm.generarCodigoInterno(otrosCodigos); err.alEscribir("codigo") }) {
                    Icon(Icons.Default.AutoAwesome, null, Modifier.size(18.dp)); Spacer(Modifier.width(8.dp)); Text("Generar código interno")
                }
            }
            2 -> {
                BloqueTitulo(Icons.Default.LocalOffer, "Producto")
                OutlinedTextField(
                    nombre, { nombre = it; err.alEscribir("nombre") }, label = { Text("Nombre") }, singleLine = true,
                    isError = err.es("nombre"), supportingText = err.texto("nombre"),
                    keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Sentences), modifier = Modifier.fillMaxWidth(),
                )
                ExposedDropdownMenuBox(expanded = menuCat && categorias.isNotEmpty(), onExpandedChange = { menuCat = it }) {
                    OutlinedTextField(
                        categoria, { categoria = it; menuCat = true }, label = { Text("Categoría") }, singleLine = true,
                        placeholder = { Text("Bebidas, Botanas…") },
                        supportingText = if (categoria.isNotBlank() && Categorias.esNueva(categorias, final)) { { Text("«$final» es nueva: se agregará al catálogo de categorías.") } } else null,
                        modifier = Modifier.fillMaxWidth().menuAnchor(ExposedDropdownMenuAnchorType.PrimaryEditable),
                    )
                    val opciones = Categorias.filtrar(categorias, categoria)
                    if (opciones.isNotEmpty()) {
                        ExposedDropdownMenu(expanded = menuCat, onDismissRequest = { menuCat = false }) {
                            opciones.forEach { c -> DropdownMenuItem(text = { Text(c) }, onClick = { categoria = c; menuCat = false }) }
                        }
                    }
                }
                OutlinedTextField(
                    imagenUrl, { imagenUrl = it.trim(); err.alEscribir("imagenUrl") }, label = { Text("Foto (enlace, opcional)") }, singleLine = true,
                    placeholder = { Text("https://…") }, isError = err.es("imagenUrl"), supportingText = err.texto("imagenUrl"),
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Uri),
                    trailingIcon = { if (imagenUrl.isNotEmpty()) IconButton(onClick = { imagenUrl = "" }) { Icon(Icons.Default.Close, "Quitar foto") } },
                    modifier = Modifier.fillMaxWidth(),
                )
            }
            3 -> {
                BloqueTitulo(Icons.Default.AttachMoney, "Precio")
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    OutlinedTextField(precio, { precio = it; err.alEscribir("precio") }, label = { Text("Precio de venta") }, singleLine = true, prefix = { Text("$") },
                        isError = err.es("precio"), supportingText = err.texto("precio"),
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal), modifier = Modifier.weight(1f))
                    OutlinedTextField(costo, { costo = it; err.alEscribir("costo") }, label = { Text("Costo") }, singleLine = true, prefix = { Text("$") },
                        isError = err.es("costo"), supportingText = err.texto("costo"),
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal), modifier = Modifier.weight(1f))
                }
                ProductoForm.margen(precio, costo)?.let { MargenPill(it) }
            }
            else -> {
                BloqueTitulo(Icons.Default.Inventory, "Inventario")
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    if (nuevo) {
                        OutlinedTextField(stock, { stock = it; err.alEscribir("stock") }, label = { Text("Stock inicial") }, singleLine = true,
                            isError = err.es("stock"), supportingText = err.texto("stock"),
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number), modifier = Modifier.weight(1f))
                    }
                    OutlinedTextField(minimo, { minimo = it; err.alEscribir("stockMinimo") }, label = { Text("Stock mínimo") }, singleLine = true,
                        isError = err.es("stockMinimo"), supportingText = err.texto("stockMinimo"),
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
            }
        }
    }
}

/** Título de un bloque del formulario con su icono (↔ `.bloque-form h4` del panel). */
@Composable
private fun BloqueTitulo(icono: ImageVector, texto: String) {
    Row(verticalAlignment = Alignment.CenterVertically) {
        Box(Modifier.size(28.dp).background(MaterialTheme.colorScheme.primaryContainer, RoundedCornerShape(8.dp)), contentAlignment = Alignment.Center) {
            Icon(icono, null, Modifier.size(16.dp), tint = MaterialTheme.colorScheme.primary)
        }
        Spacer(Modifier.width(8.dp))
        Text(texto.uppercase(), style = MaterialTheme.typography.labelLarge, color = MaterialTheme.colorScheme.onSurfaceVariant, letterSpacing = 1.sp)
    }
}

/** «Ganas $10.50 por pieza · 35 %» (↔ `.margen` del panel). */
@Composable
private fun MargenPill(m: ProductoForm.Margen) {
    val (fondo, texto) = when (m.tono) {
        ProductoForm.Tono.Buena -> Emerald500.copy(alpha = .14f) to Emerald500
        ProductoForm.Tono.Baja -> Amber500.copy(alpha = .16f) to Amber500
        ProductoForm.Tono.Perdida -> MaterialTheme.colorScheme.errorContainer to MaterialTheme.colorScheme.error
    }
    Row(Modifier.fillMaxWidth().background(fondo, RoundedCornerShape(10.dp)).padding(horizontal = 12.dp, vertical = 8.dp), verticalAlignment = Alignment.CenterVertically) {
        Icon(if (m.tono == ProductoForm.Tono.Perdida) Icons.Default.Warning else Icons.AutoMirrored.Filled.TrendingUp, null, Modifier.size(18.dp), tint = texto)
        Spacer(Modifier.width(8.dp))
        Text(
            if (m.tono == ProductoForm.Tono.Perdida) "Lo vendes ${dinero(-m.gananciaCent)} por debajo del costo"
            else "Ganas ${dinero(m.gananciaCent)} por pieza · ${m.porcentaje} %",
            color = texto, style = MaterialTheme.typography.labelLarge,
        )
    }
}

/** Código de barras dibujado (EAN-13 / UPC-A) con sus dígitos; sin código, el aviso de que se generará. */
@Composable
private fun CodigoBarras(codigo: String) {
    val barras = remember(codigo) { ProductoForm.barrasEan13(codigo) }
    Column(
        Modifier.fillMaxWidth().background(Color.White, RoundedCornerShape(10.dp)).padding(horizontal = 12.dp, vertical = 8.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        if (barras.isNotEmpty()) {
            Canvas(Modifier.widthIn(max = 260.dp).fillMaxWidth().height(44.dp).semantics { contentDescription = "Código de barras $codigo" }) {
                val ancho = size.width / barras.length
                barras.forEachIndexed { i, b -> if (b == '1') drawRect(Color(0xFF111111), Offset(i * ancho, 0f), Size(ancho + .5f, size.height)) }
            }
        } else {
            Icon(Icons.Default.QrCodeScanner, null, Modifier.size(40.dp), tint = Color(0xFFC9C6C2))
        }
        Text(
            when {
                codigo.isEmpty() -> "Sin código: se generará uno al guardar"
                ProductoForm.esCodigoInterno(codigo) -> "$codigo · interno"
                else -> codigo
            },
            style = MaterialTheme.typography.labelMedium.copy(fontFamily = if (codigo.isEmpty()) FontFamily.Default else FontFamily.Monospace),
            color = Color(0xFF444444), letterSpacing = if (codigo.isEmpty()) 0.sp else 1.5.sp,
        )
    }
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
    val err = rememberErrorCampo(error, "nombre")
    FormularioVista(
        titulo = "Categorías",
        onCerrar = onDismiss,
        onGuardar = { err.alEnviar(); onAgregar(nueva) { nueva = "" } },
        error = err.pie,
        enviando = guardando,
        textoGuardar = "Agregar",
        textoCancelar = "Cerrar",
        previa = {
            TarjetaPrevia(
                icono = Icons.Default.LocalOffer,
                titulo = nueva.trim().ifEmpty { "Nueva categoría" },
                vacio = nueva.isBlank(),
                detalle = "${categorias.size} ${if (categorias.size == 1) "categoría" else "categorías"} en el catálogo",
                abajo = { ChipsPrevia(categorias.take(8), nueva = nueva.trim().takeIf { it.isNotEmpty() }) },
            )
        },
    ) {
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
            nueva, { nueva = it; err.alEscribir("nombre") }, label = { Text("Nueva categoría") }, singleLine = true, placeholder = { Text("Ej. Helados") },
            isError = err.es("nombre"), supportingText = err.texto("nombre"),
            keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Sentences), modifier = Modifier.fillMaxWidth(),
        )
    }
}
