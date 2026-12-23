package com.blacklabs.cantera.admin.ui.caja

import com.blacklabs.cantera.admin.ui.components.FormularioVista
import com.blacklabs.cantera.admin.ui.components.TarjetaPrevia
import com.blacklabs.cantera.admin.ui.components.rememberErrorCampo
import androidx.compose.material.icons.filled.Payments
import androidx.compose.foundation.background
import com.blacklabs.cantera.admin.ui.components.ConfirmDialog
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.LockOpen
import androidx.compose.material.icons.filled.Remove
import androidx.compose.material3.AlertDialog
import com.blacklabs.cantera.admin.ui.components.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ElevatedCard
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.OutlinedCard
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.blacklabs.cantera.admin.data.CategoriaGasto
import com.blacklabs.cantera.admin.data.CorteCaja
import com.blacklabs.cantera.admin.data.PuntoVenta
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import com.blacklabs.cantera.admin.data.dinero
import com.blacklabs.cantera.admin.data.parseCentavos
import com.blacklabs.cantera.admin.ui.theme.Emerald500
import com.blacklabs.cantera.admin.ui.components.ChipFiltro
import com.blacklabs.cantera.admin.ui.components.AltoBotonGrande
import com.blacklabs.cantera.admin.ui.theme.Amber500
import androidx.compose.runtime.getValue
import androidx.compose.runtime.setValue

/**
 * Sin turno abierto no se cobra: el cajero elige en qué punto de venta está (si hay más de uno) y abre el
 * turno con el efectivo con que empieza la caja. Las ventas del turno bajan el stock de ese punto.
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun AbrirTurnoPanel(
    abriendo: Boolean,
    puntos: List<PuntoVenta>,
    onAbrir: (Long, PuntoVenta) -> Unit,
    modifier: Modifier = Modifier,
) {
    var fondo by rememberSaveable { mutableStateOf("") }
    var puntoId by rememberSaveable { mutableStateOf<String?>(null) }
    val punto = puntos.singleOrNull() ?: puntos.firstOrNull { it.id == puntoId }
    val fondoCent = if (fondo.isBlank()) 0L else parseCentavos(fondo)
    Box(modifier.fillMaxSize().padding(24.dp), contentAlignment = Alignment.Center) {
        ElevatedCard(Modifier.widthIn(max = 420.dp).fillMaxWidth()) {
            Column(Modifier.padding(24.dp), verticalArrangement = Arrangement.spacedBy(16.dp)) {
                Icon(Icons.Default.LockOpen, null, Modifier.size(36.dp), tint = MaterialTheme.colorScheme.primary)
                Text("Abre tu turno", style = MaterialTheme.typography.headlineSmall)
                Text(
                    "Cuenta el efectivo con el que empieza la caja (el fondo para dar cambio). Al terminar tu turno harás el corte: cuentas el efectivo y la app te dice si cuadra con lo vendido.",
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                if (puntos.size > 1) {
                    Text("¿En qué punto de venta estás?", style = MaterialTheme.typography.titleSmall)
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        puntos.forEach { p -> ChipFiltro(selected = p.id == punto?.id, onClick = { puntoId = p.id }, label = { Text(p.nombre) }) }
                    }
                }
                OutlinedTextField(
                    value = fondo,
                    onValueChange = { fondo = it },
                    label = { Text("Fondo inicial") },
                    placeholder = { Text("$0.00") },
                    singleLine = true,
                    isError = fondoCent == null,
                    supportingText = { if (fondoCent == null) Text("Escribe un importe válido, p. ej. 500") },
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                    modifier = Modifier.fillMaxWidth(),
                )
                Button(
                    onClick = { if (fondoCent != null && punto != null) onAbrir(fondoCent, punto) },
                    enabled = fondoCent != null && punto != null && !abriendo,
                    modifier = Modifier.fillMaxWidth().height(AltoBotonGrande),
                ) {
                    Text(
                        when {
                            abriendo -> "Abriendo…"
                            punto == null -> "Elige el punto de venta"
                            puntos.size > 1 -> "Abrir turno en ${punto.nombre}"
                            else -> "Abrir turno con ${dinero(fondoCent ?: 0)}"
                        }
                    )
                }
            }
        }
    }
}

/**
 * Corte de caja en dos pasos:
 * 1. El cajero cuenta el efectivo (por billetes y monedas, o escribe el total) sin ver lo esperado.
 * 2. La app muestra lo que debía haber (fondo + ventas en efectivo), la diferencia y el resto de ventas.
 */
