package com.blacklabs.cantera.admin.data

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Test
import java.time.LocalDateTime

/** Promociones y descuentos de la caja. Mismos casos que scripts/promociones.test.mjs (web). */
class PromocionesTest {
    private val coca = Producto(id = "coca", nombre = "Coca", categoria = "Bebidas", precioCent = 2500, costoCent = 1200)
    private val papas = Producto(id = "papas", nombre = "Papas", categoria = "Botanas", precioCent = 1800, costoCent = 900)
    private val dosPorUno = Promocion("p1", "2x1 en bebidas", TipoPromocion.NxM, lleva = 2, paga = 1, aplica = AplicaPromocion.Categoria, valor = "Bebidas")
    private val diez = Promocion("p2", "10 % en todo", TipoPromocion.Porcentaje, porcentaje = 10)
    private val viernes = 5
    private val lunes = 1

    private fun Cuenta.totales() = listOf(subtotalCent, promosCent, manualCent, totalCent)

    @Test
    fun `valida la promocion`() {
        assertNull(dosPorUno.error())
        assertNull(diez.error())
        assertEquals("Escribe el nombre de la promoción.", diez.copy(nombre = " ").error())
        assertEquals("El porcentaje va de 1 a 100.", diez.copy(porcentaje = 101).error())
        assertEquals("El porcentaje va de 1 a 100.", diez.copy(porcentaje = null).error())
        assertEquals("Las piezas que lleva van de 2 a 20.", dosPorUno.copy(lleva = 1).error())
        assertEquals("Las piezas que paga deben ser menos que las que lleva.", dosPorUno.copy(paga = 2).error())
        assertEquals("Elige la categoría.", dosPorUno.copy(valor = "").error())
        assertEquals("Elige el producto.", dosPorUno.copy(aplica = AplicaPromocion.Producto, valor = "").error())
    }

    @Test
    fun `describe la promocion`() {
        assertEquals("2×1 · Bebidas · Vie, Sáb", dosPorUno.copy(dias = listOf(6, 5)).describir())
        assertEquals("10 % · Toda la tienda · Todos los días", diez.describir())
        assertEquals("10 % · Coca · Todos los días", diez.copy(aplica = AplicaPromocion.Producto, valor = "coca").describir("Coca"))
    }

    @Test
    fun `se guarda y se lee igual`() {
        val p = dosPorUno.copy(dias = listOf(5, 6), activo = false)
        assertEquals(p, Promocion.de(p.toMap()))
    }

    @Test
    fun `el porcentaje se redondea al medio peso`() {
        assertEquals(400, Descuentos.porcentajeDe(2500, 15))
        assertEquals(250, Descuentos.porcentajeDe(2500, 10))
        assertEquals(350, Descuentos.porcentajeDe(1800, 20))
        assertEquals(125, Descuentos.porcentajeDe(125, 100))
    }

    @Test
    fun `2x1 descuenta por cada par y solo en su categoria`() {
        val c = Descuentos.calcular(listOf(coca to 3L, papas to 2L), listOf(dosPorUno), viernes)
        assertEquals(listOf(11100L, 2500L, 0L, 8600L), c.totales())
        assertEquals(listOf("2x1 en bebidas" to 2500L, "" to 0L), c.lineas.map { it.promo to it.descuentoCent })
    }

    @Test
    fun `se usa la promocion que mas descuenta y no se suman`() {
        val c = Descuentos.calcular(listOf(coca to 1L, coca.copy(id = "agua") to 2L), listOf(diez, dosPorUno), viernes)
        assertEquals(listOf("10 % en todo" to 250L, "2x1 en bebidas" to 2500L), c.lineas.map { it.promo to it.descuentoCent })
    }

    @Test
    fun `una promocion apagada, de otro dia o mal escrita no se aplica`() {
        fun total(p: Promocion, dia: Int) = Descuentos.calcular(listOf(coca to 2L), listOf(p), dia).totalCent
        assertEquals(5000, total(dosPorUno.copy(activo = false), viernes))
        assertEquals(5000, total(dosPorUno.copy(dias = listOf(viernes)), lunes))
        assertEquals(2500, total(dosPorUno.copy(dias = listOf(viernes)), viernes))
        assertEquals(5000, total(Promocion.de(mapOf("nombre" to "Rota", "tipo" to "nxm")), viernes))
    }

