package com.blacklabs.cantera.admin.ui.inicio

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowForward
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowRight
import androidx.compose.material.icons.filled.AccountCircle
import androidx.compose.material.icons.filled.BarChart
import androidx.compose.material.icons.filled.Block
import androidx.compose.material.icons.filled.CardGiftcard
import androidx.compose.material.icons.filled.Receipt
import androidx.compose.material.icons.filled.Savings
import androidx.compose.material.icons.filled.Storefront
import androidx.compose.material.icons.automirrored.filled.TrendingDown
import androidx.compose.material.icons.automirrored.filled.TrendingUp
import androidx.compose.material.icons.filled.CalendarMonth
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.DateRange
import androidx.compose.material.icons.filled.EditCalendar
import androidx.compose.material.icons.filled.EmojiEvents
import androidx.compose.material.icons.filled.EventAvailable
import androidx.compose.material.icons.filled.EventBusy
import androidx.compose.material.icons.filled.Groups
import androidx.compose.material.icons.filled.History
import androidx.compose.material.icons.filled.LocalShipping
import androidx.compose.material.icons.filled.LockOpen
import androidx.compose.material.icons.filled.Person
import androidx.compose.material.icons.filled.PointOfSale
import androidx.compose.material.icons.filled.Schedule
import androidx.compose.material.icons.filled.Scoreboard
import androidx.compose.material.icons.filled.ShowChart
import androidx.compose.material.icons.filled.SportsSoccer
import androidx.compose.material.icons.filled.Speed
import androidx.compose.material3.ElevatedCard
import androidx.compose.material3.Icon
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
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
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewModelScope
import com.blacklabs.cantera.admin.data.Cancha
import com.blacklabs.cantera.admin.data.Canchas
import com.blacklabs.cantera.admin.data.ComprasCalc
import com.blacklabs.cantera.admin.data.ComprasRepository
import com.blacklabs.cantera.admin.data.EnVivoRepository
import com.blacklabs.cantera.admin.data.Horarios
import com.blacklabs.cantera.admin.data.PartidoSemana
import com.blacklabs.cantera.admin.data.PosRepository
import com.blacklabs.cantera.admin.data.Rol
import com.blacklabs.cantera.admin.data.Torneo
import com.blacklabs.cantera.admin.data.TorneoStatus
import com.blacklabs.cantera.admin.data.Usuario
import com.blacklabs.cantera.admin.data.dinero
import com.blacklabs.cantera.admin.domain.Inicio
import com.blacklabs.cantera.admin.ui.components.AccountMenu
import com.blacklabs.cantera.admin.ui.components.Avatar
import com.blacklabs.cantera.admin.ui.components.ChipRol
import com.blacklabs.cantera.admin.ui.components.Escudo
import com.blacklabs.cantera.admin.ui.components.Esqueleto
import com.blacklabs.cantera.admin.ui.components.LocalAcento
import com.blacklabs.cantera.admin.ui.components.MaxWidth
import com.blacklabs.cantera.admin.ui.components.Pill
import com.blacklabs.cantera.admin.ui.components.Visual
import com.blacklabs.cantera.admin.ui.components.colorDeSeccion
import com.blacklabs.cantera.admin.ui.components.mezcla
import com.blacklabs.cantera.admin.ui.partidos.PartidoCard
import com.blacklabs.cantera.admin.ui.theme.Emerald500
import com.blacklabs.cantera.admin.ui.theme.TeamNameStyle
import com.blacklabs.cantera.admin.ui.theme.torneoColor
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.catch
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.emptyFlow
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.format.DateTimeFormatter
import java.util.Locale

/** Partidos próximos que se ven en la tarjeta (los demás, en Partidos). Igual que MAX_PROXIMOS en la web. */
private const val MAX_PROXIMOS = 4

/**
 * Datos del Inicio que no comparte con otras pantallas, según el rol (lo mismo que lee admin/inicio.js):
 * admin y árbitro, el marcador en vivo de las canchas (Realtime Database); admin, los resúmenes de la tienda
 * de hoy, del mes y del mes anterior (3 lecturas, una vez), turnos abiertos y compras pendientes; cajero, su turno abierto. La jornada y los
 * torneos llegan de AdminApp (las mismas escuchas que Partidos y Torneos: sin lecturas extra).
 */
