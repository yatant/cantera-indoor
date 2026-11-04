package com.blacklabs.cantera.admin.ui.jugadores

import android.widget.Toast
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.PersonAdd
import androidx.compose.material.icons.filled.Search
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.DatePicker
import androidx.compose.material3.DisplayMode
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.ListItem
import androidx.compose.material3.ListItemDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.SelectableDates
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberDatePickerState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.blacklabs.cantera.admin.data.Jugador
import com.blacklabs.cantera.admin.data.normalizarNombre
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneOffset
import java.time.format.DateTimeFormatter

private const val MAX_RESULTADOS = 6
private val formatoFecha = DateTimeFormatter.ofPattern("dd/MM/yyyy")

/** "14/03/1998 · 27 años", o vacío si no tiene fecha. */
fun Jugador.textoNacimiento(): String {
    val fecha = fechaNacimiento?.let { runCatching { LocalDate.parse(it).format(formatoFecha) }.getOrNull() } ?: return ""
    return edad?.let { "$fecha · $it años" } ?: fecha
}

/** "12 PJ · 8 goles · 3 faltas" */
fun Jugador.resumenPartidos() = "$partidos PJ · $goles goles · $faltas faltas"

/**
 * Buscador de la colección `jugadores`: busca coincidencias como `LIKE '%texto%'` mientras se escribe.
 * Si el jugador no existe, ofrece crearlo pidiendo su fecha de nacimiento.
 *
 * @param ocupados jugadores que no se pueden elegir, con el motivo ("Ya está en la plantilla", "En TIGRES"…).
 */
@Composable
fun BuscadorJugadores(
    onSeleccionar: (Jugador) -> Unit,
    modifier: Modifier = Modifier,
    ocupados: Map<String, String> = emptyMap(),
    textoInicial: String = "",
    vm: JugadoresViewModel = viewModel(),
) {
    val state by vm.state.collectAsStateWithLifecycle()
    val context = LocalContext.current
    var texto by rememberSaveable { mutableStateOf(textoInicial) }
    var crear by remember { mutableStateOf<String?>(null) }

    LaunchedEffect(Unit) { vm.mensajes.collect { Toast.makeText(context, it, Toast.LENGTH_LONG).show() } }

    val elegir = { j: Jugador ->
        onSeleccionar(j)
        texto = ""
    }
    val resultados = if (texto.isBlank()) emptyList() else state.buscar(texto)
    val existeExacto = resultados.any { it.busqueda == normalizarNombre(texto) }

    Column(modifier) {
        OutlinedTextField(
            value = texto,
            onValueChange = { texto = it },
            placeholder = { Text("Buscar o crear jugador…") },
            leadingIcon = { Icon(Icons.Default.Search, null) },
            trailingIcon = {
                if (texto.isNotEmpty()) IconButton(onClick = { texto = "" }) { Icon(Icons.Default.Close, "Borrar búsqueda") }
            },
            singleLine = true,
            keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Characters, imeAction = ImeAction.Done),
            keyboardActions = KeyboardActions(onDone = {
                // Enter elige el único resultado disponible o abre "crear"
                val libres = resultados.filter { it.id !in ocupados }
                when {
                    libres.size == 1 -> elegir(libres.single())
                    resultados.isEmpty() && texto.isNotBlank() -> crear = texto
                }
            }),
            modifier = Modifier.fillMaxWidth(),
        )
        if (texto.isNotBlank()) {
            val colores = ListItemDefaults.colors(containerColor = Color.Transparent)
            resultados.take(MAX_RESULTADOS).forEach { j ->
                val motivo = ocupados[j.id]
                ListItem(
                    headlineContent = {
                        Text(j.nombre, fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    },
                    supportingContent = {
                        Text(
                            listOf(j.textoNacimiento(), j.resumenPartidos()).filter { it.isNotEmpty() }.joinToString(" · "),
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                        )
                    },
                    trailingContent = {
                        if (motivo != null) {
                            Text(motivo, style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        } else {
                            Icon(Icons.Default.Add, "Agregar ${j.nombre}", tint = MaterialTheme.colorScheme.primary)
                        }
                    },
                    colors = colores,
                    modifier = Modifier.clickable(enabled = motivo == null) { elegir(j) },
                )
            }
            if (resultados.size > MAX_RESULTADOS) {
                Text(
                    "y ${resultados.size - MAX_RESULTADOS} más… sigue escribiendo para afinar",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    modifier = Modifier.padding(horizontal = 16.dp, vertical = 4.dp),
                )
            }
            if (!existeExacto) {
                ListItem(
                    leadingContent = { Icon(Icons.Default.PersonAdd, null, tint = MaterialTheme.colorScheme.tertiary) },
                    headlineContent = { Text("Crear “${texto.trim().uppercase()}”", fontWeight = FontWeight.Bold) },
                    supportingContent = {
                        Text(if (resultados.isEmpty()) "No existe en la base de jugadores" else "Si no es ninguno de los de arriba")
                    },
                    colors = colores,
                    modifier = Modifier.clickable { crear = texto },
                )
            }
        }
    }

    crear?.let { nombre ->
        CrearJugadorDialog(
            nombreInicial = nombre,
            creando = state.creando,
            onCrear = { n, fecha -> vm.crear(n, fecha) { j -> crear = null; elegir(j) } },
            onDismiss = { crear = null },
        )
    }
}

/** Alta de un jugador: nombre completo y fecha de nacimiento (obligatoria). */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun CrearJugadorDialog(
    nombreInicial: String,
    creando: Boolean,
    onCrear: (nombre: String, fechaNacimiento: String) -> Unit,
    onDismiss: () -> Unit,
) {
    var nombre by rememberSaveable { mutableStateOf(nombreInicial.trim().uppercase()) }
    val hoy = remember { System.currentTimeMillis() }
    val fecha = rememberDatePickerState(
        initialDisplayMode = DisplayMode.Input,
        yearRange = 1930..LocalDate.now().year,
        selectableDates = object : SelectableDates {
            override fun isSelectableDate(utcTimeMillis: Long) = utcTimeMillis <= hoy
        },
    )
    // El DatePicker entrega medianoche UTC del día elegido
    val fechaIso = fecha.selectedDateMillis?.let { Instant.ofEpochMilli(it).atZone(ZoneOffset.UTC).toLocalDate().toString() }
    val puedeCrear = nombre.isNotBlank() && fechaIso != null && !creando

    AlertDialog(
        onDismissRequest = onDismiss,
        icon = { Icon(Icons.Default.PersonAdd, null) },
        title = { Text("Nuevo jugador") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedTextField(
                    value = nombre,
                    onValueChange = { nombre = it },
                    label = { Text("Nombre completo") },
                    singleLine = true,
                    keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Characters, imeAction = ImeAction.Next),
                    modifier = Modifier.fillMaxWidth(),
                )
                DatePicker(
                    state = fecha,
                    title = { Text("Fecha de nacimiento", style = MaterialTheme.typography.labelLarge) },
                    headline = null,
                    showModeToggle = false,
                )
            }
        },
        confirmButton = {
            TextButton(onClick = { fechaIso?.let { onCrear(nombre, it) } }, enabled = puedeCrear) {
                Text(if (creando) "Creando…" else "Crear y agregar")
            }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Cancelar") } },
    )
}
