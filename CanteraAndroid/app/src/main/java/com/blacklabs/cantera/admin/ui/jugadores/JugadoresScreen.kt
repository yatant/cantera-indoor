package com.blacklabs.cantera.admin.ui.jugadores

import com.blacklabs.cantera.admin.ui.components.TextoResaltado
import com.blacklabs.cantera.admin.ui.components.Avatar
import com.blacklabs.cantera.admin.domain.PartesJugadores
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.GridItemSpan
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.itemsIndexed
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Cake
import androidx.compose.material.icons.filled.CalendarMonth
import androidx.compose.material.icons.filled.ContentCopy
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Edit
import androidx.compose.material.icons.filled.EmojiEvents
import androidx.compose.material.icons.filled.Groups
import androidx.compose.material.icons.filled.PersonAdd
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.SportsSoccer
import androidx.compose.material.icons.filled.Star
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.ElevatedCard
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.blacklabs.cantera.admin.data.Jugador
import com.blacklabs.cantera.admin.data.Usuario
import com.blacklabs.cantera.admin.ui.components.AccountMenu
import com.blacklabs.cantera.admin.ui.components.BarraSuperior
import com.blacklabs.cantera.admin.ui.components.BotonFlotante
import com.blacklabs.cantera.admin.ui.components.ControlSegmentado
import com.blacklabs.cantera.admin.ui.components.EmptyState
import com.blacklabs.cantera.admin.ui.components.LoadingBox
import com.blacklabs.cantera.admin.ui.components.MaxWidth
import com.blacklabs.cantera.admin.ui.components.PestanasPildora
import com.blacklabs.cantera.admin.ui.components.SeparadorBarra
import com.blacklabs.cantera.admin.ui.theme.Amber400
import com.blacklabs.cantera.admin.ui.theme.Amber500
import com.blacklabs.cantera.admin.ui.theme.Emerald500
import com.blacklabs.cantera.admin.ui.theme.Neutral300
import com.blacklabs.cantera.admin.ui.theme.Neutral900
import com.blacklabs.cantera.admin.ui.theme.Rojo600
import com.blacklabs.cantera.admin.ui.theme.TeamNameStyle

/** Pestañas de Jugadores (mismas que el panel: marco.js · jugadores; las revisa scripts/paridad.test.mjs). */
enum class PestanaJugadores(val label: String, val icon: ImageVector) {
    Lista("Lista", Icons.Default.Groups),
    Edades("Por edad", Icons.Default.Cake),
    Duplicados("Posibles duplicados", Icons.Default.ContentCopy),
}

/** Cómo se ordena la lista de jugadores. */
private enum class OrdenJugadores(val etiqueta: String, val valor: ((Jugador) -> Int)?) {
    Nombre("Nombre", null),
    Goles("Goles", { it.goles }),
    Partidos("Partidos", { it.partidos }),
    Mvp("MVP", { it.mvp }),
}

private fun List<Jugador>.ordenados(orden: OrdenJugadores): List<Jugador> {
    val valor = orden.valor ?: return this
    return sortedWith(compareByDescending<Jugador>(valor).thenBy { it.busqueda })
}