class InicioViewModel(
    private val usuario: Usuario,
    private val pos: PosRepository = PosRepository.instance,
    compras: ComprasRepository = ComprasRepository.instance,
    enVivo: EnVivoRepository = EnVivoRepository.instance,
) : ViewModel() {
    /** Resúmenes de la tienda tal como llegan (null si el documento no existe). */
    data class Resumenes(val diario: Map<String, Any?>?, val mensual: Map<String, Any?>?, val anterior: Map<String, Any?>?)

    private val veLiga = usuario.rol != Rol.Cajero
    private val esAdmin = usuario.esAdmin
    private fun <T> StateFlowDe(f: kotlinx.coroutines.flow.Flow<T>, inicial: T): StateFlow<T> =
        f.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), inicial)

    val transmisiones: StateFlow<List<EnVivoRepository.Transmision>> = StateFlowDe(
        if (veLiga) combine(Canchas.todas.map { c -> enVivo.transmision(c).catch { emit(null) } }) { it.filterNotNull() }
        else flowOf(emptyList()),
        emptyList(),
    )

    val turnosAbiertos = StateFlowDe(if (esAdmin) pos.turnosAbiertos().catch { emit(emptyList()) } else flowOf(emptyList()), emptyList())

    val cuentas = StateFlowDe(
        if (esAdmin) compras.comprasPendientes().map { ComprasCalc.cuentasPorPagar(it, LocalDate.now()) }.catch { } else emptyFlow(),
        null,
    )

    /** Turno del cajero: null mientras no se sabe; Optional vacío si no tiene. */
    val miTurno = StateFlowDe(
        if (usuario.rol == Rol.Cajero) pos.turnoAbierto(usuario.uid).map { java.util.Optional.ofNullable(it) }.catch { } else emptyFlow(),
        null,
    )

    private val _resumenes = kotlinx.coroutines.flow.MutableStateFlow<Resumenes?>(null)
    val resumenes: StateFlow<Resumenes?> = _resumenes
    var errorVentas by mutableStateOf<String?>(null)
        private set

    init {
        if (esAdmin) leerVentas()
    }

    fun leerVentas() {
        viewModelScope.launch {
            errorVentas = null
            runCatching {
                val hoy = LocalDate.now()
                val d = pos.leerResumenes(mensual = false, hoy.toString(), hoy.toString()).firstOrNull()?.datos
                val mes = hoy.toString().take(7)
                val antes = java.time.YearMonth.parse(mes).minusMonths(1).toString()
                // El mes anterior va en la misma consulta que el actual (2 documentos)
                val m = pos.leerResumenes(mensual = true, antes, mes)
                Resumenes(d, m.firstOrNull { it.id == mes }?.datos, m.firstOrNull { it.id == antes }?.datos)
            }.onSuccess { _resumenes.value = it }.onFailure { errorVentas = "No se pudo leer" }
        }
    }
}

