package com.blacklabs.cantera.admin.ui.tienda

import com.blacklabs.cantera.admin.ui.components.FormularioVista
import com.blacklabs.cantera.admin.ui.components.TarjetaPrevia
import com.blacklabs.cantera.admin.ui.components.ChipsPrevia
import com.blacklabs.cantera.admin.domain.PasosFormulario
import com.blacklabs.cantera.admin.domain.CamposError
import com.blacklabs.cantera.admin.data.ComprasCalc
import com.blacklabs.cantera.admin.ui.components.rememberErrorCampo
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
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.LocalShipping
import androidx.compose.material3.AlertDialog
import com.blacklabs.cantera.admin.ui.components.Button
import androidx.compose.material3.Checkbox
import androidx.compose.material3.ElevatedCard
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.blacklabs.cantera.admin.data.Proveedor
import com.blacklabs.cantera.admin.data.Usuario
import com.blacklabs.cantera.admin.data.dinero
import com.blacklabs.cantera.admin.ui.components.BotonFlotante
import com.blacklabs.cantera.admin.ui.components.ChipFiltro
import com.blacklabs.cantera.admin.ui.components.EmptyState
import com.blacklabs.cantera.admin.ui.components.LoadingBox

/** Proveedores de la tienda con lo que se les debe. Usa el mismo ViewModel que Compras. */
@Composable
fun ProveedoresContenido(
    usuario: Usuario,
    snackbar: SnackbarHostState,
    modifier: Modifier = Modifier,
    vm: ComprasViewModel = viewModel(key = "compras-${usuario.uid}") { ComprasViewModel(usuario) },
) {
    val state by vm.state.collectAsStateWithLifecycle()
    var editar by remember { mutableStateOf<Proveedor?>(null) }
    var verInactivos by rememberSaveable { mutableStateOf(false) }
    LaunchedEffect(Unit) { vm.mensajes.collect { snackbar.showSnackbar(it) } }
    val saldos = state.porPagar.porProveedor.associateBy { it.proveedorId }

    Box(modifier.fillMaxSize()) {
        LazyColumn(
            contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 12.dp, bottom = 96.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            modifier = Modifier.fillMaxSize(),
        ) {
            val lista = state.proveedores
            when {
                lista == null -> item { LoadingBox(Modifier.padding(32.dp), "Cargando proveedores…") }
                lista.isEmpty() -> item { EmptyState(Icons.Default.LocalShipping, "Aún no hay proveedores", subtitle = "Da de alta al refresquero, al de las botanas, al de los dulces…") }
                else -> {
                    if (lista.any { !it.activo }) item {
                        Row(Modifier.widthIn(max = 720.dp).fillMaxWidth()) {
                            ChipFiltro(selected = verInactivos, onClick = { verInactivos = !verInactivos }, label = { Text("Ver inactivos") })
                        }
                    }
                    items(lista.filter { verInactivos || it.activo }, key = { it.id }) { p -> Box(Modifier.animateItem()) {
                        val s = saldos[p.id]
                        val c = MaterialTheme.colorScheme
                        ElevatedCard(onClick = { vm.limpiarError(); editar = p }, modifier = Modifier.widthIn(max = 720.dp).fillMaxWidth()) {
                            Row(Modifier.padding(14.dp), verticalAlignment = Alignment.CenterVertically) {
                                Column(Modifier.weight(1f)) {
                                    Text(p.nombre, style = MaterialTheme.typography.titleSmall, color = if (p.activo) c.onSurface else c.onSurfaceVariant, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                    Text(
                                        listOf(
                                            p.contacto, p.telefono, if (p.diasCredito > 0) "${p.diasCredito} días de crédito" else "contado",
                                            p.rfc.takeIf { it.isNotBlank() }?.let { "RFC $it" } ?: "", if (p.activo) "" else "inactivo",
                                        ).filter { it.isNotBlank() }.joinToString(" · "),
                                        style = MaterialTheme.typography.bodySmall, color = c.onSurfaceVariant,
                                    )
                                }
                                if (s != null) Column(horizontalAlignment = Alignment.End) {
                                    Text(dinero(s.saldoCent), style = MaterialTheme.typography.titleMedium)
                                    if (s.vencidoCent > 0) Text("${dinero(s.vencidoCent)} vencido", style = MaterialTheme.typography.labelSmall, color = c.error)
                                }
                            }
                        }
                    } }
                }
            }
        }
        BotonFlotante(
            onClick = { vm.limpiarError(); editar = Proveedor() },
            icon = { Icon(Icons.Default.Add, null) },
            text = { Text("Nuevo proveedor") },
            modifier = Modifier.align(Alignment.BottomEnd).padding(16.dp),
        )
    }

    editar?.let { p -> ProveedorDialog(p, state, onGuardar = { vm.guardarProveedor(it) { editar = null } }, onDismiss = { editar = null }) }
}

@Composable
private fun ProveedorDialog(p: Proveedor, state: ComprasUiState, onGuardar: (Proveedor) -> Unit, onDismiss: () -> Unit) {
    var paso by rememberSaveable { mutableStateOf(1) }
    var nombre by rememberSaveable { mutableStateOf(p.nombre) }
    var rfc by rememberSaveable { mutableStateOf(p.rfc) }
    var dias by rememberSaveable { mutableStateOf(if (p.diasCredito > 0) p.diasCredito.toString() else "") }
    var contacto by rememberSaveable { mutableStateOf(p.contacto) }
    var telefono by rememberSaveable { mutableStateOf(p.telefono) }
    var nota by rememberSaveable { mutableStateOf(p.nota) }
    var activo by rememberSaveable { mutableStateOf(p.activo) }
    var errorLocal by remember { mutableStateOf<String?>(null) }
    val campos = arrayOf("nombre", "rfc", "diasCredito")
    val err = rememberErrorCampo(errorLocal ?: state.op.error, *campos)
    // Los campos que se revisan están en el paso 1
    LaunchedEffect(err.campo) { if (err.campo != null) paso = 1 }
    val pasos = ComprasCalc.PASOS_PROVEEDOR
    FormularioVista(
        titulo = if (p.id.isEmpty()) "Nuevo proveedor" else "Editar proveedor",
        onCerrar = onDismiss,
        onGuardar = {
            err.alEnviar()
            errorLocal = ComprasCalc.errorProveedor(nombre, rfc, dias)
            if (errorLocal == null) onGuardar(p.copy(nombre = nombre.trim(), rfc = rfc.trim(), diasCredito = dias.toIntOrNull() ?: 0, contacto = contacto, telefono = telefono, nota = nota, activo = activo))
        },
        pasos = pasos,
        paso = paso,
        onPaso = { paso = it },
        onSiguiente = {
            err.alEnviar()
            val e = ComprasCalc.errorProveedor(nombre, rfc, dias)
            val ir = PasosFormulario.siguiente(paso, pasos.size, e, if (CamposError.campo(e, campos.toList()) != null) 1 else 0)
            errorLocal = if (ir > paso) null else e
            paso = ir
        },
        error = err.pie,
        enviando = state.op.guardando,
        guardarSiempre = p.id.isNotEmpty(),
        previa = {
            TarjetaPrevia(
                icono = Icons.Default.LocalShipping,
                titulo = nombre.trim().ifEmpty { "Nombre del proveedor" },
                vacio = nombre.isBlank(),
                detalle = rfc.trim().takeIf { it.isNotEmpty() }?.let { "RFC ${it.uppercase()}" } ?: "Sin RFC",
                dato = (dias.toIntOrNull() ?: 0).let { if (it > 0) "$it días" else "Contado" },
                abajo = listOfNotNull(contacto.trim().takeIf { it.isNotEmpty() }, telefono.trim().takeIf { it.isNotEmpty() }, if (!activo) "Inactivo" else null)
                    .takeIf { it.isNotEmpty() }?.let { chips -> { ChipsPrevia(chips) } },
            )
        },
    ) {
        if (paso == 1) {
            OutlinedTextField(
                nombre, { nombre = it.take(80); err.alEscribir("nombre") }, label = { Text("Nombre") }, placeholder = { Text("Ej. Refrescos del Bajío") }, singleLine = true,
                isError = err.es("nombre"), supportingText = err.texto("nombre"), modifier = Modifier.fillMaxWidth(),
            )
            OutlinedTextField(
                rfc, { rfc = it.uppercase().take(13); err.alEscribir("rfc") }, label = { Text("RFC (opcional)") }, singleLine = true,
                isError = err.es("rfc"), supportingText = err.texto("rfc"),
                keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Characters), modifier = Modifier.fillMaxWidth(),
            )
            OutlinedTextField(
                dias, { v -> dias = v.filter { it.isDigit() }.take(3); err.alEscribir("diasCredito") }, label = { Text("Días de crédito") }, placeholder = { Text("0 = contado") }, singleLine = true,
                isError = err.es("diasCredito"), supportingText = err.texto("diasCredito"),
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number), modifier = Modifier.fillMaxWidth(),
            )
        } else {
            OutlinedTextField(contacto, { contacto = it.take(60) }, label = { Text("Contacto") }, placeholder = { Text("Nombre del vendedor") }, singleLine = true, modifier = Modifier.fillMaxWidth())
            OutlinedTextField(telefono, { telefono = it.take(20) }, label = { Text("Teléfono") }, singleLine = true, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Phone), modifier = Modifier.fillMaxWidth())
            OutlinedTextField(nota, { nota = it.take(200) }, label = { Text("Nota") }, placeholder = { Text("Ej. Pasa los martes") }, singleLine = true, modifier = Modifier.fillMaxWidth())
            Row(verticalAlignment = Alignment.CenterVertically) {
                Checkbox(checked = activo, onCheckedChange = { activo = it })
                Text("Activo (aparece al registrar compras)")
            }
        }
    }
}