    @Test
    fun `el descuento manual se reparte y cuadra al centavo`() {
        val c = Descuentos.calcular(listOf(coca to 3L, papas to 2L), listOf(dosPorUno), viernes, DescuentoManual(false, 1000))
        assertEquals(listOf(11100L, 2500L, 1000L, 7600L), c.totales())
        assertEquals(listOf(3081L, 419L), c.lineas.map { it.descuentoCent })
        val p = Descuentos.calcular(listOf(coca to 1L), emptyList(), viernes, DescuentoManual(true, 15))
        assertEquals(listOf(2500L, 0L, 400L, 2100L), p.totales())
    }

    @Test
    fun `valida el descuento manual`() {
        assertNull(Descuentos.error(true, 10, 5000))
        assertEquals("El descuento va de 1 a 99 %.", Descuentos.error(true, 100, 5000))
        assertEquals("Escribe de cuánto es el descuento.", Descuentos.error(false, null, 5000))
        assertEquals("El descuento debe ser menor que el total. Para no cobrar nada usa Cortesía.", Descuentos.error(false, 5000, 5000))
        assertEquals("El descuento es muy chico para este ticket.", Descuentos.error(true, 1, 1000))
    }

    private fun venta(manual: DescuentoManual?) = VentaNueva(
        items = Descuentos.calcular(listOf(coca to 2L, papas to 1L), listOf(dosPorUno), viernes, manual).lineas.map { it.item() },
        metodo = MetodoPago.Efectivo, cajeroId = "u", cajeroNombre = "Juan", momento = LocalDateTime.of(2026, 11, 6, 18, 0),
        descuento = manual?.let { DescuentoAutorizado(it, Autorizacion("a", "Antonio", "Cliente")) },
    )

    @Test
    fun `los renglones de la venta solo llevan los campos nuevos si hay descuento`() {
        val (a, b) = venta(null).items.map { it.toMap() }
        assertEquals(listOf<Any?>(2500L, 2500L, "2x1 en bebidas"), listOf(a["descuentoCent"], a["promoCent"], a["promo"]))
        assertFalse(b.containsKey("descuentoCent") || b.containsKey("promoCent") || b.containsKey("promo"))
        assertFalse(venta(null).toMap().containsKey("autorizoId"))
    }

    @Test
    fun `el resumen suma lo cobrado y la venta guarda quien autorizo`() {
        val v = venta(DescuentoManual(false, 300))
        val r = ResumenPos.diario(v)
        assertEquals(4000L, r["ventasCent"])
        assertEquals(4000L, (r["productos"] as Map<*, *>).values.sumOf { (it as Map<*, *>)["cent"] as Long })
        assertEquals(4000L, (r["categorias"] as Map<*, *>).values.sumOf { (it as Map<*, *>)["cent"] as Long })
        assertEquals(mapOf("tickets" to 1L, "cent" to 2800L), r["descuentos"])
        val m = v.toMap()
        assertEquals(listOf<Any?>("a", "Antonio", "Cliente", 300L), listOf(m["autorizoId"], m["autorizoNombre"], m["motivo"], m["descuentoManualCent"]))
        // Al leerla para cancelar resta exactamente lo mismo
        assertEquals(mapOf("tickets" to -1L, "cent" to -2800L), ResumenPos.diario(ventaFrom("v", m), -1)["descuentos"])
    }

    @Test
    fun `texto de la bitacora`() {
        assertEquals(
            "-\$30.00 (10 %) en un ticket de \$300.00 · autorizó Antonio · Motivo: Cliente frecuente",
            Descuentos.detalle(3000, DescuentoManual(true, 10), 30000, "Antonio", " Cliente frecuente "),
        )
        assertEquals("-\$5.00 en un ticket de \$300.00 · autorizó Antonio", Descuentos.detalle(500, DescuentoManual(false, 500), 30000, "Antonio", ""))
    }
}