/**
 * Inicio (espejo de admin/index.html): saludo, en vivo, indicadores, próximos partidos, torneos de la semana,
 * pendientes y accesos directos, según el rol. [partidos]: jornada publicada de la cancha elegida (null: cargando).
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun InicioScreen(
    usuario: Usuario,
    onLogout: () -> Unit,
    cancha: Cancha,
    partidos: Map<String, PartidoSemana>?,
    torneos: List<Torneo>,
    vm: InicioViewModel,
    puede: (Inicio.Destino) -> Boolean,
    onAbrir: (Inicio.Destino) -> Unit,
    onAbrirPartido: (Cancha, String) -> Unit,
) {
    val veLiga = usuario.rol != Rol.Cajero
    val esAdmin = usuario.esAdmin
    // La hora avanza sola cada minuto (siguiente partido, atrasados) sin volver a leer nada
    var ahora by remember { mutableStateOf(LocalDateTime.now()) }
    LaunchedEffect(Unit) { while (true) { delay(60_000); ahora = LocalDateTime.now() } }
    // El domingo sin partidos se muestra el lunes (igual que Partidos)
    val dia = Horarios.diaDeJuego(partidos?.keys.orEmpty())
    val esDomingo = ahora.dayOfWeek == java.time.DayOfWeek.SUNDAY && dia != Horarios.DOMINGO

    val transmisiones by vm.transmisiones.collectAsStateWithLifecycle()
    val resumenes by vm.resumenes.collectAsStateWithLifecycle()
    val turnos by vm.turnosAbiertos.collectAsStateWithLifecycle()
    val cuentas by vm.cuentas.collectAsStateWithLifecycle()
    val miTurno by vm.miTurno.collectAsStateWithLifecycle()

    val enVivoKey = transmisiones.firstOrNull { it.cancha.id == cancha.id }?.partidoKey.takeUnless { esDomingo }
    val lista = partidos?.values.orEmpty()
    val hoy = Inicio.resumenDelDia(lista, dia, if (esDomingo) null else ahora.hour * 60 + ahora.minute, enVivoKey)
    val semana = Inicio.actividadTorneos(lista)
    // Tienda con los resúmenes ya leídos (sin lecturas extra al moverse la hora)
    val hoyIso = ahora.toLocalDate().toString()
    val tienda = remember(resumenes, hoyIso) { resumenes?.let { Inicio.tienda(it.diario, it.mensual, it.anterior, hoyIso) } }
    val diaAviso = hoy.takeIf { veLiga && partidos != null && !esDomingo }
    val avisos = Inicio.avisos(
        rol = usuario.rol,
        dia = diaAviso,
        turnosAbiertos = turnos.map { it.cajeroNombre },
        vencidoCent = cuentas?.vencidoCent ?: 0,
        semanaCent = cuentas?.semanaCent ?: 0,
        tieneTurno = miTurno?.isPresent,
        // Suspendidos por roja que juegan hoy, con los torneos activos que ya llegan (0 lecturas)
        suspendidos = Inicio.suspendidosHoy(diaAviso, torneos),
        tienda = tienda,
    )
    val accesos = Inicio.accesosPara(puede)
    // Liga con los torneos activos que ya llegan (0 lecturas)
    val estados = remember(torneos) { Inicio.estadoTorneos(torneos) }
    val lunes = Inicio.lunesDe(ahora.toLocalDate())
    val figuras = remember(torneos, lunes) { Inicio.figurasSemana(torneos, lunes.atStartOfDay(java.time.ZoneId.systemDefault()).toInstant()) }
    val es = Locale.forLanguageTag("es-MX")
    val mesTxt = ahora.format(DateTimeFormatter.ofPattern("MMMM", es))
    val mesAnteriorTxt = ahora.minusMonths(1).format(DateTimeFormatter.ofPattern("MMMM", es))

    BoxWithConstraints(Modifier.fillMaxSize()) {
        val ancho = maxWidth >= 840.dp
        Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState())) {
            MaxWidth {
                Column(Modifier.padding(horizontal = 16.dp).padding(top = 8.dp, bottom = 24.dp), verticalArrangement = Arrangement.spacedBy(16.dp)) {
                    Cabecera(usuario, ahora, onLogout)

                    if (veLiga) transmisiones.forEach { t ->
                        TarjetaEnVivo(t, onClick = { t.partidoKey?.let { onAbrirPartido(t.cancha, it) } })
                    }

                    // Indicadores: dos por fila en teléfono, más en pantalla ancha
                    FlowRow(
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                        verticalArrangement = Arrangement.spacedBy(10.dp),
                        maxItemsInEachRow = if (ancho) 6 else 2,
                        modifier = Modifier.fillMaxWidth(),
                    ) {
                        val k = Modifier.weight(1f)
                        val colores = listOf(LocalAcento.current, Color(0xFF0EA5E9), Emerald500, Color(0xFFD97706))
                        var n = 0
                        val siguiente = { colores[n++ % colores.size] }
                        if (veLiga) {
                            Indicador(
                                Icons.Default.SportsSoccer, if (esDomingo) "Partidos del lunes" else "Partidos de hoy",
                                if (partidos == null) "—" else "${hoy.total}", "${hoy.jugados} jugados · ${hoy.pendientes} por jugar", siguiente(), k,
                                onClick = { onAbrir(Inicio.Destino("partidos", "index")) },
                            )
                            Indicador(
                                Icons.Default.Schedule, "Siguiente partido", hoy.siguiente?.hora ?: "—",
                                hoy.siguiente?.let { "${it.local} vs ${it.visitor}" } ?: "Sin partidos pendientes", siguiente(), k,
                                onClick = { hoy.siguiente?.let { onAbrirPartido(cancha, it.key) } ?: onAbrir(Inicio.Destino("partidos", "index")) },
                            )
                            val programados = semana.sumOf { it.programados }
                            val jugados = semana.sumOf { it.jugados }
                            Indicador(
                                Icons.Default.DateRange, "Semana ${cancha.corto}", "$jugados/$programados", "partidos jugados", siguiente(), k,
                                avance = Inicio.porcentaje(jugados, programados),
                            )
                        }
                        if (esAdmin) {
                            Indicador(
                                Icons.Default.PointOfSale, "Ventas de hoy", tienda?.let { dinero(it.hoyCent) } ?: "—",
                                tienda?.let { "${it.hoyTickets} tickets · ganancia ${dinero(it.hoyGananciaCent)}" } ?: vm.errorVentas ?: "Cargando…", siguiente(), k,
                                onClick = { onAbrir(Inicio.Destino("tienda", "ventas")) },
                            )
                            val v = tienda?.variacionPct
                            Indicador(
                                Icons.Default.ShowChart, "Ventas del mes", tienda?.let { dinero(it.mesCent) } ?: "—",
                                if (v != null) "${if (v >= 0) "+" else ""}$v% vs. $mesAnteriorTxt al mismo día" else "Tienda · $mesTxt", siguiente(), k,
                                colorDetalle = v?.let { if (it >= 0) Emerald500 else MaterialTheme.colorScheme.error },
                                iconoDetalle = v?.let { if (it >= 0) Icons.AutoMirrored.Filled.TrendingUp else Icons.AutoMirrored.Filled.TrendingDown },
                                onClick = { onAbrir(Inicio.Destino("tienda", "tablero")) },
                            )
                            Indicador(
                                Icons.Default.Savings, "Ganancia del mes", tienda?.let { dinero(it.mesGananciaCent) } ?: "—",
                                tienda?.mesMargenPct?.let { "Margen $it% · sin gastos" } ?: "Ventas menos costo", siguiente(), k,
                                onClick = { onAbrir(Inicio.Destino("tienda", "resultados")) },
                            )
                        }
                        if (usuario.rol == Rol.Cajero) {
                            val t = miTurno?.orElse(null)
                            Indicador(
                                Icons.Default.PointOfSale, "Mi turno", when { miTurno == null -> "—"; t != null -> "Abierto"; else -> "Cerrado" },
                                when { miTurno == null -> "Revisando…"; t != null -> "Desde ${t.horaApertura} · ${t.puntoNombre.ifBlank { "Caja" }}"; else -> "Ábrelo en Caja para cobrar" },
                                siguiente(), k, colorValor = if (t != null) Emerald500 else null,
                                onClick = { onAbrir(Inicio.Destino("tienda", "caja")) },
                            )
                        }
                    }

                    val principal: @Composable ColumnScope.() -> Unit = {
                        if (veLiga) {
                            Bloque(
                                if (esDomingo) "Partidos del lunes" else "Próximos de hoy",
                                cantidad = hoy.proximos.size,
                                accion = { TextButton(onClick = { onAbrir(Inicio.Destino("partidos", "index")) }) { Text("Ver todos"); Icon(Icons.AutoMirrored.Filled.ArrowForward, null, Modifier.padding(start = 4.dp).size(16.dp)) } },
                            ) {
                                when {
                                    partidos == null -> Esqueleto(Modifier.heightIn(max = 220.dp), filas = 2)
                                    hoy.proximos.isEmpty() -> Vacio(
                                        if (hoy.total > 0) "Ya se jugó todo" else "Sin partidos",
                                        (if (hoy.total > 0) "No quedan partidos pendientes " else "No hay partidos programados ") + (if (esDomingo) "el lunes" else "hoy") + " en ${cancha.corto}.",
                                        accion = if (esAdmin) ({ onAbrir(Inicio.Destino("jornada")) }) else null,
                                    )
                                    else -> {
                                        hoy.proximos.take(MAX_PROXIMOS).forEach { p ->
                                            PartidoCard(
                                                p,
                                                destacado = p.key == hoy.siguiente?.key,
                                                enVivo = p.key == hoy.enJuego?.key,
                                                puedeProgramar = esAdmin,
                                                onClick = {
                                                    if (p.visitor != null) onAbrirPartido(cancha, p.key)
                                                    else onAbrir(Inicio.Destino(if (esAdmin) "jornada" else "partidos", if (esAdmin) null else "index"))
                                                },
                                            )
                                        }
                                        if (hoy.proximos.size > MAX_PROXIMOS) {
                                            Text("y ${hoy.proximos.size - MAX_PROXIMOS} más en Partidos", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                        }
                                    }
                                }
                            }
                            if (semana.isNotEmpty()) {
                                Bloque("Torneos esta semana") {
                                    semana.forEach { t -> FilaTorneo(t, torneos.firstOrNull { it.id == t.id }) }
                                }
                            }
                            if (estados.isNotEmpty()) {
                                Bloque(
                                    "Cómo van los torneos",
                                    accion = { TextButton(onClick = { onAbrir(Inicio.Destino("torneos")) }) { Text("Torneos"); Icon(Icons.AutoMirrored.Filled.ArrowForward, null, Modifier.padding(start = 4.dp).size(16.dp)) } },
                                ) { estados.forEach { FilaEstadoTorneo(it) } }
                            }
                            if (figuras.partidos > 0) {
                                Bloque("Figuras de la semana") { FigurasSemana(figuras, variosTorneos = estados.size > 1) }
                            }
                        }
                    }
                    val lateral: @Composable ColumnScope.() -> Unit = {
                        Bloque("Pendientes") {
                            if (avisos.isEmpty()) {
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    Icon(Icons.Default.CheckCircle, null, tint = Emerald500)
                                    Text("Todo en orden por ahora.", Modifier.padding(start = 10.dp), style = MaterialTheme.typography.bodyMedium)
                                }
                            } else avisos.forEach { a -> FilaAviso(a, onClick = { onAbrir(a.destino) }) }
                        }
                        if (esAdmin && tienda != null) {
                            Bloque(
                                "Tienda hoy",
                                accion = { TextButton(onClick = { onAbrir(Inicio.Destino("tienda", "estadisticas")) }) { Text("Más"); Icon(Icons.AutoMirrored.Filled.ArrowForward, null, Modifier.padding(start = 4.dp).size(16.dp)) } },
                            ) { TiendaHoy(tienda) }
                            if (tienda.mesCent > 0) {
                                Bloque("Ventas por día · $mesTxt") {
                                    MiniBarras(
                                        tienda.porDia.map { it.cent }, resaltar = tienda.porDia.lastIndex,
                                        etiqueta = { i -> (i + 1).let { d -> if (d == 1 || d % 5 == 0 || d == tienda.porDia.size) "$d" else null } },
                                        descripcion = "Ventas por día de $mesTxt: ${dinero(tienda.mesCent)} en total",
                                    )
                                }
                            }
                        }
                        Bloque("Accesos directos") { Accesos(accesos, columnas = if (ancho && !veLiga) 4 else 2, onAbrir = onAbrir) }
                    }

                    if (ancho && veLiga) {
                        Row(horizontalArrangement = Arrangement.spacedBy(16.dp)) {
                            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(16.dp), content = principal)
                            Column(Modifier.width(360.dp), verticalArrangement = Arrangement.spacedBy(16.dp), content = lateral)
                        }
                    } else {
                        principal()
                        lateral()
                    }
                }
            }
        }
    }
}

@Composable
private fun Cabecera(usuario: Usuario, ahora: LocalDateTime, onLogout: () -> Unit) {
    val fecha = ahora.format(DateTimeFormatter.ofPattern("EEEE, d 'de' MMMM", Locale.forLanguageTag("es-MX"))).replaceFirstChar { it.uppercase() }
    Row(verticalAlignment = Alignment.CenterVertically) {
        Avatar(usuario.nombreVisible, tamano = 56.dp)
        Column(Modifier.padding(start = 14.dp).weight(1f)) {
            // Saludo según la hora (Visual.saludo; en la web, saludo() de comun/visual.js)
            Text(Visual.saludo(ahora.hour), style = MaterialTheme.typography.labelLarge, color = MaterialTheme.colorScheme.primary)
            Text(
                usuario.nombreVisible.uppercase(),
                style = MaterialTheme.typography.headlineSmall.copy(fontWeight = FontWeight.Black, fontStyle = FontStyle.Italic),
                maxLines = 1, overflow = TextOverflow.Ellipsis,
                modifier = Modifier.semantics { heading() },
            )
            Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.padding(top = 4.dp)) {
                ChipRol(usuario.rol.value)
                Text(fecha, Modifier.padding(start = 8.dp), style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 1, overflow = TextOverflow.Ellipsis)
            }
        }
        AccountMenu(onLogout)
    }
}

/** Partido que transmite la TV de una cancha, con su marcador grande (.inicio-vivo en la web). */
@Composable
private fun TarjetaEnVivo(t: EnVivoRepository.Transmision, onClick: () -> Unit) {
    val colores = MaterialTheme.colorScheme
    Surface(
        onClick = onClick,
        enabled = t.partidoKey != null,
        shape = RoundedCornerShape(20.dp),
        color = colores.surfaceContainerLow.mezcla(colores.primary, 0.08f),
        border = BorderStroke(1.dp, colores.primary.copy(alpha = 0.45f)),
        modifier = Modifier.fillMaxWidth().semantics(mergeDescendants = true) {
            liveRegion = LiveRegionMode.Polite
            contentDescription = "En vivo en ${t.cancha.corto}: ${t.local} ${t.golesLocal}, ${t.visitor} ${t.golesVisitor}"
        },
    ) {
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Pill("En vivo", background = colores.primary, content = colores.onPrimary, punto = true, late = true)
                Text(
                    t.cancha.corto + if (t.torneo.isNotBlank()) " · ${t.torneo}" else "",
                    Modifier.padding(start = 8.dp), style = MaterialTheme.typography.bodySmall, color = colores.onSurfaceVariant, maxLines = 1, overflow = TextOverflow.Ellipsis,
                )
            }
            Row(verticalAlignment = Alignment.CenterVertically) {
                Row(Modifier.weight(1f), verticalAlignment = Alignment.CenterVertically) {
                    Escudo(t.local, ancho = 26.dp)
                    Text(t.local, Modifier.padding(start = 8.dp), style = MaterialTheme.typography.titleSmall.merge(TeamNameStyle), maxLines = 1, overflow = TextOverflow.Ellipsis)
                }
                Text(
                    "${t.golesLocal} – ${t.golesVisitor}",
                    Modifier.padding(horizontal = 12.dp),
                    style = MaterialTheme.typography.headlineMedium.copy(fontWeight = FontWeight.Black, fontStyle = FontStyle.Italic),
                )
                Row(Modifier.weight(1f), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.End) {
                    Text(t.visitor, Modifier.padding(end = 8.dp), style = MaterialTheme.typography.titleSmall.merge(TeamNameStyle), maxLines = 1, overflow = TextOverflow.Ellipsis)
                    Escudo(t.visitor, ancho = 26.dp)
                }
            }
            if (t.partidoKey != null) Row(verticalAlignment = Alignment.CenterVertically) {
                Icon(Icons.Default.Scoreboard, null, Modifier.size(18.dp), tint = colores.primary)
                Text("Abrir marcador", Modifier.padding(start = 6.dp), style = MaterialTheme.typography.labelLarge, color = colores.primary)
            }
        }
    }
}

