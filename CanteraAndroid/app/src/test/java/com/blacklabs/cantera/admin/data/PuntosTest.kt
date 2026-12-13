package com.blacklabs.cantera.admin.data

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** Mismos casos que scripts/puntos.test.mjs (public/js/admin/tienda/puntos-calc.js). Si cambias uno, cambia el otro. */
class PuntosTest {

    private val puntos = listOf(PuntoVenta("cancha", "Barra cancha"), PuntoVenta("alberca", "Alberca", activo = false))
    private fun prod(stock: Long = 0, existencias: Map<String, Long>? = null, minimo: Long = 0) =
        Producto(id = "p", nombre = "Agua", stock = stock, existencias = existencias, stockMinimo = minimo)

    @Test
    fun `el principal siempre esta y va primero, los demas por nombre`() {
        assertEquals(listOf("principal", "cancha"), PuntosVenta.disponibles(puntos).map { it.id })
        assertEquals(listOf("principal", "alberca", "cancha"), PuntosVenta.disponibles(puntos, inactivos = true).map { it.id })
        assertEquals(listOf("Principal"), PuntosVenta.disponibles(emptyList()).map { it.nombre })
        val renombrado = listOf(PuntoVenta("principal", "Tienda")) + puntos
        assertEquals("Tienda", PuntosVenta.disponibles(renombrado).first().nombre)
        assertEquals(emptyList<String>(), PuntosVenta.disponibles(listOf(PuntoVenta("principal", "Tienda", activo = false))).map { it.id })
    }

    @Test
    fun `nombre de un punto, tambien de uno desactivado o que ya no existe`() {
        assertEquals("Alberca", PuntosVenta.nombre(puntos, "alberca"))
        assertEquals("Principal", PuntosVenta.nombre(puntos, null))
        assertEquals("x", PuntosVenta.nombre(puntos, "x"))
    }

    @Test
    fun `validar el nombre de un punto`() {
        assertEquals("Escribe el nombre del punto de venta.", PuntosVenta.error("  ", puntos))
        assertEquals("Ya hay un punto de venta con ese nombre.", PuntosVenta.error("barra CANCHA", puntos))
        assertNull(PuntosVenta.error("Barra cancha", puntos, "cancha"))
        assertEquals("Ya hay un punto de venta con ese nombre.", PuntosVenta.error("principal", puntos))
        assertTrue(PuntosVenta.error("x".repeat(41), puntos)!!.contains("muy largo"))
        assertNull(PuntosVenta.error("Palapa", puntos))
    }

    @Test
    fun `siempre queda al menos un punto activo`() {
        assertNull(PuntosVenta.errorDesactivar(puntos, "cancha"))
        assertEquals("Debe quedar al menos un punto de venta activo.", PuntosVenta.errorDesactivar(listOf(PuntoVenta("principal", "Principal")), "principal"))
        assertEquals(
            "Debe quedar al menos un punto de venta activo.",
            PuntosVenta.errorDesactivar(listOf(PuntoVenta("principal", "P", activo = false), PuntoVenta("cancha", "C")), "cancha"),
        )
    }

    @Test
    fun `un producto de antes tiene todo su stock en el principal`() {
        val viejo = prod(stock = 12)
        assertTrue(viejo.deAntes)
        assertEquals(mapOf("principal" to 12L), Existencias.de(viejo))
        assertEquals(12L, Existencias.en(viejo, PuntosVenta.PRINCIPAL))
        assertEquals(0L, Existencias.en(viejo, "cancha"))
        assertEquals(12L, Existencias.total(viejo))
    }

    @Test
    fun `con existencias, el stock viejo ya no cuenta`() {
        val p = productoFrom("p", mapOf("stock" to 99L, "existencias" to mapOf("principal" to 3L, "cancha" to 5L), "stockMinimo" to 4L))
        assertFalse(p.deAntes)
        assertEquals(5L, Existencias.en(p, "cancha"))
        assertEquals(0L, Existencias.en(p, "alberca"))
        assertEquals(8L, Existencias.total(p))
        assertEquals(8L, p.stock)
        assertEquals(3L, p.enPunto("principal").stock)
        assertEquals(mapOf("principal" to 3L, "cancha" to 5L, "alberca" to 2L), Existencias.con(p, "alberca", 2))
    }

    @Test
    fun `la caja usa incremento si el producto ya tiene existencias`() {
        assertEquals(
            Existencias.Cambios(emptyMap(), mapOf("existencias.cancha" to -2L)),
            Existencias.cambiosVenta(prod(existencias = mapOf("cancha" to 5L)), "cancha", 2),
        )
    }

