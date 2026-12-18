package com.blacklabs.cantera.admin.domain

import com.blacklabs.cantera.admin.domain.Interaccion.Tramo
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** Espejo de scripts/interaccion.test.mjs: mismos casos. */
class InteraccionTest {
    @Test
    fun resaltarBusquedaSinAcentosNiMayusculas() {
        assertEquals(listOf(Tramo("Íker ", false), Tramo("Ram", true), Tramo("írez", false)), Interaccion.tramosCoincidencia("Íker Ramírez", "ram"))
        assertEquals(listOf(Tramo("Íker", true), Tramo(" Ramírez", false)), Interaccion.tramosCoincidencia("Íker Ramírez", "IKER"))
        assertEquals(listOf(Tramo("Pumas", false)), Interaccion.tramosCoincidencia("Pumas", ""))
        assertEquals(emptyList<Tramo>(), Interaccion.tramosCoincidencia("", "x"))
        assertEquals(listOf(Tramo("Tigres", false)), Interaccion.tramosCoincidencia("Tigres", "zz"))
        assertEquals(
            listOf(Tramo("ana", true), Tramo(" b", false), Tramo("ana", true), Tramo("na", false)),
            Interaccion.tramosCoincidencia("ana banana", "ana"),
        )
        assertEquals(listOf(Tramo("Peña", true)), Interaccion.tramosCoincidencia("Peña", "pena"))
    }

    @Test
    fun diaRelativo() {
        assertEquals("Hoy", Interaccion.diaRelativo("2026-11-06", "2026-11-06"))
        assertEquals("Ayer", Interaccion.diaRelativo("2026-11-05", "2026-11-06"))
        assertEquals("Mañana", Interaccion.diaRelativo("2026-11-07", "2026-11-06"))
        assertEquals("Ayer", Interaccion.diaRelativo("2026-12-31", "2027-01-01"))
        assertNull(Interaccion.diaRelativo("2026-11-01", "2026-11-06"))
        assertNull(Interaccion.diaRelativo("", "2026-11-06"))
    }

    @Test
    fun cuantoFalta() {
        assertEquals("Ahora", Interaccion.faltaPara(0))
        assertEquals("en 5 min", Interaccion.faltaPara(5))
        assertEquals("en 59 min", Interaccion.faltaPara(59))
        assertEquals("en 1 h", Interaccion.faltaPara(60))
        assertEquals("en 1 h 30 min", Interaccion.faltaPara(90))
        assertEquals("en 23 h 59 min", Interaccion.faltaPara(1439))
        assertNull(Interaccion.faltaPara(1440))
        assertNull(Interaccion.faltaPara(-1))
    }

    @Test
    fun indicadorDeCargaConRetraso() {
        assertFalse(Interaccion.mostrarCarga(true, 100))
        assertTrue(Interaccion.mostrarCarga(true, 300))
        assertFalse(Interaccion.mostrarCarga(false, 1000))
    }

    @Test
    fun nombresRepetidos() {
        assertEquals(listOf("Tigres"), Interaccion.repetidos(listOf("Tigres", "Pumas"), listOf("TIGRES")))
        assertEquals(listOf("atletico"), Interaccion.repetidos(listOf("Atlético", "atletico ", "León")))
        assertEquals(emptyList<String>(), Interaccion.repetidos(listOf("  ", "Halcones"), listOf("Pumas")))
    }

    @Test
    fun nombresPegados() {
        assertEquals(listOf("Tigres", "Pumas", "Halcones", "Leones FC"), Interaccion.nombresPegados("1. Tigres\n2) Pumas\n- Halcones\n\n• Leones  FC"))
        assertEquals(listOf("Águilas", "Cobras", "Lobos"), Interaccion.nombresPegados("Águilas, Cobras; Lobos"))
        assertEquals(emptyList<String>(), Interaccion.nombresPegados(""))
    }

    @Test
    fun atajosDeFecha() {
        // 2026-12-11 es viernes: la semana empieza el lunes 7
        assertEquals(true, Interaccion.enRango("2026-12-11", "hoy", "2026-12-11"))
        assertEquals(false, Interaccion.enRango("2026-12-10", "hoy", "2026-12-11"))
        assertEquals(true, Interaccion.enRango("2026-12-07", "semana", "2026-12-11"))
        assertEquals(false, Interaccion.enRango("2026-12-06", "semana", "2026-12-11"))
        assertEquals(true, Interaccion.enRango("2026-12-01", "mes", "2026-12-11"))
        assertEquals(false, Interaccion.enRango("", "mes", "2026-12-11"))
    }

    @Test
    fun etiquetaDeSumarYTarjetasEnPalabras() {
        assertEquals("Sumar gol a JUAN PÉREZ. Lleva 2", Interaccion.etiquetaSumar("gol", "JUAN PÉREZ", 2))
        assertEquals("Sumar falta a jugador. Lleva 0", Interaccion.etiquetaSumar("falta", "  ", 0))
        assertEquals("", Interaccion.textoTarjetas(0, 0))
        assertEquals("1 amarilla", Interaccion.textoTarjetas(1, 0))
        assertEquals("2 amarillas y roja", Interaccion.textoTarjetas(2, 1))
        assertEquals("roja", Interaccion.textoTarjetas(0, 1))
    }
}
