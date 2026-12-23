package com.blacklabs.cantera.admin.ui.cuenta

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Phone
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.SnackbarHostState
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
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.viewModel
import com.blacklabs.cantera.admin.data.Contacto
import com.blacklabs.cantera.admin.data.ContactoRepository
import com.blacklabs.cantera.admin.data.Usuario
import com.blacklabs.cantera.admin.data.mensajeDeError
import com.blacklabs.cantera.admin.ui.components.SectionCard
import com.blacklabs.cantera.admin.ui.components.rememberErrorCampo
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asSharedFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.catch
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

// WhatsApp del negocio (Cuenta, solo admin): el número del botón flotante, el pie y «Renta tu cancha» de
// la web pública. Igual que la tarjeta «WhatsApp del negocio» de Mi cuenta en el panel web.

data class ContactoUiState(val cargando: Boolean = true, val whatsapp: String = "", val op: Operacion = Operacion())

class ContactoViewModel(private val repo: ContactoRepository = ContactoRepository.instance) : ViewModel() {
    private val _state = MutableStateFlow(ContactoUiState())
    val state = _state.asStateFlow()
    private val _mensajes = MutableSharedFlow<String>(extraBufferCapacity = 4)
    val mensajes = _mensajes.asSharedFlow()

    init {
        viewModelScope.launch {
            repo.whatsapp()
                .catch { e -> _state.update { it.copy(cargando = false) }; _mensajes.emit(mensajeDeError(e)) }
                .collect { w -> _state.update { it.copy(cargando = false, whatsapp = w) } }
        }
    }

    fun guardar(texto: String, usuario: Usuario) {
        if (_state.value.op.guardando) return
        Contacto.errorTelefono(texto)?.let { e -> return _state.update { it.copy(op = Operacion(error = e)) } }
        _state.update { it.copy(op = Operacion(guardando = true)) }
        viewModelScope.launch {
            runCatching { repo.guardar(texto, usuario) }
                .onSuccess {
                    _state.update { it.copy(op = Operacion()) }
                    _mensajes.emit(if (Contacto.limpiarTelefono(texto).isEmpty()) "Se quitó el WhatsApp de la web" else "WhatsApp guardado")
                }
                .onFailure { e -> _state.update { it.copy(op = Operacion(error = mensajeDeError(e))) } }
        }
    }
}

/** Tarjeta de Cuenta para admins: escribir o quitar el WhatsApp que sale en la web pública. */
@Composable
fun ContactoSeccion(usuario: Usuario, snackbar: SnackbarHostState, vm: ContactoViewModel = viewModel()) {
    val state by vm.state.collectAsStateWithLifecycle()
    val err = rememberErrorCampo(state.op.error, "telefono")
    var texto by rememberSaveable { mutableStateOf("") }
    var cargado by remember { mutableStateOf(false) }

    LaunchedEffect(vm) { vm.mensajes.collect { snackbar.showSnackbar(it) } }
    // Llena el campo con lo guardado la primera vez que llega
    LaunchedEffect(state.cargando, state.whatsapp) {
        if (!state.cargando && !cargado) { texto = Contacto.telefonoBonito(state.whatsapp); cargado = true }
    }

    SectionCard(title = "WhatsApp del negocio") {
        Text(
            "Sale en el botón verde de la web pública, en el pie de página y en «Renta tu cancha». Déjalo vacío para quitarlo.",
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
            OutlinedTextField(
                value = texto,
                onValueChange = { v -> texto = v.filter { it.isDigit() || it in " +()-" }.take(20); err.alEscribir("telefono") },
                label = { Text("Número a 10 dígitos") },
                placeholder = { Text("627 123 4567") },
                singleLine = true,
                enabled = !state.cargando,
                isError = err.es("telefono"),
                supportingText = err.texto("telefono"),
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Phone),
                modifier = Modifier.weight(1f),
            )
            FilledTonalButton(onClick = { err.alEnviar(); vm.guardar(texto, usuario) }, enabled = !state.cargando && !state.op.guardando) {
                Icon(Icons.Default.Phone, null, Modifier.size(18.dp))
                Spacer(Modifier.width(8.dp))
                Text(if (state.op.guardando) "Guardando…" else "Guardar")
            }
        }
        err.pie?.let { Text(it, color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall) }
        Text(
            if (state.whatsapp.isEmpty()) "Ahora la web no muestra WhatsApp." else "Ahora la web muestra ${Contacto.telefonoBonito(state.whatsapp)}.",
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
    }
}
