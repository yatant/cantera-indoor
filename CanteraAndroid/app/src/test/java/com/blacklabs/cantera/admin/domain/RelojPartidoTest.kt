package com.blacklabs.cantera.admin.domain

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class RelojPartidoTest {

    @Test
    fun `corre, se pausa y sigue donde se quedo`() {
        var r = RelojPartido.CERO
        assertFalse(r.enUso)
        assertEquals("00:00", r.texto(5_000))
        r = r.iniciar(10_000)
        assertTrue(r.corriendo)
        assertEquals("01:05", r.texto(75_000))
        r = r.pausar(75_000)
        assertFalse(r.corriendo)
        assertTrue(r.enUso)
        // En pausa no avanza
        assertEquals("01:05", r.texto(500_000))
        r = r.iniciar(500_000)
        assertEquals("01:15", r.texto(510_000))
    }

    @Test
    fun `alternar, iniciar dos veces y pausar en pausa no cambian de mas`() {
        val r = RelojPartido.CERO.iniciar(0)
        assertEquals(r, r.iniciar(9_000))
        assertEquals(RelojPartido(acumuladoMs = 3_000), r.alternar(3_000))
        assertEquals(RelojPartido(acumuladoMs = 3_000), RelojPartido(acumuladoMs = 3_000).pausar(99_000))
        assertEquals(RelojPartido(acumuladoMs = 3_000, desdeMs = 7_000), RelojPartido(acumuladoMs = 3_000).alternar(7_000))
    }

    @Test
    fun `tiempo en que van`() {
        val r = RelojPartido.CERO
        assertEquals("1T", r.textoMarcador(0))
        val segundo = r.conPeriodo(2).iniciar(0)
        assertEquals("2T · 00:30", segundo.textoMarcador(30_000))
        // Fuera de 1 a 4 se ajusta
        assertEquals(4, r.conPeriodo(9).periodo)
        assertEquals(1, r.conPeriodo(0).periodo)
        // Pausar y poner en cero conservan el tiempo en que van
        assertEquals(2, segundo.pausar(5_000).periodo)
        assertEquals(RelojPartido(periodo = 2), segundo.aCero())
    }

    @Test
    fun `mas de una hora y hora del telefono hacia atras`() {
        assertEquals("1:02:03", RelojPartido(acumuladoMs = 3_723_000).texto(0))
        // Si el reloj del teléfono se atrasa, no resta tiempo
        assertEquals(2, RelojPartido(acumuladoMs = 2_000, desdeMs = 10_000).segundos(5_000))
    }
}
