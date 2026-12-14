package com.blacklabs.cantera.admin.data

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/** Espejo de scripts/escuela.test.mjs. */
class EscuelaValidarTest {
    @Test fun `alumno nombre y año con su campo`() {
        assertEquals(ErrorCampo("nombre", "Escribe el nombre."), validarAlumno("  ", 2016, 2026))
        assertEquals("anio", validarAlumno("Ana", 2000, 2026)?.campo)
        assertEquals("anio", validarAlumno("Ana", 2027, 2026)?.campo)
        assertEquals("anio", validarAlumno("Ana", null, 2026)?.campo)
        assertNull(validarAlumno("Ana", 2001, 2026))
        assertNull(validarAlumno("Ana", 2016, 2026))
    }

    @Test fun `pago y cuota con su campo`() {
        assertEquals(ErrorCampo("monto", "Escribe el monto pagado."), validarPago(null))
        assertEquals("monto", validarPago(0)?.campo)
        assertNull(validarPago(50_000))
        assertEquals(ErrorCampo("monto", "Escribe la cuota mensual."), validarCuota(null, 10))
        assertEquals("dia", validarCuota(50_000, 0)?.campo)
        assertEquals("dia", validarCuota(50_000, 29)?.campo)
        assertNull(validarCuota(0, 28))
    }
}
