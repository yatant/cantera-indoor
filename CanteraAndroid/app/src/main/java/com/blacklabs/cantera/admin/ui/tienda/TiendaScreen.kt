package com.blacklabs.cantera.admin.ui.tienda

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.AccountBalance
import androidx.compose.material.icons.filled.BarChart
import androidx.compose.material.icons.filled.Calculate
import androidx.compose.material.icons.filled.Payments
import androidx.compose.material.icons.filled.Inventory
import androidx.compose.material.icons.filled.LocalOffer
import androidx.compose.material.icons.filled.PointOfSale
import androidx.compose.material.icons.filled.ReceiptLong
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.PrimaryScrollableTabRow
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Tab
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.unit.dp
import com.blacklabs.cantera.admin.data.Usuario
import com.blacklabs.cantera.admin.ui.caja.CajaContenido
import com.blacklabs.cantera.admin.ui.components.AccountMenu
import com.blacklabs.cantera.admin.ui.theme.TeamNameStyle

/** Pestañas de la sección Tienda. Los administradores ven todas; el cajero solo la caja. */
enum class PestanaTienda(val label: String, val icon: ImageVector) {
    Caja("Caja", Icons.Default.PointOfSale),
    Estadisticas("Estadísticas", Icons.Default.BarChart),
    Ventas("Ventas", Icons.Default.ReceiptLong),
    Cortes("Cortes", Icons.Default.Calculate),
    Gastos("Gastos", Icons.Default.Payments),
    /** Estado de resultados: todo lo que entró (tienda, cuotas, rentas, escuelita) menos costos y gastos. */
    Resultados("Resultados", Icons.Default.AccountBalance),
    Catalogo("Catálogo", Icons.Default.LocalOffer),
    Inventario("Inventario", Icons.Default.Inventory),
}

/**
 * Punto de venta: caja para cobrar y, para administradores, lo mismo que la web /pos
 * (estadísticas, ventas, catálogo e inventario). Ver POS.md en la raíz del repo.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun TiendaScreen(usuario: Usuario, onLogout: () -> Unit) {
    val pestanas = if (usuario.esAdmin) PestanaTienda.entries else listOf(PestanaTienda.Caja)
    var guardada by rememberSaveable { mutableStateOf(PestanaTienda.Caja) }
    val pestana = guardada.takeIf { it in pestanas } ?: pestanas.first()
    val snackbar = remember { SnackbarHostState() }

    Scaffold(
        snackbarHost = { SnackbarHost(snackbar) },
        topBar = {
            Column {
                TopAppBar(
                    title = {
                        Text(if (pestanas.size > 1) "TIENDA" else "CAJA", style = MaterialTheme.typography.titleLarge.merge(TeamNameStyle))
                    },
                    actions = { AccountMenu(onLogout) },
                )
                if (pestanas.size > 1) {
                    PrimaryScrollableTabRow(selectedTabIndex = pestanas.indexOf(pestana), edgePadding = 8.dp) {
                        pestanas.forEach { p ->
                            Tab(
                                selected = p == pestana,
                                onClick = { guardada = p },
                                text = { Text(p.label) },
                                icon = { Icon(p.icon, null) },
                            )
                        }
                    }
                }
            }
        },
    ) { padding ->
        val mod = Modifier.fillMaxSize().padding(padding)
        when (pestana) {
            PestanaTienda.Caja -> CajaContenido(usuario, snackbar, mod)
            PestanaTienda.Estadisticas -> EstadisticasContenido(mod)
            PestanaTienda.Ventas -> VentasContenido(usuario, snackbar, mod)
            PestanaTienda.Cortes -> CortesContenido(mod)
            PestanaTienda.Gastos -> GastosContenido(usuario, snackbar, mod)
            PestanaTienda.Resultados -> ResultadosContenido(mod)
            PestanaTienda.Catalogo -> CatalogoContenido(usuario, snackbar, mod)
            PestanaTienda.Inventario -> InventarioContenido(usuario, snackbar, mod)
        }
    }
}
