package com.blacklabs.cantera.admin.data

import com.blacklabs.cantera.admin.domain.EstadisticasPos
import com.blacklabs.cantera.admin.domain.Periodo
import com.blacklabs.cantera.admin.domain.TipoPeriodo
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.LocalDate
import java.time.LocalDateTime

/** Cortesías con PIN de admin. Mismos casos que scripts/cortesias.test.mjs (web). */
class CortesiasTest {

    @Test
    fun `el PIN son de 4 a 6 numeros`() {
        listOf("1357", "48291", "482915").forEach { assertTrue(it, PinCortesia.valido(it)) }
        listOf("", "123", "1234567", "12a4", " 1234", null).forEach { assertFalse("$it", PinCortesia.valido(it)) }
    }

    @Test
    fun `al crear el PIN se piden dos iguales y no obvios`() {
        assertNull(PinCortesia.errorNuevo("4829", "4829"))
        assertTrue(PinCortesia.errorNuevo("12", "12")!!.contains("de 4 a 6"))
        assertTrue(PinCortesia.errorNuevo("4829", "4828")!!.contains("no coinciden"))
        listOf("0000", "1111", "1234", "123456", "4321", "9876").forEach { assertTrue(it, PinCortesia.errorNuevo(it, it)!!.contains("obvio")) }
    }

    @Test
    fun `hash PBKDF2-SHA256 igual que la web`() {
        assertEquals(
            "425e3f1ae4338cad106b7b593120db89007e43e5a0e3dd8843e56b4cf4f6b1ae",
            PinCortesia.hash("482915", "000102030405060708090a0b0c0d0e0f"),
        )
        assertEquals(
            "274bd7e6ff971568c01506d72215e6925404a014f0ab8da65fd9d589ec3a0f05",
            PinCortesia.hash("1357", "ffeeddccbbaa99887766554433221100", 1000),
        )
    }

    @Test
    fun `verifica el PIN guardado y rechaza otro`() {
        val d = PinCortesia.datos("482915", "Antonio")
        val g = pinAdminFrom("jefe", d)
        assertEquals("Antonio", g.nombre)
        assertEquals(PinCortesia.ITERACIONES, g.iteraciones)
        assertEquals(32, g.sal.length)
        assertEquals(64, g.hash.length)
        assertTrue(PinCortesia.verificar("482915", g))
        assertFalse(PinCortesia.verificar("482916", g))
        assertFalse(PinCortesia.verificar("48", g))
        assertFalse(PinCortesia.verificar("482915", null))
        assertNotEquals("cada PIN lleva su propia sal", g.sal, PinCortesia.datos("482915", "Antonio")["sal"])
    }

    @Test
    fun `tras 5 fallos seguidos el PIN se bloquea 1 minuto`() {
        var e = IntentosPin()
        for (i in 1 until PinCortesia.INTENTOS_MAX) {
            e = e.fallo(1000)
            assertEquals(i, e.fallos)
            assertEquals(0L, e.segundosBloqueo(1000))
        }
        e = e.fallo(1000)
        assertEquals(0, e.fallos)
        assertEquals(1000 + PinCortesia.BLOQUEO_MS, e.bloqueadoHasta)
        assertEquals(60L, e.segundosBloqueo(1000))
        assertEquals(1L, e.segundosBloqueo(1000 + 59_001))
        assertEquals(0L, e.segundosBloqueo(1000 + PinCortesia.BLOQUEO_MS))
    }

    @Test
    fun `autorizan los admins con PIN, por nombre`() {
        val l = PinCortesia.autorizadores(
            listOf(PinAdmin("b", "Beto", "x", "y"), PinAdmin("a", "Ana", "x", "y"), PinAdmin("c", "Caro", "", "")),
        )
        assertEquals(listOf("a", "b"), l.map { it.uid })
    }

    private val cortesia = VentaNueva(
        items = listOf(ItemVenta("coca", "Coca 600", "Bebidas", 2, 2_000, 1_200)),
        metodo = MetodoPago.Efectivo,
        cajeroId = "caja1",
        cajeroNombre = "Caja",
        momento = LocalDateTime.of(2026, 11, 6, 18, 0),
        pagoConCent = 5_000,
        turnoId = "t1",
        cortesia = Autorizacion("jefe", "Antonio", " Consumo del jefe "),
    )

    @Test
    fun `la cortesia vale cero, no lleva pago y guarda quien la autorizo`() {
        assertEquals(0L, cortesia.totalCent)
        assertEquals(4_000L, cortesia.valorCent)
        assertEquals(2_400L, cortesia.costoCent)
        val m = cortesia.toMap()
        assertEquals("cortesia", m["metodo"])
        assertEquals(0L, m["totalCent"])
        assertEquals("jefe", m["autorizoId"])
        assertEquals("Antonio", m["autorizoNombre"])
        assertEquals("Consumo del jefe", m["motivo"])
        assertFalse("pagoConCent" in m)
        assertFalse("cambioCent" in m)
    }