/** Base de jugadores con sus estadísticas acumuladas (Lista), resumen por edad y posibles duplicados. Tocar un jugador lo edita. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun JugadoresScreen(onLogout: () -> Unit, usuario: Usuario? = null, vm: JugadoresViewModel = viewModel()) {
    val state by vm.state.collectAsStateWithLifecycle()
    val snackbar = remember { SnackbarHostState() }
    var texto by rememberSaveable { mutableStateOf("") }
    var orden by rememberSaveable { mutableStateOf(OrdenJugadores.Nombre) }
    var crear by remember { mutableStateOf(false) }
    var pestana by rememberSaveable { mutableStateOf(PestanaJugadores.Lista) }
    // Id del jugador que se está editando (sobrevive a la rotación)
    var editandoId by rememberSaveable { mutableStateOf<String?>(null) }
    val lista = remember(state.jugadores, texto, orden) { state.buscar(texto).ordenados(orden) }

    LaunchedEffect(Unit) { vm.mensajes.collect { snackbar.showSnackbar(it) } }

    Scaffold(
        snackbarHost = { SnackbarHost(snackbar) },
        topBar = {
            Column {
                BarraSuperior(titulo = "Jugadores") { AccountMenu(onLogout) }
                PestanasPildora(
                    opciones = PestanaJugadores.entries,
                    seleccionada = pestana,
                    onSelect = { pestana = it },
                    etiqueta = { it.label },
                    icono = { it.icon },
                )
                SeparadorBarra()
            }
        },
        floatingActionButton = {
            if (pestana == PestanaJugadores.Lista) BotonFlotante(
                onClick = { crear = true },
                icon = { Icon(Icons.Default.PersonAdd, null) },
                text = { Text("Nuevo") },
            )
        },
    ) { padding ->
        MaxWidth(max = 1100.dp, modifier = Modifier.padding(padding)) {
            when {
                state.cargando -> LoadingBox(message = "Cargando jugadores…")
                pestana == PestanaJugadores.Edades -> JugadoresEdades(state.jugadores, Modifier.fillMaxSize())
                pestana == PestanaJugadores.Duplicados -> JugadoresDuplicados(
                    state.jugadores, onEditar = { editandoId = it.id }, Modifier.fillMaxSize(),
                    unificando = state.creando,
                    onUnificar = { queda, quita, listo -> vm.unificar(queda, quita, usuario, listo) },
                )
                else -> LazyVerticalGrid(
                    columns = GridCells.Adaptive(minSize = 330.dp),
                    contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 8.dp, bottom = 96.dp),
                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp),
                    modifier = Modifier.fillMaxSize(),
                ) {
                    item(span = { GridItemSpan(maxLineSpan) }) {
                        OutlinedTextField(
                            value = texto,
                            onValueChange = { texto = it },
                            placeholder = { Text("Buscar jugador…") },
                            leadingIcon = { Icon(Icons.Default.Search, null) },
                            trailingIcon = {
                                if (texto.isNotEmpty()) IconButton(onClick = { texto = "" }) { Icon(Icons.Default.Close, "Borrar búsqueda") }
                            },
                            singleLine = true,
                            shape = CircleShape,
                            keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Characters),
                            modifier = Modifier.fillMaxWidth(),
                        )
                    }
                    if (texto.isBlank()) {
                        item(span = { GridItemSpan(maxLineSpan) }) { ContadorJugadores(state.jugadores) }
                    }
                    if (texto.isBlank() && state.jugadores.isNotEmpty()) {
                        item(span = { GridItemSpan(maxLineSpan) }) { Lideres(state.jugadores, onElegir = { editandoId = it.id }) }
                    }
                    item(span = { GridItemSpan(maxLineSpan) }) {
                        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            ControlSegmentado(
                                opciones = OrdenJugadores.entries,
                                seleccionada = orden,
                                onSelect = { orden = it },
                                etiqueta = { it.etiqueta },
                            )
                            Text(
                                if (texto.isBlank()) "${state.jugadores.size} JUGADORES" else "${lista.size} DE ${state.jugadores.size} JUGADORES",
                                style = MaterialTheme.typography.labelSmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                modifier = Modifier.padding(start = 4.dp),
                            )
                        }
                    }
                    if (lista.isEmpty()) {
                        item(span = { GridItemSpan(maxLineSpan) }) {
                            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                                EmptyState(
                                    Icons.Default.Groups,
                                    if (texto.isBlank()) "Aún no hay jugadores" else "Sin coincidencias",
                                    subtitle = if (texto.isBlank()) "Se agregan desde las plantillas de los equipos, el marcador o el botón Nuevo."
                                    else "Revisa cómo se escribe, borra la búsqueda o créalo con el botón Nuevo.",
                                )
                                // Igual que el panel: «Limpiar búsqueda» cuando no hay resultados
                                if (texto.isNotBlank()) androidx.compose.material3.OutlinedButton(onClick = { texto = "" }) { Text("Limpiar búsqueda") }
                            }
                        }
                    }
                    itemsIndexed(lista, key = { _, j -> j.id }) { i, j -> Box(Modifier.animateItem()) {
                        JugadorCard(
                            j,
                            // El lugar solo tiene sentido al ordenar por una estadística
                            lugar = if (orden.valor != null && orden.valor!!(j) > 0) i + 1 else null,
                            onEditar = { editandoId = j.id },
                            busqueda = texto,
                        )
                    } }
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

    state.porId(editandoId)?.let { j ->
        // key: al cambiar de jugador el diálogo arranca con sus datos
        key(j.id) {
            CrearJugadorDialog(
                nombreInicial = j.nombre,
                creando = state.creando,
                editando = j,
                onCrear = { nombre, anio -> vm.editar(j, nombre, anio, usuario) { editandoId = null } },
                onDismiss = { editandoId = null },
            )
        }
    }
}

// ---------- Contador ----------

/**
 * Jugadores registrados y qué tan lleno está el resumen de la web (la parte más llena, ver
 * [PartesJugadores]). Espejo del contador del panel (admin/jugadores).
 */
