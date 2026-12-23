package com.blacklabs.cantera.admin.ui.transmision

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ContentPaste
import androidx.compose.material.icons.filled.Visibility
import androidx.compose.material.icons.filled.VisibilityOff
import androidx.compose.material.icons.filled.Warning
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalClipboardManager
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.unit.dp
import com.blacklabs.cantera.admin.data.ConfigTransmision
import com.blacklabs.cantera.admin.domain.EquipoTransmision
import com.blacklabs.cantera.admin.domain.Transmision
import com.blacklabs.cantera.admin.ui.components.ControlSegmentado

/**
 * Sección «Segundo destino» de la configuración: mandar el mismo video también a otro lugar. Al prenderla sale
 * un aviso importante del gasto (doble de internet y más batería). No se cambia mientras se transmite
 * ([puedeCambiar] falso).
 */
@Composable
internal fun SegundoDestino(
    config: ConfigTransmision,
    error: Transmision.ErrorConfig?,
    puedeCambiar: Boolean,
    cambiar: (ConfigTransmision) -> Unit,
) {
    var verClave by remember { mutableStateOf(false) }
    val portapapeles = LocalClipboardManager.current
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Row(
            Modifier.fillMaxWidth().heightIn(min = 48.dp)
                .toggleable(config.conSegundo, enabled = puedeCambiar, role = Role.Switch) { cambiar(config.copy(conSegundo = it)) },
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text("Mandar también a otro lugar", Modifier.weight(1f), style = MaterialTheme.typography.bodyLarge)
            Switch(checked = config.conSegundo, onCheckedChange = null, enabled = puedeCambiar)
        }
        if (!puedeCambiar) {
            Text(
                "Los destinos no se cambian mientras transmites.",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
        if (!config.conSegundo) return@Column
        AvisoImportante(EquipoTransmision.avisoDosDestinos(config.calidad))
        ControlSegmentado(
            opciones = Transmision.Destino.entries,
            seleccionada = config.destino2,
            onSelect = { if (puedeCambiar) cambiar(config.copy(destino2 = it)) },
            etiqueta = { it.etiqueta },
            modifier = Modifier.fillMaxWidth(),
        )
        val otro = config.destino2 == Transmision.Destino.Otro
        if (otro) {
            OutlinedTextField(
                value = config.servidor2,
                onValueChange = { cambiar(config.copy(servidor2 = it)) },
                enabled = puedeCambiar,
                label = { Text("Servidor del segundo destino") },
                placeholder = { Text("rtmp://…") },
                singleLine = true,
                isError = error?.campo == EquipoTransmision.CAMPO_SERVIDOR_2,
                supportingText = error?.takeIf { it.campo == EquipoTransmision.CAMPO_SERVIDOR_2 }?.let { e -> { Text(e.mensaje) } },
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Uri),
                modifier = Modifier.fillMaxWidth(),
            )
        }
        OutlinedTextField(
            value = config.clave2,
            onValueChange = { cambiar(config.copy(clave2 = it)) },
            enabled = puedeCambiar,
            label = { Text(if (otro) "Clave (opcional)" else "Clave de ${config.destino2.etiqueta}") },
            singleLine = true,
            visualTransformation = if (verClave) VisualTransformation.None else PasswordVisualTransformation(),
            isError = error?.campo == EquipoTransmision.CAMPO_CLAVE_2,
            supportingText = error?.takeIf { it.campo == EquipoTransmision.CAMPO_CLAVE_2 }?.let { e -> { Text(e.mensaje) } }
                ?: { Text("Se guarda solo en este teléfono") },
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password),
            trailingIcon = {
                Row {
                    IconButton(
                        onClick = { portapapeles.getText()?.text?.let { cambiar(config.copy(clave2 = it.trim())) } },
                        enabled = puedeCambiar,
                    ) {
                        Icon(Icons.Default.ContentPaste, contentDescription = "Pegar clave del segundo destino")
                    }
                    IconButton(onClick = { verClave = !verClave }) {
                        Icon(
                            if (verClave) Icons.Default.VisibilityOff else Icons.Default.Visibility,
                            contentDescription = if (verClave) "Ocultar clave" else "Mostrar clave",
                        )
                    }
                }
            },
            modifier = Modifier.fillMaxWidth(),
        )
    }
}

/** Recuadro de aviso importante: ícono de advertencia, título en negritas y el texto. */
@Composable
private fun AvisoImportante(texto: String) {
    Surface(
        color = MaterialTheme.colorScheme.errorContainer,
        contentColor = MaterialTheme.colorScheme.onErrorContainer,
        shape = RoundedCornerShape(14.dp),
        modifier = Modifier.fillMaxWidth(),
    ) {
        Row(Modifier.padding(12.dp), verticalAlignment = Alignment.Top) {
            Icon(Icons.Default.Warning, null, Modifier.size(22.dp))
            Column(Modifier.padding(start = 10.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text("Importante", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                Text(texto, style = MaterialTheme.typography.bodyMedium)
            }
        }
    }
}
