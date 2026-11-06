package com.blacklabs.cantera.admin.domain

import com.blacklabs.cantera.admin.data.ItemVenta
import com.blacklabs.cantera.admin.data.MetodoPago
import com.blacklabs.cantera.admin.data.Producto
import com.blacklabs.cantera.admin.data.ResumenPos
import com.blacklabs.cantera.admin.data.VentaNueva
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.LocalDate
import java.time.LocalDateTime

class EstadisticasPosTest {

    private fun venta(momento: LocalDateTime, cant: Long = 2, metodo: MetodoPago = MetodoPago.Efectivo) = VentaNueva(
        items = listOf(ItemVenta("coca", "Coca", "Bebidas", cant, 2_000, 1_200)),
        metodo = metodo, cajeroId = "c1", cajeroNombre = "Ana", momento = momento,
    )

    @Test
    fun `periodos y comparaciones`() {
        val vie = LocalDate.of(2026, 11, 6)
        Periodo.de(TipoPeriodo.Dia, vie).let {
            assertEquals("2026-11-06", it.desde); assertEquals("2026-10-30", it.antDesde); assertFalse(it.mensual)
        }
        Periodo.de(TipoPeriodo.Semana, vie).let {
            assertEquals("2026-11-02", it.desde); assertEquals("2026-11-08", it.hasta)
            assertEquals("2026-10-26", it.antDesde); assertEquals("2026-11-01", it.antHasta)
        }
        Periodo.de(TipoPeriodo.Mes, LocalDate.of(2026, 1, 15)).let {
            assertEquals("2026-01", it.desde); assertEquals("2025-12", it.antDesde); assertTrue(it.mensual)
        }
        Periodo.de(TipoPeriodo.Anio, vie).let {
            assertEquals("2026-01", it.desde); assertEquals("2026-12", it.hasta); assertEquals("2025-01", it.antDesde)
        }
        assertTrue(Periodo.de(TipoPeriodo.Semana, vie).contiene(LocalDate.of(2026, 11, 8)))
        assertFalse(Periodo.de(TipoPeriodo.Dia, vie).contiene(LocalDate.of(2026, 11, 7)))
        assertEquals(LocalDate.of(2026, 2, 28), Periodo.mover(TipoPeriodo.Mes, LocalDate.of(2026, 1, 31), 1))
    }

    @Test
    fun `sumar resúmenes suma números y mapas anidados`() {
        val r = sumarResumenes(
            listOf(
                ResumenPos.diario(venta(LocalDateTime.of(2026, 11, 6, 13, 0))),
                ResumenPos.diario(venta(LocalDateTime.of(2026, 11, 6, 13, 30), cant = 3, metodo = MetodoPago.Tarjeta)),
            )
        )
        assertEquals(2L, r["numTickets"])
        assertEquals(10_000L, r["ventasCent"])
        assertEquals(mapOf("cent" to 10_000L, "tickets" to 2L), (r["horas"] as Map<*, *>)["13"])
        assertEquals(mapOf("cent" to 6_000L, "tickets" to 1L), (r["metodos"] as Map<*, *>)["tarjeta"])
        assertEquals("Coca", ((r["productos"] as Map<*, *>)["coca"] as Map<*, *>)["nombre"])
    }

    @Test
    fun `estadísticas de una semana con comparación`() {
        val lun = LocalDateTime.of(2026, 11, 2, 19, 0)
        val sab = LocalDateTime.of(2026, 11, 7, 20, 0)
        val docs = listOf(
            "2026-11-02" to ResumenPos.diario(venta(lun)),
            "2026-11-07" to sumarResumenes(listOf(ResumenPos.diario(venta(sab)), ResumenPos.diario(venta(sab, cant = 1)))),
        )
        val ant = listOf("2026-10-27" to ResumenPos.diario(venta(LocalDateTime.of(2026, 10, 27, 19, 0))))
        val catalogo = listOf(Producto("coca", "Coca-Cola 600"), Producto("agua", "Agua"), Producto("viejo", "Viejo", activo = false))
        val e = EstadisticasPos.calcular(Periodo.de(TipoPeriodo.Semana, LocalDate.of(2026, 11, 6)), docs, ant, catalogo)

        assertEquals(3L, e.numTickets)
        assertEquals("Ventas", e.kpis[0].label)
        assertEquals(1.5, e.kpis[0].vs!!, 0.0001) // 10,000 vs 4,000
        assertEquals(7, e.serie.size)
        assertEquals("Lun 2", e.serie[0].etiqueta)
        assertEquals(6_000L, e.serie[5].cent)
        assertEquals("Sáb 7", e.mejor?.etiqueta)
        // Mapa de calor: sábado 20:00 con 2 tickets es lo más fuerte
        val calor = e.calor!!
        assertEquals(9, calor.horas.first()); assertEquals(21, calor.horas.last())
        assertEquals(CeldaCalor("Sáb", 20, 2, 6_000, 5), calor.fuertes.first())
        assertEquals(CeldaCalor("Lun", 19, 1, 4_000, 3), calor.flojas.first())
        // Nombre actual del catálogo; "agua" activo sin ventas, "viejo" inactivo no cuenta
        assertEquals("Coca-Cola 600", e.productos.single().nombre)
        assertEquals(5L, e.productos.single().unidades)
        assertEquals(listOf("agua"), e.sinVentas.map { it.id })
        assertEquals("Efectivo", e.metodos.single().etiqueta)
        assertEquals(1.0, e.metodos.single().pct, 0.0)
    }

    @Test
    fun `un día no lleva mapa de calor y la serie va por hora`() {
        val d = LocalDateTime.of(2026, 11, 6, 23, 10)
        val e = EstadisticasPos.calcular(Periodo.de(TipoPeriodo.Dia, d.toLocalDate()), listOf("2026-11-06" to ResumenPos.diario(venta(d))), emptyList(), emptyList())
        assertNull(e.calor)
        assertEquals("9", e.serie.first().etiqueta)
        assertEquals("23", e.serie.last().etiqueta)
        assertNull(e.kpis[0].vs) // sin datos para comparar
    }

    @Test
    fun `año usa los doce resúmenes mensuales`() {
        val m = LocalDateTime.of(2026, 3, 14, 18, 0)
        val e = EstadisticasPos.calcular(Periodo.de(TipoPeriodo.Anio, m.toLocalDate()), listOf("2026-03" to ResumenPos.mensual(venta(m))), emptyList(), emptyList())
        assertEquals(12, e.serie.size)
        assertEquals(4_000L, e.serie[2].cent)
        assertEquals("Mar", e.mejor?.etiqueta)
        assertEquals(1L, e.calor!!.fuertes.single().tickets)
    }
}
