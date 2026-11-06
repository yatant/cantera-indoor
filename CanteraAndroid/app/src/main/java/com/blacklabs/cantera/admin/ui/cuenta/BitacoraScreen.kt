package com.blacklabs.cantera.admin.ui.cuenta

import androidx.compose.foundation.horizontalScroll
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
import androidx.compose.foundation.rememberScrollState
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.Policy
import androidx.compose.material3.ElevatedCard
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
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
import com.blacklabs.cantera.admin.data.AccionBitacora
import com.blacklabs.cantera.admin.data.CobrosRepository
import com.blacklabs.cantera.admin.data.EntradaBitacora
import com.blacklabs.cantera.admin.ui.components.EmptyState
import com.blacklabs.cantera.admin.ui.components.LoadingBox
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.catch
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.stateIn
import java.text.SimpleDateFormat
import java.util.Locale

/** Últimas 150 entradas de la bitácora, en vivo (solo admin; las reglas no dejan a nadie más leerla). */
class BitacoraViewModel(repo: CobrosRepository = CobrosRepository.instance) : ViewModel() {
    val entradas = repo.bitacora(150)
        .map<List<EntradaBitacora>, List<EntradaBitacora>?> { it }
        .catch { emit(emptyList()) }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), null)
}

private val formato = SimpleDateFormat("EEE d MMM · HH:mm", Locale.forLanguageTag("es-MX"))

/** Bitácora a pantalla completa: quién canceló, ajustó o autorizó algo, y cuándo. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun BitacoraDialog(onDismiss: () -> Unit, vm: BitacoraViewModel = viewModel()) {
    val entradas by vm.entradas.collectAsStateWithLifecycle()
    var filtro by remember { mutableStateOf<String?>(null) }

    Dialog(onDismissRequest = onDismiss, properties = DialogProperties(usePlatformDefaultWidth = false)) {
        Scaffold(
            topBar = {
                TopAppBar(
                    navigationIcon = { IconButton(onClick = onDismiss) { Icon(Icons.AutoMirrored.Filled.ArrowBack, "Cerrar") } },
                    title = { Text("BITÁCORA") },
                )
            },
        ) { padding ->
            val lista = entradas
            LazyColumn(
                contentPadding = PaddingValues(16.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
                modifier = Modifier.fillMaxSize().padding(padding),
            ) {
                item {
                    Text(
                        "Cancelaciones, mermas y ajustes, cambios de usuarios, cuotas y jugadores autorizados fuera de regla. Nadie puede editar ni borrar estas entradas.",
                        style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant,
                        modifier = Modifier.widthIn(max = 720.dp),
                    )
                }
                item {
                    Row(Modifier.widthIn(max = 720.dp).fillMaxWidth().horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        FilterChip(selected = filtro == null, onClick = { filtro = null }, label = { Text("Todo") })
                        val presentes = lista.orEmpty().map { it.accion }.toSet()
                        AccionBitacora.entries.filter { it.value in presentes }.forEach { a ->
                            FilterChip(selected = filtro == a.value, onClick = { filtro = a.value }, label = { Text(a.label) })
                        }
                    }
                }
                when {
                    lista == null -> item { LoadingBox(Modifier.padding(32.dp), "Cargando bitácora…") }
                    lista.isEmpty() -> item { EmptyState(Icons.Default.Policy, "Sin movimientos registrados") }
                    else -> items(lista.filter { filtro == null || it.accion == filtro }, key = { it.id }) { e -> EntradaCard(e) }
                }
            }
        }
    }
}

@Composable
private fun EntradaCard(e: EntradaBitacora) {
    ElevatedCard(Modifier.widthIn(max = 720.dp).fillMaxWidth()) {
        Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Row {
                Text(e.etiqueta, style = MaterialTheme.typography.titleSmall, modifier = Modifier.weight(1f))
                Text(e.fecha?.let { synchronized(formato) { formato.format(it) } } ?: "Subiendo…", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            Text(e.detalle, style = MaterialTheme.typography.bodyMedium)
            Text("Por ${e.nombre}", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
    }
}
