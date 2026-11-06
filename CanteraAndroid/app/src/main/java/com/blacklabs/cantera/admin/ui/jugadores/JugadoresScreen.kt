package com.blacklabs.cantera.admin.ui.jugadores

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Groups
import androidx.compose.material.icons.filled.PersonAdd
import androidx.compose.material.icons.filled.Search
import androidx.compose.material3.ElevatedCard
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.ExtendedFloatingActionButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.blacklabs.cantera.admin.data.Jugador
import com.blacklabs.cantera.admin.ui.components.AccountMenu
import com.blacklabs.cantera.admin.ui.components.EmptyState
import com.blacklabs.cantera.admin.ui.components.LoadingBox
import com.blacklabs.cantera.admin.ui.components.MaxWidth
import com.blacklabs.cantera.admin.ui.theme.TeamNameStyle

/** Base de jugadores con sus estadísticas acumuladas. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun JugadoresScreen(onLogout: () -> Unit, vm: JugadoresViewModel = viewModel()) {
    val state by vm.state.collectAsStateWithLifecycle()
    val snackbar = remember { SnackbarHostState() }
    var texto by rememberSaveable { mutableStateOf("") }
    var crear by remember { mutableStateOf(false) }
    val lista = state.buscar(texto)

    LaunchedEffect(Unit) { vm.mensajes.collect { snackbar.showSnackbar(it) } }

    Scaffold(
        snackbarHost = { SnackbarHost(snackbar) },
        topBar = {
            TopAppBar(
                title = { Text("JUGADORES", style = MaterialTheme.typography.titleLarge.merge(TeamNameStyle)) },
                actions = { AccountMenu(onLogout) },
            )
        },
        floatingActionButton = {
            ExtendedFloatingActionButton(
                onClick = { crear = true },
                icon = { Icon(Icons.Default.PersonAdd, null) },
                text = { Text("Nuevo") },
            )
        },
    ) { padding ->
        MaxWidth(max = 900.dp, modifier = Modifier.padding(padding)) {
            Column(Modifier.fillMaxSize()) {
                OutlinedTextField(
                    value = texto,
                    onValueChange = { texto = it },
                    placeholder = { Text("Buscar jugador…") },
                    leadingIcon = { Icon(Icons.Default.Search, null) },
                    trailingIcon = {
                        if (texto.isNotEmpty()) IconButton(onClick = { texto = "" }) { Icon(Icons.Default.Close, "Borrar búsqueda") }
                    },
                    singleLine = true,
                    keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Characters),
                    modifier = Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 8.dp),
                )
                Text(
                    "${lista.size} de ${state.jugadores.size} JUGADORES",
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    modifier = Modifier.padding(horizontal = 20.dp, vertical = 4.dp),
                )
                when {
                    state.cargando -> LoadingBox(message = "Cargando jugadores…")
                    lista.isEmpty() -> EmptyState(
                        Icons.Default.Groups,
                        if (texto.isBlank()) "Aún no hay jugadores" else "Sin coincidencias",
                        subtitle = "Se agregan desde las plantillas de los equipos, el marcador o el botón Nuevo.",
                    )
                    else -> LazyColumn(
                        contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 8.dp, bottom = 96.dp),
                        verticalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        items(lista, key = { it.id }) { JugadorCard(it) }
                    }
                }
            }
        }
    }

    if (crear) {
        CrearJugadorDialog(
            nombreInicial = texto,
            creando = state.creando,
            onCrear = { nombre, anio -> vm.crear(nombre, anio) { crear = false; texto = "" } },
            onDismiss = { crear = false },
        )
    }
}

@Composable
private fun JugadorCard(j: Jugador) {
    ElevatedCard(Modifier.fillMaxWidth()) {
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            Column {
                Text(j.nombre, style = MaterialTheme.typography.titleMedium.merge(TeamNameStyle))
                j.textoNacimiento().takeIf { it.isNotEmpty() }?.let {
                    Text(it, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
            }
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.Top) {
                Stat("${j.partidos}", "PJ")
                Stat("${j.goles}", "Goles")
                Stat("${j.faltas}", "Faltas")
                Stat("${j.torneos}", "Torneos")
                Stat("${j.campeonatos}", "Campeón")
                Stat("${j.campeonGoleador}", "Goleador")
                Stat("${j.mvp}", "MVP")
            }
        }
    }
}

@Composable
private fun androidx.compose.foundation.layout.RowScope.Stat(valor: String, etiqueta: String) {
    Column(Modifier.weight(1f), horizontalAlignment = Alignment.CenterHorizontally) {
        Text(valor, style = MaterialTheme.typography.titleLarge)
        Text(
            etiqueta.uppercase(),
            style = MaterialTheme.typography.labelSmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            textAlign = TextAlign.Center,
            maxLines = 1,
        )
    }
}