    @Test
    fun `una cortesia no suma ventas ni tickets, cuenta aparte a costo y por quien autorizo`() {
        val esperado = mapOf(
            "cortesias" to mapOf("tickets" to 1L, "unidades" to 2L, "costoCent" to 2_400L, "valorCent" to 4_000L),
            "cortesiasPor" to mapOf("jefe" to mapOf("nombre" to "Antonio", "tickets" to 1L, "unidades" to 2L, "cent" to 2_400L)),
        )
        assertEquals(esperado, ResumenPos.mensual(cortesia))
        assertEquals(esperado, ResumenPos.diario(cortesia))
        assertEquals(
            mapOf("tickets" to -1L, "unidades" to -2L, "costoCent" to -2_400L, "valorCent" to -4_000L),
            ResumenPos.diario(cortesia, -1)["cortesias"],
        )
    }

    @Test
    fun `cancelar una cortesia no cuenta en cancelaciones, una venta si`() {
        assertEquals(emptyMap<String, Any>(), ResumenPos.cancelacion(cortesia))
        val venta = cortesia.copy(cortesia = null, pagoConCent = null)
        assertEquals(mapOf("cancelaciones" to mapOf("tickets" to 1L, "cent" to 4_000L)), ResumenPos.cancelacion(venta))
    }

    private fun guardada(metodo: String, estado: String = "ok", unidades: Long = 2, costo: Long = 2_400, total: Long = 0) = VentaGuardada(
        id = "v$metodo$estado$unidades", items = emptyList(), metodoValue = metodo, cajeroId = "caja", cajeroNombre = "Caja",
        dia = "2026-11-06", mes = "2026-11", hora = 18, diaSemana = 5, totalCent = total, costoCent = costo,
        unidades = unidades, estado = estado, horaTexto = "18:00", turnoId = "t1",
    )

    @Test
    fun `el corte informa las cortesias del turno sin tocar el efectivo`() {
        val c = CorteCaja.calcular(
            50_000,
            listOf(
                guardada("cortesia"), guardada("cortesia", unidades = 1, costo = 900), guardada("cortesia", estado = "cancelada"),
                guardada("efectivo", unidades = 3, costo = 500, total = 6_000),
            ),
        )
        assertEquals(2, c.cortesias)
        assertEquals(3L, c.cortesiasUnidades)
        assertEquals(3_300L, c.cortesiasCostoCent)
        assertEquals(1, c.tickets)
        assertEquals(0, c.canceladas)
        assertEquals(56_000L, c.esperadoEfectivoCent)
        assertEquals(2, c.toMap()["cortesias"])
        val sin = CorteCaja.calcular(0, emptyList())
        assertEquals(0, sin.cortesias)
        assertEquals(0L, sin.cortesiasCostoCent)
    }

    @Test
    fun `etiqueta y texto de la bitacora`() {
        assertEquals("Cortesía", MetodoPago.etiqueta("cortesia"))
        assertEquals("Tarjeta", MetodoPago.etiqueta("tarjeta"))
        val items = listOf(ItemVenta("coca", "Coca 600", "", 2, 0, 0), ItemVenta("papas", "Papas", "", 1, 0, 0))
        assertEquals(
            "2 Coca 600, 1 Papas · costo $36.00 · autorizó Antonio · Motivo: Consumo del jefe",
            PinCortesia.detalle(items, 3_600, "Antonio", " Consumo del jefe ").replace(' ', ' '),
        )
        assertEquals("2 Coca 600, 1 Papas · costo $36.00 · autorizó Antonio", PinCortesia.detalle(items, 3_600, "Antonio", "").replace(' ', ' '))
    }

    @Test
    fun `las estadisticas muestran el costo de las cortesias y quien las autorizo`() {
        val p = Periodo.de(TipoPeriodo.Dia, LocalDate.of(2026, 11, 6))
        val doc = ResumenPos.diario(cortesia)
        val st = EstadisticasPos.calcular(p, listOf("2026-11-06" to doc), emptyList(), emptyList())
        val kpi = st.kpis.first { it.label == "Cortesías" }
        assertEquals(dinero(2_400), kpi.valor)
        assertEquals(2_400L, st.cortesiasCostoCent)
        assertEquals(listOf("Antonio"), st.cortesiasPor.map { it.etiqueta })
        assertEquals(0L, st.numTickets)
        // Sin cortesías no aparece el KPI
        assertFalse(EstadisticasPos.calcular(p, emptyList(), emptyList(), emptyList()).kpis.any { it.label == "Cortesías" })
    }
}
