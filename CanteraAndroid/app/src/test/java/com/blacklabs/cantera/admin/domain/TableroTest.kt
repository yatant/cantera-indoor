package com.blacklabs.cantera.admin.domain

import com.blacklabs.cantera.admin.data.CategoriaGasto
import com.blacklabs.cantera.admin.data.Cobro
import com.blacklabs.cantera.admin.data.ConceptoCobro
import com.blacklabs.cantera.admin.data.Gasto
import com.blacklabs.cantera.admin.data.PagoGasto
import com.blacklabs.cantera.admin.data.PagoMes
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** Mismos casos que scripts/tablero.test.mjs del panel web. */
class TableroTest {

    private fun cobro(concepto: ConceptoCobro, monto: Long, dia: String, estado: String = "ok") = Cobro(
        id = "c${concepto.value}$monto$dia$estado", tipo = concepto.tipo, concepto = concepto, montoCent = monto, metodo = "efectivo",
        dia = dia, fechaLocal = "", registradoNombre = "", estado = estado,
    )

    @Test
    fun `dias del mes y dia de corte`() {
        assertEquals(30, Tablero.diasDelMes("2026-11"))
        assertEquals(28, Tablero.diasDelMes("2026-02"))
        assertEquals(29, Tablero.diasDelMes("2028-02"))
        assertEquals(19, Tablero.diaDeCorte("2026-11", "2026-11-19"))
        assertEquals(31, Tablero.diaDeCorte("2026-10", "2026-11-19"))
        assertEquals(0, Tablero.diaDeCorte("2026-12", "2026-11-19"))
    }

    @Test
    fun `ingresos hasta un dia por tienda, cobros y escuelita`() {
        val ing = Tablero.ingresosHastaDia(
            Tablero.Mes(
                mes = "2026-11",
                ventasPorDia = mapOf("01" to 1000L, "10" to 2000L, "11" to 4000L),
                cobros = listOf(
                    cobro(ConceptoCobro.Inscripcion, 300, "2026-11-05"), cobro(ConceptoCobro.Renta, 500, "2026-11-11"),
                    cobro(ConceptoCobro.Padel, 700, "2026-11-10"), cobro(ConceptoCobro.Abono, 99, "2026-11-02", "cancelado"),
                ),
                pagosEscuela = listOf(PagoMes(600, "efectivo", "2026-10-28T10:00:00"), PagoMes(600, "efectivo", "2026-11-15T10:00:00")),
            ),
            10,
        )
        val por = ing.associate { it.etiqueta to it.cent }
        assertEquals(3000L, por["Tienda"])
        assertEquals(300L, por["Inscripciones"])
        assertEquals(0L, por["Rentas de cancha"])
        assertEquals(700L, por["Rentas de pádel"])
        assertEquals(0L, por["Arbitrajes y abonos"])
        assertEquals(600L, por["Escuelita"])
    }

    @Test
    fun `variacion en porcentaje sin dividir entre cero`() {
        assertEquals(50.0, Tablero.variacionPct(150, 100)!!, 0.0001)
        assertEquals(-50.0, Tablero.variacionPct(50, 100)!!, 0.0001)
        assertNull(Tablero.variacionPct(10, 0))
    }

    @Test
    fun `productos con mas ganancia sin los que no se vendieron`() {
        val top = Tablero.topProductosPorGanancia(
            mapOf(
                "a" to Tablero.ProductoMes("Agua", 10, 2000, 800),
                "b" to Tablero.ProductoMes("Gatorade", 5, 5000, 3000),
                "c" to Tablero.ProductoMes("Papas", 0, 0, 0),
                "d" to Tablero.ProductoMes("Café", 3, 1200, 0),
            ),
            2,
        )
        assertEquals(listOf("Gatorade" to 2000L, "Agua" to 1200L), top.map { it.nombre to it.gananciaCent })
        assertEquals(40.0, top[0].margenPct, 0.0001)
        assertTrue(Tablero.topProductosPorGanancia(emptyMap()).isEmpty())
    }

    @Test
    fun `tablero del mes en curso contra el anterior al mismo dia, proyeccion y lo de hoy`() {
        val t = Tablero.calcular(
            actual = Tablero.Mes(
                mes = "2026-11", ventasCent = 5000, costoCent = 2000, ventasPorDia = mapOf("02" to 1000L, "10" to 4000L),
                productos = mapOf("a" to Tablero.ProductoMes("Agua", 10, 5000, 2000)),
                cobros = listOf(cobro(ConceptoCobro.Arbitraje, 3000, "2026-11-10"), cobro(ConceptoCobro.Renta, 2000, "2026-11-03")),
                gastos = listOf(Gasto("g", "2026-11-05", 1000, CategoriaGasto.Insumos, "", PagoGasto.Transferencia)),
            ),
            anterior = Tablero.Mes(
                mes = "2026-10", ventasCent = 9000, ventasPorDia = mapOf("05" to 4000L, "20" to 5000L),
                cobros = listOf(cobro(ConceptoCobro.Arbitraje, 1000, "2026-10-09"), cobro(ConceptoCobro.Renta, 6000, "2026-10-25")),
            ),
            hoy = "2026-11-10",
        )
        assertTrue(t.enCurso)
        assertEquals(10, t.diaCorte)
        assertEquals(10000L, t.ingresosCent)
        assertEquals(10000L - 2000 - 1000, t.utilidadCent)
        assertEquals(10000L, t.mismoDiaCent)
        assertEquals(5000L, t.anteriorMismoDiaCent)
        assertEquals(100.0, t.variacionPct!!, 0.0001)
        assertEquals(16000L, t.anteriorCompletoCent)
        assertEquals(1000L, t.promedioDiarioCent)
        assertEquals(30000L, t.proyeccionCent)
        assertEquals(7000L, t.hoyCent)
        assertEquals(listOf("Tienda" to 4000L, "Arbitrajes y abonos" to 3000L), t.hoyPorFuente.map { it.etiqueta to it.cent })
        val tienda = t.fuentes.first { it.etiqueta == "Tienda" }
        assertEquals(listOf(5000L, 5000L, 4000L), listOf(tienda.cent, tienda.mismoDiaCent, tienda.anteriorMismoDiaCent))
        assertEquals(25.0, tienda.variacionPct!!, 0.0001)
        assertEquals("Agua", t.topProductos[0].nombre)
    }

    @Test
    fun `mes ya terminado sin proyeccion y el anterior mas corto se corta en su ultimo dia`() {
        val t = Tablero.calcular(
            actual = Tablero.Mes(mes = "2026-03", ventasCent = 3100, ventasPorDia = mapOf("31" to 3100L)),
            anterior = Tablero.Mes(mes = "2026-02", ventasCent = 2800, ventasPorDia = mapOf("28" to 2800L)),
            hoy = "2026-11-19",
        )
        assertTrue(!t.enCurso)
        assertEquals(31, t.diaCorte)
        assertNull(t.proyeccionCent)
        assertNull(t.hoyCent)
        assertEquals(2800L, t.anteriorMismoDiaCent)
        assertEquals(100L, t.promedioDiarioCent)
    }
}
