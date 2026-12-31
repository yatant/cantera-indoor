package com.blacklabs.cantera.admin.ui.cuenta

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Warning
import androidx.compose.material3.ElevatedCard
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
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
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.viewModel
import com.blacklabs.cantera.admin.data.ErroresWebRepository
import com.blacklabs.cantera.admin.domain.ErrorWeb
import com.blacklabs.cantera.admin.domain.ErrorWebDia
import com.blacklabs.cantera.admin.domain.ErroresWeb
import com.blacklabs.cantera.admin.ui.components.BarraSuperior
import com.blacklabs.cantera.admin.ui.components.ConfirmDialog
import com.blacklabs.cantera.admin.ui.components.EmptyState
import com.blacklabs.cantera.admin.ui.components.LoadingBox
import com.blacklabs.cantera.admin.ui.components.Pill
import com.blacklabs.cantera.admin.data.mensajeDeError
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

data class ErroresWebUiState(val docs: List<ErrorWebDia> = emptyList(), val cargando: Boolean = true, val quitando: Boolean = false, val error: String? = null)

class ErroresWebViewModel(private val repo: ErroresWebRepository = ErroresWebRepository.instance) : ViewModel() {
    private val _state = MutableStateFlow(ErroresWebUiState())
    val state = _state.asStateFlow()

    fun cargar() {
        _state.update { it.copy(cargando = true, error = null) }
        viewModelScope.launch {
            runCatching { repo.leer() }
                .onSuccess { l -> _state.update { it.copy(docs = l, cargando = false) } }
                .onFailure { e -> _state.update { it.copy(cargando = false, error = "No se pudieron leer: ${mensajeDeError(e)}") } }
        }
    }

    fun quitar(e: ErrorWeb) {
        if (_state.value.quitando) return
        _state.update { it.copy(quitando = true, error = null) }
        viewModelScope.launch {
            runCatching { repo.quitar(e.ids) }
                .onSuccess { _state.update { s -> s.copy(quitando = false, docs = s.docs.filterNot { it.id in e.ids }) } }
                .onFailure { x -> _state.update { it.copy(quitando = false, error = "No se pudo borrar: ${mensajeDeError(x)}") } }
        }
    }
}

/** Fallos de JavaScript de la web, la TV y el panel. Igual que admin/cuenta/errores del panel. Los de la app están en Crashlytics. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ErroresWebDialog(onDismiss: () -> Unit, vm: ErroresWebViewModel = viewModel()) {
    val state by vm.state.collectAsStateWithLifecycle()
    val errores = remember(state.docs) { ErroresWeb.agrupar(state.docs) }
    var quitar by remember { mutableStateOf<ErrorWeb?>(null) }
    val tenue = MaterialTheme.colorScheme.onSurfaceVariant
    LaunchedEffect(Unit) { vm.cargar() }

    Dialog(onDismissRequest = onDismiss, properties = DialogProperties(usePlatformDefaultWidth = false)) {
        Scaffold(topBar = { BarraSuperior(titulo = "Errores de la web", onAtras = onDismiss, descripcionAtras = "Cerrar") }) { padding ->
            LazyColumn(
                contentPadding = PaddingValues(16.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
                modifier = Modifier.fillMaxSize().padding(padding),
            ) {
                item {
                    Column(Modifier.widthIn(max = 720.dp).fillMaxWidth()) {
                        Text(
                            "Fallos de la web pública, la TV y el panel en los teléfonos y computadoras de quienes los usan. Los de la app están en Firebase → Crashlytics.",
                            style = MaterialTheme.typography.bodySmall, color = tenue,
                        )
                        state.error?.let { Text(it, color = MaterialTheme.colorScheme.error, modifier = Modifier.padding(top = 8.dp)) }
                        TextButton(onClick = vm::cargar, enabled = !state.cargando) { Text("Actualizar") }
                    }
                }
                when {
                    state.cargando -> item { LoadingBox(Modifier.padding(32.dp), "Cargando errores…") }
                    errores.isEmpty() && state.error != null -> item { EmptyState(Icons.Default.Warning, "No se pudieron leer") }
                    errores.isEmpty() -> item { EmptyState(Icons.Default.CheckCircle, "Sin errores", subtitle = "Cuando algo falle en la web aparecerá aquí.") }
                    else -> items(errores, key = { it.ids.first() }) { e ->
                        ElevatedCard(Modifier.widthIn(max = 720.dp).fillMaxWidth()) {
                            Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                Row {
                                    Text(e.mensaje, style = MaterialTheme.typography.titleSmall, modifier = Modifier.weight(1f).padding(end = 8.dp))
                                    Pill("${e.veces} ${if (e.veces == 1L) "vez" else "veces"}", MaterialTheme.colorScheme.surfaceContainerHighest, tenue)
                                }
                                Text(listOf(e.pagina, e.origen).filter { it.isNotEmpty() }.joinToString(" · "), style = MaterialTheme.typography.bodySmall, color = tenue)
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    Text(
                                        "Último: ${e.ultimoDia} · ${e.navegador}" + if (e.dias > 1) " · ${e.dias} días" else "",
                                        style = MaterialTheme.typography.bodySmall, color = tenue, modifier = Modifier.weight(1f),
                                    )
                                    TextButton(onClick = { quitar = e }, enabled = !state.quitando) { Text("Ya se arregló") }
                                }
                            }
                        }
                    }
                }
            }
        }
    }
    quitar?.let { e ->
        ConfirmDialog(
            title = "¿Ya se arregló este error?",
            text = "Se borra de la lista. Si vuelve a fallar, aparecerá otra vez.",
            confirmLabel = "Borrar de la lista",
            onConfirm = { quitar = null; vm.quitar(e) },
            onDismiss = { quitar = null },
        )
    }
}
