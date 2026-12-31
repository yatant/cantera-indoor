package com.blacklabs.cantera.admin.ui.jornada

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.clickable
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material3.IconButton
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.runtime.remember
import com.blacklabs.cantera.admin.domain.JornadaGenerator
import androidx.compose.ui.graphics.compositeOver
import com.blacklabs.cantera.admin.ui.components.LocalCancha
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Edit
import androidx.compose.material.icons.filled.EventBusy
import androidx.compose.material.icons.filled.Lock
import androidx.compose.material.icons.filled.Warning
import androidx.compose.material.icons.filled.Search
import androidx.compose.material3.Badge
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.ListItem
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedCard
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.blacklabs.cantera.admin.data.Horarios
import com.blacklabs.cantera.admin.data.PartidoSemana
import com.blacklabs.cantera.admin.data.Renta
import com.blacklabs.cantera.admin.domain.AgendaRentas
import com.blacklabs.cantera.admin.domain.Empalmes
import com.blacklabs.cantera.admin.data.Torneo
import com.blacklabs.cantera.admin.ui.components.Enfrentamiento
import com.blacklabs.cantera.admin.ui.components.FranjaTorneo
import com.blacklabs.cantera.admin.ui.components.Pill
import com.blacklabs.cantera.admin.ui.components.TorneoDot
import com.blacklabs.cantera.admin.ui.components.TorneoEtiqueta
import com.blacklabs.cantera.admin.ui.theme.RellenoPrimario
import com.blacklabs.cantera.admin.ui.theme.TeamNameStyle
import com.blacklabs.cantera.admin.ui.theme.torneoColor