/** Indicador con barrita de color arriba (.kpi en la web). [avance]: barra de 0 a 100 al pie. */
@Composable
private fun Indicador(
    icono: ImageVector,
    etiqueta: String,
    valor: String,
    detalle: String,
    color: Color,
    modifier: Modifier = Modifier,
    avance: Int? = null,
    colorValor: Color? = null,
    colorDetalle: Color? = null,
    iconoDetalle: ImageVector? = null,
    onClick: (() -> Unit)? = null,
) {
    val contenido: @Composable () -> Unit = {
        Column {
            Box(Modifier.fillMaxWidth().height(3.dp).background(androidx.compose.ui.graphics.Brush.horizontalGradient(listOf(color, color.copy(alpha = 0.3f)))))
            Column(Modifier.padding(14.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Icon(icono, null, Modifier.size(14.dp), tint = color)
                    Text(etiqueta.uppercase(), Modifier.padding(start = 6.dp), style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 1, overflow = TextOverflow.Ellipsis)
                }
                Text(
                    valor, Modifier.padding(top = 6.dp),
                    style = MaterialTheme.typography.headlineSmall.copy(fontWeight = FontWeight.ExtraBold),
                    color = colorValor ?: MaterialTheme.colorScheme.onSurface, maxLines = 1,
                )
                Row(verticalAlignment = Alignment.CenterVertically) {
                    if (iconoDetalle != null) Icon(iconoDetalle, null, Modifier.padding(end = 4.dp).size(14.dp), tint = colorDetalle ?: MaterialTheme.colorScheme.onSurfaceVariant)
                    Text(detalle, style = MaterialTheme.typography.bodySmall, color = colorDetalle ?: MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 1, overflow = TextOverflow.Ellipsis)
                }
                if (avance != null) {
                    LinearProgressIndicator(
                        progress = { avance / 100f }, color = color, trackColor = MaterialTheme.colorScheme.surfaceContainerHighest,
                        modifier = Modifier.padding(top = 10.dp).fillMaxWidth().height(6.dp).clip(CircleShape),
                    )
                }
            }
        }
    }
    if (onClick != null) ElevatedCard(onClick = onClick, modifier = modifier) { contenido() }
    else ElevatedCard(modifier = modifier) { contenido() }
}

