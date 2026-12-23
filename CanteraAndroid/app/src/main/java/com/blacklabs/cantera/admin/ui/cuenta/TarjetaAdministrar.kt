package com.blacklabs.cantera.admin.ui.cuenta

import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import com.blacklabs.cantera.admin.ui.components.SectionCard

/** Tarjeta de Cuenta con una explicación corta y un botón que abre lo que se administra (patrocinadores, claves). */
@Composable
internal fun TarjetaAdministrar(titulo: String, texto: String, boton: String, onClick: () -> Unit) {
    SectionCard(title = titulo) {
        Text(texto, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        FilledTonalButton(onClick = onClick, modifier = Modifier.fillMaxWidth()) { Text(boton) }
    }
}
