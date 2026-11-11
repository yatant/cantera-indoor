package com.blacklabs.cantera.admin.ui.components

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Inventory2
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import coil3.compose.AsyncImage

/**
 * Foto de un producto del catálogo. Sin foto, o si no carga (sin internet y sin copia en caché),
 * muestra el ícono de producto en su lugar. Fondo blanco: las fotos de empaques vienen sobre blanco.
 */
@Composable
fun ImagenProducto(url: String, size: Dp, modifier: Modifier = Modifier) {
    var fallo by remember(url) { mutableStateOf(false) }
    val forma = MaterialTheme.shapes.small
    Box(
        modifier.size(size).clip(forma)
            .background(if (url.isNotBlank() && !fallo) Color.White else MaterialTheme.colorScheme.surfaceContainerHighest),
        contentAlignment = Alignment.Center,
    ) {
        if (url.isBlank() || fallo) {
            Icon(Icons.Default.Inventory2, null, tint = MaterialTheme.colorScheme.onSurfaceVariant, modifier = Modifier.size(size * 0.5f))
        } else {
            AsyncImage(
                model = url,
                contentDescription = null,
                contentScale = ContentScale.Fit,
                onError = { fallo = true },
                modifier = Modifier.fillMaxSize().padding(2.dp),
            )
        }
    }
}