/** Tarjeta con título de sección (h2.sec en la web), número en pastilla y acción a la derecha. */
@Composable
private fun Bloque(
    titulo: String,
    cantidad: Int? = null,
    accion: (@Composable () -> Unit)? = null,
    contenido: @Composable ColumnScope.() -> Unit,
) {
    val acento = LocalAcento.current
    ElevatedCard(Modifier.fillMaxWidth()) {
        Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.heightIn(min = 40.dp)) {
                Box(Modifier.size(4.dp, 14.dp).clip(RoundedCornerShape(3.dp)).background(acento))
                Text(titulo.uppercase(), Modifier.padding(start = 8.dp).semantics { heading() }, style = MaterialTheme.typography.labelLarge, color = MaterialTheme.colorScheme.onSurfaceVariant)
                if (cantidad != null && cantidad > 0) {
                    Pill("$cantidad", background = MaterialTheme.colorScheme.surfaceContainerHighest, content = MaterialTheme.colorScheme.onSurface, modifier = Modifier.padding(start = 8.dp))
                }
                Spacer(Modifier.weight(1f))
                accion?.invoke()
            }
            contenido()
        }
    }
}

@Composable
private fun Vacio(titulo: String, texto: String, accion: (() -> Unit)?) {
    Column(Modifier.fillMaxWidth().padding(vertical = 12.dp), horizontalAlignment = Alignment.CenterHorizontally) {
        Box(
            Modifier.size(56.dp).clip(RoundedCornerShape(18.dp)).background(LocalAcento.current),
            contentAlignment = Alignment.Center,
        ) { Icon(Icons.Default.EventBusy, null, tint = Color.White) }
        Text(titulo.uppercase(), Modifier.padding(top = 10.dp), style = MaterialTheme.typography.labelLarge)
        Text(texto, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        if (accion != null) TextButton(onClick = accion) {
            Icon(Icons.Default.CalendarMonth, null, Modifier.size(18.dp)); Text("Ir a Jornada", Modifier.padding(start = 6.dp))
        }
    }
}

@Composable
private fun FilaTorneo(t: Inicio.ActividadTorneo, torneo: Torneo?) {
    val color = torneoColor(t.id)
    Column(Modifier.semantics(mergeDescendants = true) { contentDescription = "${t.nombre}: ${t.jugados} de ${t.programados} partidos jugados" }) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Box(Modifier.size(10.dp).clip(CircleShape).background(color))
            Text(t.nombre, Modifier.padding(start = 10.dp), style = MaterialTheme.typography.titleSmall, maxLines = 1, overflow = TextOverflow.Ellipsis)
            if (torneo != null) Text(
                " · " + when {
                    com.blacklabs.cantera.admin.domain.TorneoCorto.esCorto(torneo) -> when {
                        torneo.configLiguilla?.campeon != null -> "Terminado"
                        torneo.status == TorneoStatus.Liguilla -> "Eliminatorias"
                        else -> "Fase de grupos"
                    }
                    torneo.status == TorneoStatus.Liguilla -> "Liguilla"
                    else -> "Fase regular"
                },
                style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 1,
            )
            Spacer(Modifier.weight(1f))
            Text("${t.jugados}/${t.programados}", style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.ExtraBold))
        }
        LinearProgressIndicator(
            progress = { t.pct / 100f }, color = color, trackColor = MaterialTheme.colorScheme.surfaceContainerHighest,
            modifier = Modifier.padding(start = 20.dp, top = 6.dp).fillMaxWidth().height(6.dp).clip(CircleShape),
        )
    }
}

