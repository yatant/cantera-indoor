package com.blacklabs.cantera.admin.ui.tienda

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.AccountBalance
import androidx.compose.material.icons.filled.AttachMoney
import androidx.compose.material.icons.filled.Inventory2
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material.icons.filled.ShoppingCart
import androidx.compose.material.icons.filled.BarChart
import androidx.compose.material.icons.filled.Speed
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

/**
 * Grupos de pestañas de Tienda: arriba los grupos y debajo las pestañas del grupo abierto, para no tener
 * once pestañas en una fila. Mismo orden que `grupos` de la sección tienda en public/js/admin/comun/marco.js.
 * [soloIcono]: sale solo con el icono (Ajustes, el engrane).
 */
enum class GrupoTienda(val label: String, val icon: ImageVector, val soloIcono: Boolean = false) {
    Vender("Vender", Icons.Default.ShoppingCart),
    Productos("Productos", Icons.Default.Inventory2),
    Dinero("Dinero", Icons.Default.AttachMoney),
    Ajustes("Ajustes", Icons.Default.Settings, soloIcono = true),
}

/** Pestañas de la sección Tienda, en el orden de sus grupos. Los administradores ven todas; el cajero solo la caja. */
enum class PestanaTienda(val label: String, val icon: ImageVector, val grupo: GrupoTienda) {
    Caja("Caja", Icons.Default.PointOfSale, GrupoTienda.Vender),
    Ventas("Ventas", Icons.AutoMirrored.Filled.ReceiptLong, GrupoTienda.Vender),
    Cortes("Cortes", Icons.Default.Calculate, GrupoTienda.Vender),
    Catalogo("Catálogo", Icons.Default.LocalOffer, GrupoTienda.Productos),
    Inventario("Inventario", Icons.Default.Inventory, GrupoTienda.Productos),
    /** Compras a proveedores (suben el stock) y cuentas por pagar. */
    Compras("Compras", Icons.Default.LocalShipping, GrupoTienda.Productos),
    Proveedores("Proveedores", Icons.Default.Storefront, GrupoTienda.Productos),
    /** El mes de un vistazo para el dueño: ingresos, utilidad, vs. el mes anterior, proyección y lo de hoy. */
    Tablero("Tablero", Icons.Default.Speed, GrupoTienda.Dinero),
    Estadisticas("Estadísticas", Icons.Default.BarChart, GrupoTienda.Dinero),
    /** Estado de resultados: todo lo que entró (tienda, cuotas, rentas, escuelita) menos costos y gastos. */
    Resultados("Resultados", Icons.Default.AccountBalance, GrupoTienda.Dinero),
    Gastos("Gastos", Icons.Default.Payments, GrupoTienda.Dinero),
    /** Puntos de venta: cada uno con su stock y su caja; los productos se comparten. */
    Puntos("Puntos", Icons.Default.Store, GrupoTienda.Ajustes),
}

/**
 * Grupos que se muestran (los que tienen alguna pestaña permitida) y pestañas de la segunda fila: las del grupo
 * de [actual], o ninguna si ese grupo tiene una sola. Espejo de agrupar() en public/js/admin/comun/grupos.js.
 */
fun agruparTienda(permitidas: List<PestanaTienda>, actual: PestanaTienda): Pair<List<GrupoTienda>, List<PestanaTienda>> {
    val grupos = GrupoTienda.entries.filter { g -> permitidas.any { it.grupo == g } }
    val delGrupo = permitidas.filter { it.grupo == actual.grupo }
    return grupos to (if (delGrupo.size > 1) delGrupo else emptyList())
}

/** Pestaña que abre [grupo]: la última que abriste en él ([recordadas]) o su primera. Igual que la web. */
fun pestanaDeGrupo(grupo: GrupoTienda, permitidas: List<PestanaTienda>, recordadas: Map<GrupoTienda, PestanaTienda>): PestanaTienda? {
    val delGrupo = permitidas.filter { it.grupo == grupo }
    return recordadas[grupo]?.takeIf { it in delGrupo } ?: delGrupo.firstOrNull()
}

/**
 * Punto de venta: caja para cobrar y, para administradores, lo mismo que la web /pos
 * (estadísticas, ventas, catálogo e inventario). Ver POS.md en la raíz del repo.
 */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun TiendaScreen(
    usuario: Usuario,
    onLogout: () -> Unit,
    /** Pestaña con la que abre (desde un acceso del Inicio); null: Caja. */
    pestanaInicial: PestanaTienda? = null,
) {
    val pestanas = if (usuario.esAdmin) PestanaTienda.entries else listOf(PestanaTienda.Caja)
    var guardada by rememberSaveable { mutableStateOf(pestanaInicial ?: PestanaTienda.Caja) }
    val pestana = guardada.takeIf { it in pestanas } ?: pestanas.first()
    // Última pestaña abierta en cada grupo (se guarda como «Grupo=Pestaña» para sobrevivir a girar la pantalla)
    var recordadasTexto by rememberSaveable { mutableStateOf(listOf<String>()) }
    val recordadas = recordadasTexto.mapNotNull { t ->
        val (g, p) = t.split('=').takeIf { it.size == 2 } ?: return@mapNotNull null
        runCatching { GrupoTienda.valueOf(g) to PestanaTienda.valueOf(p) }.getOrNull()
    }.toMap()
    fun abrir(p: PestanaTienda) {
        guardada = p
        recordadasTexto = (recordadas + (p.grupo to p)).map { (g, x) -> "${g.name}=${x.name}" }
    }
    val (grupos, delGrupo) = agruparTienda(pestanas, pestana)
    val snackbar = remember { SnackbarHostState() }

    Scaffold(
        snackbarHost = { SnackbarHost(snackbar) },
        topBar = {
            Column {
                BarraSuperior(titulo = if (pestanas.size > 1) "Tienda" else "Caja") { AccountMenu(onLogout) }
                if (pestanas.size > 1) {
                    PestanasPildora(
                        opciones = grupos,
                        seleccionada = pestana.grupo,
                        onSelect = { g -> pestanaDeGrupo(g, pestanas, recordadas)?.let(::abrir) },
                        etiqueta = { it.label },
                        icono = { it.icon },
                        soloIcono = { it.soloIcono },
                    )
                    if (delGrupo.isNotEmpty()) {
                        PestanasPildora(
                            opciones = delGrupo,
                            seleccionada = pestana,
                            onSelect = ::abrir,
                            etiqueta = { it.label },
                            icono = { it.icon },
                            compacta = true,
                        )
                    }
                    SeparadorBarra()
                }
            }
        },
    ) { padding ->
        val mod = Modifier.fillMaxSize().padding(padding)
        when (pestana) {
            PestanaTienda.Caja -> CajaContenido(usuario, snackbar, mod)
            PestanaTienda.Tablero -> TableroContenido(mod, onIr = { p -> if (p in pestanas) abrir(p) })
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
