package com.blacklabs.cantera.admin.ui.caja

import android.Manifest
import android.content.Context
import android.content.Intent
import android.os.Build
import android.provider.Settings
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.RadioButton
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import com.blacklabs.cantera.admin.data.AjustesImpresora
import com.blacklabs.cantera.admin.data.DispositivoBluetooth
import com.blacklabs.cantera.admin.data.ErrorImpresora
import com.blacklabs.cantera.admin.data.ImpresoraBluetooth
import com.blacklabs.cantera.admin.data.LineaTicket
import com.blacklabs.cantera.admin.data.PreferenciasImpresora
import com.blacklabs.cantera.admin.data.Ticket
import com.blacklabs.cantera.admin.data.TicketVenta
import com.blacklabs.cantera.admin.ui.components.ControlSegmentado
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.launch
import java.time.LocalDateTime

/**
 * Impresora de tickets de la caja (ESC/POS por Bluetooth). Igual que «Impresora» en la caja web
 * (`public/js/admin/tienda/ticket-imprimir.js`), que imprime los mismos renglones con la impresora del sistema.
 */
@Stable
internal class ControlImpresora(
    private val context: Context,
    private val scope: CoroutineScope,
    private val snackbar: SnackbarHostState,
) {
    var ajustes by mutableStateOf(PreferenciasImpresora.leer(context))
        private set
    var imprimiendo by mutableStateOf(false)
        private set

    fun guardar(a: AjustesImpresora) {
        ajustes = a
        PreferenciasImpresora.guardar(context, a)
    }

    fun imprimir(lineas: List<LineaTicket>, avisarListo: Boolean = false) {
        val a = ajustes
        scope.launch {
            imprimiendo = true
            runCatching { ImpresoraBluetooth.imprimir(context, a, lineas) }
                .onSuccess { if (avisarListo) snackbar.showSnackbar("Ticket enviado a ${a.nombre}") }
                .onFailure { e ->
                    // Con «Reintentar» no hay que buscar la venta para volver a imprimirla
                    val r = snackbar.showSnackbar((e as? ErrorImpresora)?.message ?: "No se pudo imprimir el ticket", actionLabel = "Reintentar", duration = androidx.compose.material3.SnackbarDuration.Long)
                    if (r == androidx.compose.material3.SnackbarResult.ActionPerformed) { imprimiendo = false; imprimir(lineas, avisarListo) }
                }
            imprimiendo = false
        }
    }

    fun imprimirVenta(t: TicketVenta, avisarListo: Boolean = false) = imprimir(Ticket.lineas(t, ajustes.columnas), avisarListo)

    /** Al cobrar: solo si hay impresora elegida y «Imprimir al cobrar» está activo. */
    fun alCobrar(t: TicketVenta) {
        if (ajustes.configurada && ajustes.alCobrar) imprimirVenta(t)
    }

    fun prueba() = imprimir(Ticket.prueba(ajustes.columnas, LocalDateTime.now().withNano(0).toString()), avisarListo = true)
}

@Composable
internal fun rememberControlImpresora(snackbar: SnackbarHostState): ControlImpresora {
    val context = LocalContext.current.applicationContext
    val scope = rememberCoroutineScope()
    return remember(context, scope, snackbar) { ControlImpresora(context, scope, snackbar) }
}

