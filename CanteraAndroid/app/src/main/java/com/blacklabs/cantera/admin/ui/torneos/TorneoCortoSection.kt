package com.blacklabs.cantera.admin.ui.torneos

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.toggleable
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.AutoAwesome
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.CloudUpload
import androidx.compose.material.icons.filled.EmojiEvents
import androidx.compose.material.icons.filled.Event
import androidx.compose.material.icons.filled.Schedule
import androidx.compose.material.icons.filled.Shuffle
import androidx.compose.material.icons.filled.SwapVert
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Checkbox
import androidx.compose.material3.DatePicker
import androidx.compose.material3.DatePickerDialog
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberDatePickerState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.foundation.text.KeyboardOptions
import com.blacklabs.cantera.admin.data.Horarios
import com.blacklabs.cantera.admin.data.TipoTorneo
import com.blacklabs.cantera.admin.data.TorneoStatus
import com.blacklabs.cantera.admin.domain.TorneoCorto
import com.blacklabs.cantera.admin.ui.components.Button
import com.blacklabs.cantera.admin.ui.components.ChipAccion
import com.blacklabs.cantera.admin.ui.components.ConfirmDialog
import com.blacklabs.cantera.admin.ui.components.Escudo
import com.blacklabs.cantera.admin.ui.components.SectionCard
import com.blacklabs.cantera.admin.ui.components.StatusChip
import com.blacklabs.cantera.admin.ui.theme.Amber500
import com.blacklabs.cantera.admin.ui.theme.Emerald500
import com.blacklabs.cantera.admin.ui.theme.TeamNameStyle
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneOffset
import java.time.format.TextStyle
import java.util.Locale

/*
 * Editor de torneos cortos (eliminación directa y Mundial): tipo, sorteo, horarios propios, calendario y resultados.
 * Igual que public/js/admin/torneos/corto.js y su parte de torneos/index.html.
 */

private val TipoTorneo.ayuda: String
    get() = when (this) {
        TipoTorneo.Liga -> "Todos contra todos y al final liguilla. Se programa cada semana en Jornada."
        TipoTorneo.Directa -> "De 4 a 8 equipos: el que pierde queda fuera. Dura una semana cuando mucho."
        TipoTorneo.Mundial -> "De 4 a 12 equipos: fase de grupos y luego eliminatorias. Dura una semana cuando mucho."
    }

/** "2027-01-15" → "Viernes 15 ene". */
internal fun tituloFecha(f: String): String {
    val d = LocalDate.parse(f)
    return "${Horarios.diaDeFecha(d)} ${d.dayOfMonth} ${d.month.getDisplayName(TextStyle.SHORT, Locale.forLanguageTag("es-MX")).replace(".", "")}"
}

private fun textoQuita(l: List<String>) = if (l.isEmpty()) "No quita nada a las ligas" else "Quita ${l.joinToString(" y ")} a las ligas"

@Composable
private fun Ayuda(texto: String, color: Color = MaterialTheme.colorScheme.onSurfaceVariant) =
    Text(texto, style = MaterialTheme.typography.bodySmall, color = color)

