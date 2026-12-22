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
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import com.blacklabs.cantera.admin.ui.components.imePaddingVisible
import com.blacklabs.cantera.admin.ui.components.BotonPrincipal
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.material3.Surface
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.ContentPaste
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.Key
import androidx.compose.material.icons.filled.Visibility
import androidx.compose.material.icons.filled.VisibilityOff
import androidx.compose.material3.AlertDialog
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
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.viewModel
import com.blacklabs.cantera.admin.data.ClaveGuardada
import com.blacklabs.cantera.admin.data.ClavesTransmision
import com.blacklabs.cantera.admin.data.ClavesTransmisionRepository
import com.blacklabs.cantera.admin.data.Usuario
import com.blacklabs.cantera.admin.data.mensajeDeError
import com.blacklabs.cantera.admin.domain.Transmision
import com.blacklabs.cantera.admin.ui.components.BarraSuperior
import com.blacklabs.cantera.admin.ui.components.BotonFlotante
import com.blacklabs.cantera.admin.ui.components.ControlSegmentado
import com.blacklabs.cantera.admin.ui.components.EmptyState
import com.blacklabs.cantera.admin.ui.components.LoadingBox
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.asSharedFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.catch
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch

/** Claves de transmisión guardadas: 1 lectura al abrir (el documento entero) y 1 escritura por cambio. */
class ClavesTransmisionViewModel(private val repo: ClavesTransmisionRepository = ClavesTransmisionRepository.instance) : ViewModel() {
    private val _mensajes = MutableSharedFlow<String>(extraBufferCapacity = 4)
    val mensajes = _mensajes.asSharedFlow()
    private val _guardando = MutableStateFlow(false)
    val guardando = _guardando.asStateFlow()

    val lista = repo.lista()
        .catch { e -> _mensajes.emit(mensajeDeError(e)); emit(emptyList()) }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), null)

    /** Guarda la lista completa; [onOk] solo si se guardó. */
    fun guardar(nueva: List<ClaveGuardada>, usuario: Usuario, aviso: String, onOk: () -> Unit = {}) {
        if (_guardando.value) return
        viewModelScope.launch {
            _guardando.value = true
            runCatching { repo.guardar(nueva, usuario) }
                .onSuccess { onOk(); _mensajes.emit(aviso) }
                .onFailure { _mensajes.emit(mensajeDeError(it)) }
            _guardando.value = false
        }
    }
}

