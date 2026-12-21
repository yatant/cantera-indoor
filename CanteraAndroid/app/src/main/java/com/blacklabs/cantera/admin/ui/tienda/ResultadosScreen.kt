package com.blacklabs.cantera.admin.ui.tienda

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ErrorOutline
import androidx.compose.material.icons.filled.FileDownload
import androidx.compose.material3.Icon
import androidx.compose.material3.OutlinedButton
import androidx.compose.ui.platform.LocalContext
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.lifecycle.ViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.compose.viewModel
import com.blacklabs.cantera.admin.data.CobrosRepository
import com.blacklabs.cantera.admin.data.ComprasRepository
import com.blacklabs.cantera.admin.data.EscuelaRepository
import com.blacklabs.cantera.admin.data.PosRepository
import com.blacklabs.cantera.admin.data.dinero
import com.blacklabs.cantera.admin.data.mensajeDeError
import com.blacklabs.cantera.admin.domain.EstadoResultados
import com.blacklabs.cantera.admin.ui.components.EmptyState
import com.blacklabs.cantera.admin.ui.components.LoadingBox
import com.blacklabs.cantera.admin.ui.components.RefrescarAlDeslizar
import com.blacklabs.cantera.admin.ui.components.SectionCard
import kotlinx.coroutines.Job
import kotlinx.coroutines.async
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.withTimeoutOrNull
import kotlinx.coroutines.launch
import java.time.YearMonth
import java.time.format.DateTimeFormatter
import java.util.Locale
import com.blacklabs.cantera.admin.ui.components.NavegadorPeriodo
import androidx.compose.runtime.getValue

data class ResultadosUiState(
    val mes: YearMonth = YearMonth.now(),
    val resultado: EstadoResultados.Resultado? = null,
    val error: String? = null,
    /** Lo leído para [resultado]; con esto se arma el libro CSV sin volver a leer. */
    val datos: DatosMes? = null,
    val exportando: Boolean = false,
    val cargando: Boolean = false,
)

/** Lo que se leyó de Firestore para el mes (ver ResultadosViewModel.cargar). */
data class DatosMes(
    val ventasPorMetodo: Map<String, Long>,
    val costoCent: Long,
    val cortesiasCostoCent: Long = 0,
    val cobros: List<com.blacklabs.cantera.admin.data.Cobro>,
    val pagosEscuela: Map<String, com.blacklabs.cantera.admin.data.PagoMes>,
    val gastos: List<com.blacklabs.cantera.admin.data.Gasto>,
)

/**
 * Estado de resultados del mes (admin): tienda + cuotas + rentas + escuelita − costo − gastos.
 * Cuesta 1 resumen mensual + los cobros y gastos del mes + 1 documento de la escuelita.
 */