private fun iconoDe(d: Inicio.Destino): ImageVector = when (d.seccion to d.pestana) {
    "partidos" to "index" -> Icons.Default.Scoreboard
    "partidos" to null -> Icons.Default.Scoreboard
    "jornada" to null -> Icons.Default.EditCalendar
    "torneos" to null -> Icons.Default.EmojiEvents
    "tienda" to "caja" -> Icons.Default.PointOfSale
    "tienda" to "tablero" -> Icons.Default.Speed
    "tienda" to "compras" -> Icons.Default.LocalShipping
    "tienda" to "cortes" -> Icons.Default.PointOfSale
    "tienda" to "ventas" -> Icons.Default.Receipt
    "tienda" to "estadisticas" -> Icons.Default.CardGiftcard
    "cobros" to "equipos" -> Icons.Default.Groups
    "cobros" to "rentas" -> Icons.Default.EventAvailable
    "cobros" to "historial" -> Icons.Default.History
    "jugadores" to "index" -> Icons.Default.Person
    "cuenta" to "index" -> Icons.Default.AccountCircle
    else -> Icons.Default.LockOpen
}

/** Fila de pendiente: alerta en rojo suave, información neutra (.inicio-avisos en la web). 48 dp de alto. */
@Composable
private fun FilaAviso(a: Inicio.Aviso, onClick: () -> Unit) {
    val colores = MaterialTheme.colorScheme
    val alerta = a.tono == Inicio.Tono.Alerta
    Surface(
        onClick = onClick,
        shape = RoundedCornerShape(14.dp),
        color = if (alerta) colores.primaryContainer else colores.surfaceContainerHigh,
        contentColor = if (alerta) colores.onPrimaryContainer else colores.onSurface,
        modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp),
    ) {
        Row(Modifier.padding(horizontal = 12.dp, vertical = 8.dp), verticalAlignment = Alignment.CenterVertically) {
            Box(Modifier.size(32.dp).clip(RoundedCornerShape(10.dp)).background(colores.surface), contentAlignment = Alignment.Center) {
                Icon(iconoDe(a.destino), null, Modifier.size(18.dp), tint = if (alerta) colores.primary else colores.onSurfaceVariant)
            }
            Text(a.texto, Modifier.padding(start = 10.dp).weight(1f), style = MaterialTheme.typography.labelLarge)
            Icon(Icons.AutoMirrored.Filled.KeyboardArrowRight, null, tint = colores.onSurfaceVariant)
        }
    }
}

