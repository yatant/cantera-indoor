package com.blacklabs.cantera.admin.data

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.LocalDate
import java.time.YearMonth

class CobranzaTest {
    private val hoy = LocalDate.of(2026, 11, 15)
    private val nov = YearMonth.of(2026, 11)
    private val sofia = Alumno("s", "Sofía", 2016, mesAlta = "2026-08")
    private val pago = PagoMes(50_000, "efectivo", "2026-11-03")

    @Test
    fun `vencimiento según el día límite`() {
        assertTrue(Cobranza.vencido(YearMonth.of(2026, 10), hoy, 10))
        assertTrue(Cobranza.vencido(nov, hoy, 10))
        assertFalse(Cobranza.vencido(nov, hoy, 20))
        assertFalse(Cobranza.vencido(YearMonth.of(2026, 12), hoy, 10))
    }

    @Test
    fun `estado del mes`() {
        assertEquals(EstadoPago.Pagado, Cobranza.estado(sofia, nov, mapOf("s" to pago), hoy, 10))
        assertEquals(EstadoPago.Vencido, Cobranza.estado(sofia, nov, emptyMap(), hoy, 10))
        assertEquals(EstadoPago.Pendiente, Cobranza.estado(sofia, nov, emptyMap(), hoy, 20))
        assertEquals(EstadoPago.NoAplica, Cobranza.estado(sofia, YearMonth.of(2026, 7), emptyMap(), hoy, 10)) // antes de su alta
        assertEquals(EstadoPago.NoAplica, Cobranza.estado(sofia.copy(activo = false), nov, emptyMap(), hoy, 10)) // dado de baja
    }

    @Test
    fun `meses que debe desde su alta`() {
        val pagos = mapOf("2026-08" to mapOf("s" to pago), "2026-10" to mapOf("s" to pago))
        val meses = Cobranza.ventana(hoy)
        assertEquals(12, meses.size)
        assertEquals(YearMonth.of(2025, 12), meses.first())
        // Agosto y octubre pagados; septiembre y noviembre (ya pasó el día 10) vencidos
        assertEquals(listOf("2026-09", "2026-11"), Cobranza.mesesQueDebe(sofia, pagos, meses, hoy, 10))
        // Antes del día límite, noviembre todavía no cuenta como deuda
        assertEquals(listOf("2026-09"), Cobranza.mesesQueDebe(sofia, pagos, meses, hoy, 20))
        assertEquals(emptyList<String>(), Cobranza.mesesQueDebe(sofia.copy(activo = false), pagos, meses, hoy, 10))
    }

    @Test
    fun `leer pagos del documento del mes`() {
        val p = pagosFrom(mapOf("pagos" to mapOf("s" to mapOf("montoCent" to 50_000L, "metodo" to "tarjeta", "fecha" to "2026-11-03"))))
        assertEquals(50_000L, p["s"]?.montoCent)
        assertEquals("tarjeta", p["s"]?.metodo)
        assertEquals(emptyMap<String, PagoMes>(), pagosFrom(null))
        assertEquals(ConfigEscuela(0, 10), configEscuelaFrom(null))
        assertEquals(28, configEscuelaFrom(mapOf("diaLimite" to 31L)).diaLimite)
    }

    @Test
    fun `categorias por anio de nacimiento - inscritos y cuantos faltan, sin bajas`() {
        var n = 0
        fun sit(anio: Int, e: EstadoPago) = SituacionAlumno(Alumno("a${n++}", "X", anio, mesAlta = ""), e, null, emptyList())
        assertEquals(
            listOf(CategoriaEscuela(2014, 1, 1), CategoriaEscuela(2016, 3, 1)),
            Cobranza.categorias(listOf(
                sit(2016, EstadoPago.Pagado), sit(2016, EstadoPago.Vencido), sit(2014, EstadoPago.Pendiente),
                sit(2016, EstadoPago.Pagado), sit(2015, EstadoPago.NoAplica),
            )),
        )
        assertEquals(emptyList<CategoriaEscuela>(), Cobranza.categorias(emptyList()))
    }
}