class ResultadosViewModel(
    private val pos: PosRepository = PosRepository.instance,
    private val cobros: CobrosRepository = CobrosRepository.instance,
    private val escuela: EscuelaRepository = EscuelaRepository.instance,
    private val compras: ComprasRepository = ComprasRepository.instance,
) : ViewModel() {
    private val _state = MutableStateFlow(ResultadosUiState())
    val state = _state.asStateFlow()
    private var carga: Job? = null

    init { cargar() }

    fun moverMes(paso: Long) {
        val nuevo = _state.value.mes.plusMonths(paso)
        if (nuevo.isAfter(YearMonth.now())) return
        _state.update { it.copy(mes = nuevo, resultado = null, error = null) }
        cargar()
    }

    fun cargar() {
        val mes = _state.value.mes
        carga?.cancel()
        _state.update { it.copy(cargando = true) }
        carga = viewModelScope.launch {
            runCatching {
                val m = mes.toString()
                val resumen = async { pos.leerResumenes(true, m, m).firstOrNull()?.datos.orEmpty() }
                val cobrosMes = async { cobros.leerCobrosDelMes(m) }
                val pagos = async { escuela.leerPagos(mes) }
                val gastos = async { pos.gastosEntre(true, m, m) }
                val r = resumen.await()
                val porMetodo = (r["metodos"] as? Map<*, *>).orEmpty().mapNotNull { (k, v) ->
                    val cent = ((v as? Map<*, *>)?.get("cent") as? Number)?.toLong() ?: return@mapNotNull null
                    (k as? String)?.let { it to cent }
                }.toMap()
                val datos = DatosMes(
                    ventasPorMetodo = porMetodo,
                    costoCent = (r["costoCent"] as? Number)?.toLong() ?: 0,
                    cortesiasCostoCent = ((r["cortesias"] as? Map<*, *>)?.get("costoCent") as? Number)?.toLong() ?: 0,
                    cobros = cobrosMes.await(),
                    pagosEscuela = pagos.await(),
                    gastos = gastos.await(),
                )
                datos to EstadoResultados.calcular(
                    ventasCent = (r["ventasCent"] as? Number)?.toLong() ?: 0,
                    costoCent = datos.costoCent,
                    cobros = datos.cobros,
                    pagosEscuela = datos.pagosEscuela.values,
                    gastos = datos.gastos,
                    ventasPorMetodo = porMetodo,
                    cortesiasCostoCent = datos.cortesiasCostoCent,
                )
            }.onSuccess { (datos, res) -> _state.update { if (it.mes == mes) it.copy(resultado = res, datos = datos, error = null, cargando = false) else it } }
                .onFailure { e -> _state.update { if (it.mes == mes) it.copy(error = mensajeDeError(e), cargando = false) else it } }
        }
    }

    /**
     * Arma el libro CSV del mes y lo entrega en [listo]. Solo aquí se leen los resúmenes diarios del mes
     * (ventas por día, hasta 31 lecturas), las compras del mes y los alumnos de la escuelita (para poner
     * su nombre; si no se pueden leer, va su id corto). Si fallan [aviso] recibe el error.
     */
    fun exportar(aviso: (String) -> Unit = {}, listo: (nombre: String, csv: String) -> Unit) {
        val s = _state.value
        val d = s.datos ?: return
        if (s.exportando) return
        _state.update { it.copy(exportando = true) }
        viewModelScope.launch {
            val m = s.mes.toString()
            val leido = runCatching {
                val diarios = async { pos.leerResumenes(false, "$m-01", "$m-31") }
                val comprasMes = async { compras.leerComprasDelMes(m) }
                diarios.await() to comprasMes.await()
            }
            val (diarios, comprasMes) = leido.getOrElse { e ->
                _state.update { it.copy(exportando = false) }
                aviso(mensajeDeError(e))
                return@launch
            }
            val alumnos = if (d.pagosEscuela.isEmpty()) emptyMap() else withTimeoutOrNull(8_000) {
                runCatching { escuela.alumnos().first().associate { it.id to it.nombre } }.getOrNull()
            }.orEmpty()
            val csv = EstadoResultados.libroCsv(
                m, d.ventasPorMetodo, d.costoCent, d.cobros, d.pagosEscuela, d.gastos, alumnos,
                dias = EstadoResultados.ventasPorDia(diarios.map { it.id to it.datos }),
                compras = comprasMes,
                cortesiasCostoCent = d.cortesiasCostoCent,
            )
            _state.update { it.copy(exportando = false) }
            listo("cantera-libro-${s.mes}.csv", csv)
        }
    }
}

/** Guarda el CSV en la caché y abre "Compartir" (correo, Drive, WhatsApp…). */
private fun compartirCsv(context: android.content.Context, nombre: String, csv: String) {
    val archivo = java.io.File(java.io.File(context.cacheDir, "libros").apply { mkdirs() }, nombre)
    archivo.writeText(csv)
    val uri = androidx.core.content.FileProvider.getUriForFile(context, "${context.packageName}.archivos", archivo)
    val envio = android.content.Intent(android.content.Intent.ACTION_SEND)
        .setType("text/csv")
        .putExtra(android.content.Intent.EXTRA_STREAM, uri)
        .putExtra(android.content.Intent.EXTRA_SUBJECT, "Libro ${nombre.removePrefix("cantera-libro-").removeSuffix(".csv")} · La Cantera Indoor")
        .addFlags(android.content.Intent.FLAG_GRANT_READ_URI_PERMISSION)
    context.startActivity(android.content.Intent.createChooser(envio, "Exportar libro del mes"))
}

private val ES = Locale.forLanguageTag("es-MX")

