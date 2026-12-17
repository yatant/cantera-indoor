package com.blacklabs.cantera.admin.data

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.LocalDate

/** Mismos casos que scripts/compras.test.mjs (la web). */
class ComprasCalcTest {
    private val hoy = LocalDate.parse("2026-11-10")
    private val items = listOf(ItemCompra("coca", "Coca", 24, 1200), ItemCompra("papas", "Papas", 10, 850))
    private val prov = Proveedor(id = "pv1", nombre = "A")
    private val base = CompraNueva(prov, "", "", LocalDate.parse("2026-11-06"), items, credito = false, vence = null, pago = PagoGasto.Transferencia)

    private fun compra(id: String, prov: String, total: Long, pagado: Long, vence: String, dia: String, estado: EstadoCompra = EstadoCompra.Pendiente) =
        Compra(id, prov, prov.uppercase(), items = emptyList(), totalCent = total, dia = dia, credito = true, vence = vence, pagadoCent = pagado, estado = estado)

    @Test
    fun `total y saldo de una compra`() {
        assertEquals(24 * 1200 + 10 * 850L, ComprasCalc.total(items))
        assertEquals(27_300, ComprasCalc.saldo(37_300, 10_000, EstadoCompra.Pendiente))
        assertEquals(0, ComprasCalc.saldo(37_300, 0, EstadoCompra.Cancelada))
    }

    @Test
    fun `fechas de vencimiento`() {
        assertEquals(LocalDate.parse("2026-11-13"), ComprasCalc.venceSugerido(LocalDate.parse("2026-11-06"), 0))
        assertEquals(LocalDate.parse("2026-12-06"), ComprasCalc.venceSugerido(LocalDate.parse("2026-11-06"), 30))
        assertEquals(15, ComprasCalc.diasParaVencer("2026-11-21", LocalDate.parse("2026-11-06")))
        assertEquals(-1, ComprasCalc.diasParaVencer("2026-11-05", LocalDate.parse("2026-11-06")))
    }

    @Test
    fun `compra valida de contado y a credito`() {
        assertNull(ComprasCalc.errorCompra(base, hoy))
        assertNull(ComprasCalc.errorCompra(base.copy(credito = true, vence = LocalDate.parse("2026-11-21")), hoy))
    }

    @Test
    fun `compra invalida`() {
        fun err(c: CompraNueva) = ComprasCalc.errorCompra(c, hoy).orEmpty()
        assertTrue(err(base.copy(proveedor = null)).contains("proveedor"))
        assertTrue(err(base.copy(dia = LocalDate.parse("2026-11-11"))).contains("futura"))
        assertTrue(err(base.copy(items = emptyList())).contains("al menos un producto"))
        assertTrue(err(base.copy(items = listOf(ItemCompra("a", "a", 0, 100)))).contains("cantidad entera"))
        assertTrue(err(base.copy(items = listOf(items[0], items[0]))).contains("repetido"))
        assertTrue(err(base.copy(items = listOf(ItemCompra("a", "a", 3, 0)))).contains("\$0"))
        assertTrue(err(base.copy(credito = true, vence = LocalDate.parse("2026-11-01"))).contains("antes de la compra"))
        assertTrue(err(base.copy(pago = PagoGasto.Caja, turno = null)).contains("turno abierto"))
    }

    @Test
    fun abonos() {
        val c = compra("1", "a", 30_000, 10_000, "2026-11-20", "2026-11-01")
        assertNull(ComprasCalc.errorAbono(c, 20_000, PagoGasto.Efectivo, null))
        assertTrue(ComprasCalc.errorAbono(c, 20_001, PagoGasto.Efectivo, null)!!.contains("mayor"))
        assertTrue(ComprasCalc.errorAbono(c, 0, PagoGasto.Efectivo, null)!!.contains("monto"))
        assertTrue(ComprasCalc.errorAbono(c.copy(estado = EstadoCompra.Pagada), 100, PagoGasto.Efectivo, null)!!.contains("ya no tiene saldo"))
        assertTrue(ComprasCalc.errorAbono(c, 100, PagoGasto.Caja, null)!!.contains("turno"))
        assertEquals(EstadoCompra.Pagada, ComprasCalc.estadoConPagado(30_000, 30_000))
        assertEquals(EstadoCompra.Pendiente, ComprasCalc.estadoConPagado(30_000, 29_999))
    }

    @Test
    fun `cuentas por pagar`() {
        val r = ComprasCalc.cuentasPorPagar(
            listOf(
                compra("1", "a", 10_000, 0, "2026-11-08", "2026-11-01"),
                compra("2", "a", 5_000, 1_000, "2026-11-15", "2026-11-05"),
                compra("3", "b", 20_000, 0, "2026-12-01", "2026-11-09"),
                compra("4", "b", 9_999, 9_999, "2026-11-01", "2026-10-20", EstadoCompra.Pagada),
            ),
            hoy,
        )
        assertEquals(34_000, r.totalCent)
        assertEquals(10_000, r.vencidoCent)
        assertEquals(4_000, r.semanaCent)
        assertEquals(listOf("1", "2", "3"), r.compras.map { it.compra.id })
        assertEquals(listOf(Triple("b", 20_000L, 0L), Triple("a", 14_000L, 10_000L)), r.porProveedor.map { Triple(it.proveedorId, it.saldoCent, it.vencidoCent) })
    }