@Composable
internal fun TipoSection(draft: TorneoDraft, fijo: Boolean, vm: TorneosViewModel) {
    val colores = MaterialTheme.colorScheme
    val color = colorDe(draft)
    SectionCard("Tipo de torneo") {
        TipoTorneo.entries.forEach { tipo ->
            val sel = draft.tipo == tipo
            Surface(
                shape = MaterialTheme.shapes.medium,
                color = if (sel) color.copy(alpha = 0.12f) else colores.surfaceContainerLow,
                border = BorderStroke(if (sel) 2.dp else 1.dp, if (sel) color else colores.outlineVariant),
                modifier = Modifier.fillMaxWidth().selectable(sel, enabled = sel || !fijo, role = Role.RadioButton) { vm.setTipo(tipo) },
            ) {
                Column(Modifier.padding(horizontal = 14.dp, vertical = 12.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Text(tipo.label, style = MaterialTheme.typography.titleSmall, color = if (fijo && !sel) colores.outline else colores.onSurface)
                    Ayuda(tipo.ayuda, if (fijo && !sel) colores.outline else colores.onSurfaceVariant)
                }
            }
        }
        if (fijo) Ayuda("El tipo ya no se cambia porque el torneo ya tiene partidos.")
    }
}

/** Grupos del Mundial o cruces de la primera ronda. Tocar un equipo y luego otro los cambia de lugar. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun SorteoSection(state: TorneosUiState, draft: TorneoDraft, vm: TorneosViewModel) {
    val colores = MaterialTheme.colorScheme
    val c = draft.corto
    val fijo = state.jugadosCorto.isNotEmpty()
    var elegido by remember(draft.id, c.sorteo, fijo) { mutableStateOf<String?>(null) }
    SectionCard(if (draft.tipo == TipoTorneo.Mundial) "Grupos" else "Cruces") {
        val error = TorneoCorto.errorEquipos(draft.tipo, draft.equipos.size)
        if (error != null) {
            Text(error, style = MaterialTheme.typography.bodyMedium, color = colores.tertiary)
            return@SectionCard
        }
        val tarjetas = remember(draft.tipo, c) {
            if (draft.tipo == TipoTorneo.Mundial) TorneoCorto.gruposDe(c.sorteo).map { (g, l) -> "Grupo $g" to l }
            else {
                val primeros = c.partidos.ifEmpty { TorneoCorto.armarPartidos(draft.tipo, c.sorteo, c.tercerLugar) }.filter { it.dia == 0 }
                val juegan = primeros.flatMap { listOfNotNull(it.local, it.visitante) }
                val pasan = c.sorteo - juegan.toSet()
                primeros.map { "${it.ronda} · ${it.id}" to listOfNotNull(it.local, it.visitante) } +
                    if (pasan.isEmpty()) emptyList() else listOf("Pasan directo a semifinales" to pasan)
            }
        }
        FlowRow(horizontalArrangement = Arrangement.spacedBy(10.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            tarjetas.forEach { (titulo, equipos) ->
                Surface(
                    shape = MaterialTheme.shapes.medium, color = colores.surfaceContainer,
                    modifier = Modifier.widthIn(min = 200.dp).weight(1f),
                ) {
                    Column(Modifier.padding(10.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Text(titulo.uppercase(), style = MaterialTheme.typography.labelSmall, color = colores.onSurfaceVariant)
                        equipos.forEach { n ->
                            val sel = n == elegido
                            Surface(
                                onClick = {
                                    val e = elegido
                                    if (e == null) elegido = n
                                    else {
                                        elegido = null
                                        if (e != n) vm.intercambiarSorteo(e, n)
                                    }
                                },
                                enabled = !fijo,
                                shape = MaterialTheme.shapes.small,
                                color = if (sel) colores.primaryContainer else colores.surface,
                                border = if (sel) BorderStroke(2.dp, colores.primary) else null,
                                modifier = Modifier.fillMaxWidth().heightIn(min = 44.dp),
                            ) {
                                Row(Modifier.padding(horizontal = 10.dp, vertical = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                                    Escudo(n, ancho = 18.dp)
                                    Text(
                                        n, style = MaterialTheme.typography.bodyMedium.merge(TeamNameStyle), maxLines = 1, overflow = TextOverflow.Ellipsis,
                                        modifier = Modifier.padding(start = 8.dp),
                                    )
                                }
                            }
                        }
                    }
                }
            }
        }
        Ayuda(
            when {
                fijo -> "Ya hay partidos jugados: el sorteo no se cambia."
                elegido != null -> "Toca otro equipo para cambiarlo de lugar con $elegido."
                else -> "Toca un equipo y luego otro para cambiarlos de lugar."
            },
        )
        FlowRow(horizontalArrangement = Arrangement.spacedBy(12.dp), itemVerticalAlignment = Alignment.CenterVertically) {
            OutlinedButton(onClick = vm::sortear, enabled = !fijo) {
                Icon(Icons.Default.Shuffle, null, Modifier.size(18.dp))
                Spacer(Modifier.width(8.dp))
                Text(if (c.partidos.isEmpty()) "Sortear" else "Volver a sortear")
            }
            Row(
                Modifier.heightIn(min = 48.dp).toggleable(c.tercerLugar, enabled = !fijo, role = Role.Checkbox) { vm.setTercerLugar(it) },
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Checkbox(c.tercerLugar, onCheckedChange = null, enabled = !fijo)
                Text("Jugar tercer lugar", Modifier.padding(start = 8.dp), style = MaterialTheme.typography.bodyMedium)
            }
        }
    }
}

/** Horarios propios: cualquier día y hora, solo para este torneo. */
@OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)
@Composable
internal fun HorariosCortoSection(state: TorneosUiState, draft: TorneoDraft, vm: TorneosViewModel) {
    val colores = MaterialTheme.colorScheme
    val color = colorDe(draft)
    val c = draft.corto
    var fecha by rememberSaveable(draft.id) { mutableStateOf("") }
    var hora by rememberSaveable(draft.id) { mutableStateOf("") }
    var seguidos by rememberSaveable(draft.id) { mutableStateOf("1") }
    var verFecha by remember { mutableStateOf(false) }
    var verHora by remember { mutableStateOf(false) }
    val esquema = draft.cancha.esquema

    SectionCard("Días y horarios", trailing = { Text("${c.horarios.size}", style = MaterialTheme.typography.labelLarge, color = color) }) {
        val partidos = remember(draft.tipo, c) { c.partidos.ifEmpty { TorneoCorto.armarPartidos(draft.tipo, c.sorteo, c.tercerLugar) } }
        Ayuda(
            "Cualquier día y hora, aunque la liga no juegue. Solo existen para este torneo." +
                if (partidos.isEmpty()) "" else " Necesitas ${TorneoCorto.textoNecesita(partidos)}." +
                    if (draft.tipo == TipoTorneo.Mundial) " Con menos días, un equipo juega más de una vez el mismo día." else "",
        )
        FlowRow(
            horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp),
            itemVerticalAlignment = Alignment.CenterVertically,
        ) {
            OutlinedButton(onClick = { verFecha = true }) {
                Icon(Icons.Default.Event, null, Modifier.size(18.dp))
                Text(if (fecha.isEmpty()) "Elegir día" else tituloFecha(fecha), Modifier.padding(start = 8.dp))
            }
            OutlinedButton(onClick = { verHora = true }) {
                Icon(Icons.Default.Schedule, null, Modifier.size(18.dp))
                Text(hora.ifEmpty { "Elegir hora" }, Modifier.padding(start = 8.dp))
            }
            OutlinedTextField(
                value = seguidos,
                onValueChange = { t -> seguidos = t.filter(Char::isDigit).take(2) },
                label = { Text("Juegos seguidos") },
                singleLine = true,
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                modifier = Modifier.width(150.dp),
            )
            Button(
                onClick = { vm.agregarHorarios(fecha, hora, seguidos.toIntOrNull() ?: 1) { hora = "" } },
                enabled = !state.ocupadoCorto,
            ) { Text("Agregar") }
        }
        if (fecha.isNotEmpty() && hora.isNotEmpty()) Ayuda(textoQuita(TorneoCorto.bloqueaLiga(fecha, hora, esquema)))
        c.horarios.groupBy { it.take(10) }.forEach { (f, horas) ->
            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text(tituloFecha(f), style = MaterialTheme.typography.titleSmall)
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    horas.forEach { h ->
                        val usado = c.partidos.any { it.horario == h }
                        Surface(
                            shape = MaterialTheme.shapes.medium, color = colores.surfaceContainerLow,
                            border = BorderStroke(1.dp, if (usado) color else colores.outlineVariant),
                        ) {
                            Row(Modifier.padding(start = 12.dp), verticalAlignment = Alignment.CenterVertically) {
                                Column(Modifier.padding(vertical = 6.dp)) {
                                    Text(h.drop(11), style = MaterialTheme.typography.titleSmall)
                                    Text(
                                        textoQuita(TorneoCorto.bloqueaLiga(f, h.drop(11), esquema)),
                                        style = MaterialTheme.typography.labelSmall, color = colores.onSurfaceVariant,
                                    )
                                }
                                IconButton(onClick = { vm.quitarHorarioCorto(h) }) {
                                    Icon(Icons.Default.Close, "Quitar ${tituloFecha(f)} ${h.drop(11)}", Modifier.size(18.dp))
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    if (verFecha) {
        val inicial = if (fecha.isEmpty()) LocalDate.now() else LocalDate.parse(fecha)
        val dp = rememberDatePickerState(initialSelectedDateMillis = inicial.atStartOfDay().toInstant(ZoneOffset.UTC).toEpochMilli())
        DatePickerDialog(
            onDismissRequest = { verFecha = false },
            confirmButton = {
                TextButton(onClick = {
                    dp.selectedDateMillis?.let { fecha = Instant.ofEpochMilli(it).atZone(ZoneOffset.UTC).toLocalDate().toString() }
                    verFecha = false
                }) { Text("Elegir") }
            },
            dismissButton = { TextButton(onClick = { verFecha = false }) { Text("Cancelar") } },
        ) { DatePicker(dp) }
    }
    if (verHora) {
        var h by remember { mutableStateOf(hora.take(2).ifEmpty { "10" }) }
        var m by remember { mutableStateOf(hora.drop(3).ifEmpty { "00" }) }
        AlertDialog(
            onDismissRequest = { verHora = false },
            title = { Text("Hora del partido") },
            text = {
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                    ListaHora("Hora", h, TorneoCorto.HORAS_ELEGIR) { h = it }
                    Text(":", style = MaterialTheme.typography.headlineSmall)
                    ListaHora("Minutos", m, TorneoCorto.MINUTOS_ELEGIR) { m = it }
                }
            },
            confirmButton = {
                TextButton(onClick = {
                    hora = "$h:$m"
                    verHora = false
                }) { Text("Elegir") }
            },
            dismissButton = { TextButton(onClick = { verHora = false }) { Text("Cancelar") } },
        )
    }
}

/** Lista desplegable para la hora o los minutos (de 10 en 10). */
@Composable
private fun ListaHora(titulo: String, valor: String, opciones: List<String>, onElegir: (String) -> Unit) {
    var abierta by remember { mutableStateOf(false) }
    Column {
        Text(titulo, style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
        Box {
            OutlinedButton(onClick = { abierta = true }) { Text(valor, style = MaterialTheme.typography.headlineSmall) }
            DropdownMenu(abierta, onDismissRequest = { abierta = false }) {
                opciones.forEach { o ->
                    DropdownMenuItem(text = { Text(o, style = MaterialTheme.typography.titleMedium) }, onClick = { onElegir(o); abierta = false })
                }
            }
        }
    }
}

/** Calendario del torneo: generar, mover partidos y publicarlo en las jornadas. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun CalendarioCortoSection(state: TorneosUiState, draft: TorneoDraft, vm: TorneosViewModel) {
    val colores = MaterialTheme.colorScheme
    val c = draft.corto
    val esquema = draft.cancha.esquema
    val jugados = state.jugadosCorto
    val vista = state.vistaCorto ?: return
    var confirmar by remember { mutableStateOf(false) }
    val dias = remember(vista) { TorneoCorto.resolver(vista).sortedBy { it.partido.horario }.groupBy { it.fecha } }
    /** Horarios de liga que este calendario aparta: "Viernes 15 ene: 16:40, 17:30". */
    val efecto = remember(c.partidos, esquema) {
        c.partidos.sortedBy { it.horario }.groupBy { it.fecha }
            .mapValues { (f, l) -> l.flatMap { TorneoCorto.bloqueaLiga(f, it.hora, esquema) }.distinct().sorted() }
            .filterValues { it.isNotEmpty() }.entries.joinToString(" · ") { (f, l) -> "${tituloFecha(f)}: ${l.joinToString(", ")}" }
    }

    SectionCard(
        "Calendario",
        trailing = if (dias.isEmpty()) null else {
            { StatusChip(if (c.publicado) TorneoStatus.Activo else TorneoStatus.Inactivo, texto = if (c.publicado) "Publicado" else "Sin publicar") }
        },
    ) {
        if (dias.isEmpty()) Ayuda("Acomoda los partidos en tus horarios, cada ronda después de la anterior y sin empalmar jugadores con otras canchas.")
        dias.forEach { (f, partidos) ->
            Column {
                Text(tituloFecha(f), style = MaterialTheme.typography.titleSmall)
                partidos.forEach { p ->
                    Row(Modifier.fillMaxWidth().padding(vertical = 6.dp), verticalAlignment = Alignment.CenterVertically) {
                        Text(p.hora, style = MaterialTheme.typography.titleSmall, modifier = Modifier.width(52.dp))
                        Column(Modifier.weight(1f)) {
                            Text("${p.ronda} · ${p.id}", style = MaterialTheme.typography.labelSmall, color = colores.onSurfaceVariant)
                            NombreLado(p, true)
                            NombreLado(p, false)
                        }
                        if (p.jugado) Icon(Icons.Default.CheckCircle, "Jugado", Modifier.padding(end = 12.dp).size(20.dp), tint = Emerald500)
                        else MenuMover(p, c, jugados, vm)
                    }
                    HorizontalDivider(color = colores.outlineVariant)
                }
            }
        }
        if (dias.isNotEmpty()) {
            Ayuda(if (efecto.isEmpty()) "No quita horarios a las ligas." else "Las ligas de esta cancha no podrán usar: $efecto")
            if (state.hayCambios) Ayuda("Guarda los cambios para poder publicar.", colores.tertiary)
        }
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            OutlinedButton(
                onClick = vm::generarCalendario,
                enabled = TorneoCorto.errorEquipos(draft.tipo, draft.equipos.size) == null && jugados.isEmpty() && !state.ocupadoCorto,
            ) {
                Icon(Icons.Default.AutoAwesome, null, Modifier.size(18.dp))
                Text(if (dias.isEmpty()) "Generar calendario" else "Volver a generar", Modifier.padding(start = 8.dp))
            }
            if (dias.isNotEmpty()) Button(
                onClick = { vm.revisarPublicacion { confirmar = true } },
                enabled = !state.hayCambios && !draft.esNuevo && !c.publicado && !state.ocupadoCorto,
            ) {
                Icon(Icons.Default.CloudUpload, null, Modifier.size(18.dp))
                Text("Publicar calendario", Modifier.padding(start = 8.dp))
            }
        }
    }

    if (confirmar) {
        ConfirmDialog(
            title = "¿Publicar calendario?",
            text = "Se publican ${c.partidos.size} partidos en ${dias.size} días. La web, la TV y Partidos los ven al instante.\n\n" +
                if (efecto.isEmpty()) "No quita horarios a las ligas." else "Las ligas de esta cancha no podrán usar: $efecto.",
            confirmLabel = "Publicar",
            icon = Icons.Default.CloudUpload,
            onConfirm = vm::publicarCalendario,
            onDismiss = { confirmar = false },
        )
    }
}

@Composable
private fun NombreLado(p: TorneoCorto.Resuelto, esLocal: Boolean) {
    val colores = MaterialTheme.colorScheme
    val equipo = if (esLocal) p.local else p.visitante
    val gana = p.ganador != null && p.ganador == equipo
    Row(verticalAlignment = Alignment.CenterVertically) {
        Text(
            if (esLocal) p.textoLocal else p.textoVisitante,
            style = MaterialTheme.typography.bodyMedium.merge(TeamNameStyle),
            color = if (gana) Emerald500 else if (equipo == null) colores.onSurfaceVariant else colores.onSurface,
            maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f),
        )
        p.marcador?.let { (l, v) ->
            Text("${if (esLocal) l else v}", style = MaterialTheme.typography.titleSmall, modifier = Modifier.padding(horizontal = 12.dp))
        }
    }
}

@Composable
private fun MenuMover(p: TorneoCorto.Resuelto, c: com.blacklabs.cantera.admin.data.Corto, jugados: Set<String>, vm: TorneosViewModel) {
    var abierto by remember { mutableStateOf(false) }
    Box {
        ChipAccion(
            onClick = { abierto = true },
            label = { Text("Mover") },
            leadingIcon = { Icon(Icons.Default.SwapVert, "Mover ${p.id}", Modifier.size(16.dp)) },
        )
        DropdownMenu(expanded = abierto, onDismissRequest = { abierto = false }) {
            val destinos = c.horarios.filter { it != p.partido.horario && TorneoCorto.errorMover(c.partidos, p.id, it, jugados) == null }
            if (destinos.isEmpty()) DropdownMenuItem(text = { Text("No hay otro horario para esta ronda") }, enabled = false, onClick = {})
            destinos.forEach { h ->
                val otro = c.partidos.firstOrNull { it.id != p.id && it.horario == h }
                DropdownMenuItem(
                    text = { Text("${TorneoCorto.diaDeFecha(h.take(10)).take(3)} ${h.drop(11)}${otro?.let { " (cambia con ${it.id})" }.orEmpty()}") },
                    onClick = { abierto = false; vm.moverPartidoCorto(p.id, h) },
                )
            }
        }
    }
}

/** Tablas de grupos, eliminatorias y cierre del torneo. */
@Composable
internal fun ResultadosCortoSection(state: TorneosUiState, draft: TorneoDraft, vm: TorneosViewModel) {
    val vista = state.vistaCorto ?: return
    val c = draft.corto
    if (c.partidos.isEmpty()) return
    val colores = MaterialTheme.colorScheme
    if (draft.tipo == TipoTorneo.Mundial) SectionCard("Tablas de grupos") {
        val pasan = remember(vista) { TorneoCorto.clasificados(vista.copy(corto = c.copy(publicado = true))).toSet() }
        remember(vista) { TorneoCorto.tablasGrupos(vista) }.forEach { g ->
            Column {
                Row(Modifier.padding(vertical = 4.dp)) {
                    Text("GRUPO ${g.grupo}", style = MaterialTheme.typography.labelMedium, modifier = Modifier.weight(1f))
                    listOf("PJ", "DG", "PTS").forEach {
                        Text(it, style = MaterialTheme.typography.labelSmall, color = colores.onSurfaceVariant, textAlign = TextAlign.End, modifier = Modifier.width(40.dp))
                    }
                }
                g.tabla.forEachIndexed { i, f ->
                    // Verde: pasa; ámbar: pasa como mejor tercero
                    val marca = if (f.nombre !in pasan) Color.Transparent else if (i == 2) Amber500 else Emerald500
                    Row(
                        Modifier.fillMaxWidth().background(marca.copy(alpha = marca.alpha * 0.1f)).padding(vertical = 6.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Box(Modifier.width(3.dp).height(20.dp).background(marca))
                        Text("${i + 1}", Modifier.width(28.dp).padding(start = 8.dp), style = MaterialTheme.typography.bodyMedium)
                        Text(f.nombre, Modifier.weight(1f), style = MaterialTheme.typography.bodyMedium.merge(TeamNameStyle), maxLines = 1, overflow = TextOverflow.Ellipsis)
                        listOf(f.pj, f.dg, f.pts).forEachIndexed { j, v ->
                            Text(
                                "$v", style = MaterialTheme.typography.bodyMedium, fontWeight = if (j == 2) FontWeight.Bold else null,
                                textAlign = TextAlign.End, modifier = Modifier.width(40.dp),
                            )
                        }
                    }
                }
            }
        }
        Ayuda(
            when (c.sorteo.size) {
                4, 5 -> "Los 2 primeros juegan la final."
                6, 7, 8 -> "Pasan los 2 primeros de cada grupo."
                9 -> "Pasan los 3 primeros y el mejor segundo."
                else -> "Pasan los 2 primeros de cada grupo y los 2 mejores terceros."
            },
        )
    }

    val torneo = state.torneoEditado
    val campeon = torneo?.configLiguilla?.campeon
    var cierre by remember { mutableStateOf<TorneoCorto.Cierre?>(null) }
    SectionCard("Eliminatorias") {
        if (campeon != null) {
            Text("🏆 CAMPEÓN", style = MaterialTheme.typography.labelLarge, color = colores.tertiary)
            Text(campeon, style = MaterialTheme.typography.headlineSmall.merge(TeamNameStyle))
        }
        // El tercer lugar va antes que la final
        remember(vista) { TorneoCorto.resolver(vista).filter { it.grupo == null }.groupBy { it.ronda } }.forEach { (ronda, partidos) ->
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(ronda.uppercase(), style = MaterialTheme.typography.labelSmall, color = colores.onSurfaceVariant)
                partidos.forEach { p ->
                    Surface(shape = MaterialTheme.shapes.small, color = colores.surfaceContainer, modifier = Modifier.fillMaxWidth()) {
                        Column(Modifier.padding(horizontal = 12.dp, vertical = 8.dp)) { NombreLado(p, true); NombreLado(p, false) }
                    }
                }
            }
        }
        if (torneo != null && campeon == null) {
            Button(
                onClick = { cierre = TorneoCorto.cerrar(torneo) },
                enabled = !state.hayCambios && TorneoCorto.esCorto(torneo) && TorneoCorto.cerrar(torneo).error == null,
            ) {
                Icon(Icons.Default.EmojiEvents, null, Modifier.size(18.dp))
                Text("Cerrar torneo", Modifier.padding(start = 8.dp))
            }
        } else if (torneo != null && torneo.status != TorneoStatus.Inactivo) BotonArchivar(torneo, state.hayCambios, vm)
    }
    cierre?.let { x ->
        val config = x.config ?: return@let
        ConfirmDialog(
            title = "¿Cerrar el torneo?",
            text = "Campeón: ${x.campeon}. Se suman torneos, campeonatos y títulos de goleo a los jugadores." +
                if (x.faltaTercero) " Falta jugar el tercer lugar: ya no se podrá contar." else "",
            confirmLabel = "Cerrar torneo",
            icon = Icons.Default.EmojiEvents,
            onConfirm = { torneo?.let { vm.confirmarAvance(it, config, "¡${x.campeon} es campeón! 🏆") } },
            onDismiss = { cierre = null },
        )
    }
}
