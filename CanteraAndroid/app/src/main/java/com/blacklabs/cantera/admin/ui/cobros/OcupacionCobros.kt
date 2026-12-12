package com.blacklabs.cantera.admin.ui.cobros

import androidx.compose.ui.graphics.Color
import com.blacklabs.cantera.admin.ui.components.Visual
import androidx.compose.foundation.background
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ErrorOutline
import androidx.compose.material3.Button
import androidx.compose.material3.ElevatedCard
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.viewModel
import com.blacklabs.cantera.admin.data.CanteraRepository
import com.blacklabs.cantera.admin.data.Canchas
import com.blacklabs.cantera.admin.data.CobrosRepository
import com.blacklabs.cantera.admin.data.Horarios
import com.blacklabs.cantera.admin.data.PadelRepository
import com.blacklabs.cantera.admin.data.dinero
import com.blacklabs.cantera.admin.data.mensajeDeError
import com.blacklabs.cantera.admin.domain.CanchaPadel
import com.blacklabs.cantera.admin.domain.OcupacionCanchas
import com.blacklabs.cantera.admin.ui.components.EmptyState
import com.blacklabs.cantera.admin.ui.components.LoadingBox
import com.blacklabs.cantera.admin.ui.components.NavegadorPeriodo
import com.blacklabs.cantera.admin.ui.components.RefrescarAlDeslizar
import kotlinx.coroutines.Job
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import java.time.LocalDate
import java.time.YearMonth
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.util.Locale

data class OcupacionUiState(
    val mes: YearMonth = YearMonth.now(),
    val dias: List<String> = emptyList(),
    val resultado: OcupacionCanchas.Resultado? = null,
    val error: String? = null,
    val cargando: Boolean = false,
) {
    val esMesActual get() = mes == YearMonth.now()
}

/**
 * Cobros → Ocupación (solo admin). Lecturas por mes: 1 jornada por semana y cancha (~15), las rentas del mes
 * (1 consulta) y 2 del pádel. Se leen una vez al abrir o cambiar de mes; no se queda escuchando.
 */
class OcupacionViewModel(
    private val cantera: CanteraRepository = CanteraRepository.instance,
    private val cobros: CobrosRepository = CobrosRepository.instance,
    private val padel: PadelRepository = PadelRepository.instance,
) : ViewModel() {
    private val _state = MutableStateFlow(OcupacionUiState())
    val state = _state.asStateFlow()
    private var carga: Job? = null

    init { cargar() }

    fun moverMes(paso: Long) {
        val nuevo = _state.value.mes.plusMonths(paso)
        if (nuevo.isAfter(YearMonth.now())) return
        _state.update { it.copy(mes = nuevo, resultado = null) }
        cargar()
    }

    fun cargar() {
        carga?.cancel()
        val mes = _state.value.mes
        val dias = OcupacionCanchas.diasDelPeriodo(mes, LocalDate.now())
        // Lo calculado se queda en pantalla mientras se recalcula (deslizar para refrescar)
        _state.update { it.copy(error = null, cargando = true) }
        carga = viewModelScope.launch {
            runCatching {
                val domingos = OcupacionCanchas.domingosDe(dias)
                val jornadas = Canchas.todas.flatMap { c ->
                    domingos.map { d ->
                        async {
                            val semana = Horarios.semanaId(LocalDate.parse(d).atTime(12, 0).atZone(ZoneId.systemDefault()))
                            OcupacionCanchas.Jornada(c.id, d, cantera.leerJornada(semana, c))
                        }
                    }
                }.awaitAll()
                val rentas = async { cobros.leerRentas(dias.first(), dias.last()) }
                val config = async { padel.leerConfig() }
                val apartados = async { padel.leerApartados(mes.toString()) }
                OcupacionCanchas.calcular(
                    dias = dias,
                    esquema = Horarios.esquema,
                    canchas = Canchas.todas.map { OcupacionCanchas.Cancha(it.id, it.nombre) },
                    jornadas = jornadas,
                    rentas = rentas.await(),
                    padel = OcupacionCanchas.Padel(
                        canchas = CanchaPadel.entries.map { OcupacionCanchas.Cancha(it.id, "Pádel ${it.nombre}") },
                        horario = config.await().horario,
                        apartados = apartados.await(),
                    ),
                )
            }
                .onSuccess { r -> _state.update { if (it.mes == mes) it.copy(resultado = r, dias = dias, cargando = false) else it } }
                .onFailure { e -> _state.update { if (it.mes == mes) it.copy(error = mensajeDeError(e), cargando = false) else it } }
        }
    }
}

