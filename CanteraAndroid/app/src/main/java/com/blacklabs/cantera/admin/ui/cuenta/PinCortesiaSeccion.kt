package com.blacklabs.cantera.admin.ui.cuenta

import com.blacklabs.cantera.admin.ui.components.rememberErrorCampo
import com.blacklabs.cantera.admin.ui.components.BotonPeligro
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Lock
import androidx.compose.material3.AlertDialog
import com.blacklabs.cantera.admin.ui.components.Button
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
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
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.viewModel
import com.blacklabs.cantera.admin.data.PinAdmin
import com.blacklabs.cantera.admin.data.PinCortesia
import com.blacklabs.cantera.admin.data.PosRepository
import com.blacklabs.cantera.admin.data.Usuario
import com.blacklabs.cantera.admin.data.mensajeDeError
import com.blacklabs.cantera.admin.ui.components.SectionCard
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asSharedFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

// PIN de cortesías del admin (Cuenta): con él autoriza en la caja que algo salga sin cobrarse.
// Igual que la tarjeta «PIN de cortesías» de Mi cuenta en el panel web. Ver POS.md → «Cortesías».

data class PinUiState(val pines: List<PinAdmin> = emptyList(), val op: Operacion = Operacion())

class PinCortesiaViewModel(
    private val usuario: Usuario,
    private val repo: PosRepository = PosRepository.instance,
) : ViewModel() {
    private val _state = MutableStateFlow(PinUiState())
    val state = _state.asStateFlow()
    private val _mensajes = MutableSharedFlow<String>(extraBufferCapacity = 4)
    val mensajes = _mensajes.asSharedFlow()

    init {
        viewModelScope.launch { repo.pines().collect { l -> _state.update { it.copy(pines = l) } } }
    }

    fun limpiarError() = _state.update { it.copy(op = Operacion()) }

    fun guardar(pin: String, confirmacion: String, onDone: () -> Unit) {
        if (_state.value.op.guardando) return
        PinCortesia.errorNuevo(pin, confirmacion)?.let { e -> return _state.update { it.copy(op = Operacion(error = e)) } }
        val nuevo = _state.value.pines.none { it.uid == usuario.uid }
        _state.update { it.copy(op = Operacion(guardando = true)) }
        viewModelScope.launch {
            // PBKDF2 tarda un poco a propósito: fuera del hilo principal
            runCatching { withContext(Dispatchers.Default) { repo.guardarPin(usuario, pin, nuevo) } }
                .onSuccess {
                    _state.update { it.copy(op = Operacion()) }
                    onDone()
                    _mensajes.emit(if (nuevo) "PIN de cortesías creado" else "PIN de cortesías cambiado")
                }
                .onFailure { e -> _state.update { it.copy(op = Operacion(error = mensajeDeError(e))) } }
        }
    }

    fun quitar(p: PinAdmin) {
        viewModelScope.launch {
            runCatching { repo.quitarPin(p, usuario) }
                .onSuccess { _mensajes.emit(if (p.uid == usuario.uid) "Quitaste tu PIN de cortesías" else "Se quitó el PIN de ${p.nombre}") }
                .onFailure { e -> _mensajes.emit(mensajeDeError(e)) }
        }
    }
}