    @Test
    fun `la caja escribe valores fijos en un producto de antes`() {
        assertEquals(Existencias.Cambios(mapOf("existencias.principal" to 7L), emptyMap()), Existencias.cambiosVenta(prod(stock = 10), "principal", 3))
        assertEquals(
            Existencias.Cambios(mapOf("existencias.principal" to 10L, "existencias.cancha" to -3L), emptyMap()),
            Existencias.cambiosVenta(prod(stock = 10), "cancha", 3),
        )
    }

    @Test
    fun `la copia con el stock de un punto escribe igual que el producto original`() {
        val copia = prod(stock = 10).enPunto("cancha")
        assertEquals(0L, copia.stock)
        assertTrue(copia.deAntes)
        assertEquals(
            Existencias.Cambios(mapOf("existencias.principal" to 10L, "existencias.cancha" to -3L), emptyMap()),
            Existencias.cambiosVenta(copia, "cancha", 3),
        )
        assertEquals(10L, Existencias.total(copia))
        val nuevo = prod(existencias = mapOf("cancha" to 4L)).enPunto("principal")
        assertFalse(nuevo.deAntes)
        assertEquals(Existencias.Cambios(emptyMap(), mapOf("existencias.cancha" to -1L)), Existencias.cambiosVenta(nuevo, "cancha", 1))
    }

    @Test
    fun `cambio de stock de cada tipo de movimiento`() {
        assertEquals(5L, Existencias.delta(TipoMovimiento.Entrada, 5, 2))
        assertEquals(5L, Existencias.delta(TipoMovimiento.TraspasoEntrada, 5, 2))
        assertEquals(-5L, Existencias.delta(TipoMovimiento.Merma, 5, 2))
        assertEquals(-5L, Existencias.delta(TipoMovimiento.TraspasoSalida, 5, 9))
        assertEquals(3L, Existencias.delta(TipoMovimiento.Ajuste, 5, 2))
    }

    @Test
    fun `validar un traspaso`() {
        fun e(origen: String? = "principal", destino: String? = "cancha", cantidad: Long? = 3, disponible: Long = 5) =
            Existencias.errorTraspaso(origen, destino, cantidad, disponible, "Principal")
        assertNull(e())
        assertEquals("El punto de origen y el de destino deben ser distintos.", e(destino = "principal"))
        assertEquals("Escribe cuántas piezas pasan (un número entero).", e(cantidad = 0))
        assertEquals("En Principal solo hay 5 piezas.", e(cantidad = 6))
        assertEquals("En Principal solo hay 1 pieza.", e(cantidad = 2, disponible = 1))
        assertEquals("Elige de qué punto sale y a cuál entra.", e(destino = ""))
    }

    @Test
    fun `limpiar el texto de una categoria`() {
        assertEquals("Hielo y agua", Categorias.limpiar("  hielo   y  agua "))
        assertEquals("", Categorias.limpiar(""))
        assertEquals(40, Categorias.limpiar("x".repeat(50)).length)
    }

    @Test
    fun `sin lista guardada se usan las categorias base, mas las de los productos`() {
        assertEquals(listOf("Artículos deportivos", "Bebidas", "Botanas", "Comida", "Dulces"), Categorias.unir(null))
        val productos = listOf("Ropa", SIN_CATEGORIA, "BEBIDAS").map { Producto(id = it, nombre = it, categoria = it) }
        assertEquals(listOf("Bebidas", "Hielo", "Ropa"), Categorias.unir(listOf("Bebidas", "bebidas ", "Hielo"), productos))
    }

    @Test
    fun `al guardar se reutiliza la categoria que ya existe`() {
        val lista = listOf("Artículos deportivos", "Bebidas")
        assertEquals("Artículos deportivos", Categorias.paraGuardar(lista, "articulos DEPORTIVOS"))
        assertEquals("Hielo", Categorias.paraGuardar(lista, " hielo "))
        assertEquals(SIN_CATEGORIA, Categorias.paraGuardar(lista, "  "))
        assertTrue(Categorias.esNueva(lista, "Hielo"))
        assertFalse(Categorias.esNueva(lista, "bebidas"))
        assertFalse(Categorias.esNueva(lista, SIN_CATEGORIA))
    }

    @Test
    fun `uso de cada categoria y filtro del campo`() {
        val productos = listOf("Bebidas", "bebidas", "Dulces").mapIndexed { i, c -> Producto(id = "$i", nombre = c, categoria = c) }
        assertEquals(2, Categorias.uso(productos, "BEBIDAS"))
        assertEquals(0, Categorias.uso(productos, "Hielo"))
        assertEquals(listOf("Artículos deportivos"), Categorias.filtrar(listOf("Bebidas", "Botanas", "Artículos deportivos"), "ART"))
    }
}
