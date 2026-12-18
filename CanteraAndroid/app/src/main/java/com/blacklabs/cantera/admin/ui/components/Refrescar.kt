package com.blacklabs.cantera.admin.ui.components

import androidx.compose.foundation.layout.BoxScope
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import kotlinx.coroutines.delay

/**
 * Deslizar hacia abajo para volver a leer los datos. Solo en pantallas que leen una vez (Estadísticas, Ventas,
 * Resultados, Ocupación); las que escuchan Firestore en vivo ya se actualizan solas.
 * La ruedita sale solo cuando el usuario desliza (no en la carga inicial) y se va cuando [cargando] vuelve a false.
 * Espejo en la web: el botón «Actualizar» de esas mismas páginas.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun RefrescarAlDeslizar(
    cargando: Boolean,
    onRefrescar: () -> Unit,
    modifier: Modifier = Modifier,
    content: @Composable BoxScope.() -> Unit,
) {
    var pedido by remember { mutableStateOf(false) }
    LaunchedEffect(pedido, cargando) {
        // Margen para que el ViewModel alcance a marcar [cargando] antes de quitar la ruedita
        if (pedido && !cargando) {
            delay(400)
            pedido = false
        }
    }
    PullToRefreshBox(
        isRefreshing = pedido,
        onRefresh = { pedido = true; onRefrescar() },
        modifier = modifier,
        content = content,
    )
}
