package com.blacklabs.cantera.admin.ui.components

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/** Espejo de scripts/visual.test.mjs (panel web): mismos casos. */
class VisualTest {
    @Test fun `color de equipo fijo sin importar acentos, mayusculas ni espacios`() {
        assertEquals(0xc026d3L, Visual.colorEquipo("Tigres"))
        assertEquals(0xdb2777L, Visual.colorEquipo("Atlético"))
        assertEquals(0xdb2777L, Visual.colorEquipo("atletico"))
        assertEquals(0xdb2777L, Visual.colorEquipo("  ATLÉTICO "))
        assertEquals(0xd97706L, Visual.colorEquipo("CANTERA"))
        assertEquals(0x4f46e5L, Visual.colorEquipo("Pumas de la Ñ"))
        assertEquals(0x737373L, Visual.colorEquipo(""))
    }

    @Test fun iniciales() {
        assertEquals("RM", Visual.iniciales("Real Madrid"))
        assertEquals("JP", Visual.iniciales("  juan   pérez lópez "))
        assertEquals("TI", Visual.iniciales("Tigres"))
        assertEquals("X", Visual.iniciales("X"))
        assertEquals("?", Visual.iniciales(""))
        assertEquals("?", Visual.iniciales(null))
    }

    @Test fun `saludo segun la hora`() {
        assertEquals("Buenas noches", Visual.saludo(4))
        assertEquals("Buenos días", Visual.saludo(5))
        assertEquals("Buenos días", Visual.saludo(11))
        assertEquals("Buenas tardes", Visual.saludo(12))
        assertEquals("Buenas tardes", Visual.saludo(18))
        assertEquals("Buenas noches", Visual.saludo(19))
        assertEquals("Buenas noches", Visual.saludo(0))
    }

    @Test fun roles() {
        assertEquals("Administrador", Visual.rolDe("admin").nombre)
        assertEquals("Árbitro", Visual.rolDe("arbitro").nombre)
        assertEquals(0x16a34aL, Visual.rolDe("cajero").color)
        assertEquals("Sin rol", Visual.rolDe("otro").nombre)
    }

    @Test fun `tema en 3 pasos`() {
        assertEquals("dark", Visual.siguienteTema(null))
        assertEquals("light", Visual.siguienteTema("dark"))
        assertNull(Visual.siguienteTema("light"))
        assertEquals("Tema automático", Visual.nombreTema(null))
    }
}