/**
 * Cuenta → Claves de transmisión (solo admin): claves de Facebook, YouTube u otro servidor con su descripción, para
 * que admin y árbitros elijan una al transmitir sin pegarla. Se abre también desde «Configurar transmisión».
 * Igual que la página /admin/cuenta/claves del panel web.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ClavesTransmisionDialog(usuario: Usuario, onDismiss: () -> Unit, vm: ClavesTransmisionViewModel = viewModel()) {
    val lista by vm.lista.collectAsStateWithLifecycle()
    val guardando by vm.guardando.collectAsStateWithLifecycle()
    val snackbar = remember { SnackbarHostState() }
    var editar by remember { mutableStateOf<ClaveGuardada?>(null) }
    var quitar by remember { mutableStateOf<ClaveGuardada?>(null) }
    LaunchedEffect(Unit) { vm.mensajes.collect { snackbar.showSnackbar(it) } }

    Dialog(onDismissRequest = onDismiss, properties = DialogProperties(usePlatformDefaultWidth = false)) {
        Scaffold(
            topBar = { BarraSuperior(titulo = "Claves de transmisión", onAtras = onDismiss, descripcionAtras = "Cerrar") },
            snackbarHost = { SnackbarHost(snackbar) },
            floatingActionButton = {
                if (lista != null) {
                    BotonFlotante(
                        onClick = { editar = ClaveGuardada(descripcion = "", destino = Transmision.Destino.Facebook, clave = "") },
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
                        "Al transmitir, los administradores y los árbitros eligen una de estas claves sin tener que pegarla " +
                            "(sale casi toda oculta). Solo el administrador las agrega, cambia o quita. Si cambias una, " +
                            "quien la tenga elegida usa la nueva.",
                        style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant,
                        modifier = Modifier.widthIn(max = 720.dp),
                    )
                }
                when {
                    l == null -> item { LoadingBox(Modifier.padding(32.dp), "Cargando…") }
                    l.isEmpty() -> item {
                        EmptyState(Icons.Default.Key, "Sin claves guardadas", subtitle = "Agrega la clave de transmisión de cada página o canal con una descripción.")
                    }
                    else -> items(l, key = { it.id }) { c ->
                        ElevatedCard(Modifier.widthIn(max = 720.dp).fillMaxWidth().clickable { editar = c }) {
                            Row(Modifier.padding(12.dp), verticalAlignment = Alignment.CenterVertically) {
                                Icon(Icons.Default.Key, null, tint = MaterialTheme.colorScheme.primary)
                                Spacer(Modifier.width(12.dp))
                                Column(Modifier.weight(1f)) {
                                    Text(c.descripcion, style = MaterialTheme.typography.titleSmall, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                    Text(ClavesTransmision.resumen(c), style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                }
                                IconButton(onClick = { quitar = c }) { Icon(Icons.Default.Delete, "Quitar ${c.descripcion}") }
                            }
                        }
                    }
                }
            }
        }
    }

    editar?.let { inicial ->
        ClaveDialog(
            inicial, guardando,
            onGuardar = { c, onError ->
                val actual = lista.orEmpty()
                val error = ClavesTransmision.error(c, actual)
                if (error != null) onError(error)
                else vm.guardar(
                    ClavesTransmision.con(actual, c, ClavesTransmisionRepository.nuevoId()), usuario,
                    if (c.id.isEmpty()) "${c.descripcion.trim()} agregada" else "Clave guardada",
                ) { editar = null }
            },
            onDismiss = { editar = null },
        )
    }
    quitar?.let { c ->
        AlertDialog(
            onDismissRequest = { quitar = null },
            title = { Text("Quitar clave") },
            text = { Text("¿Quitar «${c.descripcion}»? Quien la tenga elegida tendrá que elegir otra o pegarla a mano.") },
            confirmButton = {
                TextButton(onClick = { vm.guardar(lista.orEmpty().filter { it.id != c.id }, usuario, "${c.descripcion} quitada") { quitar = null } }, enabled = !guardando) {
                    Text("Quitar", color = MaterialTheme.colorScheme.error)
                }
            },
            dismissButton = { TextButton(onClick = { quitar = null }) { Text("Volver") } },
        )
    }
}

/**
 * Agregar o editar una clave, a pantalla completa en dos columnas (en horizontal un cuadro chico no alcanza):
 * a la izquierda la descripción y a dónde va; a la derecha el servidor y la clave. «Guardar» va arriba, siempre a la vista.
 */