/** Tablero completo con una columna por día (tablets grandes). */
@Composable
internal fun Tablero(
    partidos: Map<String, PartidoSemana>,
    cambiados: Set<String>,
    permitidos: Map<String, List<Torneo>>,
    rentas: Map<String, List<Renta>>,
    empalmes: Map<String, List<Empalmes.Empalme>>,
    filtro: String?,
    diaSeleccionado: String,
    onDiaClick: (String) -> Unit,
    onSlotClick: (String) -> Unit,
    /** Horarios que llenó el autogenerador y aún no se aplican (van resaltados). */
    nuevos: Set<String> = emptySet(),
    dias: List<String> = Horarios.dias,
    horasDe: (String) -> List<String>,
    /** «COPA juega a las 17:00» si un torneo corto aparta ese horario. */
    apartadoPor: (String) -> String? = { null },
) {
    val colores = MaterialTheme.colorScheme
    val acento = com.blacklabs.cantera.admin.ui.components.LocalAcento.current
    val hoy = Horarios.diaDeJuego(dias.map { "$it-" })
    // Las columnas (6, o 7 con domingo) llenan el ancho; si no caben a 200 dp, se desplazan de lado (.semana-jornada en la web)
    androidx.compose.foundation.layout.BoxWithConstraints(Modifier.fillMaxSize()) {
    val anchoCol = ((maxWidth - 32.dp - 12.dp * (dias.size - 1)) / dias.size).coerceAtLeast(200.dp)
    Row(
        Modifier.fillMaxSize().horizontalScroll(rememberScrollState()).padding(16.dp),
        horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        dias.forEach { dia ->
            val seleccionado = dia == diaSeleccionado
            val esHoy = dia == hoy
            val delDia = horasDe(dia)
            val hechos = delDia.count { Horarios.slotKey(dia, it) in partidos }
            val total = delDia.count { apartadoPor(Horarios.slotKey(dia, it)) == null }
            Surface(
                shape = MaterialTheme.shapes.large,
                color = if (esHoy) acento.copy(alpha = 0.07f).compositeOver(colores.surfaceContainer) else colores.surfaceContainer,
                border = if (seleccionado) BorderStroke(2.dp, acento) else if (esHoy) BorderStroke(1.dp, acento.copy(alpha = 0.4f)) else null,
                modifier = Modifier.width(anchoCol).fillMaxHeight(),
            ) {
                Column(Modifier.verticalScroll(rememberScrollState()).padding(10.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    // Cabecera del día: nombre, HOY, fecha y avance (.dia-cab en la web)
                    Surface(
                        onClick = { onDiaClick(dia) },
                        color = colores.surface,
                        shape = MaterialTheme.shapes.medium,
                        shadowElevation = 2.dp,
                    ) {
                        Column(Modifier.fillMaxWidth().padding(horizontal = 10.dp, vertical = 8.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                Text(dia.uppercase(), style = MaterialTheme.typography.titleMedium.merge(TeamNameStyle), modifier = Modifier.weight(1f))
                                if (esHoy) {
                                    Surface(shape = androidx.compose.foundation.shape.CircleShape, color = acento, contentColor = androidx.compose.ui.graphics.Color.White) {
                                        Text("HOY", style = MaterialTheme.typography.labelSmall, modifier = Modifier.padding(horizontal = 8.dp, vertical = 2.dp))
                                    }
                                }
                            }
                            Text(Horarios.fechaCorta(dia), style = MaterialTheme.typography.bodySmall, color = colores.onSurfaceVariant)
                            Row(verticalAlignment = Alignment.CenterVertically) {
                                androidx.compose.material3.LinearProgressIndicator(
                                    progress = { if (total == 0) 0f else hechos / total.toFloat() },
                                    modifier = Modifier.weight(1f).height(4.dp),
                                    color = acento,
                                    trackColor = colores.surfaceContainerHighest,
                                    drawStopIndicator = {},
                                )
                                Text("$hechos/$total", style = MaterialTheme.typography.labelMedium, modifier = Modifier.padding(start = 8.dp))
                            }
                        }
                    }
                    delDia.forEach { hora ->
                        val key = Horarios.slotKey(dia, hora)
                        SlotCard(
                            hora = hora,
                            partido = partidos[key],
                            cambiado = key in cambiados,
                            permitidos = permitidos[key].orEmpty(),
                            rentas = rentas[key].orEmpty(),
                            empalmes = empalmes[key].orEmpty(),
                            filtro = filtro,
                            onClick = { onSlotClick(key) },
                            nuevo = key in nuevos,
                            apartado = apartadoPor(key),
                            compacta = anchoCol < 240.dp,
                        )
                    }
                    Spacer(Modifier.height(72.dp))
                }
            }
        }
    }
}
}

@Composable
internal fun SlotCard(
    hora: String,
    partido: PartidoSemana?,
    cambiado: Boolean,
    permitidos: List<Torneo>,
    filtro: String?,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    /** Rentas apartadas que caen en este horario. */
    rentas: List<Renta> = emptyList(),
    /** Equipos de este partido con jugadores que ya juegan a esta hora en otra cancha. */
    empalmes: List<Empalmes.Empalme> = emptyList(),
    /** Lo acaba de poner el autogenerador (vista previa): borde dorado, como .slot2.nuevo en la web. */
    nuevo: Boolean = false,
    /** Por qué no se puede usar (lo aparta un torneo corto): «COPA juega a las 17:00». */
    apartado: String? = null,
    /** Columna angosta: el torneo va en su propio renglón y «Sin publicar» es un lápiz (@container dia en la web). */
    compacta: Boolean = false,
) {
    val colores = MaterialTheme.colorScheme
    if (partido == null && apartado != null) {
        // Horario apartado por un torneo corto (.slot2.apartado en la web)
        Surface(
            onClick = onClick,
            shape = MaterialTheme.shapes.medium,
            color = colores.surfaceContainerHigh,
            modifier = modifier.fillMaxWidth().heightIn(min = 56.dp).alpha(0.6f),
        ) {
            Row(Modifier.fillMaxWidth().padding(horizontal = 14.dp, vertical = 12.dp), verticalAlignment = Alignment.CenterVertically) {
                Text(hora, style = MaterialTheme.typography.titleMedium, color = colores.onSurfaceVariant)
                Text(
                    apartado, style = MaterialTheme.typography.labelMedium, color = colores.onSurfaceVariant,
                    maxLines = 2, overflow = TextOverflow.Ellipsis, modifier = Modifier.padding(start = 10.dp).weight(1f),
                )
                Icon(Icons.Default.Lock, "Apartado", Modifier.size(18.dp), tint = colores.outline)
            }
        }
        return
    }
    if (partido == null && rentas.isNotEmpty()) {
        // Horario rentado: se puede abrir, pero se avisa que está ocupado
        OutlinedCard(
            onClick = onClick,
            border = BorderStroke(1.dp, colores.tertiary),
            colors = CardDefaults.outlinedCardColors(containerColor = colores.tertiaryContainer.copy(alpha = 0.35f)),
            modifier = modifier.fillMaxWidth().heightIn(min = 56.dp).alpha(if (filtro != null) 0.4f else 1f),
        ) {
            Row(
                Modifier.fillMaxWidth().padding(horizontal = 14.dp, vertical = 12.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(hora, style = MaterialTheme.typography.titleMedium, color = colores.onSurfaceVariant)
                Text(
                    "Rentada · " + rentas.joinToString(", ", transform = AgendaRentas::textoRenta),
                    style = MaterialTheme.typography.labelMedium,
                    color = colores.tertiary,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.padding(start = 10.dp).weight(1f),
                )
                Icon(Icons.Default.EventBusy, "Rentada", tint = colores.tertiary)
            }
        }
        return
    }
    if (partido == null) {
        val torneoFiltrado = permitidos.firstOrNull { it.id == filtro }
        val atenuado = filtro != null && torneoFiltrado == null
        val acento = torneoFiltrado?.let { torneoColor(it.id) }
        OutlinedCard(
            onClick = onClick,
            border = BorderStroke(if (acento != null) 1.5.dp else 1.dp, acento ?: colores.outlineVariant),
            colors = CardDefaults.outlinedCardColors(containerColor = acento?.copy(alpha = 0.06f) ?: colores.surface),
            modifier = modifier.fillMaxWidth().heightIn(min = 56.dp).alpha(if (atenuado) 0.4f else 1f),
        ) {
            Row(
                Modifier.fillMaxWidth().padding(horizontal = 14.dp, vertical = 12.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Text(hora, style = MaterialTheme.typography.titleMedium, color = colores.onSurfaceVariant)
                Text(
                    if (torneoFiltrado != null) "Libre para ${torneoFiltrado.nombre}" else "Libre",
                    style = MaterialTheme.typography.labelMedium,
                    color = acento ?: colores.outline,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.padding(start = 10.dp).weight(1f),
                )
                // Qué torneos pueden jugar aquí
                if (filtro == null) {
                    Row(horizontalArrangement = Arrangement.spacedBy(3.dp), modifier = Modifier.padding(end = 8.dp)) {
                        permitidos.take(5).forEach { TorneoDot(it.id, size = 7.dp) }
                    }
                }
                Icon(Icons.Default.Add, "Asignar", tint = acento ?: colores.outline)
            }
        }
        return
    }
    val atenuado = filtro != null && partido.torneoId != filtro
    val chocaRenta = rentas.isNotEmpty() && !partido.finalizado
    val seEmpalma = empalmes.isNotEmpty() && !partido.finalizado
    Card(
        onClick = onClick,
        colors = CardDefaults.cardColors(containerColor = colores.surfaceContainerLow),
        border = when {
            chocaRenta || seEmpalma -> BorderStroke(2.dp, colores.error)
            nuevo -> BorderStroke(2.dp, com.blacklabs.cantera.admin.ui.theme.Amber500)
            cambiado -> BorderStroke(1.5.dp, colores.tertiary)
            else -> BorderStroke(1.dp, colores.outlineVariant)
        },
        modifier = modifier.fillMaxWidth().heightIn(min = 88.dp).alpha(
            when {
                atenuado -> 0.35f
                partido.finalizado -> 0.6f
                else -> 1f
            },
        ),
    ) {
        Row(Modifier.height(IntrinsicSize.Min)) {
            FranjaTorneo(partido.torneoId, Modifier.fillMaxHeight())
            Column(Modifier.weight(1f).padding(horizontal = 12.dp, vertical = 10.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(hora, style = MaterialTheme.typography.titleMedium)
                    if (compacta) {
                        Spacer(Modifier.weight(1f))
                    } else {
                        TorneoEtiqueta(partido.torneoId, partido.nombreTorneo, Modifier.padding(start = 10.dp).weight(1f))
                    }
                    when {
                        partido.corto != null && !partido.finalizado -> Icon(Icons.Default.Lock, "Se cambia en Torneos", Modifier.size(18.dp), tint = colores.onSurfaceVariant)
                        partido.finalizado -> Icon(Icons.Default.CheckCircle, "Finalizado", Modifier.size(18.dp), tint = colores.primary)
                        nuevo -> Pill("Nuevo", background = colores.tertiary, content = colores.onTertiary)
                        cambiado && compacta -> Icon(Icons.Default.Edit, "Sin publicar", Modifier.size(18.dp), tint = colores.tertiary)
                        cambiado -> Pill("Sin publicar", background = colores.tertiaryContainer, content = colores.onTertiaryContainer)
                    }
                }
                if (compacta) TorneoEtiqueta(partido.torneoId, partido.nombreTorneo)
                Enfrentamiento(partido.local, partido.visitor, renglones = if (compacta) 2 else 1)
                if (chocaRenta) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Icon(Icons.Default.Warning, null, Modifier.size(16.dp), tint = colores.error)
                        Text(
                            "Choca con renta: " + rentas.joinToString(", ", transform = AgendaRentas::textoRenta),
                            style = MaterialTheme.typography.labelMedium,
                            color = colores.error,
                            maxLines = 2,
                            overflow = TextOverflow.Ellipsis,
                            modifier = Modifier.padding(start = 6.dp),
                        )
                    }
                }
                if (seEmpalma) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Icon(Icons.Default.Warning, null, Modifier.size(16.dp), tint = colores.error)
                        Text(
                            "Se empalma: " + empalmes.joinToString("; ") { it.texto },
                            style = MaterialTheme.typography.labelMedium,
                            color = colores.error,
                            maxLines = 2,
                            overflow = TextOverflow.Ellipsis,
                            modifier = Modifier.padding(start = 6.dp),
                        )
                    }
                }
            }
        }
    }
}

