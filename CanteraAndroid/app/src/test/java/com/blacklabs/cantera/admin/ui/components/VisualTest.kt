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

    @Test fun `acento de cada seccion`() {
        assertEquals(0xd22a2dL, Visual.colorSeccion("inicio"))
        assertEquals(0xd97706L, Visual.colorSeccion("torneos"))
        assertEquals(0x4f46e5L, Visual.colorSeccion("jornada"))
        assertEquals(0x16a34aL, Visual.colorSeccion("partidos"))
        assertEquals(0xea580cL, Visual.colorSeccion("tienda"))
        assertEquals(0x0d9488L, Visual.colorSeccion("cobros"))
        assertEquals(0x7c3aedL, Visual.colorSeccion("escuela"))
        assertEquals(0x0284c7L, Visual.colorSeccion("jugadores"))
        assertEquals(0xdb2777L, Visual.colorSeccion("cuenta"))
        assertEquals(Visual.GRIS, Visual.colorSeccion("otra"))
        // Toda sección de la app tiene su acento
        com.blacklabs.cantera.admin.ui.Seccion.entries.forEach {
            assert(Visual.colorSeccion(it.name.lowercase()) != Visual.GRIS) { "${it.name} sin acento" }
        }
    }

    @Test
    fun tonoDePorcentaje() {
        assertEquals("bajo", Visual.tonoPorcentaje(0))
        assertEquals("bajo", Visual.tonoPorcentaje(39.9))
        assertEquals("medio", Visual.tonoPorcentaje(40))
        assertEquals("alto", Visual.tonoPorcentaje(75))
        assertEquals("bajo", Visual.tonoPorcentaje(null))
        assertEquals(0x16a34aL, Visual.colorTono("alto"))
    }

    @Test
    fun tonoDeLaBitacora() {
        assertEquals("quita", Visual.tonoAccion("venta_cancelada"))
        assertEquals("quita", Visual.tonoAccion("pago_escuela_quitado"))
        assertEquals("quita", Visual.tonoAccion("torneo_eliminado"))
        assertEquals("autoriza", Visual.tonoAccion("cortesia"))
        assertEquals("ajusta", Visual.tonoAccion("inventario"))
        assertEquals("cambia", Visual.tonoAccion("usuario_modificado"))
        assertEquals(0x7c3aedL, Visual.colorAccion("autoriza"))
    }
}
