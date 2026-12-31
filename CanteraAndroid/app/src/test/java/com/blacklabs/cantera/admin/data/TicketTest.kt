package com.blacklabs.cantera.admin.data

import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/** Ticket de venta y ESC/POS. Mismos casos que scripts/ticket.test.mjs (web). */
class TicketTest {

    private fun item(nombre: String, cantidad: Long, precioCent: Long) = ItemVenta("p-$nombre", nombre, "Bebidas", cantidad, precioCent, 0)

    private val venta = TicketVenta(
        ventaId = "abcXYZ12q9k3",
        fechaLocal = "2026-11-16T18:05:00",
        cajero = "Juan",
        items = listOf(
            item("Coca-Cola 600 ml", 2, 2500),
            item("Papas Sabritas Adobadas Extra Grandes Familiares", 1, 1800),
        ),
        metodo = "efectivo",
        pagoConCent = 10000,
    )

    @Test
    fun `columnas segun el papel`() {
        assertEquals(48, Ticket.columnas(80))
        assertEquals(32, Ticket.columnas(58))
    }

    @Test
    fun `folio y fecha`() {
        assertEquals("12Q9K3", Ticket.folio("abcXYZ12q9k3"))
        assertEquals("16/11/2026 18:05", Ticket.fecha("2026-11-16T18:05:00"))
        assertEquals("16/11/2026 18:05", Ticket.fecha("2026-11-16T18:05"))
    }

    @Test
    fun `renglon pone el importe a la derecha y parte lo que no cabe`() {
        assertEquals(listOf("TOTAL     \$68.00"), Ticket.renglon("TOTAL", "\$68.00", 16))
        assertEquals(
            listOf("1 x Papas Sabritas" + " ".repeat(8) + "\$18.00", "Adobadas Extra Grandes", "Familiares"),
            Ticket.renglon("1 x Papas Sabritas Adobadas Extra Grandes Familiares", "\$18.00", 32),
        )
    }

    @Test
    fun `envolver corta palabras mas largas que el renglon`() {
        assertEquals(listOf("abcde", "fghij", "k lm"), Ticket.envolver("abcdefghijk lm", 5))
        assertEquals(listOf(""), Ticket.envolver("", 5))
    }

    @Test
    fun `ticket de 58 mm con efectivo y cambio`() {
        val l = Ticket.lineas(venta, 32)
        val sep = "-".repeat(32)
        assertEquals(
            listOf(
                "LA CANTERA INDOOR",
                sep,
                "Folio: 12Q9K3" + " ".repeat(3) + "16/11/2026 18:05",
                "Cajero: Juan",
                sep,
                "2 x Coca-Cola 600 ml" + " ".repeat(6) + "\$50.00",
                "    \$25.00 c/u",
                "1 x Papas Sabritas" + " ".repeat(8) + "\$18.00",
                "Adobadas Extra Grandes",
                "Familiares",
                sep,
                "TOTAL     \$68.00",
                "3 piezas" + " ".repeat(16) + "Efectivo",
                "Pagó con" + " ".repeat(17) + "\$100.00",
                "Cambio" + " ".repeat(20) + "\$32.00",
                sep,
                "¡Gracias por tu compra!",
            ),
            l.map { it.texto },
        )
        assertTrue(!l.first().grande && l.first().centrado && l.first().negrita) // en 58 mm no cabe en grande
        assertTrue(Ticket.lineas(venta, 48).first().grande)
        assertTrue(l.first { it.texto.startsWith("TOTAL") }.grande)
        assertTrue(l.first { it.texto.startsWith("Cambio") }.negrita)
        assertTrue(l.last().centrado)
        // Ningún renglón se pasa del ancho (los grandes ocupan el doble)
        l.forEach { assertTrue(it.texto, it.texto.length * (if (it.grande) 2 else 1) <= 32) }
    }

    @Test
    fun `con tarjeta no hay pago ni cambio y el punto va arriba`() {
        val l = Ticket.lineas(venta.copy(metodo = "tarjeta", pagoConCent = null, punto = "Barra"), 48).map { it.texto }
        assertEquals("Barra", l[1])
        assertTrue(l.any { it.startsWith("3 piezas") && it.endsWith("Tarjeta") && it.length == 48 })
        assertTrue(l.none { it.startsWith("Pagó con") || it.startsWith("Cambio") })
    }

    @Test
    fun `prueba de impresora`() {
        val l = Ticket.prueba(48, "2026-11-16T18:05:00").map { it.texto }
        assertEquals("Prueba de impresora", l[1])
        assertTrue(l.any { it.endsWith("80 mm") })
        assertEquals(48, l[6].length)
    }

    @Test
    fun `acentos en la pagina 850 o sin acentos`() {
        assertArrayEquals(byteArrayOf(0xA4.toByte(), ' '.code.toByte(), 0xA0.toByte(), 0xA8.toByte()), EscPos.texto("ñ á¿", false))
        assertEquals("Canon si?", EscPos.sinAcentos("Cañón ¿sí?"))
        assertArrayEquals("n a".toByteArray(), EscPos.texto("ñ á¿", true))
        assertArrayEquals("?".toByteArray(), EscPos.texto("€", false))
    }

    @Test
    fun `bytes ESC POS del ticket`() {
        val b = EscPos.ticket(listOf(LineaTicket("Hola", centrado = true, negrita = true, grande = true)))
        val esperado = intArrayOf(
            0x1B, 0x40, 0x1B, 0x74, 2,
            0x1B, 0x61, 1, 0x1B, 0x45, 1, 0x1D, 0x21, 0x11, 'H'.code, 'o'.code, 'l'.code, 'a'.code, 0x0A,
            0x1B, 0x61, 0, 0x1B, 0x45, 0, 0x1D, 0x21, 0,
            0x1B, 0x64, 4, 0x1D, 0x56, 66, 0,
        ).map { it.toByte() }.toByteArray()
        assertArrayEquals(esperado, b)
        // Sin acentos no cambia de página de códigos; sin corte no manda GS V
        val sin = EscPos.ticket(listOf(LineaTicket("x")), sinAcentos = true, cortar = false)
        assertEquals(0x1B.toByte(), sin[2]); assertEquals(0x61.toByte(), sin[3])
        assertEquals(0x04.toByte(), sin.last())
    }

    @Test
    fun `la promocion va debajo de su producto y el descuento con PIN antes del total`() {
        val items = listOf(
            item("Coca-Cola 600 ml", 2, 2500).copy(descuentoCent = 2700, promoCent = 2500, promo = "2x1 en bebidas"),
            item("Papas", 1, 1800).copy(descuentoCent = 100),
        )
        val l = Ticket.lineas(venta.copy(items = items, pagoConCent = 5000), 32).map { it.texto }
        fun sp(n: Int) = " ".repeat(n)
        assertEquals(
            listOf(
                "2 x Coca-Cola 600 ml" + sp(6) + "\$50.00",
                "    \$25.00 c/u",
                "  2x1 en bebidas" + sp(9) + "-\$25.00",
                "1 x Papas" + sp(17) + "\$18.00",
                "-".repeat(32),
                "Subtotal" + sp(18) + "\$43.00",
                "Descuento" + sp(17) + "-\$3.00",
                "TOTAL     \$40.00",
                "3 piezas" + sp(16) + "Efectivo",
                "Pagó con" + sp(18) + "\$50.00",
                "Cambio" + sp(20) + "\$10.00",
            ),
            l.drop(5).dropLast(2),
        )
    }
}