@Composable
private fun ContadorJugadores(jugadores: List<Jugador>) {
    val colores = MaterialTheme.colorScheme
    val o = remember(jugadores) { PartesJugadores.ocupacion(jugadores.map { it.id }) }
    val lleno = o.porcentaje >= PartesJugadores.AVISO_OCUPACION
    Card(colors = CardDefaults.cardColors(containerColor = colores.surfaceContainerHigh), modifier = Modifier.fillMaxWidth()) {
        Row(Modifier.padding(16.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(14.dp)) {
            Icon(Icons.Default.Groups, null, tint = colores.primary, modifier = Modifier.size(32.dp))
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text("JUGADORES REGISTRADOS", style = MaterialTheme.typography.labelSmall, color = colores.onSurfaceVariant)
                Text(
                    String.format(java.util.Locale.US, "%,d", o.total),
                    style = MaterialTheme.typography.headlineMedium.copy(fontWeight = FontWeight.Black),
                )
                LinearProgressIndicator(
                    progress = { (o.porcentaje / 100f).coerceIn(0f, 1f) },
                    color = if (lleno) Rojo600 else Emerald500,
                    modifier = Modifier.fillMaxWidth(),
                )
                Text(
                    PartesJugadores.textoOcupacion(o),
                    style = MaterialTheme.typography.bodySmall,
                    color = if (lleno) Rojo600 else colores.onSurfaceVariant,
                    fontWeight = if (lleno) FontWeight.Bold else null,
                )
            }
        }
    }
}

// ---------- Líderes ----------

private data class Lider(val titulo: String, val icono: ImageVector, val color: Color, val jugador: Jugador, val valor: Int)

/** Tarjetas con el líder de goles, partidos, MVP y campeonatos (solo si alguien tiene más de 0). */
@Composable
private fun Lideres(jugadores: List<Jugador>, onElegir: (Jugador) -> Unit) {
    val colores = MaterialTheme.colorScheme
    val lideres = remember(jugadores) {
        listOf(
            Triple("Goleador", Icons.Default.SportsSoccer, Rojo600) to Jugador::goles,
            Triple("Más partidos", Icons.Default.CalendarMonth, Emerald500) to Jugador::partidos,
            Triple("Más MVP", Icons.Default.Star, Amber500) to Jugador::mvp,
            Triple("Más títulos", Icons.Default.EmojiEvents, Amber400) to Jugador::campeonatos,
        ).mapNotNull { (info, valor) ->
            val mejor = jugadores.maxWithOrNull(compareBy<Jugador>(valor).thenByDescending { it.busqueda }) ?: return@mapNotNull null
            Lider(info.first, info.second, info.third, mejor, valor(mejor)).takeIf { it.valor > 0 }
        }
    }
    if (lideres.isEmpty()) return
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text("LÍDERES", style = MaterialTheme.typography.labelMedium, color = colores.onSurfaceVariant, modifier = Modifier.padding(start = 4.dp, top = 4.dp))
        LazyRow(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            items(lideres, key = { it.titulo }) { l ->
                Card(
                    onClick = { onElegir(l.jugador) },
                    colors = CardDefaults.cardColors(containerColor = colores.surfaceContainerHigh),
                    modifier = Modifier.width(168.dp),
                ) {
                    Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            Icon(l.icono, null, tint = l.color, modifier = Modifier.size(18.dp))
                            Text(l.titulo.uppercase(), style = MaterialTheme.typography.labelSmall, color = colores.onSurfaceVariant, maxLines = 1)
                        }
                        Text("${l.valor}", style = MaterialTheme.typography.headlineMedium.copy(fontWeight = FontWeight.Black))
                        Text(
                            l.jugador.nombre,
                            style = MaterialTheme.typography.bodyMedium.merge(TeamNameStyle),
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                        )
                    }
                }
            }
        }
    }
}

