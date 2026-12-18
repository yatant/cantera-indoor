package com.blacklabs.cantera.admin.data

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** Mismos casos que scripts/producto.test.mjs. */
class ProductoFormTest {
    private val bien = ProductoForm.Datos("Agua", "18", "", "0", "0", "", "")

    @Test fun `errores del producto en orden`() {
        assertNull(ProductoForm.error(bien, nuevo = true))
        assertEquals("Escribe el nombre del producto.", ProductoForm.error(bien.copy(nombre = " "), true))
        assertEquals("Escribe un precio válido (por ejemplo 25 o 25.50).", ProductoForm.error(bien.copy(precio = "abc"), true))
        assertEquals("El costo no es válido.", ProductoForm.error(bien.copy(costo = "x"), true))
        assertEquals("El stock inicial debe ser un número entero.", ProductoForm.error(bien.copy(stock = "-1"), true))
        assertNull(ProductoForm.error(bien.copy(stock = "-1"), false))
        assertEquals("El stock mínimo debe ser un número entero.", ProductoForm.error(bien.copy(stockMinimo = ""), true))
        assertEquals("Ya hay otro producto con ese código de barras.", ProductoForm.error(bien.copy(codigo = "123"), true) { it == "123" })
        assertEquals("La foto debe ser un enlace que empiece con https://", ProductoForm.error(bien.copy(imagenUrl = "http://x"), true))
    }

    @Test fun `ganancia por pieza`() {
        assertEquals(ProductoForm.Margen(1050, 35, ProductoForm.Tono.Buena), ProductoForm.margen("30", "19.50"))
        assertEquals(ProductoForm.Margen(400, 20, ProductoForm.Tono.Baja), ProductoForm.margen("20", "16"))
        assertEquals(ProductoForm.Margen(-200, -20, ProductoForm.Tono.Perdida), ProductoForm.margen("10", "12"))
        assertEquals(ProductoForm.Margen(100, 13, ProductoForm.Tono.Baja), ProductoForm.margen("8", "7"))
        assertNull(ProductoForm.margen("30", ""))
        assertNull(ProductoForm.margen("", "10"))
    }

    @Test fun `pasos del producto`() {
        assertEquals(listOf("Código", "Producto", "Precio", "Inventario"), ProductoForm.PASOS)
        assertEquals(listOf(1, 2, 2, 3, 3, 4, 4, 1), listOf("codigo", "nombre", "imagenUrl", "precio", "costo", "stock", "stockMinimo", "").map(ProductoForm::pasoDeCampo))
    }

    @Test fun `codigo de barras`() {
        assertEquals(1, ProductoForm.digitoControl("750103047859"))
        assertTrue(ProductoForm.ean13Valido("7501030478591"))
        assertFalse(ProductoForm.ean13Valido("7501030478592"))
        assertTrue(ProductoForm.esCodigoInterno("2555555555553"))
        assertFalse(ProductoForm.esCodigoInterno("7501030478591"))
        assertEquals("2555555555553", ProductoForm.generarCodigoInterno(emptyList()) { 0.5 })
        var n = 0
        assertEquals("2111111111115", ProductoForm.generarCodigoInterno(listOf("2555555555553")) { if (n++ < 11) 0.5 else 0.1 })
        val b = ProductoForm.barrasEan13("7501030478591")
        assertEquals(95, b.length)
        assertTrue(b.startsWith("101") && b.endsWith("101") && b.substring(45, 50) == "01010")
        assertEquals(ProductoForm.barrasEan13("0036000291452"), ProductoForm.barrasEan13("036000291452"))
        assertEquals("", ProductoForm.barrasEan13("123"))
    }
}
