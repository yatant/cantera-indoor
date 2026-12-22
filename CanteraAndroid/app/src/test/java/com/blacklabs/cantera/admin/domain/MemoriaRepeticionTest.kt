package com.blacklabs.cantera.admin.domain

import com.blacklabs.cantera.admin.domain.MemoriaRepeticion.Cuadro
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class MemoriaRepeticionTest {

    /** 30 cuadros por segundo con un cuadro clave cada 2 segundos, durante [segundos]. */
    private fun llenar(m: MemoriaRepeticion, segundos: Int, desdeUs: Long = 0) {
        val paso = 1_000_000L / 30
        repeat(segundos * 30) { i -> m.agregar(Cuadro(ByteArray(1), desdeUs + i * paso, clave = i % 60 == 0)) }
    }

    @Test
    fun `no guarda nada antes del primer cuadro clave`() {
        val m = MemoriaRepeticion()
        m.agregar(Cuadro(ByteArray(1), 0, clave = false))
        assertTrue(m.ultimos().isEmpty())
        assertFalse(m.lista())
    }

    @Test
    fun `guarda solo la ventana y empieza en cuadro clave`() {
        val m = MemoriaRepeticion()
        llenar(m, 60)
        val s = m.segundos()
        assertTrue("guarda $s s", s >= MemoriaRepeticion.VENTANA_S && s < MemoriaRepeticion.VENTANA_S + 2)
        assertTrue(m.ultimos(60).first().clave)
        assertTrue(m.lista())
    }

    @Test
    fun `los ultimos 10 segundos empiezan en un cuadro clave y nunca duran menos`() {
        val m = MemoriaRepeticion()
        llenar(m, 30)
        val r = m.ultimos(10)
        assertTrue(r.first().clave)
        val dura = (r.last().tiempoUs - r.first().tiempoUs) / 1_000_000f
        assertTrue("dura $dura s", dura >= 10f && dura < 12f)
    }

    @Test
    fun `alcanza para la repeticion mas larga`() {
        val m = MemoriaRepeticion()
        llenar(m, 60)
        MemoriaRepeticion.DURACIONES.forEach { s ->
            val r = m.ultimos(s)
            val dura = (r.last().tiempoUs - r.first().tiempoUs) / 1_000_000f
            assertTrue("$s s dura $dura s", dura >= s)
        }
        assertTrue(MemoriaRepeticion.DURACIONES.max() < MemoriaRepeticion.VENTANA_S)
    }

    @Test
    fun `si el tiempo regresa empieza de nuevo`() {
        val m = MemoriaRepeticion()
        llenar(m, 10, desdeUs = 50_000_000)
        llenar(m, 3, desdeUs = 0)
        assertEquals(0L, m.ultimos(60).first().tiempoUs)
        m.vaciar()
        assertEquals(0f, m.segundos())
    }
}
