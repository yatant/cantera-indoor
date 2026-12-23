package com.blacklabs.cantera.admin.ui.tienda

import com.blacklabs.cantera.admin.ui.components.FormularioVista
import com.blacklabs.cantera.admin.ui.components.TarjetaPrevia
import androidx.compose.material.icons.filled.Storefront
import com.blacklabs.cantera.admin.ui.components.rememberErrorCampo
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material3.AlertDialog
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
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.blacklabs.cantera.admin.data.Existencias
import com.blacklabs.cantera.admin.data.PuntoVenta
import com.blacklabs.cantera.admin.data.PuntosVenta
import com.blacklabs.cantera.admin.data.Usuario
import com.blacklabs.cantera.admin.data.dinero
import com.blacklabs.cantera.admin.ui.components.BotonFlotante
import com.blacklabs.cantera.admin.ui.components.MaxWidth
import com.blacklabs.cantera.admin.ui.components.Pill

// Puntos de venta (solo admin): cada uno tiene su stock y su caja; los productos y precios se comparten.
// Igual que public/admin/tienda/puntos.html. Ver POS.md → «Puntos de venta».

/** Lista de puntos de venta con su inventario a costo; alta, renombrar y desactivar (no se borran). */
@Composable
fun PuntosContenido(usuario: Usuario, snackbar: SnackbarHostState, modifier: Modifier = Modifier) {
    val vm = catalogoViewModel(usuario)
    val state by vm.state.collectAsStateWithLifecycle()
    var editar by remember { mutableStateOf<PuntoVenta?>(null) }

    LaunchedEffect(Unit) { vm.mensajes.collect { snackbar.showSnackbar(it) } }

    Box(modifier.fillMaxSize()) {
        MaxWidth(max = 900.dp) {
            LazyColumn(
                contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 12.dp, bottom = 96.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                item {
                    Text(
                        "Cada punto de venta tiene su propio stock y su caja: el cajero elige el punto al abrir su turno. " +
                            "Los productos y sus precios son los mismos en todos.",
                        style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
                items(state.puntosTodos, key = { it.id }) { p -> Box(Modifier.animateItem()) {
                    val conStock = state.activos.count { Existencias.en(it, p.id) > 0 }
                    val valor = state.activos.sumOf { Existencias.en(it, p.id).coerceAtLeast(0) * it.costoCent }
                    ElevatedCard(onClick = { vm.limpiarError(); editar = p }, modifier = Modifier.fillMaxWidth()) {
                        Row(Modifier.padding(14.dp), verticalAlignment = Alignment.CenterVertically) {
                            Column(Modifier.weight(1f)) {
                                Row(verticalAlignment = Alignment.CenterVertically) {
                                    Text(p.nombre, style = MaterialTheme.typography.titleSmall)
                                    if (!p.activo) Pill("Inactivo", MaterialTheme.colorScheme.surfaceContainerHighest, MaterialTheme.colorScheme.onSurfaceVariant, Modifier.padding(start = 8.dp))
                                }
                                Text(
                                    "$conStock ${if (conStock == 1) "producto" else "productos"} con stock" +
                                        if (p.id == PuntosVenta.PRINCIPAL) " · aquí quedó el stock de antes" else "",
                                    style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant,
                                )
                            }
                            Column(horizontalAlignment = Alignment.End) {
                                Text(dinero(valor), style = MaterialTheme.typography.titleMedium)
                                Text("A COSTO", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            }
                        }
                    }
                } }
            }
        }
        BotonFlotante(
            onClick = { vm.limpiarError(); editar = PuntoVenta(id = "", nombre = "") },
            icon = { Icon(Icons.Default.Add, null) },
            text = { Text("Nuevo punto") },
            modifier = Modifier.align(Alignment.BottomEnd).padding(16.dp),
        )
    }

    editar?.let { p ->
        PuntoDialog(
            punto = p, guardando = state.op.guardando, error = state.op.error,
            onGuardar = { nuevo -> vm.guardarPunto(nuevo) { editar = null } },
            onDismiss = { editar = null },
        )
    }
}

@Composable
private fun PuntoDialog(punto: PuntoVenta, guardando: Boolean, error: String?, onGuardar: (PuntoVenta) -> Unit, onDismiss: () -> Unit) {
    val nuevo = punto.id.isEmpty()
    var nombre by rememberSaveable { mutableStateOf(punto.nombre) }
    var activo by rememberSaveable { mutableStateOf(punto.activo) }
    val err = rememberErrorCampo(error, "nombre")
    FormularioVista(
        titulo = if (nuevo) "Nuevo punto de venta" else "Editar punto de venta",
        onCerrar = onDismiss,
        onGuardar = { err.alEnviar(); onGuardar(punto.copy(nombre = nombre.trim(), activo = activo)) },
        error = err.pie,
        enviando = guardando,
        previa = {
            TarjetaPrevia(
                icono = Icons.Default.Storefront,
                titulo = nombre.trim().ifEmpty { "Nombre del punto" },
                vacio = nombre.isBlank(),
                detalle = when {
                    nuevo -> "Nuevo · empieza sin stock"
                    activo -> "Activo · se puede abrir turno"
                    else -> "Inactivo · no sale al abrir turno"
                },
            )
        },
    ) {
        OutlinedTextField(
            nombre, { nombre = it; err.alEscribir("nombre") }, label = { Text("Nombre") }, singleLine = true, placeholder = { Text("Barra cancha, Palapa…") },
            isError = err.es("nombre"), supportingText = err.texto("nombre"),
            keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Sentences), modifier = Modifier.fillMaxWidth(),
        )
        if (!nuevo) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Checkbox(activo, { activo = it })
                Text("Activo (se puede abrir turno ahí)")
            }
            Text(
                "Desactivarlo no borra su stock ni sus ventas; solo deja de salir al abrir turno.",
                style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        } else {
            Text(
                "Empieza sin stock: pásale mercancía con un traspaso en Inventario o con una compra.",
                style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
    }
}
