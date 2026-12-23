package com.blacklabs.cantera.admin.ui.cuenta

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.viewModel
import com.blacklabs.cantera.admin.data.Usuario
import com.blacklabs.cantera.admin.data.VersionAppRepository
import com.blacklabs.cantera.admin.data.mensajeDeError
import com.blacklabs.cantera.admin.domain.VersionApp
import com.blacklabs.cantera.admin.ui.components.ConfirmDialog
import com.blacklabs.cantera.admin.ui.components.SectionCard
import com.blacklabs.cantera.admin.ui.components.rememberErrorCampo
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asSharedFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.catch
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

// Versión de la app (Cuenta, solo admin): avisar u obligar a actualizar. Igual que la tarjeta «Versión de la app» de
// Mi cuenta en el panel web.

data class VersionAppUiState(val cargando: Boolean = true, val version: VersionApp = VersionApp(), val op: Operacion = Operacion())

class VersionAppViewModel(private val repo: VersionAppRepository = VersionAppRepository.instance) : ViewModel() {
    private val _state = MutableStateFlow(VersionAppUiState())
    val state = _state.asStateFlow()
    private val _mensajes = MutableSharedFlow<String>(extraBufferCapacity = 4)
    val mensajes = _mensajes.asSharedFlow()

    init {
        viewModelScope.launch {
            repo.publicada()
                .catch { e -> _state.update { it.copy(cargando = false) }; _mensajes.emit(mensajeDeError(e)) }
                .collect { p -> _state.update { it.copy(cargando = false, version = p.version) } }
        }
    }

    /** Revisa el formulario y deja el error a la vista; true si se puede guardar. */
    fun validar(numero: String, nombre: String, enlace: String): Boolean {
        val e = VersionApp.error(numero, nombre, enlace)
        _state.update { it.copy(op = Operacion(error = e)) }
        return e == null
    }

    fun guardar(numero: String, nombre: String, enlace: String, obligatoria: Boolean, usuario: Usuario) {
        if (_state.value.op.guardando || !validar(numero, nombre, enlace)) return
        val ultima = VersionApp.numero(numero)
        val v = VersionApp(ultima, VersionApp.minimaAlGuardar(_state.value.version.minima, ultima, obligatoria), nombre.trim(), enlace.trim())
        _state.update { it.copy(op = Operacion(guardando = true)) }
        viewModelScope.launch {
            runCatching { repo.guardar(v, usuario) }
                .onSuccess {
                    _state.update { it.copy(op = Operacion()) }
                    _mensajes.emit(if (obligatoria) "Actualización obligatoria publicada" else "Aviso de versión publicado")
                }
                .onFailure { e -> _state.update { it.copy(op = Operacion(error = mensajeDeError(e))) } }
        }
    }
}

/** Tarjeta de Cuenta para admins: publicar la versión nueva y decidir si es obligatoria. */
@Composable
fun VersionAppSeccion(usuario: Usuario, snackbar: SnackbarHostState, vm: VersionAppViewModel = viewModel()) {
    val state by vm.state.collectAsStateWithLifecycle()
    val context = LocalContext.current
    val (codigo, nombreInstalada) = remember { VersionAppRepository.instalada(context) }
    val err = rememberErrorCampo(state.op.error, "version", "nombre", "enlace")
    var numero by rememberSaveable { mutableStateOf("") }
    var nombre by rememberSaveable { mutableStateOf("") }
    var enlace by rememberSaveable { mutableStateOf("") }
    var obligatoria by rememberSaveable { mutableStateOf(false) }
    var cargado by rememberSaveable { mutableStateOf(false) }
    var confirmar by remember { mutableStateOf(false) }

    LaunchedEffect(vm) { vm.mensajes.collect { snackbar.showSnackbar(it) } }
    // La primera vez se llena con lo publicado, o con la de este teléfono si es más nueva
    LaunchedEffect(state.cargando, state.version) {
        if (state.cargando || cargado) return@LaunchedEffect
        val v = state.version
        val propia = codigo > v.ultima
        numero = "${if (propia) codigo else v.ultima}"
        nombre = if (propia) nombreInstalada else v.nombre
        enlace = v.enlace
        obligatoria = !propia && v.obligatoria
        cargado = true
    }

    val puede = !state.cargando && !state.op.guardando
    SectionCard(title = "Versión de la app") {
        Text(
            "Avisa a todos los teléfonos que hay una versión nueva u oblígalos a actualizar. Este teléfono tiene la $nombreInstalada (número $codigo).",
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            OutlinedTextField(
                value = numero, onValueChange = { v -> numero = v.filter { it.isDigit() }.take(10); err.alEscribir("version") },
                label = { Text("Número") }, singleLine = true, enabled = puede,
                isError = err.es("version"), supportingText = err.texto("version"),
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number), modifier = Modifier.weight(1f),
            )
            OutlinedTextField(
                value = nombre, onValueChange = { nombre = it.take(20); err.alEscribir("nombre") },
                label = { Text("Versión") }, placeholder = { Text("1.2.0") }, singleLine = true, enabled = puede,
                isError = err.es("nombre"), supportingText = err.texto("nombre"), modifier = Modifier.weight(1f),
            )
        }
        OutlinedTextField(
            value = enlace, onValueChange = { enlace = it; err.alEscribir("enlace") },
            label = { Text("Enlace para descargarla (opcional)") }, placeholder = { Text("https://…") }, singleLine = true, enabled = puede,
            isError = err.es("enlace"), supportingText = err.texto("enlace"),
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Uri), modifier = Modifier.fillMaxWidth(),
        )
        Row(
            Modifier.fillMaxWidth().heightIn(min = 48.dp).toggleable(obligatoria, enabled = puede, role = Role.Switch) { obligatoria = it },
            verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            Text("Obligatoria: sin actualizar no se puede usar la app", Modifier.weight(1f), style = MaterialTheme.typography.bodyMedium)
            Switch(checked = obligatoria, onCheckedChange = null, enabled = puede)
        }
        err.pie?.let { Text(it, color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall) }
        FilledTonalButton(
            onClick = {
                err.alEnviar()
                if (vm.validar(numero, nombre, enlace)) {
                    if (obligatoria) confirmar = true else vm.guardar(numero, nombre, enlace, false, usuario)
                }
            },
            enabled = puede, modifier = Modifier.fillMaxWidth(),
        ) { Text(if (state.op.guardando) "Guardando…" else "Publicar versión") }
        Text(
            when {
                state.version.ultima == 0 -> "Ahora no hay ninguna versión publicada."
                state.version.obligatoria -> "Publicada: ${state.version.nombre} (número ${state.version.ultima}), obligatoria."
                else -> "Publicada: ${state.version.nombre} (número ${state.version.ultima}), solo aviso."
            },
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
    }

    if (confirmar) ConfirmDialog(
        title = "¿Obligar a actualizar?",
        text = "Los teléfonos con una versión menor al número $numero no podrán usar la app hasta instalar la $nombre. Revisa que ese archivo ya esté listo para descargar.",
        confirmLabel = "Obligar",
        onConfirm = { confirmar = false; vm.guardar(numero, nombre, enlace, true, usuario) },
        onDismiss = { confirmar = false },
        destructive = true,
    )
}
