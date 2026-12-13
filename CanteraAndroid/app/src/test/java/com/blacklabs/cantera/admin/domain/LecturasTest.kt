package com.blacklabs.cantera.admin.domain

import org.junit.Assert.assertEquals
import org.junit.Test

/** Espejo de scripts/lecturas.test.mjs: mismos casos. */
class LecturasTest {
    @Test
    fun `la copia local no cuesta`() {
        assertEquals(0, Lecturas.de(desdeCache = true, esConsulta = true, tamano = 5))
        assertEquals(0, Lecturas.de(desdeCache = true, esConsulta = false))
    }

    @Test
    fun `un documento suelto cuesta 1 cada vez que llega del servidor`() {
        assertEquals(1, Lecturas.de(desdeCache = false, esConsulta = false))
        assertEquals(1, Lecturas.de(desdeCache = false, esConsulta = false, anteriorDesdeCache = false))
    }

    @Test
    fun `una consulta cobra todo la primera vez o al reabrir y luego solo lo que cambio`() {
        assertEquals(5, Lecturas.de(false, true, null, tamano = 5, cambios = 5))
        assertEquals(5, Lecturas.de(false, true, true, tamano = 5, cambios = 0))
        assertEquals(1, Lecturas.de(false, true, null, tamano = 0, cambios = 0))
        assertEquals(2, Lecturas.de(false, true, false, tamano = 5, cambios = 2))
        assertEquals(0, Lecturas.de(false, true, false, tamano = 5, cambios = 0))
    }

    @Test
    fun `el medidor suma por modulo y da el total`() {
        val m = Lecturas.Medidor()
        m.sumar("tienda", 40)
        m.sumar("cobros", 3)
        m.sumar("tienda", 2)
        m.sumar("cobros", 0)
        assertEquals(mapOf("tienda" to 42, "cobros" to 3, "total" to 45), m.resumen())
    }
}