// ---------- Tarjeta de jugador ----------

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun JugadorCard(j: Jugador, lugar: Int?, onEditar: () -> Unit, busqueda: String = "") {
    val colores = MaterialTheme.colorScheme
    ElevatedCard(onClick = onEditar, modifier = Modifier.fillMaxWidth()) {
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                Box {
                    Avatar(j.nombre, tamano = 48.dp)
                    if (lugar != null) Lugar(lugar, Modifier.align(Alignment.TopStart).offset(x = (-6).dp, y = (-6).dp))
                }
                Column(Modifier.weight(1f)) {
                    // Lo que coincide con la búsqueda va resaltado (<resaltado> en el panel)
                    TextoResaltado(
                        j.nombre,
                        busqueda,
                        style = MaterialTheme.typography.titleMedium.merge(TeamNameStyle),
                        maxLines = 2,
                    )
                    val sub = listOfNotNull(
                        j.textoNacimiento().takeIf { it.isNotEmpty() },
                        "${j.torneos} ${if (j.torneos == 1) "torneo" else "torneos"}".takeIf { j.torneos > 0 },
                    ).joinToString(" · ")
                    if (sub.isNotEmpty()) Text(sub, style = MaterialTheme.typography.bodySmall, color = colores.onSurfaceVariant)
                }
                Icon(Icons.Default.Edit, "Editar ${j.nombre}", tint = colores.onSurfaceVariant, modifier = Modifier.size(20.dp))
            }
            val insignias = listOfNotNull(
                Triple(Icons.Default.EmojiEvents, if (j.campeonatos == 1) "Campeón" else "Campeón ×${j.campeonatos}", Amber400).takeIf { j.campeonatos > 0 },
                Triple(Icons.Default.SportsSoccer, if (j.campeonGoleador == 1) "Campeón goleador" else "Goleador ×${j.campeonGoleador}", Rojo600).takeIf { j.campeonGoleador > 0 },
                Triple(Icons.Default.Star, "MVP ×${j.mvp}", Amber500).takeIf { j.mvp > 0 },
            )
            if (insignias.isNotEmpty()) {
                FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    insignias.forEach { (icono, texto, color) -> Insignia(icono, texto, color) }
                }
            }
            Surface(color = colores.surfaceContainer, shape = MaterialTheme.shapes.medium) {
                Row(Modifier.fillMaxWidth().padding(vertical = 10.dp), verticalAlignment = Alignment.Top) {
                    Stat("${j.goles}", "Goles", destacado = true)
                    Stat("${j.partidos}", "PJ")
                    Stat(if (j.partidos > 0) "%.2f".format(java.util.Locale.US, j.goles.toDouble() / j.partidos) else "–", "Prom.")
                    Stat("${j.faltas}", "Faltas")
                }
            }
        }
    }
}

/** Lugar en la lista ordenada; oro, plata y bronce para los tres primeros. */
@Composable
private fun Lugar(n: Int, modifier: Modifier = Modifier) {
    val (fondo, texto) = when (n) {
        1 -> Amber400 to Neutral900
        2 -> Neutral300 to Neutral900
        3 -> Color(0xFFD08B4E) to Neutral900
        else -> MaterialTheme.colorScheme.inverseSurface to MaterialTheme.colorScheme.inverseOnSurface
    }
    Surface(shape = CircleShape, color = fondo, modifier = modifier.size(24.dp)) {
        Box(contentAlignment = Alignment.Center) {
            Text("$n", style = MaterialTheme.typography.labelSmall.copy(fontWeight = FontWeight.Black), color = texto, maxLines = 1)
        }
    }
}

@Composable
private fun Insignia(icono: ImageVector, texto: String, color: Color) {
    Surface(shape = CircleShape, color = color.copy(alpha = 0.16f)) {
        Row(
            Modifier.padding(horizontal = 10.dp, vertical = 4.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(4.dp),
        ) {
            Icon(icono, null, tint = color, modifier = Modifier.size(14.dp))
            Text(texto, style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurface)
        }
    }
}

@Composable
private fun RowScope.Stat(valor: String, etiqueta: String, destacado: Boolean = false) {
    Column(Modifier.weight(1f), horizontalAlignment = Alignment.CenterHorizontally) {
        Text(
            valor,
            style = if (destacado) MaterialTheme.typography.headlineSmall.copy(fontWeight = FontWeight.Black)
            else MaterialTheme.typography.titleLarge,
            color = if (destacado) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurface,
            maxLines = 1,
        )
        Text(
            etiqueta.uppercase(),
            style = MaterialTheme.typography.labelSmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
            textAlign = TextAlign.Center,
            maxLines = 1,
        )
    }
}
