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
import androidx.compose.material.icons.filled.LocalShipping
import androidx.compose.material.icons.filled.Storefront
import androidx.compose.material.icons.filled.Store
import androidx.compose.material.icons.filled.PointOfSale
import androidx.compose.material.icons.automirrored.filled.ReceiptLong
import androidx.compose.material3.ExperimentalMaterial3Api
import com.blacklabs.cantera.admin.ui.components.PestanasPildora
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import com.blacklabs.cantera.admin.data.Usuario
import com.blacklabs.cantera.admin.ui.caja.CajaContenido
import com.blacklabs.cantera.admin.ui.components.AccountMenu
import com.blacklabs.cantera.admin.ui.components.BarraSuperior
import com.blacklabs.cantera.admin.ui.components.SeparadorBarra
import androidx.compose.runtime.getValue
import androidx.compose.runtime.setValue

/** Pestañas de la sección Tienda. Los administradores ven todas; el cajero solo la caja. */
enum class PestanaTienda(val label: String, val icon: ImageVector) {
    Caja("Caja", Icons.Default.PointOfSale),
    Estadisticas("Estadísticas", Icons.Default.BarChart),
    Ventas("Ventas", Icons.AutoMirrored.Filled.ReceiptLong),
    Cortes("Cortes", Icons.Default.Calculate),
    Gastos("Gastos", Icons.Default.Payments),
    /** Estado de resultados: todo lo que entró (tienda, cuotas, rentas, escuelita) menos costos y gastos. */
    Resultados("Resultados", Icons.Default.AccountBalance),
    Catalogo("Catálogo", Icons.Default.LocalOffer),
    Inventario("Inventario", Icons.Default.Inventory),
    /** Compras a proveedores (suben el stock) y cuentas por pagar. */
    Compras("Compras", Icons.Default.LocalShipping),
    Proveedores("Proveedores", Icons.Default.Storefront),
    /** Puntos de venta: cada uno con su stock y su caja; los productos se comparten. */
    Puntos("Puntos", Icons.Default.Store),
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
                BarraSuperior(titulo = if (pestanas.size > 1) "Tienda" else "Caja") { AccountMenu(onLogout) }
                if (pestanas.size > 1) {
                    PestanasPildora(
                        opciones = pestanas,
                        seleccionada = pestana,
                        onSelect = { guardada = it },
                        etiqueta = { it.label },
                        icono = { it.icon },
                    )
                    SeparadorBarra()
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
            PestanaTienda.Compras -> ComprasContenido(usuario, snackbar, mod)
            PestanaTienda.Proveedores -> ProveedoresContenido(usuario, snackbar, mod)
            PestanaTienda.Puntos -> PuntosContenido(usuario, snackbar, mod)
        }
    }
}
