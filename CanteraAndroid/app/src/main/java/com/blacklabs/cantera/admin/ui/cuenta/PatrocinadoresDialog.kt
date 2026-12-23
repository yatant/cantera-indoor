package com.blacklabs.cantera.admin.ui.cuenta

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.ArrowDownward
import androidx.compose.material.icons.filled.ArrowUpward
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.Handshake
import androidx.compose.material.icons.filled.Visibility
import androidx.compose.material.icons.filled.VisibilityOff
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Checkbox
import androidx.compose.material3.ElevatedCard
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.viewModel
import com.blacklabs.cantera.admin.data.Patrocinador
import com.blacklabs.cantera.admin.data.Patrocinadores
import com.blacklabs.cantera.admin.data.PatrocinadoresRepository
import com.blacklabs.cantera.admin.data.Usuario
import com.blacklabs.cantera.admin.data.mensajeDeError
import com.blacklabs.cantera.admin.ui.components.BarraSuperior
import com.blacklabs.cantera.admin.ui.components.BotonFlotante
import com.blacklabs.cantera.admin.ui.components.EmptyState
import com.blacklabs.cantera.admin.ui.components.ImagenProducto
import com.blacklabs.cantera.admin.ui.components.LoadingBox
import com.blacklabs.cantera.admin.ui.components.rememberErrorCampo
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.asSharedFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.catch
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch

/** Patrocinadores: 1 lectura al abrir (el documento entero) y 1 escritura por cambio. */
class PatrocinadoresViewModel(private val repo: PatrocinadoresRepository = PatrocinadoresRepository.instance) : ViewModel() {
    private val _mensajes = MutableSharedFlow<String>(extraBufferCapacity = 4)
    val mensajes = _mensajes.asSharedFlow()
    private val _guardando = MutableStateFlow(false)
    val guardando = _guardando.asStateFlow()

    val lista = repo.lista()
        .catch { e -> _mensajes.emit(mensajeDeError(e)); emit(emptyList()) }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), null)

    /** Guarda la lista completa; [onOk] solo si se guardó. */
    fun guardar(nueva: List<Patrocinador>, usuario: Usuario, aviso: String? = null, onOk: () -> Unit = {}) {
        if (_guardando.value) return
        viewModelScope.launch {
            _guardando.value = true
            runCatching { repo.guardar(nueva, usuario) }
                .onSuccess { onOk(); aviso?.let { _mensajes.emit(it) } }
                .onFailure { _mensajes.emit(mensajeDeError(it)) }
            _guardando.value = false
        }
    }
}