/** Mosaico de accesos con el color de cada sección (.inicio-accesos en la web). */
@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun Accesos(accesos: List<Inicio.Acceso>, columnas: Int, onAbrir: (Inicio.Destino) -> Unit) {
    FlowRow(
        horizontalArrangement = Arrangement.spacedBy(8.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp),
        maxItemsInEachRow = columnas,
        modifier = Modifier.fillMaxWidth(),
    ) {
        accesos.forEach { x ->
            val ac = colorDeSeccion(x.destino.seccion)
            Surface(
                onClick = { onAbrir(x.destino) },
                shape = RoundedCornerShape(14.dp),
                color = MaterialTheme.colorScheme.surfaceContainerLow.mezcla(ac, 0.08f),
                border = BorderStroke(1.dp, ac.copy(alpha = 0.3f)),
                modifier = Modifier.weight(1f).heightIn(min = 84.dp),
            ) {
                Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Box(Modifier.size(34.dp).clip(RoundedCornerShape(10.dp)).background(ac), contentAlignment = Alignment.Center) {
                        Icon(iconoDe(x.destino), null, Modifier.size(20.dp), tint = Color.White)
                    }
                    Text(x.nombre, style = MaterialTheme.typography.labelLarge, maxLines = 2)
                }
            }
        }
        // Relleno para que la última fila no estire su único acceso
        repeat((columnas - accesos.size % columnas) % columnas) { Spacer(Modifier.weight(1f)) }
    }
}

/** Torneo activo: líder y avance de la primera vuelta, o su ronda de liguilla (espejo de «Cómo van los torneos» en la web). */
@Composable
private fun FilaEstadoTorneo(t: Inicio.EstadoTorneo) {
    val color = torneoColor(t.id)
    val colores = MaterialTheme.colorScheme
    val detalle = when (t.fase) {
        Inicio.Fase.Campeon -> "Campeón: ${t.campeon}"
        Inicio.Fase.Liguilla -> (if (t.corto) "" else "Liguilla, ") + t.ronda + if (t.pendientes > 0) " · ${t.pendientes} ${if (t.pendientes == 1) "cruce" else "cruces"} por jugar" else if (t.corto) " · listo para cerrar" else " · lista para avanzar"
        Inicio.Fase.Regular -> t.lider?.let { "Líder: $it (${t.liderPts} pts)" } ?: if (t.corto && t.jugados > 0) "Fase de grupos" else "Sin partidos jugados"
    }
    Column(Modifier.semantics(mergeDescendants = true) {
        contentDescription = "${t.nombre}: $detalle" + if (t.fase == Inicio.Fase.Regular) ", ${t.jugados} de ${t.vuelta} partidos de la primera vuelta" else ""
    }) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Box(Modifier.size(10.dp).clip(CircleShape).background(color))
            Column(Modifier.padding(start = 10.dp).weight(1f)) {
                Text(t.nombre, style = MaterialTheme.typography.titleSmall, maxLines = 1, overflow = TextOverflow.Ellipsis)
                Text(detalle, style = MaterialTheme.typography.bodySmall, color = colores.onSurfaceVariant, maxLines = 1, overflow = TextOverflow.Ellipsis)
            }
            if (t.fase == Inicio.Fase.Regular) Text("${t.jugados}/${t.vuelta}", style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.ExtraBold))
            else Pill(if (t.fase == Inicio.Fase.Campeon) "Terminado" else if (t.corto) "Eliminatorias" else "Liguilla", background = colores.surfaceContainerHighest, content = colores.onSurface)
        }
        if (t.fase == Inicio.Fase.Regular) {
            LinearProgressIndicator(
                progress = { t.pct / 100f }, color = color, trackColor = colores.surfaceContainerHighest,
                modifier = Modifier.padding(start = 20.dp, top = 6.dp).fillMaxWidth().height(6.dp).clip(CircleShape),
            )
            t.aviso?.let { Text(it, Modifier.padding(start = 20.dp, top = 4.dp), style = MaterialTheme.typography.labelMedium, color = Color(0xFFD97706)) }
        }
    }
}

/** Número de lugar en un ranking; el primero en dorado (.inicio-ranking .pos en la web). */
@Composable
private fun Lugar(n: Int) {
    val primero = n == 1
    Box(
        Modifier.size(24.dp).clip(RoundedCornerShape(8.dp)).background(if (primero) Color(0xFFF5B400) else MaterialTheme.colorScheme.surfaceContainerHighest),
        contentAlignment = Alignment.Center,
    ) { Text("$n", style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.ExtraBold), color = if (primero) Color.Black else MaterialTheme.colorScheme.onSurface) }
}

@Composable
private fun Subtitulo(texto: String, extra: String? = null) {
    Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.padding(top = 4.dp)) {
        Text(texto.uppercase(), style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.ExtraBold), color = MaterialTheme.colorScheme.onSurfaceVariant)
        if (extra != null) Text(" $extra", style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
    }
}

