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
import androidx.compose.material.icons.filled.Edit
import androidx.compose.material.icons.filled.PersonAdd
import androidx.compose.material.icons.filled.Search
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.ListItem
import androidx.compose.material3.ListItemDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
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
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.blacklabs.cantera.admin.data.Jugador
import com.blacklabs.cantera.admin.data.normalizarNombre
import java.time.LocalDate

private const val MAX_RESULTADOS = 6

/** "2012 · 14 años", o vacío si no tiene año de nacimiento. */
fun Jugador.textoNacimiento(): String {
    val anio = anioNacimiento ?: return ""
    return edad?.let { "$anio · $it años" } ?: "$anio"
}

/** Año de nacimiento válido para un jugador: de 1930 al año actual. */
fun anioNacimientoValido(texto: String): Int? =
    texto.toIntOrNull()?.takeIf { it in 1930..LocalDate.now().year }

/** "12 PJ · 8 goles · 3 faltas" */
fun Jugador.resumenPartidos() = "$partidos PJ · $goles goles · $faltas faltas"

/**
 * Buscador de la colección `jugadores`: busca coincidencias como `LIKE '%texto%'` mientras se escribe.
 * Si el jugador no existe, ofrece crearlo pidiendo su año de nacimiento.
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
            onCrear = { n, anio -> vm.crear(n, anio) { j -> crear = null; elegir(j) } },
            onDismiss = { crear = null },
        )
    }
}

/** Alta de un jugador: nombre completo y año de nacimiento (obligatorio; no se guarda la fecha completa). */
@Composable
fun CrearJugadorDialog(
    nombreInicial: String,
    creando: Boolean,
    onCrear: (nombre: String, anioNacimiento: Int) -> Unit,
    onDismiss: () -> Unit,
    /** Si no es null, el diálogo edita a este jugador en vez de crear uno nuevo. */
    editando: Jugador? = null,
) {
    var nombre by rememberSaveable { mutableStateOf(nombreInicial.trim().uppercase()) }
    var anioTexto by rememberSaveable { mutableStateOf(editando?.anioNacimiento?.toString().orEmpty()) }
    val anio = anioNacimientoValido(anioTexto)
    val anioMal = anioTexto.length == 4 && anio == null
    val sinCambios = editando != null && nombre.trim().uppercase() == editando.nombre && anio == editando.anioNacimiento
    val puedeCrear = nombre.isNotBlank() && anio != null && !creando && !sinCambios

    AlertDialog(
        onDismissRequest = onDismiss,
        icon = { Icon(if (editando != null) Icons.Default.Edit else Icons.Default.PersonAdd, null) },
        title = { Text(if (editando != null) "Editar jugador" else "Nuevo jugador") },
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
                if (editando != null && nombre.trim().uppercase() != editando.nombre) {
                    Text(
                        "El nombre también cambia en las plantillas y partidos de los torneos activos.",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
                OutlinedTextField(
                    value = anioTexto,
                    onValueChange = { anioTexto = it.filter(Char::isDigit).take(4) },
                    label = { Text("Año de nacimiento") },
                    placeholder = { Text("Por ejemplo 2012") },
                    isError = anioMal,
                    supportingText = {
                        Text(if (anioMal) "Escribe un año entre 1930 y ${LocalDate.now().year}." else "Solo el año: no guardamos la fecha completa.")
                    },
                    singleLine = true,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number, imeAction = ImeAction.Done),
                    keyboardActions = KeyboardActions(onDone = { if (puedeCrear) onCrear(nombre, anio) }),
                    modifier = Modifier.fillMaxWidth(),
                )
            }
        },
        confirmButton = {
            TextButton(onClick = { anio?.let { onCrear(nombre, it) } }, enabled = puedeCrear) {
                Text(
                    when {
                        editando != null -> if (creando) "Guardando…" else "Guardar"
                        creando -> "Creando…"
                        else -> "Crear y agregar"
                    }
                )
            }
        },
        dismissButton = { TextButton(onClick = onDismiss) { Text("Cancelar") } },
    )
}
