package com.blacklabs.cantera.admin.ui.cuenta

import androidx.compose.foundation.layout.size
import androidx.compose.foundation.background
import com.blacklabs.cantera.admin.ui.components.Visual
import androidx.compose.foundation.clickable
import com.blacklabs.cantera.admin.domain.Interaccion
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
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
import androidx.compose.material.icons.filled.Policy
import androidx.compose.material3.ElevatedCard
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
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
import com.blacklabs.cantera.admin.domain.Paginas
import com.blacklabs.cantera.admin.ui.components.ChipAccion
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.launch
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.catch
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.stateIn
import java.text.SimpleDateFormat
import java.util.Locale
import com.blacklabs.cantera.admin.ui.components.ChipFiltro
import com.blacklabs.cantera.admin.ui.components.BarraSuperior
import androidx.compose.runtime.getValue
import androidx.compose.runtime.setValue

/**
 * Bitácora (solo admin; las reglas no dejan a nadie más leerla). La primera página llega en vivo;
 * «Cargar más» pide solo la siguiente con cursor ([Paginas]). Igual que admin/cuenta/bitacora.js.
 */
class BitacoraViewModel(private val repo: CobrosRepository = CobrosRepository.instance) : ViewModel() {
    private val vivas = repo.bitacora(Paginas.TAM_PAGINA.toLong())
        .map<List<EntradaBitacora>, List<EntradaBitacora>?> { it }
        .catch { emit(emptyList()) }
    private val cargadas = MutableStateFlow<List<EntradaBitacora>>(emptyList())
    private val masDisponibles = MutableStateFlow<Boolean?>(null)
    val cargandoMas = MutableStateFlow(false)

    val entradas = combine(vivas, cargadas) { v, c -> v?.let { Paginas.unir(it, c) { e -> e.id } } }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), null)

    /** Hay más si la última página (la en vivo, mientras no se pida otra) llegó llena. */
    val hayMas = combine(vivas, masDisponibles) { v, m -> m ?: Paginas.hayMas(v?.size ?: 0) }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), false)

    fun cargarMas() {
        val actual = entradas.value ?: return
        val ultima = actual.lastOrNull { it.fecha != null }?.fecha ?: return
        if (cargandoMas.value) return
        cargandoMas.value = true
        viewModelScope.launch {
            runCatching { repo.bitacoraAntes(ultima, Paginas.TAM_PAGINA.toLong()) }
                .onSuccess { pagina ->
                    cargadas.value = actual + pagina
                    masDisponibles.value = Paginas.hayMas(pagina.size)
                }
            cargandoMas.value = false
        }
    }
}

private val formato = SimpleDateFormat("HH:mm", Locale.forLanguageTag("es-MX"))
private val formatoDia = SimpleDateFormat("yyyy-MM-dd", Locale.US)

/** Bitácora a pantalla completa: quién canceló, ajustó o autorizó algo, y cuándo. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun BitacoraDialog(onDismiss: () -> Unit, vm: BitacoraViewModel = viewModel()) {
    val entradas by vm.entradas.collectAsStateWithLifecycle()
    val hayMas by vm.hayMas.collectAsStateWithLifecycle()
    val cargandoMas by vm.cargandoMas.collectAsStateWithLifecycle()
    var filtro by remember { mutableStateOf<String?>(null) }
    var persona by remember { mutableStateOf<String?>(null) }

    Dialog(onDismissRequest = onDismiss, properties = DialogProperties(usePlatformDefaultWidth = false)) {
        Scaffold(
            topBar = {
                BarraSuperior(titulo = "Bitácora", onAtras = onDismiss, descripcionAtras = "Cerrar")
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
                        ChipFiltro(selected = filtro == null, onClick = { filtro = null }, label = { Text("Todo") })
                        val presentes = lista.orEmpty().map { it.accion }.toSet()
                        AccionBitacora.entries.filter { it.value in presentes }.forEach { a ->
                            ChipFiltro(selected = filtro == a.value, onClick = { filtro = a.value }, label = { Text(a.label) })
                        }
                    }
                }
                // Filtro por persona (en el panel, el selector «Persona»)
                val personas = lista.orEmpty().map { it.nombre }.filter { it.isNotBlank() }.distinct().sorted()
                if (personas.size > 1) item {
                    Row(Modifier.widthIn(max = 720.dp).fillMaxWidth().horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        ChipFiltro(selected = persona == null, onClick = { persona = null }, label = { Text("Todas las personas") })
                        personas.forEach { p -> ChipFiltro(selected = persona == p, onClick = { persona = p }, label = { Text(p) }) }
                    }
                }
                when {
                    lista == null -> item { LoadingBox(Modifier.padding(32.dp), "Cargando bitácora…") }
                    lista.isEmpty() -> item { EmptyState(Icons.Default.Policy, "Sin movimientos registrados") }
                    else -> {
                        // Agrupada por día, con «Hoy» y «Ayer» (igual que el panel)
                        val hoy = java.time.LocalDate.now().toString()
                        lista.filter { (filtro == null || it.accion == filtro) && (persona == null || it.nombre == persona) }
                            .groupBy { e -> e.fecha?.let { synchronized(formatoDia) { formatoDia.format(it) } }.orEmpty() }
                            .forEach { (dia, del) ->
                                item(key = "dia-$dia") {
                                    val titulo = if (dia.isEmpty()) "Subiendo…" else Interaccion.diaRelativo(dia, hoy)
                                        ?: java.time.LocalDate.parse(dia).format(java.time.format.DateTimeFormatter.ofPattern("EEEE d 'de' MMMM", Locale.forLanguageTag("es-MX"))).replaceFirstChar { it.uppercase() }
                                    Text(titulo, style = MaterialTheme.typography.titleSmall, modifier = Modifier.widthIn(max = 720.dp).fillMaxWidth().padding(top = 8.dp))
                                }
                                items(del, key = { it.id }) { e -> Box(Modifier.animateItem()) { EntradaCard(e, onPersona = { persona = if (persona == e.nombre) null else e.nombre }) } }
                            }
                        if (hayMas) item(key = "cargar-mas") {
                            ChipAccion(
                                onClick = vm::cargarMas,
                                label = { Text(if (cargandoMas) "Cargando…" else "Cargar más") },
                                modifier = Modifier.padding(top = 8.dp),
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun EntradaCard(e: EntradaBitacora, onPersona: () -> Unit = {}) {
    ElevatedCard(Modifier.widthIn(max = 720.dp).fillMaxWidth()) {
        Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                // Punto y nombre en el color de su tipo (igual que la línea de tiempo del panel)
                val tono = androidx.compose.ui.graphics.Color(0xFF000000 or Visual.colorAccion(Visual.tonoAccion(e.accion)))
                Box(Modifier.padding(end = 8.dp).size(10.dp).background(tono, androidx.compose.foundation.shape.CircleShape))
                Text(e.etiqueta, style = MaterialTheme.typography.titleSmall, color = tono, modifier = Modifier.weight(1f))
                Text(e.fecha?.let { synchronized(formato) { formato.format(it) } } ?: "Subiendo…", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            Text(e.detalle, style = MaterialTheme.typography.bodyMedium)
            Text(
                "Por ${e.nombre}", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.primary,
                modifier = Modifier.clickable(onClickLabel = "Ver solo lo de ${e.nombre}", onClick = onPersona),
            )
        }
    }
}