/** Tarjeta de Cuenta para admins: crear, cambiar o quitar su PIN, y quitar el de otro admin que lo olvidó. */
@Composable
fun PinCortesiaSeccion(
    usuario: Usuario,
    snackbar: SnackbarHostState,
    vm: PinCortesiaViewModel = viewModel(key = "pin-${usuario.uid}") { PinCortesiaViewModel(usuario) },
) {
    val state by vm.state.collectAsStateWithLifecycle()
    var editar by remember { mutableStateOf(false) }
    var quitar by remember { mutableStateOf<PinAdmin?>(null) }
    val mio = state.pines.firstOrNull { it.uid == usuario.uid }
    val otros = state.pines.filter { it.uid != usuario.uid }.sortedBy { it.nombre.lowercase() }

    LaunchedEffect(vm) { vm.mensajes.collect { snackbar.showSnackbar(it) } }

    SectionCard(title = "PIN de cortesías") {
        Text(
            "Con tu PIN autorizas en la caja que un producto salga sin cobrarse (por ejemplo, lo que tomas tú). Baja del " +
                "inventario, no le descuadra el corte al cajero y queda en la bitácora con tu nombre. No se lo des a nadie.",
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
            FilledTonalButton(onClick = { vm.limpiarError(); editar = true }, modifier = Modifier.weight(1f)) {
                Icon(Icons.Default.Lock, null, Modifier.size(18.dp))
                Spacer(Modifier.width(8.dp))
                Text(if (mio != null) "Cambiar PIN" else "Crear PIN")
            }
            if (mio != null) BotonPeligro("Quitar", onClick = { quitar = mio })
        }
        Text(
            if (mio != null) "Tienes PIN." else "Aún no tienes PIN: no puedes autorizar cortesías.",
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        if (otros.isNotEmpty()) {
            Text(
                "Otros administradores con PIN (si alguien olvida el suyo, quítalo y que cree otro):",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
            otros.forEach { p ->
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(p.nombre, style = MaterialTheme.typography.bodyMedium, modifier = Modifier.weight(1f))
                    BotonPeligro("Quitar", onClick = { quitar = p })
                }
            }
        }
    }

    if (editar) {
        PinNuevoDialog(
            cambiar = mio != null,
            op = state.op,
            onGuardar = { pin, conf -> vm.guardar(pin, conf) { editar = false } },
            onDismiss = { editar = false },
        )
    }
    quitar?.let { p ->
        val propio = p.uid == usuario.uid
        AlertDialog(
            onDismissRequest = { quitar = null },
            title = { Text(if (propio) "Quitar tu PIN" else "Quitar el PIN de ${p.nombre}") },
            text = { Text(if (propio) "Ya no podrás autorizar cortesías hasta crear otro." else "Tendrá que crear uno nuevo en su Cuenta.") },
            confirmButton = { TextButton(onClick = { vm.quitar(p); quitar = null }) { Text("Quitar", color = MaterialTheme.colorScheme.error) } },
            dismissButton = { TextButton(onClick = { quitar = null }) { Text("Cancelar") } },
        )
    }
}

@Composable
private fun PinNuevoDialog(cambiar: Boolean, op: Operacion, onGuardar: (String, String) -> Unit, onDismiss: () -> Unit) {
    var pin by remember { mutableStateOf("") }
    var conf by remember { mutableStateOf("") }
    val err = rememberErrorCampo(op.error, "pin", "confirmacion")
    val campo = @Composable { valor: String, onValor: (String) -> Unit, etiqueta: String, nombre: String ->
        OutlinedTextField(
            value = valor,
            onValueChange = { v -> onValor(v.filter { it.isDigit() }.take(6)); err.alEscribir(nombre) },
            label = { Text(etiqueta) },
            singleLine = true,
            isError = err.es(nombre), supportingText = err.texto(nombre),
            visualTransformation = PasswordVisualTransformation(),
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.NumberPassword),
            modifier = Modifier.fillMaxWidth(),
        )
    }
    AlertDialog(
        onDismissRequest = { if (!op.guardando) onDismiss() },
        title = { Text(if (cambiar) "Cambiar PIN de cortesías" else "Crear PIN de cortesías") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Text("De 4 a 6 números. Evita 1234, 0000 o tu fecha de nacimiento.", style = MaterialTheme.typography.bodySmall)
                campo(pin, { pin = it }, "PIN nuevo", "pin")
                campo(conf, { conf = it }, "Repite el PIN", "confirmacion")
                err.pie?.let { Text(it, color = MaterialTheme.colorScheme.error) }
            }
        },
        confirmButton = { Button(onClick = { err.alEnviar(); onGuardar(pin, conf) }, enabled = !op.guardando) { Text(if (op.guardando) "Guardando…" else "Guardar") } },
        dismissButton = { TextButton(onClick = onDismiss, enabled = !op.guardando) { Text("Cancelar") } },
    )
}
