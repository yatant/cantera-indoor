package com.blacklabs.cantera.admin.ui.transmision

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Edit
import androidx.compose.material.icons.filled.Key
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.RadioButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.blacklabs.cantera.admin.data.ClaveGuardada
import com.blacklabs.cantera.admin.data.ClavesTransmision
import com.blacklabs.cantera.admin.data.ConfigTransmision

/**
 * Paso «¿Qué clave usas?» de [ConfigTransmisionDialog]: las claves que guardó el admin (con su descripción y la
 * clave casi toda oculta) y «Escribir otra clave» para pegarla a mano. Elegir una guardada pone su destino,
 * servidor y clave; pasar a escribir otra vacía la clave, para que la guardada nunca se vea en el campo.
 * [onAdministrar]: solo para el admin (agregar, cambiar o borrar las guardadas).
 */
@Composable
internal fun ElegirClave(
    config: ConfigTransmision,
    claves: List<ClaveGuardada>,
    onAdministrar: (() -> Unit)?,
    cambiar: (ConfigTransmision) -> Unit,
) {
    Column(Modifier.selectableGroup(), verticalArrangement = Arrangement.spacedBy(6.dp)) {
        claves.forEach { c ->
            Opcion(
                Icons.Default.Key, c.descripcion, ClavesTransmision.resumen(c),
                elegida = config.claveId == c.id,
            ) { cambiar(config.copy(claveId = c.id, destino = c.destino, servidor = c.servidor, clave = c.clave)) }
        }
        Opcion(Icons.Default.Edit, "Escribir otra clave", "Pégala a mano; se guarda solo para ti en este teléfono", elegida = config.claveId.isEmpty()) {
            if (config.claveId.isNotEmpty()) cambiar(config.copy(claveId = "", clave = ""))
        }
    }
    if (onAdministrar != null) {
        TextButton(onClick = onAdministrar) {
            Icon(Icons.Default.Settings, null, Modifier.size(18.dp))
            Spacer(Modifier.width(6.dp))
            Text(if (claves.isEmpty()) "Guardar claves para todos" else "Administrar claves guardadas")
        }
    }
}

/** Renglón elegible con radio: icono, título y detalle. */
@Composable
private fun Opcion(icono: ImageVector, titulo: String, detalle: String, elegida: Boolean, onClick: () -> Unit) {
    val colores = MaterialTheme.colorScheme
    Surface(
        color = if (elegida) colores.secondaryContainer else colores.surfaceContainerHigh,
        shape = RoundedCornerShape(14.dp),
        modifier = Modifier.fillMaxWidth().selectable(elegida, role = Role.RadioButton, onClick = onClick),
    ) {
        Row(Modifier.heightIn(min = 56.dp).padding(horizontal = 12.dp, vertical = 8.dp), verticalAlignment = Alignment.CenterVertically) {
            Icon(icono, null, Modifier.size(22.dp), tint = if (elegida) colores.onSecondaryContainer else colores.onSurfaceVariant)
            Column(Modifier.weight(1f).padding(horizontal = 12.dp)) {
                Text(titulo, style = MaterialTheme.typography.bodyLarge, fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                Text(detalle, style = MaterialTheme.typography.bodySmall, color = colores.onSurfaceVariant, maxLines = 2)
            }
            RadioButton(selected = elegida, onClick = null)
        }
    }
}