@Composable
internal fun CorteDialog(
    state: CajaUiState,
    onPreparar: () -> Unit,
    onCerrar: (contadoCent: Long, conteo: Map<Long, Long>, nota: String) -> Unit,
    onDismiss: () -> Unit,
) {
    val turno = state.turno ?: return
    val conteo = remember { mutableStateMapOf<Long, Long>() }
    var totalManual by rememberSaveable { mutableStateOf("") }
    var nota by rememberSaveable { mutableStateOf("") }
    var verResultado by rememberSaveable { mutableStateOf(false) }
    var confirmarSinCuadrar by remember { mutableStateOf(false) }

    LaunchedEffect(turno.id) { onPreparar() }
    // Al pasar de contar al resultado (o volver), arriba: si no, "Faltan $X" puede quedar fuera de la pantalla.
    val scroll = rememberScrollState()
    LaunchedEffect(verResultado) { scroll.scrollTo(0) }

    val piezas = conteo.filterValues { it > 0 }
    val totalPiezas = CorteCaja.totalConteo(piezas)
    val manualCent = parseCentavos(totalManual)
    val contadoCent = if (totalManual.isNotBlank()) manualCent else totalPiezas
    val ocupado = state.cerrandoTurno

    AlertDialog(
        onDismissRequest = { if (!ocupado) onDismiss() },
        title = { Text(if (verResultado) "Resultado del corte" else "Corte de caja") },
        text = {
            Column(Modifier.verticalScroll(scroll), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                if (!verResultado) {
                    Text(
                        "Turno desde las ${turno.horaApertura} · fondo ${dinero(turno.fondoCent)}. Cuenta todo el efectivo del cajón, incluido el fondo.",
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                    // Un billete o moneda por renglón: con dos por renglón no cabía su valor junto a los botones
                    CorteCaja.DENOMINACIONES.forEach { d ->
                        ContadorPiezas(
                            valorCent = d,
                            piezas = conteo[d] ?: 0,
                            onCambiar = { n -> conteo[d] = n },
                            habilitado = totalManual.isBlank(),
                            modifier = Modifier.fillMaxWidth(),
                        )
                    }
                    OutlinedTextField(
                        value = totalManual,
                        onValueChange = { totalManual = it },
                        label = { Text("O escribe el total contado") },
                        singleLine = true,
                        isError = totalManual.isNotBlank() && manualCent == null,
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                        modifier = Modifier.fillMaxWidth(),
                    )
                    Fila("Efectivo contado", contadoCent?.let(::dinero) ?: "—", fuerte = true)
                } else {
                    val corte = state.corte
                    if (state.errorCorte != null && corte == null) {
                        Text(state.errorCorte, color = MaterialTheme.colorScheme.error)
                        Text("Revisa tu conexión a internet y vuelve a intentar. Lo que contaste no se pierde.", style = MaterialTheme.typography.bodySmall)
                        Button(onClick = onPreparar, enabled = !state.calculandoCorte, modifier = Modifier.fillMaxWidth()) {
                            Text(if (state.calculandoCorte) "Leyendo…" else "Reintentar")
                        }
                    } else if (corte == null || contadoCent == null) {
                        Box(Modifier.fillMaxWidth().padding(24.dp), contentAlignment = Alignment.Center) { CircularProgressIndicator() }
                    } else {
                        val dif = corte.diferencia(contadoCent)
                        val color = when {
                            dif == 0L -> Emerald500
                            dif > 0 -> Amber500
                            else -> MaterialTheme.colorScheme.error
                        }
                        // En una tarjeta del color del resultado (igual que la fila «Diferencia» del panel)
                        Text(
                            when {
                                dif == 0L -> "La caja cuadra"
                                dif > 0 -> "Sobran ${dinero(dif)}"
                                else -> "Faltan ${dinero(-dif)}"
                            },
                            style = MaterialTheme.typography.headlineMedium.copy(fontWeight = FontWeight.Black),
                            color = color,
                            textAlign = TextAlign.Center,
                            modifier = Modifier.fillMaxWidth()
                                .background(color.copy(alpha = 0.12f), androidx.compose.foundation.shape.RoundedCornerShape(14.dp))
                                .padding(vertical = 10.dp),
                        )
                        Fila("Fondo inicial", dinero(corte.fondoCent))
                        Fila("+ Ventas en efectivo", dinero(corte.efectivoCent))
                        if (corte.cobrosEfectivoCent > 0) Fila("+ Cuotas y rentas en efectivo", dinero(corte.cobrosEfectivoCent))
                        if (corte.salidas > 0) Fila("− Salidas de efectivo (${corte.salidas})", dinero(corte.salidasCent))
                        if (corte.pagosProveedor > 0) Fila("− Pagos a proveedores (${corte.pagosProveedor})", dinero(corte.pagosProveedorCent))
                        Fila("= Debe haber", dinero(corte.esperadoEfectivoCent), fuerte = true)
                        Fila("Contado", dinero(contadoCent), fuerte = true)
                        HorizontalDivider()
                        Fila("Ventas del turno (${corte.tickets})", dinero(corte.ventasCent))
                        Fila("Tarjeta", dinero(corte.tarjetaCent))
                        Fila("Transferencia", dinero(corte.transferenciaCent))
                        if (corte.canceladas > 0) Fila("Canceladas (${corte.canceladas}, no cuentan)", dinero(corte.canceladasCent))
                        if (corte.cobros > 0) Fila("Cuotas y rentas (${corte.cobros}, todas las formas)", dinero(corte.cobrosCent))
                        if (corte.cortesias > 0) Fila("Cortesías (${corte.cortesias}, ${corte.cortesiasUnidades} pzas, no cuentan)", "costo ${dinero(corte.cortesiasCostoCent)}")
                        OutlinedTextField(
                            value = nota,
                            onValueChange = { nota = it.take(300) },
                            label = { Text(if (dif == 0L) "Nota (opcional)" else "¿Por qué no cuadra? (opcional)") },
                            modifier = Modifier.fillMaxWidth(),
                        )
                        Text(
                            "Al cerrar, el turno queda guardado para el administrador y para cobrar de nuevo tendrás que abrir otro.",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                        )
                    }
                }
            }
        },
        confirmButton = {
            if (!verResultado) {
                Button(onClick = { verResultado = true }, enabled = contadoCent != null) { Text("Ver diferencia") }
            } else {
                Button(
                    onClick = {
                        // Si no cuadra, se confirma antes de cerrar (igual que el panel)
                        val difCierre = contadoCent?.let { it - (state.corte?.esperadoEfectivoCent ?: it) } ?: 0L
                        if (difCierre != 0L) confirmarSinCuadrar = true
                        else contadoCent?.let { onCerrar(it, if (totalManual.isBlank()) piezas else emptyMap(), nota) }
                    },
                    enabled = state.corte != null && contadoCent != null && !ocupado,
                ) { Text(if (ocupado) "Cerrando…" else "Cerrar turno") }
            }
        },
        dismissButton = {
            if (verResultado) TextButton(onClick = { verResultado = false }, enabled = !ocupado) { Text("Volver a contar") }
            else TextButton(onClick = onDismiss) { Text("Cancelar") }
        },
    )
    if (confirmarSinCuadrar) {
        val difCierre = (contadoCent ?: 0L) - (state.corte?.esperadoEfectivoCent ?: 0L)
        ConfirmDialog(
            title = "¿Cerrar el turno sin cuadrar?",
            text = "${if (difCierre > 0) "Sobran" else "Faltan"} ${dinero(kotlin.math.abs(difCierre))}. Puedes volver a contar o cerrar así; queda registrado en el corte.",
            confirmLabel = "Cerrar así",
            onConfirm = { confirmarSinCuadrar = false; contadoCent?.let { onCerrar(it, if (totalManual.isBlank()) piezas else emptyMap(), nota) } },
            onDismiss = { confirmarSinCuadrar = false },
        )
    }
}

/** "$500", "$1", "50¢" para el conteo del cajón. */
internal fun etiquetaDenominacion(d: Long) = if (d < 100) "${d}¢" else dinero(d).removeSuffix(".00")

/** Piezas de un billete o moneda con botones − y + (sin teclado), y cuánto suman. */
@Composable
private fun ContadorPiezas(valorCent: Long, piezas: Long, onCambiar: (Long) -> Unit, habilitado: Boolean, modifier: Modifier = Modifier) {
    val c = MaterialTheme.colorScheme
    val etiqueta = etiquetaDenominacion(valorCent)
    OutlinedCard(
        modifier = modifier,
        border = BorderStroke(1.dp, if (piezas > 0 && habilitado) c.primary else c.outlineVariant),
    ) {
        Row(Modifier.padding(start = 16.dp, end = 4.dp).height(52.dp), verticalAlignment = Alignment.CenterVertically) {
            Text(etiqueta, style = MaterialTheme.typography.titleMedium, modifier = Modifier.weight(1f), maxLines = 1)
            if (piezas > 0) {
                Text(dinero(piezas * valorCent), style = MaterialTheme.typography.bodySmall, color = c.onSurfaceVariant, modifier = Modifier.padding(end = 8.dp))
            }
            IconButton(onClick = { onCambiar((piezas - 1).coerceAtLeast(0)) }, enabled = habilitado && piezas > 0, modifier = Modifier.size(40.dp)) {
                Icon(Icons.Default.Remove, "Quitar una de $etiqueta")
            }
            Text(
                piezas.toString(),
                style = MaterialTheme.typography.titleMedium,
                textAlign = TextAlign.Center,
                modifier = Modifier.widthIn(min = 24.dp).semantics { contentDescription = "$etiqueta: $piezas" },
            )
            IconButton(onClick = { onCambiar(piezas + 1) }, enabled = habilitado, modifier = Modifier.size(40.dp)) {
                Icon(Icons.Default.Add, "Agregar una de $etiqueta")
            }
        }
    }
}

/** Gasto pagado con el efectivo de la caja. Se resta de lo que debe haber en el corte. */
@OptIn(androidx.compose.foundation.layout.ExperimentalLayoutApi::class)
@Composable
internal fun SalidaDialog(
    state: CajaUiState,
    onRegistrar: (montoCent: Long, categoria: CategoriaGasto, descripcion: String) -> Unit,
    onDismiss: () -> Unit,
) {
    var monto by rememberSaveable { mutableStateOf("") }
    var categoria by rememberSaveable { mutableStateOf(CategoriaGasto.Insumos) }
    var descripcion by rememberSaveable { mutableStateOf("") }
    val montoCent = parseCentavos(monto)?.takeIf { it > 0 }
    // Mismos mensajes que el panel (guardarSalida en caja.js), junto a su campo
    var errorLocal by remember { mutableStateOf<String?>(null) }
    val err = rememberErrorCampo(errorLocal, "monto", "descripcion")

    FormularioVista(
        titulo = "Salida de efectivo",
        onCerrar = { if (!state.registrandoSalida) onDismiss() },
        onGuardar = {
            err.alEnviar()
            errorLocal = when {
                montoCent == null -> "Escribe el monto."
                descripcion.isBlank() -> "Escribe en qué se gastó."
                else -> null
            }
            if (errorLocal == null) onRegistrar(montoCent!!, categoria, descripcion)
        },
        error = err.pie,
        enviando = state.registrandoSalida,
        textoGuardar = "Registrar",
        previa = {
            TarjetaPrevia(
                icono = Icons.Default.Payments,
                titulo = descripcion.trim().ifEmpty { "¿En qué se gastó?" },
                vacio = descripcion.isBlank(),
                detalle = "${categoria.label} · se resta en tu corte",
                dato = montoCent?.let { "− ${dinero(it)}" } ?: "$—",
            )
        },
    ) {
        Text(
            "Lo que pagas con el dinero de la caja (hielo, garrafones, árbitro…). Sueldos y renta los registra el admin en Tienda → Gastos.",
            style = MaterialTheme.typography.bodyMedium,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        OutlinedTextField(
            value = monto,
            onValueChange = { monto = it; err.alEscribir("monto") },
            label = { Text("Monto") },
            singleLine = true,
            isError = err.es("monto"), supportingText = err.texto("monto"),
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
            modifier = Modifier.fillMaxWidth(),
        )
        androidx.compose.foundation.layout.FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            CategoriaGasto.entries.filterNot { it.soloAdmin }.forEach { c ->
                ChipFiltro(selected = categoria == c, onClick = { categoria = c }, label = { Text(c.label) })
            }
        }
        OutlinedTextField(
            value = descripcion,
            onValueChange = { descripcion = it.take(120); err.alEscribir("descripcion") },
            label = { Text("¿En qué se gastó?") },
            placeholder = { Text("Ej. 2 bolsas de hielo") },
            singleLine = true,
            isError = err.es("descripcion"), supportingText = err.texto("descripcion"),
            modifier = Modifier.fillMaxWidth(),
        )
        if (state.salidas.isNotEmpty()) {
            HorizontalDivider()
            Text("Salidas de este turno", style = MaterialTheme.typography.labelMedium)
            state.salidas.forEach { g ->
                Fila("${g.hora} · ${g.descripcion}" + if (g.cancelado) " (cancelada)" else "", dinero(g.montoCent))
            }
            Fila("Total", dinero(state.salidasCent), fuerte = true)
        }
    }
}

@Composable
private fun Fila(etiqueta: String, valor: String, fuerte: Boolean = false) {
    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
        Text(etiqueta, style = MaterialTheme.typography.bodyMedium, modifier = Modifier.weight(1f))
        Text(valor, style = if (fuerte) MaterialTheme.typography.titleMedium else MaterialTheme.typography.bodyMedium)
    }
}