private val ES_OCUPACION = Locale.forLanguageTag("es-MX")
private val DIAS_CORTOS = listOf("Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom")

private fun horas(min: Int): String {
    val h = min / 60.0
    return if (min % 60 == 0) "${min / 60} h" else "%.1f h".format(h)
}

private fun textoPct(p: Int?) = p?.let { "$it%" } ?: "—"

/** Horas usadas de cada cancha contra su horario, por día de la semana, y lo que dejaron las rentas. Igual que el panel web. */
@Composable
internal fun OcupacionContenido(modifier: Modifier = Modifier, vm: OcupacionViewModel = viewModel()) {
    val state by vm.state.collectAsStateWithLifecycle()
    val r = state.resultado
    RefrescarAlDeslizar(state.cargando, { vm.cargar() }, modifier) {
        LazyColumn(
            modifier = Modifier.fillMaxSize(),
            contentPadding = PaddingValues(16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            item {
                NavegadorPeriodo(
                    etiqueta = state.mes.format(DateTimeFormatter.ofPattern("MMMM yyyy", ES_OCUPACION)).replaceFirstChar { it.uppercase() },
                    onAnterior = { vm.moverMes(-1) },
                    onSiguiente = { vm.moverMes(1) },
                    siguienteHabilitado = !state.esMesActual,
                    descripcionAnterior = "Mes anterior",
                    descripcionSiguiente = "Mes siguiente",
                    modifier = Modifier.widthIn(max = 720.dp).fillMaxWidth(),
                )
            }
            when {
                state.error != null -> item {
                    Column(horizontalAlignment = Alignment.CenterHorizontally) {
                        EmptyState(Icons.Default.ErrorOutline, "No se pudo calcular", subtitle = state.error)
                        Button(onClick = { vm.cargar() }) { Text("Reintentar") }
                    }
                }
                r == null -> item { LoadingBox(Modifier.padding(32.dp), "Calculando ocupación…") }
                else -> {
                    item {
                        ElevatedCard(Modifier.widthIn(max = 720.dp).fillMaxWidth()) {
                            Column(Modifier.padding(16.dp)) {
                                val f = DateTimeFormatter.ofPattern("d MMM", ES_OCUPACION)
                                val rango = if (state.dias.isEmpty()) "" else
                                    "${LocalDate.parse(state.dias.first()).format(f)} al ${LocalDate.parse(state.dias.last()).format(f)}".replace(".", "")
                                Text("Ocupación · $rango", style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                Text(textoPct(r.total.pct), style = MaterialTheme.typography.displaySmall, fontWeight = FontWeight.Bold)
                                Text("${horas(r.total.ocupadoMin)} de ${horas(r.total.horarioMin)} de horario", style = MaterialTheme.typography.bodySmall)
                                Text(
                                    "Rentas y pádel: ${dinero(r.total.ingresosCent)} (precio acordado de lo apartado)",
                                    style = MaterialTheme.typography.bodyMedium, modifier = Modifier.padding(top = 8.dp),
                                )
                            }
                        }
                    }
                    item { Titulo("Por cancha") }
                    items(r.canchas, key = { it.id }) { c -> FilaCancha(c) }
                    item { Titulo("Por día de la semana") }
                    item { TablaDias(r.canchas) }
                    item {
                        Text(
                            "Horario de fútbol: del primer al último horario de juego de cada día (lunes a sábado). Pádel: el horario de Cobros → Pádel. «Fuera de horario» son rentas antes o después del horario o en domingo. Ingresos: el precio de cada renta y apartado de pádel (la liga se cobra por equipo; ve Tienda → Resultados). Las jornadas de hace más de 8 semanas se borran, así que en meses viejos la liga puede salir en cero.",
                            style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant,
                            modifier = Modifier.widthIn(max = 720.dp),
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun Titulo(texto: String) {
    Text(texto, style = MaterialTheme.typography.titleMedium, modifier = Modifier.widthIn(max = 720.dp).fillMaxWidth().padding(top = 8.dp))
}

@Composable
private fun FilaCancha(c: OcupacionCanchas.Fila) {
    ElevatedCard(Modifier.widthIn(max = 720.dp).fillMaxWidth()) {
        Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(c.nombre, style = MaterialTheme.typography.titleSmall, modifier = Modifier.weight(1f))
                // Tono ámbar / azul / verde según el porcentaje (igual que .barra-pct.tono-* del panel)
                val tono = Color(0xFF000000 or Visual.colorTono(Visual.tonoPorcentaje(c.pct)))
                Text(textoPct(c.pct), style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold, color = if (c.pct == null) Color.Unspecified else tono)
            }
            Box(Modifier.fillMaxWidth().height(10.dp).clip(RoundedCornerShape(50)).background(MaterialTheme.colorScheme.surfaceVariant)) {
                Box(Modifier.fillMaxWidth(((c.pct ?: 0) / 100f).coerceIn(0f, 1f)).fillMaxHeight().background(Color(0xFF000000 or Visual.colorTono(Visual.tonoPorcentaje(c.pct)))))
            }
            val detalle = buildList {
                add("${horas(c.ocupadoMin)} de ${horas(c.horarioMin)}")
                if (c.tipo == "futbol") add("liga ${horas(c.ligaMin)}")
                add("rentas ${horas(c.rentaMin)}")
                if (c.fueraMin > 0) add("fuera de horario ${horas(c.fueraMin)}")
            }.joinToString(" · ")
            Text(detalle, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            Text(
                "Ingresos ${dinero(c.ingresosCent)}" + (c.rentaHoraCent?.let { " · ${dinero(it)} por hora rentada" } ?: ""),
                style = MaterialTheme.typography.bodyMedium,
            )
        }
    }
}

@Composable
private fun TablaDias(canchas: List<OcupacionCanchas.Fila>) {
    val primario = MaterialTheme.colorScheme.primary
    ElevatedCard(Modifier.widthIn(max = 720.dp).fillMaxWidth()) {
        Column(Modifier.horizontalScroll(rememberScrollState()).padding(12.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Row {
                Text("", Modifier.width(120.dp))
                DIAS_CORTOS.forEach { Text(it, Modifier.width(52.dp), textAlign = TextAlign.Center, style = MaterialTheme.typography.labelMedium) }
            }
            canchas.forEach { c ->
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(c.nombre, Modifier.width(120.dp), style = MaterialTheme.typography.bodySmall, maxLines = 2)
                    c.dias.forEach { d ->
                        val p = d.pct
                        Box(
                            Modifier.width(52.dp).padding(2.dp).clip(RoundedCornerShape(6.dp))
                                .background(if (p == null) MaterialTheme.colorScheme.surface else primario.copy(alpha = (maxOf(6, p) / 100f).coerceIn(0.06f, 1f) * 0.85f))
                                .padding(vertical = 8.dp),
                            contentAlignment = Alignment.Center,
                        ) {
                            Text(textoPct(p), style = MaterialTheme.typography.labelMedium, fontWeight = FontWeight.Bold)
                        }
                    }
                }
            }
        }
    }
}