/** Goleadores y expulsados desde el lunes (espejo de «Figuras de la semana» en la web). */
@Composable
private fun FigurasSemana(f: Inicio.Figuras, variosTorneos: Boolean) {
    val colores = MaterialTheme.colorScheme
    Text(
        "${f.partidos} ${if (f.partidos == 1) "partido" else "partidos"} · ${f.goles} ${if (f.goles == 1) "gol" else "goles"} desde el lunes",
        style = MaterialTheme.typography.bodySmall, color = colores.onSurfaceVariant,
    )
    f.goleadores.forEachIndexed { i, g ->
        Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.semantics(mergeDescendants = true) {}) {
            Lugar(i + 1)
            Escudo(g.equipo, ancho = 22.dp, modifier = Modifier.padding(start = 10.dp))
            Column(Modifier.padding(start = 8.dp).weight(1f)) {
                Text(g.nombre, style = MaterialTheme.typography.titleSmall, maxLines = 1, overflow = TextOverflow.Ellipsis)
                Text(g.equipo + if (variosTorneos) " · ${g.torneo}" else "", style = MaterialTheme.typography.bodySmall, color = colores.onSurfaceVariant, maxLines = 1, overflow = TextOverflow.Ellipsis)
            }
            Icon(Icons.Default.SportsSoccer, null, Modifier.size(14.dp), tint = colores.onSurfaceVariant)
            Text(" ${g.goles}", style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.ExtraBold), modifier = Modifier.semantics { contentDescription = "${g.goles} goles" })
        }
    }
    if (f.expulsados.isNotEmpty()) {
        Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.padding(top = 4.dp)) {
            Icon(Icons.Default.Block, null, Modifier.size(14.dp), tint = colores.error)
            Text(" EXPULSADOS (${f.expulsados.size})", style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.ExtraBold), color = colores.onSurfaceVariant)
        }
        f.expulsados.forEach { e ->
            Text("• ${e.nombre} (${e.equipo}) contra ${e.rival}", style = MaterialTheme.typography.bodyMedium)
        }
    }
}

/** Lo más vendido, cómo pagaron y la hora pico de hoy (espejo de «Tienda hoy» en la web). */
@Composable
private fun TiendaHoy(t: Inicio.Tienda) {
    val colores = MaterialTheme.colorScheme
    if (t.hoyTickets == 0L) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Icon(Icons.Default.Storefront, null, tint = Emerald500)
            Text("Sin ventas hoy todavía.", Modifier.padding(start = 10.dp), style = MaterialTheme.typography.bodyMedium)
        }
        return
    }
    Subtitulo("Lo más vendido")
    t.masVendidos.forEachIndexed { i, p ->
        Row(verticalAlignment = Alignment.CenterVertically) {
            Lugar(i + 1)
            Text(p.nombre, Modifier.padding(start = 10.dp).weight(1f), style = MaterialTheme.typography.titleSmall, maxLines = 1, overflow = TextOverflow.Ellipsis)
            Text("${p.unidades} pzs · ${dinero(p.cent)}", style = MaterialTheme.typography.labelLarge.copy(fontWeight = FontWeight.ExtraBold))
        }
    }
    Subtitulo("Cómo pagaron")
    t.metodos.forEach { m ->
        Column(Modifier.semantics(mergeDescendants = true) { contentDescription = "${m.nombre}: ${dinero(m.cent)}, ${m.pct}% de lo vendido" }) {
            Row {
                Text(m.nombre, Modifier.weight(1f), style = MaterialTheme.typography.bodyMedium)
                Text("${dinero(m.cent)} · ${m.pct}%", style = MaterialTheme.typography.labelLarge.copy(fontWeight = FontWeight.ExtraBold))
            }
            LinearProgressIndicator(
                progress = { m.pct / 100f }, color = LocalAcento.current, trackColor = colores.surfaceContainerHighest,
                modifier = Modifier.padding(top = 4.dp).fillMaxWidth().height(6.dp).clip(CircleShape),
            )
        }
    }
    t.horaPico?.let { pico ->
        Subtitulo("Hora pico: ${Inicio.textoHora(pico.hora)}", "(${pico.tickets} tickets)")
        MiniBarras(
            t.porHora.map { it.cent }, resaltar = t.porHora.indexOfFirst { it.hora == pico.hora },
            etiqueta = { i -> "${t.porHora[i].hora}" },
            descripcion = "Ventas por hora; la hora pico es ${Inicio.textoHora(pico.hora)}",
        )
    }
}

/** Barritas verticales sin ejes (.mini-barras en la web). [resaltar]: índice en el color de la sección. */
@Composable
private fun MiniBarras(valores: List<Long>, resaltar: Int, etiqueta: (Int) -> String?, descripcion: String) {
    val max = maxOf(1L, valores.maxOrNull() ?: 0L)
    val acento = LocalAcento.current
    val suave = acento.copy(alpha = 0.4f)
    Row(
        Modifier.fillMaxWidth().height(84.dp).semantics { contentDescription = descripcion },
        horizontalArrangement = Arrangement.spacedBy(2.dp),
        verticalAlignment = Alignment.Bottom,
    ) {
        valores.forEachIndexed { i, v ->
            Column(Modifier.weight(1f).fillMaxSize(), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Bottom) {
                Box(
                    Modifier.widthIn(max = 22.dp).fillMaxWidth()
                        .height(maxOf(2f, 64f * v / max).dp)
                        .clip(RoundedCornerShape(topStart = 3.dp, topEnd = 3.dp))
                        .background(if (i == resaltar) acento else suave),
                )
                Text(etiqueta(i).orEmpty(), style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 1)
            }
        }
    }
}
