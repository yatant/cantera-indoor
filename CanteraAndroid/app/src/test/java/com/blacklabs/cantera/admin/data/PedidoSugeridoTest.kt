package com.blacklabs.cantera.admin.data

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.LocalDate

/** Mismos casos que scripts/pedido.test.mjs (public/js/admin/tienda/pedido-calc.js). Si cambias uno, cambia el otro. */
class PedidoSugeridoTest {

    private fun compra(proveedor: String, fecha: String, estado: EstadoCompra, vararg productos: String) = Compra(
        id = fecha, proveedorId = proveedor, proveedorNombre = proveedor, items = productos.map { ItemCompra(it, it, 1, 100) },
        totalCent = 100, dia = fecha.take(10), fechaLocal = fecha, credito = false, vence = "", pagadoCent = 0, estado = estado,
    )

    private val productos = listOf(
        // 88 en 44 días = 2 al día; 14 días = 28, + mínimo 6 = 34; hay 10 → 24
        Producto("coca", "Coca", costoCent = 1200, stockMinimo = 6, existencias = mapOf("principal" to 10L)),
        // 10 en 44 días; 14 días = 3.18 → 4, + mínimo 0; hay 4 → nada
        Producto("papas", "Papas", costoCent = 900, stockMinimo = 0, existencias = mapOf("principal" to 4L)),
        // No se vende, pero está bajo el mínimo (2 puntos × 3 = 6; hay 1 entre los dos) → 5
        Producto("agua", "Agua", costoCent = 500, stockMinimo = 3, existencias = mapOf("principal" to 1L, "cancha" to 0L)),
        // Inactivo: nunca se sugiere
        Producto("vieja", "Vieja", costoCent = 100, stockMinimo = 10, activo = false),
        // De antes de los puntos (solo stock) y con stock negativo: 2 al día × 14 = 28 − (−2) = 30
        Producto("chicle", "Chicle", costoCent = 200, stockMinimo = 0, stock = -2),
    )
    private val ventas = PedidoSugerido.Ventas(mapOf("coca" to 88L, "papas" to 10L, "chicle" to 88L), 44)

    @Test
    fun `meses que se leen, el anterior y el actual, tambien en enero`() {
        assertEquals(listOf("2026-10", "2026-11"), PedidoSugerido.meses(LocalDate.parse("2026-11-13")))
        assertEquals(listOf("2026-12", "2027-01"), PedidoSugerido.meses(LocalDate.parse("2027-01-02")))
    }

    @Test
    fun `ventas y dias, el mes actual cuenta hasta hoy y un mes sin resumen no cuenta`() {
        val r = PedidoSugerido.ventas(
            listOf(
                "2026-10" to mapOf("coca" to mapOf("unidades" to 62L), "papas" to mapOf("unidades" to 10L)),
                "2026-11" to mapOf("coca" to mapOf("unidades" to 26L), "agua" to mapOf("unidades" to 0L)),
            ),
            LocalDate.parse("2026-11-13"),
        )
        assertEquals(PedidoSugerido.Ventas(mapOf("coca" to 88L, "papas" to 10L), 44), r)
        assertEquals(
            PedidoSugerido.Ventas(mapOf("coca" to 5L), 5),
            PedidoSugerido.ventas(listOf("2026-11" to mapOf("coca" to mapOf("unidades" to 5L))), LocalDate.parse("2026-11-05")),
        )
        assertEquals(PedidoSugerido.Ventas(emptyMap(), 0), PedidoSugerido.ventas(emptyList(), LocalDate.parse("2026-11-05")))
    }

    @Test
    fun `ultimo proveedor de cada producto, sin compras canceladas`() {
        val compras = listOf(
            compra("b", "2026-11-10T10:00", EstadoCompra.Pagada, "coca"),
            compra("a", "2026-11-01T10:00", EstadoCompra.Pendiente, "coca", "papas"),
            compra("c", "2026-11-12T10:00", EstadoCompra.Cancelada, "papas"),
        )
        assertEquals(mapOf("coca" to "b", "papas" to "a"), PedidoSugerido.ultimoProveedor(compras))
    }

