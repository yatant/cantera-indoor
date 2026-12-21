package com.blacklabs.cantera.admin.ui.cuenta

import androidx.compose.foundation.layout.fillMaxWidth
import com.blacklabs.cantera.admin.ui.components.Dibujo
import com.blacklabs.cantera.admin.ui.components.Ilustracion
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import com.blacklabs.cantera.admin.ui.components.BotonTema
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Block
import com.blacklabs.cantera.admin.ui.components.Button
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.blacklabs.cantera.admin.ui.Sesion

/** La cuenta existe pero no tiene rol o está desactivada. */
@Composable
fun SinAccesoScreen(sesion: Sesion.SinAcceso, onReintentar: () -> Unit, onLogout: () -> Unit) = Box(Modifier.fillMaxSize()) {
    Column(
        Modifier.fillMaxSize().safeDrawingPadding().padding(32.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp, Alignment.CenterVertically),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        // Escudo con candado ilustrado (mismo dibujo que «Sin acceso» en el panel web)
        Ilustracion(Dibujo.Candado, Modifier.widthIn(max = 170.dp).fillMaxWidth())
        Text("SIN ACCESO", style = MaterialTheme.typography.headlineSmall)
        Text(sesion.email, style = MaterialTheme.typography.labelLarge, color = MaterialTheme.colorScheme.onSurfaceVariant)
        Text(
            sesion.motivo,
            style = MaterialTheme.typography.bodyMedium,
            textAlign = TextAlign.Center,
            modifier = Modifier.widthIn(max = 420.dp),
        )
        Button(onClick = onReintentar) { Text("Reintentar") }
        OutlinedButton(onClick = onLogout) { Text("Cerrar sesión") }
    }
    // Tema a la vista (espejo de .boton-tema en «Sin acceso» del panel web)
    BotonTema(Modifier.align(Alignment.TopEnd).safeDrawingPadding().padding(8.dp))
}
