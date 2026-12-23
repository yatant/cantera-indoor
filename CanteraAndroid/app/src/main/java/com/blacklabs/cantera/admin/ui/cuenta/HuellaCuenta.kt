package com.blacklabs.cantera.admin.ui.cuenta

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.selection.toggleable
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Fingerprint
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.dp
import com.blacklabs.cantera.admin.ui.components.rememberErrorCampo

/** Interruptor «Entrar con huella» de Cuenta → Seguridad (solo Android: ver BEST_PRACTICES.md → 5.1). */
@Composable
internal fun InterruptorHuella(activa: Boolean, onCambiar: (Boolean) -> Unit) {
    Row(
        Modifier.fillMaxWidth().heightIn(min = 48.dp).toggleable(activa, role = Role.Switch, onValueChange = onCambiar),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Icon(Icons.Default.Fingerprint, null, tint = MaterialTheme.colorScheme.onSurfaceVariant)
        Column(Modifier.weight(1f)) {
            Text("Entrar con huella", style = MaterialTheme.typography.bodyLarge)
            Text(
                "Cualquier huella registrada en este teléfono podrá abrir tu cuenta.",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
        }
        Switch(checked = activa, onCheckedChange = null)
    }
}

/** Pide la contraseña para activar la huella: se confirma con Firebase antes de guardarla cifrada. */
@Composable
internal fun ActivarHuellaDialog(op: Operacion, onActivar: (String) -> Unit, onDismiss: () -> Unit) {
    // Sin rememberSaveable: la contraseña no debe quedar en el estado guardado de la app
    var password by remember { mutableStateOf("") }
    var ver by remember { mutableStateOf(false) }
    val err = rememberErrorCampo(op.error, "password")
    AlertDialog(
        onDismissRequest = { if (!op.guardando) onDismiss() },
        icon = { Icon(Icons.Default.Fingerprint, null) },
        title = { Text("Entrar con huella") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Text("Confirma tu contraseña. La próxima vez que inicies sesión en este teléfono bastará tu huella.")
                CampoPassword(password, { password = it }, "Contraseña", ver, onVer = { ver = !ver }, err = err, campo = "password")
                ErrorTexto(err)
            }
        },
        confirmButton = {
            TextButton(onClick = { err.alEnviar(); onActivar(password) }, enabled = !op.guardando) {
                Text(if (op.guardando) "Activando…" else "Activar")
            }
        },
        dismissButton = { TextButton(onClick = onDismiss, enabled = !op.guardando) { Text("Cancelar") } },
    )
}
