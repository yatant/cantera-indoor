package com.blacklabs.cantera.admin.data

import org.junit.Assert.assertEquals
import org.junit.Test

/** Espejo de scripts/cobro.test.mjs: mismos casos del cobro en efectivo de la Caja. */
class EstadoCobroTest {
    @Test
    fun vacioEsPagoExacto() = assertEquals(EstadoCobro(4_500, 0, 0, null), estadoCobro(4_500, "  "))

    @Test
    fun pagaDeMasDaCambio() {
        assertEquals(EstadoCobro(10_000, 5_500, 0, null), estadoCobro(4_500, "100"))
        assertEquals(EstadoCobro(4_500, 0, 0, null), estadoCobro(4_500, "$45"))
    }

    @Test
    fun pagaDeMenosDiceCuantoFalta() =
        assertEquals(EstadoCobro(4_000, null, 500, "Faltan ${dinero(500)}."), estadoCobro(4_500, "40"))

    @Test
    fun importeNoValido() =
        assertEquals(EstadoCobro(null, null, 0, "Escribe un monto válido, por ejemplo 200 o 150.50."), estadoCobro(4_500, "abc"))
}