    @Test
    fun `sugiere lo que falta para cubrir los dias mas el minimo de cada punto`() {
        val l = PedidoSugerido.calcular(productos, ventas, diasCobertura = 14, numPuntos = 2)
        val porId = l.associateBy { it.productoId }
        // Con 2 puntos el mínimo de la coca es 12: 28 + 12 − 10 = 30
        assertEquals(30L, porId.getValue("coca").cantidad)
        assertEquals(12L, porId.getValue("coca").minimo)
        assertEquals(20L, porId.getValue("coca").porDiaDecimas)
        assertEquals(5L, porId.getValue("coca").alcanzaDias)
        assertEquals(36000L, porId.getValue("coca").subtotalCent)
        assertEquals(5L, porId.getValue("agua").cantidad)
        assertNull(porId.getValue("agua").alcanzaDias)
        assertEquals(30L, porId.getValue("chicle").cantidad)
        assertEquals(0L, porId.getValue("chicle").alcanzaDias)
        assertNull(porId["papas"])
        assertNull(porId["vieja"])
        // Orden: lo que se acaba antes primero; lo que no se vende al final
        assertEquals(listOf("chicle", "coca", "agua"), l.map { it.productoId })
        assertEquals(30L * 1200 + 5 * 500 + 30 * 200, PedidoSugerido.total(l))
    }

    @Test
    fun `con un punto y cobertura de 7 dias`() {
        val porId = PedidoSugerido.calcular(productos, ventas, diasCobertura = 7, numPuntos = 1).associateBy { it.productoId }
        // 88 × 7 / 44 = 14 exacto; + 6 − 10 = 10
        assertEquals(10L, porId.getValue("coca").cantidad)
        assertEquals(2L, porId.getValue("agua").cantidad)
    }

    @Test
    fun `los del proveedor elegido van primero`() {
        val l = PedidoSugerido.calcular(productos, ventas, ultimoProveedor = mapOf("agua" to "p1", "coca" to "p2"), proveedorId = "p1")
        assertEquals(listOf("agua", "chicle", "coca"), l.map { it.productoId })
        assertTrue(l[0].delProveedor)
        assertEquals("p2", l[2].proveedorId)
        assertFalse(l[2].delProveedor)
    }

    @Test
    fun `sin ventas registradas solo cuenta el minimo, la cobertura se limita a 1 a 90 dias`() {
        val l = PedidoSugerido.calcular(productos, PedidoSugerido.Ventas(emptyMap(), 0))
        // Ninguno se vende: van por nombre
        assertEquals(listOf("agua" to 2L, "chicle" to 2L), l.map { it.productoId to it.cantidad })
        assertEquals(180L + 6 - 10, PedidoSugerido.calcular(listOf(productos[0]), ventas, diasCobertura = 500)[0].cantidad)
        assertEquals(24L, PedidoSugerido.calcular(listOf(productos[0]), ventas, diasCobertura = 0)[0].cantidad)
    }

    @Test
    fun `urgentes - lo que no llega a una semana con lo que hay`() {
        assertEquals(7L, PedidoSugerido.DIAS_URGENTE)
        fun r(alcanza: Long?) = PedidoSugerido.Renglon("p", "P", 0, 0, 0, 0, alcanza, 1, 0, "", false)
        assertEquals(true, PedidoSugerido.urgente(r(0)))
        assertEquals(true, PedidoSugerido.urgente(r(6)))
        assertEquals(false, PedidoSugerido.urgente(r(7)))
        assertEquals(false, PedidoSugerido.urgente(r(null))) // no se vende
        assertEquals(2, PedidoSugerido.cuantosUrgentes(listOf(r(2), r(10), r(null), r(6))))
        assertEquals(0, PedidoSugerido.cuantosUrgentes(emptyList()))
    }
}