/**
 * Cuenta → Patrocinadores (solo admin): logos de la TV y del pie de la web pública, en el orden de la lista.
 * Igual que la página /admin/cuenta/patrocinadores del panel web.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun PatrocinadoresDialog(usuario: Usuario, onDismiss: () -> Unit, vm: PatrocinadoresViewModel = viewModel()) {
    val lista by vm.lista.collectAsStateWithLifecycle()
    val guardando by vm.guardando.collectAsStateWithLifecycle()
    val snackbar = remember { SnackbarHostState() }
    var editar by remember { mutableStateOf<Patrocinador?>(null) }
    var quitar by remember { mutableStateOf<Patrocinador?>(null) }
    LaunchedEffect(Unit) { vm.mensajes.collect { snackbar.showSnackbar(it) } }

    Dialog(onDismissRequest = onDismiss, properties = DialogProperties(usePlatformDefaultWidth = false)) {
        Scaffold(
            topBar = { BarraSuperior(titulo = "Patrocinadores", onAtras = onDismiss, descripcionAtras = "Cerrar") },
            snackbarHost = { SnackbarHost(snackbar) },
            floatingActionButton = {
                if (lista != null) {
                    BotonFlotante(
                        onClick = { editar = Patrocinador(nombre = "", imagenUrl = "") },
                        icon = { Icon(Icons.Default.Add, null) },
                        text = { Text("Agregar") },
                    )
                }
            },
        ) { padding ->
            val l = lista
            LazyColumn(
                contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 16.dp, bottom = 96.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
                modifier = Modifier.fillMaxSize().padding(padding),
            ) {
                item {
                    Text(
                        "Sus logos salen en la TV (en la barra durante el partido y abajo entre partidos) y al pie de la web pública, en el orden de esta lista. La web pública tarda hasta 6 horas en mostrar los cambios a quien ya la había abierto; la TV, al momento.",
                        style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant,
                        modifier = Modifier.widthIn(max = 720.dp),
                    )
                }
                when {
                    l == null -> item { LoadingBox(Modifier.padding(32.dp), "Cargando…") }
                    l.isEmpty() -> item {
                        EmptyState(Icons.Default.Handshake, "Sin patrocinadores", subtitle = "Agrega el nombre y la dirección del logo de cada patrocinador.")
                    }
                    else -> itemsIndexed(l, key = { _, p -> p.id }) { i, p ->
                        ElevatedCard(Modifier.widthIn(max = 720.dp).fillMaxWidth().clickable { editar = p }) {
                            Row(Modifier.padding(12.dp), verticalAlignment = Alignment.CenterVertically) {
                                ImagenProducto(p.imagenUrl, 56.dp)
                                Spacer(Modifier.width(12.dp))
                                Column(Modifier.weight(1f)) {
                                    Text(p.nombre + if (p.activo) "" else " · oculto", style = MaterialTheme.typography.titleSmall, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                    Text(p.descripcion.ifEmpty { p.enlace.ifEmpty { "Sin descripción ni enlace" } }, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                }
                                IconButton(onClick = { vm.guardar(Patrocinadores.mover(l, p.id, -1), usuario) }, enabled = i > 0 && !guardando) { Icon(Icons.Default.ArrowUpward, "Subir") }
                                IconButton(onClick = { vm.guardar(Patrocinadores.mover(l, p.id, 1), usuario) }, enabled = i < l.lastIndex && !guardando) { Icon(Icons.Default.ArrowDownward, "Bajar") }
                                IconButton(
                                    onClick = { vm.guardar(Patrocinadores.con(l, p.copy(activo = !p.activo), ""), usuario, if (p.activo) "${p.nombre} oculto" else "${p.nombre} visible") },
                                    enabled = !guardando,
                                ) { Icon(if (p.activo) Icons.Default.Visibility else Icons.Default.VisibilityOff, if (p.activo) "Ocultar" else "Mostrar") }
                                IconButton(onClick = { quitar = p }) { Icon(Icons.Default.Delete, "Quitar") }
                            }
                        }
                    }
                }
            }
        }
    }

    editar?.let { inicial ->
        PatrocinadorDialog(
            inicial, guardando,
            onGuardar = { p, onError ->
                val actual = lista.orEmpty()
                val error = Patrocinadores.error(p, actual)
                if (error != null) onError(error)
                else vm.guardar(
                    Patrocinadores.con(actual, p, PatrocinadoresRepository.nuevoId()), usuario,
                    if (p.id.isEmpty()) "${p.nombre.trim()} agregado" else "Patrocinador guardado",
                ) { editar = null }
            },
            onDismiss = { editar = null },
        )
    }
    quitar?.let { p ->
        AlertDialog(
            onDismissRequest = { quitar = null },
            title = { Text("Quitar patrocinador") },
            text = { Text("¿Quitar a ${p.nombre}? Su logo deja de salir en la TV y la web. Si solo es por un tiempo, mejor ocúltalo.") },
            confirmButton = {
                TextButton(onClick = { vm.guardar(lista.orEmpty().filter { it.id != p.id }, usuario, "${p.nombre} quitado") { quitar = null } }, enabled = !guardando) { Text("Quitar", color = MaterialTheme.colorScheme.error) }
            },
            dismissButton = { TextButton(onClick = { quitar = null }) { Text("Volver") } },
        )
    }
}

@Composable
private fun PatrocinadorDialog(inicial: Patrocinador, guardando: Boolean, onGuardar: (Patrocinador, (String) -> Unit) -> Unit, onDismiss: () -> Unit) {
    var nombre by remember { mutableStateOf(inicial.nombre) }
    var imagen by remember { mutableStateOf(inicial.imagenUrl) }
    var enlace by remember { mutableStateOf(inicial.enlace) }
    var descripcion by remember { mutableStateOf(inicial.descripcion) }
    var activo by remember { mutableStateOf(inicial.activo) }
    var error by remember { mutableStateOf<String?>(null) }
    // El error va junto a su campo (nombre, logo o enlace), como en el panel
    val err = rememberErrorCampo(error, "nombre", "imagenUrl", "enlace", "descripcion")
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(if (inicial.id.isEmpty()) "Nuevo patrocinador" else "Editar patrocinador") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedTextField(
                    nombre, { nombre = it.take(Patrocinadores.MAX_NOMBRE); err.alEscribir("nombre") }, label = { Text("Nombre") }, singleLine = true,
                    isError = err.es("nombre"), supportingText = err.texto("nombre"), modifier = Modifier.fillMaxWidth(),
                )
                OutlinedTextField(
                    imagen, { imagen = it.take(Patrocinadores.MAX_URL); err.alEscribir("imagenUrl") }, label = { Text("Dirección del logo (https://…)") }, singleLine = true,
                    isError = err.es("imagenUrl"), supportingText = err.texto("imagenUrl"),
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Uri), modifier = Modifier.fillMaxWidth(),
                )
                if (Patrocinadores.urlValida(imagen, soloHttps = true)) ImagenProducto(imagen.trim(), 96.dp, Modifier.align(Alignment.CenterHorizontally))
                Text(
                    "Mantén presionada la imagen del logo en su página o en Facebook y elige «Copiar dirección de imagen». Mejor con fondo blanco o transparente.",
                    style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                OutlinedTextField(
                    enlace, { enlace = it.take(Patrocinadores.MAX_URL); err.alEscribir("enlace") }, label = { Text("Enlace al tocar el logo (opcional)") }, singleLine = true,
                    isError = err.es("enlace"), supportingText = err.texto("enlace"),
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Uri), modifier = Modifier.fillMaxWidth(),
                )
                OutlinedTextField(
                    descripcion, { descripcion = it.take(Patrocinadores.MAX_DESCRIPCION); err.alEscribir("descripcion") },
                    label = { Text("Descripción (opcional)") }, placeholder = { Text("Ej. Todo para tu auto · 627 123 4567") },
                    singleLine = true, isError = err.es("descripcion"),
                    supportingText = err.texto("descripcion") { Text("Sale junto al logo cuando se transmite el partido en vivo.") },
                    modifier = Modifier.fillMaxWidth(),
                )
                Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.clickable { activo = !activo }) {
                    Checkbox(checked = activo, onCheckedChange = { activo = it })
                    Text("Mostrar en la TV y la web")
                }
                err.pie?.let { Text(it, color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall) }
            }
        },
        confirmButton = {
            TextButton(onClick = { err.alEnviar(); onGuardar(inicial.copy(nombre = nombre, imagenUrl = imagen, enlace = enlace, descripcion = descripcion, activo = activo)) { error = it } }, enabled = !guardando) {
                Text(if (guardando) "Guardando…" else "Guardar")
            }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Cancelar") } },
    )
}