/** Elegir la impresora vinculada, el papel y si imprime al cobrar; probarla y reimprimir el último ticket. */
@Composable
internal fun ImpresoraDialog(
    control: ControlImpresora,
    ultimoTicket: TicketVenta?,
    onDismiss: () -> Unit,
) {
    val context = LocalContext.current
    var permiso by remember { mutableStateOf(!ImpresoraBluetooth.faltaPermiso(context)) }
    var equipos by remember { mutableStateOf<List<DispositivoBluetooth>>(emptyList()) }
    var error by remember { mutableStateOf<String?>(null) }
    var recargar by remember { mutableStateOf(0) }
    val pedirPermiso = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { ok ->
        permiso = ok
        if (!ok) error = "Sin el permiso de dispositivos cercanos la app no puede usar la impresora."
    }
    LaunchedEffect(permiso, recargar) {
        if (!permiso) return@LaunchedEffect
        runCatching { ImpresoraBluetooth.vinculadas(context) }
            .onSuccess { equipos = it; error = null }
            .onFailure { e -> equipos = emptyList(); error = (e as? ErrorImpresora)?.message ?: "No se pudo leer el Bluetooth" }
    }
    val a = control.ajustes

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Impresora de tickets") },
        text = {
            Column(Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Text(
                    "Impresora térmica ESC/POS por Bluetooth. Vincúlala primero en los ajustes de Bluetooth del teléfono " +
                        "(el PIN suele ser 0000 o 1234) y luego elígela aquí.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
                if (!permiso && Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                    OutlinedButton(onClick = { pedirPermiso.launch(Manifest.permission.BLUETOOTH_CONNECT) }, modifier = Modifier.fillMaxWidth()) {
                        Text("Permitir dispositivos cercanos")
                    }
                } else {
                    if (equipos.isEmpty() && error == null) Text("No hay equipos vinculados.", style = MaterialTheme.typography.bodyMedium)
                    equipos.forEach { d ->
                        Row(
                            Modifier.fillMaxWidth().clickable { control.guardar(a.copy(direccion = d.direccion, nombre = d.nombre)) },
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            RadioButton(selected = a.direccion == d.direccion, onClick = null)
                            Column(Modifier.padding(start = 8.dp)) {
                                Text(d.nombre, style = MaterialTheme.typography.bodyLarge)
                                Text(d.direccion, style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            }
                        }
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        TextButton(onClick = {
                            runCatching { context.startActivity(Intent(Settings.ACTION_BLUETOOTH_SETTINGS)) }
                        }) { Text("Ajustes de Bluetooth") }
                        TextButton(onClick = { recargar++ }) { Text("Actualizar") }
                    }
                }
                error?.let { Text(it, color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall) }

                Text("Papel", style = MaterialTheme.typography.labelLarge)
                ControlSegmentado(listOf(80, 58), a.anchoMm, { control.guardar(a.copy(anchoMm = it)) }, { "$it mm" })
                OpcionSwitch("Imprimir al cobrar", "Sale solo al registrar cada venta.", a.alCobrar) { control.guardar(a.copy(alCobrar = it)) }
                OpcionSwitch(
                    "Sin acentos",
                    "Actívalo si los acentos o la ñ salen como símbolos raros.",
                    a.sinAcentos,
                ) { control.guardar(a.copy(sinAcentos = it)) }

                OutlinedButton(onClick = control::prueba, enabled = a.configurada && !control.imprimiendo, modifier = Modifier.fillMaxWidth()) {
                    Text(if (control.imprimiendo) "Imprimiendo…" else "Imprimir prueba")
                }
                OutlinedButton(
                    onClick = { ultimoTicket?.let { control.imprimirVenta(it, avisarListo = true) } },
                    enabled = a.configurada && ultimoTicket != null && !control.imprimiendo,
                    modifier = Modifier.fillMaxWidth(),
                ) { Text("Reimprimir último ticket") }
            }
        },
        confirmButton = { TextButton(onClick = onDismiss) { Text("Listo") } },
    )
}

@Composable
private fun OpcionSwitch(titulo: String, detalle: String, activo: Boolean, onCambiar: (Boolean) -> Unit) {
    Row(Modifier.fillMaxWidth().clickable { onCambiar(!activo) }, verticalAlignment = Alignment.CenterVertically) {
        Column(Modifier.weight(1f)) {
            Text(titulo, style = MaterialTheme.typography.bodyLarge)
            Text(detalle, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
        Switch(checked = activo, onCheckedChange = onCambiar)
    }
}