/** Lista de equipos con cuántos partidos tienen esta semana; primero los que aún no juegan. */
@Composable
internal fun EquiposPanel(
    equipos: List<EquipoJornada>,
    modifier: Modifier = Modifier,
    /** Horarios libres para darle partido a un equipo (primero los de su torneo). */
    horariosDe: (EquipoJornada) -> List<JornadaGenerator.HorarioParaEquipo> = { emptyList() },
    /** Nota de un horario para ese equipo: juega en otra cancha, renta… */
    notaDe: (EquipoJornada, String) -> String? = { _, _ -> null },
    /** Se eligió un horario para el equipo: abre el editor con el equipo puesto (panel web: asignarEquipo). */
    onAsignar: ((EquipoJornada, String) -> Unit)? = null,
) {
    var elegido by remember { mutableStateOf<EquipoJornada?>(null) }
    elegido?.let { eq ->
        ElegirHorarioEquipo(eq, horariosDe(eq), notaDe, modifier, onVolver = { elegido = null }, onElegir = { k -> elegido = null; onAsignar?.invoke(eq, k) })
        return
    }
    var filtro by rememberSaveable { mutableStateOf("") }
    val filtrados = equipos
        .filter { it.nombre.contains(filtro, ignoreCase = true) || it.nombreTorneo.contains(filtro, ignoreCase = true) }
        .sortedBy { it.juegos > 0 }
    val sinPartido = equipos.count { it.juegos == 0 }

    Column(modifier.padding(12.dp)) {
        Text("EQUIPOS", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        Text(
            if (sinPartido == 0) "Todos tienen partido esta semana" else "$sinPartido sin partido esta semana",
            style = MaterialTheme.typography.bodySmall,
            color = if (sinPartido == 0) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.tertiary,
        )
        OutlinedTextField(
            value = filtro,
            onValueChange = { filtro = it },
            placeholder = { Text("Filtrar…") },
            leadingIcon = { Icon(Icons.Default.Search, null) },
            singleLine = true,
            modifier = Modifier.fillMaxWidth().padding(vertical = 8.dp),
        )
        if (onAsignar != null && equipos.isNotEmpty()) {
            Text("Toca un equipo para darle partido.", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
        LazyColumn(Modifier.weight(1f)) {
            items(filtrados, key = { "${it.torneoId}-${it.nombre}" }) { eq ->
                ListItem(
                    modifier = Modifier.alpha(if (eq.juegos > 0) 0.5f else 1f).animateItem()
                        .then(if (onAsignar != null) Modifier.clickable(onClickLabel = "Darle partido") { elegido = eq } else Modifier),
                    leadingContent = { TorneoDot(eq.torneoId, size = 10.dp) },
                    headlineContent = { Text(eq.nombre, style = MaterialTheme.typography.titleSmall.merge(TeamNameStyle)) },
                    supportingContent = { Text(eq.nombreTorneo, color = torneoColor(eq.torneoId)) },
                    trailingContent = {
                        if (eq.juegos > 0) Badge(containerColor = RellenoPrimario) { Text("${eq.juegos}") }
                        else Text("LIBRE", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.tertiary)
                    },
                )
            }
        }
    }
}

/** Elegir un horario libre para [equipo] (espejo del panel de horarios en Equipos del panel web). */
@Composable
private fun ElegirHorarioEquipo(
    equipo: EquipoJornada,
    horarios: List<JornadaGenerator.HorarioParaEquipo>,
    notaDe: (EquipoJornada, String) -> String?,
    modifier: Modifier,
    onVolver: () -> Unit,
    onElegir: (String) -> Unit,
) {
    BackHandler(onBack = onVolver)
    Column(modifier.padding(12.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            IconButton(onClick = onVolver) { Icon(Icons.AutoMirrored.Filled.ArrowBack, "Volver a la lista") }
            Column(Modifier.weight(1f)) {
                Text(equipo.nombre, style = MaterialTheme.typography.titleSmall.merge(TeamNameStyle))
                Text("Elige un horario libre · ● = de ${equipo.nombreTorneo}", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
        }
        if (horarios.isEmpty()) {
            Text("No quedan horarios libres esta semana.", Modifier.padding(vertical = 16.dp), color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
        LazyColumn(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            items(horarios, key = { it.clave }) { h ->
                val nota = notaDe(equipo, h.clave) ?: if (!h.permitido) "Fuera de su horario" else null
                ListItem(
                    modifier = Modifier.clickable { onElegir(h.clave) }.alpha(if (h.permitido) 1f else 0.75f),
                    leadingContent = { Text(if (h.permitido) "●" else "", color = MaterialTheme.colorScheme.primary) },
                    headlineContent = { Text(h.clave.replace('-', ' '), fontWeight = FontWeight.Bold) },
                    trailingContent = nota?.let { n ->
                        {
                            Text(
                                n, style = MaterialTheme.typography.labelSmall,
                                color = if (h.permitido || n != "Fuera de su horario") MaterialTheme.colorScheme.error else MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        }
                    },
                )
            }
        }
    }
}
