package com.blacklabs.cantera.admin.domain

import org.junit.Assert.assertEquals
import org.junit.Test

/** Mismos casos que «siguiente paso» en scripts/producto.test.mjs. */
class PasosFormularioTest {
    @Test fun `siguiente paso`() {
        assertEquals(2, PasosFormulario.siguiente(1, 4, "", 0))
        assertEquals(2, PasosFormulario.siguiente(1, 4, "Escribe el nombre", 2)) // de un paso posterior: avanza
        assertEquals(2, PasosFormulario.siguiente(2, 4, "Escribe el nombre", 2)) // de este paso: se queda
        assertEquals(2, PasosFormulario.siguiente(3, 4, "Escribe el nombre", 2)) // de uno anterior: regresa
        assertEquals(2, PasosFormulario.siguiente(2, 4, "Sin conexión", 0))      // al pie: se queda
        assertEquals(4, PasosFormulario.siguiente(4, 4, null, 0))
    }
}
