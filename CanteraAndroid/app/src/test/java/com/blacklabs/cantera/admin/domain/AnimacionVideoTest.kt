package com.blacklabs.cantera.admin.domain

import com.blacklabs.cantera.admin.domain.AnimacionVideo.Caja
import com.blacklabs.cantera.admin.domain.AnimacionVideo.Movimiento
import com.blacklabs.cantera.admin.domain.AvisosVideo.EquipoVivo
import com.blacklabs.cantera.admin.domain.AvisosVideo.EstadoVivo
import com.blacklabs.cantera.admin.domain.AvisosVideo.JugadorVivo
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class AnimacionVideoTest {

    private val caja = Caja(3f, 70f, 36f, 20f)
    private fun cerca(esperado: Float, real: Float) = assertEquals(esperado, real, 0.01f)

    @Test
    fun `el progreso va de 0 a 1 y no se pasa`() {
        assertEquals(0f, AnimacionVideo.progreso(0, 450))
        assertEquals(0.5f, AnimacionVideo.progreso(225, 450))
        assertEquals(1f, AnimacionVideo.progreso(900, 450))
        assertEquals(0f, AnimacionVideo.progreso(-10, 450))
        assertEquals(1f, AnimacionVideo.progreso(5, 0))
    }

    @Test
    fun `suave y rebote empiezan en 0 y terminan en 1, el rebote se pasa a medio camino`() {
        cerca(0f, AnimacionVideo.suave(0f))
        cerca(1f, AnimacionVideo.suave(1f))
        assertTrue(AnimacionVideo.suave(0.5f) > 0.5f)
        cerca(0f, AnimacionVideo.rebote(0f))
        cerca(1f, AnimacionVideo.rebote(1f))
        assertTrue((0..20).map { AnimacionVideo.rebote(it / 20f) }.any { it > 1f })
    }

    @Test
    fun `al deslizarse empieza fuera del video y termina en su lugar`() {
        val inicio = AnimacionVideo.cuadro(caja, Movimiento.DesdeIzquierda, 0f)
        cerca(-36f, inicio.caja.x)
        cerca(0f, inicio.alpha)
        val fin = AnimacionVideo.cuadro(caja, Movimiento.DesdeIzquierda, 1f)
        assertEquals(caja, fin.caja)
        cerca(1f, fin.alpha)

        val derecha = Caja(67f, 70f, 30f, 20f)
        cerca(100f, AnimacionVideo.cuadro(derecha, Movimiento.DesdeDerecha, 0f).caja.x)
        assertEquals(derecha, AnimacionVideo.cuadro(derecha, Movimiento.DesdeDerecha, 1f).caja)
        // Se ve antes de llegar: a medio camino ya está completa
        cerca(1f, AnimacionVideo.cuadro(derecha, Movimiento.DesdeDerecha, 0.5f).alpha)
    }

    @Test
    fun `crecer y acercar no mueven el centro`() {
        val centro = Caja(24f, 24f, 52f, 52f)
        val chico = AnimacionVideo.cuadro(centro, Movimiento.Crecer, 0f).caja
        cerca(52f * 0.6f, chico.ancho)
        cerca(50f, chico.x + chico.ancho / 2)
        cerca(50f, chico.y + chico.alto / 2)
        assertEquals(centro, AnimacionVideo.cuadro(centro, Movimiento.Crecer, 1f).caja)
        // Al salir no rebota: nunca pasa de su tamaño
        assertTrue((0..20).all { AnimacionVideo.cuadro(centro, Movimiento.Crecer, it / 20f, saliendo = true).caja.ancho <= 52.001f })

        val todo = Caja(0f, 0f, 100f, 100f)
        val acercando = AnimacionVideo.cuadro(todo, Movimiento.Acercar, 0f).caja
        cerca(108f, acercando.ancho)
        cerca(-4f, acercando.x)
        assertEquals(todo, AnimacionVideo.cuadro(todo, Movimiento.Acercar, 1f).caja)
    }

    @Test
    fun `la camara en vivo se encoge a la pantallita y crece de vuelta`() {
        // Entra en 650 ms y sale en 500 ms, sin pasarse de 0 ni de 1
        assertEquals(0.5f, AnimacionVideo.avanzarRepeticion(0f, entrando = true, ms = 325), 0.001f)
        assertEquals(1f, AnimacionVideo.avanzarRepeticion(0.9f, entrando = true, ms = 200), 0f)
        assertEquals(0.5f, AnimacionVideo.avanzarRepeticion(1f, entrando = false, ms = 250), 0.001f)
        assertEquals(0f, AnimacionVideo.avanzarRepeticion(0.1f, entrando = false, ms = 200), 0f)

        val destino = Caja(0.7f, 0.07f, 0.28f, 0.28f)
        assertEquals(Caja(0f, 0f, 1f, 1f) to 0f, AnimacionVideo.pantallita(0f, destino, 0.03f))
        assertEquals(destino to 0.03f, AnimacionVideo.pantallita(1f, destino, 0.03f))
        // A la mitad va a la mitad del camino (frena igual al llegar que al salir)
        val (mitad, radio) = AnimacionVideo.pantallita(0.5f, destino, 0.03f)
        cerca(0.35f, mitad.x)
        cerca(0.64f, mitad.ancho)
        cerca(0.015f, radio)
        // Al principio se mueve poquito: no brinca de golpe
        assertTrue(AnimacionVideo.pantallita(0.05f, destino, 0.03f).first.x < 0.7f * 0.05f)
    }

    @Test
    fun `marcador corto y lo que hizo el jugador del partido`() {
        val e = EstadoVivo(
            enCurso = false, partidoKey = null,
            local = EquipoVivo("Amaya", 2, listOf(JugadorVivo("Juan Pérez", goles = 2, amarillas = 1))),
            visitor = EquipoVivo("Ferro FC", 1, listOf(JugadorVivo("Luis", goles = 1))),
        )
        assertEquals("${Transmision.abreviatura("Amaya")} 2 - 1 ${Transmision.abreviatura("Ferro FC")}", AnimacionVideo.marcadorCorto(e))
        assertEquals("2 goles · 1 amarilla", AnimacionVideo.detalleJugador(e, " juan pérez "))
        assertEquals("1 gol", AnimacionVideo.detalleJugador(e, "Luis"))
        assertEquals("", AnimacionVideo.detalleJugador(e, "Nadie"))
        assertEquals("", AnimacionVideo.detalleJugador(null, "Luis"))
    }
}