@Composable
private fun ClaveDialog(
    inicial: ClaveGuardada,
    guardando: Boolean,
    onGuardar: (ClaveGuardada, (Transmision.ErrorConfig) -> Unit) -> Unit,
    onDismiss: () -> Unit,
) {
    var c by remember { mutableStateOf(inicial) }
    var error by remember { mutableStateOf<Transmision.ErrorConfig?>(null) }
    var verClave by remember { mutableStateOf(false) }
    val portapapeles = LocalClipboardManager.current
    val cambiar = { nueva: ClaveGuardada -> c = nueva; error = null }
    val textoError = { campo: String -> error?.takeIf { it.campo == campo }?.let { e -> @Composable { Text(e.mensaje) } } }
    Dialog(onDismissRequest = onDismiss, properties = DialogProperties(usePlatformDefaultWidth = false)) {
        Surface(Modifier.fillMaxSize(), color = MaterialTheme.colorScheme.surface) {
            Column(Modifier.safeDrawingPadding().imePaddingVisible().padding(horizontal = 16.dp, vertical = 8.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    IconButton(onClick = onDismiss, modifier = Modifier.size(48.dp)) {
                        Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Cancelar")
                    }
                    Text(
                        if (inicial.id.isEmpty()) "Nueva clave" else "Editar clave",
                        style = MaterialTheme.typography.titleLarge,
                        modifier = Modifier.weight(1f).padding(start = 8.dp),
                    )
                    BotonPrincipal(onClick = { onGuardar(c) { error = it } }, enabled = !guardando) {
                        Text(if (guardando) "Guardando…" else "Guardar")
                    }
                }
                Row(Modifier.fillMaxSize().padding(top = 8.dp), horizontalArrangement = Arrangement.spacedBy(24.dp)) {
                    Column(
                        Modifier.weight(1f).verticalScroll(rememberScrollState()).padding(bottom = 16.dp),
                        verticalArrangement = Arrangement.spacedBy(12.dp),
                    ) {
                        OutlinedTextField(
                            c.descripcion, { cambiar(c.copy(descripcion = it.take(ClavesTransmision.MAX_DESCRIPCION))) },
                            label = { Text("Descripción") }, placeholder = { Text("Ej. Página de La Cantera") }, singleLine = true,
                            isError = error?.campo == ClavesTransmision.CAMPO_DESCRIPCION,
                            supportingText = textoError(ClavesTransmision.CAMPO_DESCRIPCION) ?: { Text("Así sale al elegirla al transmitir") },
                            modifier = Modifier.fillMaxWidth(),
                        )
                        Text("¿A dónde transmite?", style = MaterialTheme.typography.titleSmall)
                        ControlSegmentado(
                            opciones = Transmision.Destino.entries,
                            seleccionada = c.destino,
                            onSelect = { cambiar(c.copy(destino = it)) },
                            etiqueta = { it.etiqueta },
                            modifier = Modifier.fillMaxWidth(),
                        )
                    }
                    Column(
                        Modifier.weight(1f).verticalScroll(rememberScrollState()).padding(bottom = 16.dp),
                        verticalArrangement = Arrangement.spacedBy(12.dp),
                    ) {
                        if (c.destino == Transmision.Destino.Otro) {
                            OutlinedTextField(
                                c.servidor, { cambiar(c.copy(servidor = it)) }, label = { Text("Servidor") }, placeholder = { Text("rtmp://…") },
                                singleLine = true, isError = error?.campo == Transmision.CAMPO_SERVIDOR,
                                supportingText = textoError(Transmision.CAMPO_SERVIDOR),
                                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Uri), modifier = Modifier.fillMaxWidth(),
                            )
                        }
                        OutlinedTextField(
                            c.clave, { cambiar(c.copy(clave = it.take(ClavesTransmision.MAX_CLAVE))) },
                            label = { Text(if (c.destino == Transmision.Destino.Otro) "Clave (opcional)" else "Clave de transmisión") },
                            singleLine = true,
                            visualTransformation = if (verClave) VisualTransformation.None else PasswordVisualTransformation(),
                            isError = error?.campo == Transmision.CAMPO_CLAVE,
                            supportingText = textoError(Transmision.CAMPO_CLAVE) ?: { Text("Al transmitir sale casi toda oculta") },
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password),
                            trailingIcon = {
                                Row {
                                    IconButton(onClick = { portapapeles.getText()?.text?.let { cambiar(c.copy(clave = it.trim())) } }) {
                                        Icon(Icons.Default.ContentPaste, contentDescription = "Pegar clave")
                                    }
                                    IconButton(onClick = { verClave = !verClave }) {
                                        Icon(
                                            if (verClave) Icons.Default.VisibilityOff else Icons.Default.Visibility,
                                            contentDescription = if (verClave) "Ocultar clave" else "Mostrar clave",
                                        )
                                    }
                                }
                            },
                            modifier = Modifier.fillMaxWidth(),
                        )
                    }
                }
            }
        }
    }
}