    @Test
    fun `resumen sin canceladas y pagos del cajon`() {
        fun c(estado: EstadoCompra, credito: Boolean, total: Long, vararg piezas: Long) =
            Compra("x", "p", "P", items = piezas.map { ItemCompra("i", "i", it, 1) }, totalCent = total, dia = "", credito = credito, vence = "", pagadoCent = 0, estado = estado)
        val r = ComprasCalc.resumen(listOf(c(EstadoCompra.Pagada, false, 1000, 2), c(EstadoCompra.Pendiente, true, 3000, 5, 1), c(EstadoCompra.Cancelada, true, 9000, 9)))
        assertEquals(ComprasCalc.ResumenCompras(2, 4000, 3000, 8), r)
        fun p(pago: PagoGasto, cancelado: Boolean, monto: Long) = PagoProveedor("p$monto", "c", "P", montoCent = monto, pago = pago, dia = "", cancelado = cancelado)
        assertEquals(listOf(1L), ComprasCalc.pagosDelCajon(listOf(p(PagoGasto.Caja, false, 1), p(PagoGasto.Caja, true, 2), p(PagoGasto.Efectivo, false, 4))).map { it.montoCent })
    }

    @Test
    fun rfc() {
        assertTrue(ComprasCalc.rfcValido("RBA010101AB1"))
        assertTrue(ComprasCalc.rfcValido("GOMJ800101AB1"))
        assertTrue(ComprasCalc.rfcValido(""))
        assertFalse(ComprasCalc.rfcValido("RBA01"))
        assertFalse(ComprasCalc.rfcValido("rba010101ab1"))
    }

    @Test
    fun `folio fiscal - UUID del CFDI en mayusculas o vacio`() {
        assertTrue(ComprasCalc.folioFiscalValido("6F9619FF-8B86-D011-B42D-00C04FC964FF"))
        assertTrue(ComprasCalc.folioFiscalValido(""))
        assertFalse(ComprasCalc.folioFiscalValido("6F9619FF8B86D011B42D00C04FC964FF"))
        assertFalse(ComprasCalc.folioFiscalValido("6f9619ff-8b86-d011-b42d-00c04fc964ff"))
        assertFalse(ComprasCalc.folioFiscalValido("12345"))
    }

    @Test
    fun `errores del proveedor (mismos casos en compras test mjs)`() {
        val dias = "Los días de crédito deben ser un número entero entre 0 y 365."
        assertEquals(listOf("Proveedor", "Contacto"), ComprasCalc.PASOS_PROVEEDOR)
        assertEquals(null, ComprasCalc.errorProveedor("Bimbo", "", ""))
        assertEquals(null, ComprasCalc.errorProveedor("Bimbo", "rba010101ab1", "30"))
        assertEquals("Escribe el nombre del proveedor.", ComprasCalc.errorProveedor(" ", "", ""))
        assertEquals("El RFC no tiene el formato correcto (12 o 13 caracteres).", ComprasCalc.errorProveedor("Bimbo", "RBA01", ""))
        assertEquals(dias, ComprasCalc.errorProveedor("Bimbo", "", "366"))
        assertEquals(dias, ComprasCalc.errorProveedor("Bimbo", "", "1.5"))
        assertEquals(dias, ComprasCalc.errorProveedor("Bimbo", "", "abc"))
    }

    @Test
    fun `errores del gasto y su paso (mismos casos en compras test mjs)`() {
        fun e(montoCent: Long? = 5000, fechaFutura: Boolean = false, sueldo: Boolean = false, hayPersona: Boolean = false, descripcion: String = "Luz",
              pagoCaja: Boolean = false, hayTurno: Boolean = false, rfc: String = "", folioFiscal: String = "") =
            ComprasCalc.errorGasto(montoCent, fechaFutura, sueldo, hayPersona, descripcion, pagoCaja, hayTurno, rfc, folioFiscal)
        assertEquals(listOf("Gasto", "Pago", "Factura"), ComprasCalc.PASOS_GASTO)
        assertEquals(null, e())
        assertEquals("Escribe el monto." to "monto", e(montoCent = null))
        assertEquals("Escribe el monto." to "monto", e(montoCent = 0))
        assertEquals("Elige una fecha que no sea futura." to "dia", e(fechaFutura = true))
        assertEquals("Elige a quién se le paga el sueldo." to "persona", e(sueldo = true, descripcion = ""))
        assertEquals(null, e(sueldo = true, hayPersona = true, descripcion = ""))
        assertEquals("Escribe en qué se gastó." to "descripcion", e(descripcion = " "))
        assertEquals("Elige de qué caja (turno abierto) salió el dinero." to "turno", e(pagoCaja = true))
        assertEquals(null, e(rfc = "cfe370814qi0"))
        assertEquals("El RFC no tiene el formato correcto (12 o 13 caracteres)." to "rfc", e(rfc = "CFE"))
        assertEquals("El folio fiscal debe tener 36 caracteres con guiones (está en la factura)." to "folioFiscal", e(folioFiscal = "123"))
        assertEquals(listOf(1, 1, 1, 1, 2, 3, 3, 1), listOf("monto", "dia", "persona", "descripcion", "turno", "rfc", "folioFiscal", "").map(ComprasCalc::pasoDeCampoGasto))
    }

    @Test
    fun `pasos de la compra (mismos casos en compras test mjs)`() {
        assertEquals(listOf("Proveedor", "Productos", "Pago"), ComprasCalc.PASOS_COMPRA)
        assertEquals(listOf(1, 1, 2, 3, 3, 3, 1), (ComprasCalc.CAMPOS_COMPRA + "").map(ComprasCalc::pasoDeCampoCompra))
    }
}