@Composable
fun ResultadosContenido(modifier: Modifier = Modifier, vm: ResultadosViewModel = viewModel()) {
    val state by vm.state.collectAsStateWithLifecycle()
    RefrescarAlDeslizar(state.cargando, { vm.cargar() }, modifier.fillMaxSize()) {
        LazyColumn(
            contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 12.dp, bottom = 32.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            modifier = Modifier.fillMaxSize(),
        ) {
            item {
                NavegadorPeriodo(
                    etiqueta = state.mes.format(DateTimeFormatter.ofPattern("MMMM yyyy", ES)).replaceFirstChar { it.uppercase() },
                    onAnterior = { vm.moverMes(-1) },
                    onSiguiente = { vm.moverMes(1) },
                    siguienteHabilitado = state.mes != YearMonth.now(),
                    descripcionAnterior = "Mes anterior",
                    descripcionSiguiente = "Mes siguiente",
                    modifier = Modifier.widthIn(max = 720.dp),
                )
            }
            val r = state.resultado
            when {
                state.error != null -> item { EmptyState(Icons.Default.ErrorOutline, "No se pudo calcular", subtitle = state.error) }
                r == null -> item { LoadingBox(Modifier.padding(32.dp), "Sumando el mes…") }
                else -> {
                    item {
                        val ganancia = r.utilidadCent >= 0
                        SectionCard(if (ganancia) "Utilidad del mes" else "Pérdida del mes", Modifier.widthIn(max = 720.dp)) {
                            Text(
                                dinero(r.utilidadCent),
                                style = MaterialTheme.typography.headlineLarge.copy(fontWeight = FontWeight.Black),
                                color = if (ganancia) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.error,
                            )
                            r.margenPct?.let {
                                Text("Margen ${"%.1f".format(ES, it)}% sobre ${dinero(r.ingresosCent)} de ingresos", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            }
                        }
                    }
                    item {
                        SectionCard("Ingresos", Modifier.widthIn(max = 720.dp)) {
                            r.ingresos.forEach { Renglon(it.etiqueta, dinero(it.cent)) }
                            HorizontalDivider()
                            Renglon("Total ingresos", dinero(r.ingresosCent), fuerte = true)
                        }
                    }
                    item {
                        SectionCard("Costos y gastos", Modifier.widthIn(max = 720.dp)) {
                            Renglon("Costo de lo vendido en la tienda", dinero(r.costoVentasCent))
                            if (r.cortesiasCostoCent > 0) Renglon("Cortesías (a costo)", dinero(r.cortesiasCostoCent))
                            r.gastos.forEach { (cat, cent) -> Renglon(cat.label, dinero(cent)) }
                            HorizontalDivider()
                            Renglon("Total", dinero(r.costoVentasCent + r.cortesiasCostoCent + r.gastosCent), fuerte = true)
                        }
                    }
                    if (r.entradasPorMetodo.isNotEmpty() || r.salidasPorMetodo.isNotEmpty()) {
                        item {
                            SectionCard("Por forma de pago", Modifier.widthIn(max = 720.dp)) {
                                Text("Entró", style = MaterialTheme.typography.labelLarge, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                r.entradasPorMetodo.forEach { (m, c) -> Renglon(m, dinero(c)) }
                                if (r.salidasPorMetodo.isNotEmpty()) {
                                    HorizontalDivider()
                                    Text("Salió (gastos)", style = MaterialTheme.typography.labelLarge, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                    r.salidasPorMetodo.forEach { (m, c) -> Renglon(m, dinero(c)) }
                                }
                                Text(
                                    "Para cuadrar con el banco: tarjeta y transferencia deben aparecer en el estado de cuenta.",
                                    style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant,
                                )
                            }
                        }
                    }
                    item {
                        val context = LocalContext.current
                        OutlinedButton(
                            onClick = {
                                vm.exportar(
                                    aviso = { android.widget.Toast.makeText(context, "No se pudo armar el libro: $it", android.widget.Toast.LENGTH_LONG).show() },
                                ) { nombre, csv -> compartirCsv(context, nombre, csv) }
                            },
                            enabled = !state.exportando && state.datos != null,
                            modifier = Modifier.widthIn(max = 720.dp).fillMaxWidth(),
                        ) {
                            Icon(Icons.Default.FileDownload, null)
                            Text(if (state.exportando) "  Preparando…" else "  Exportar libro del mes (CSV)")
                        }
                    }
                    item {
                        Column(Modifier.widthIn(max = 720.dp)) {
                            Text(
                                "Tienda: ventas del mes ya sin cancelaciones. Cuotas y rentas: cobros registrados en el mes. " +
                                    "Escuelita: pagos de la cuota de ese mes. Gastos: los registrados en Gastos (sin cancelados).",
                                style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant,
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun Renglon(etiqueta: String, valor: String, fuerte: Boolean = false) {
    val estilo = if (fuerte) MaterialTheme.typography.titleSmall else MaterialTheme.typography.bodyMedium
    Row(Modifier.fillMaxWidth()) {
        Text(etiqueta, style = estilo, modifier = Modifier.weight(1f))
        Text(valor, style = if (fuerte) MaterialTheme.typography.titleMedium else MaterialTheme.typography.titleSmall)
    }
}
