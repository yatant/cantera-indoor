package com.blacklabs.cantera.admin.data

import com.blacklabs.cantera.admin.ui.caja.billetesSugeridos
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test
import java.time.LocalDateTime

class ResumenPosTest {

    private val venta = VentaNueva(
        items = listOf(
            ItemVenta("coca", "Coca 600", "Bebidas", 2, 2_000, 1_200),
            ItemVenta("agua", "Agua 1 L", "Bebidas", 1, 1_500, 600),
            ItemVenta("papas", "Papas", "Botanas", 1, 3_000, 1_800),
        ),
        metodo = MetodoPago.Efectivo,
        cajeroId = "caja1",
        cajeroNombre = "Ana",
        // Viernes 6 de noviembre de 2026, 13:40
        momento = LocalDateTime.of(2026, 11, 6, 13, 40, 12),
        pagoConCent = 10_000,
    )

    @Test
    fun `totales y campos de fecha de la venta`() {
        assertEquals(8_500L, venta.totalCent)
        assertEquals(4_800L, venta.costoCent)
        assertEquals(4L, venta.unidades)
        assertEquals(1_500L, venta.cambioCent)
        assertEquals("2026-11-06", venta.dia)
        assertEquals("2026-11", venta.mes)
        assertEquals(13, venta.hora)
        assertEquals(5, venta.diaSemana) // viernes
        assertEquals(0, venta.copy(momento = LocalDateTime.of(2026, 11, 8, 10, 0)).diaSemana) // domingo
    }

    @Test
    fun `el resumen diario suma un ticket con sus contadores`() {
        val r = ResumenPos.diario(venta)
        assertEquals(1L, r["numTickets"])
        assertEquals(8_500L, r["ventasCent"])
        assertEquals(4_800L, r["costoCent"])
        assertEquals(4L, r["unidades"])
        assertEquals(mapOf("efectivo" to mapOf("cent" to 8_500L, "tickets" to 1L)), r["metodos"])
        assertEquals(mapOf("13" to mapOf("cent" to 8_500L, "tickets" to 1L)), r["horas"])
        assertEquals(
            mapOf("nombre" to "Coca 600", "categoria" to "Bebidas", "unidades" to 2L, "cent" to 4_000L, "costoCent" to 2_400L),
            (r["productos"] as Map<*, *>)["coca"],
        )
        assertEquals(
            mapOf(
                "Bebidas" to mapOf("unidades" to 3L, "cent" to 5_500L),
                "Botanas" to mapOf("unidades" to 1L, "cent" to 3_000L),
            ),
            r["categorias"],
        )
        assertEquals(mapOf("caja1" to mapOf("nombre" to "Ana", "cent" to 8_500L, "tickets" to 1L)), r["cajeros"])
        assertNull(r["dias"])
    }

    @Test
    fun `las ventas con punto de venta suman a su punto, las de antes no`() {
        assertNull(ResumenPos.diario(venta)["puntos"])
        val conPunto = venta.copy(puntoId = "cancha", puntoNombre = "Barra cancha")
        assertEquals(mapOf("cancha" to mapOf("nombre" to "Barra cancha", "cent" to 8_500L, "tickets" to 1L)), ResumenPos.diario(conPunto)["puntos"])
        assertEquals("cancha", conPunto.toMap()["puntoId"])
        assertEquals("Barra cancha", conPunto.toMap()["puntoNombre"])
    }

    @Test
    fun `el resumen mensual agrega día del mes, día de la semana y día-hora`() {
        val r = ResumenPos.mensual(venta)
        val par = mapOf("cent" to 8_500L, "tickets" to 1L)
        assertEquals(mapOf("06" to par), r["dias"])
        assertEquals(mapOf("5" to par), r["diasSemana"])
        assertEquals(mapOf("5_13" to par), r["diaHora"])
        assertEquals(1L, r["numTickets"])
    }

    @Test
    fun `el mismo producto en dos renglones se suma en uno`() {
        val doble = venta.copy(items = venta.items + ItemVenta("coca", "Coca 600", "Bebidas", 3, 2_000, 1_200))
        val coca = (ResumenPos.diario(doble)["productos"] as Map<*, *>)["coca"] as Map<*, *>
        assertEquals(5L, coca["unidades"])
        assertEquals(10_000L, coca["cent"])
    }

    @Test
    fun `cancelar resta exactamente lo que se sumó`() {
        val r = ResumenPos.mensual(venta, signo = -1)
        assertEquals(-1L, r["numTickets"])
        assertEquals(-8_500L, r["ventasCent"])
        assertEquals(mapOf("5_13" to mapOf("cent" to -8_500L, "tickets" to -1L)), r["diaHora"])
        val coca = (r["productos"] as Map<*, *>)["coca"] as Map<*, *>
        assertEquals("Coca 600", coca["nombre"])
        assertEquals(-2L, coca["unidades"])
    }

    @Test
    fun `importes escritos a centavos`() {
        assertEquals(2_550L, parseCentavos("25.5"))
        assertEquals(2_550L, parseCentavos("$25.50"))
        assertEquals(120_000L, parseCentavos("1,200"))
        assertEquals(30_000L, parseCentavos(" 300 "))
        assertNull(parseCentavos(""))
        assertNull(parseCentavos("abc"))
        assertNull(parseCentavos("-5"))
        assertNull(parseCentavos("1.234"))
    }

    @Test
    fun `billetes sugeridos para pagar`() {
        assertEquals(listOf(10_000L, 20_000L, 50_000L), billetesSugeridos(8_500))
        assertEquals(listOf(15_000L, 20_000L, 50_000L), billetesSugeridos(12_000))
        assertEquals(listOf(10_000L, 20_000L, 50_000L), billetesSugeridos(5_000))
    }
}
