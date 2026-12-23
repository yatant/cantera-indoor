package com.blacklabs.cantera.admin.domain

import com.blacklabs.cantera.admin.domain.AvisosVideo.Aviso
import com.blacklabs.cantera.admin.domain.AvisosVideo.EquipoVivo
import com.blacklabs.cantera.admin.domain.AvisosVideo.EstadoVivo
import com.blacklabs.cantera.admin.domain.AvisosVideo.JugadorVivo
import com.blacklabs.cantera.admin.domain.AvisosVideo.Tipo
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class AvisosVideoTest {

    private fun enCurso(key: String = "Lunes-18:00", local: List<JugadorVivo> = emptyList(), visitor: List<JugadorVivo> = emptyList()) =
        EstadoVivo(
            enCurso = true, partidoKey = key,
            local = EquipoVivo("Amaya", local.sumOf { it.goles }, local),
            visitor = EquipoVivo("Ferro FC", visitor.sumOf { it.goles }, visitor),
        )

    private fun final(golesL: Int, golesV: Int, ganador: String?, empate: Boolean = false, desempate: String? = null) = EstadoVivo(
        enCurso = false, partidoKey = null,
        local = EquipoVivo("Amaya", golesL), visitor = EquipoVivo("Ferro FC", golesV),
        ganador = ganador, mvp = "Juan Pérez", mvpEquipo = "Amaya", empate = empate, desempate = desempate,
    )

    @Test
    fun `un aviso por cada gol o tarjeta nueva`() {
        val antes = enCurso(local = listOf(JugadorVivo("Juan", goles = 1)), visitor = listOf(JugadorVivo("Luis", faltas = 2)))
        val ahora = enCurso(
            local = listOf(JugadorVivo("Juan", goles = 3), JugadorVivo("Pedro", goles = 1)),
            visitor = listOf(JugadorVivo("Luis", faltas = 3, amarillas = 1)),
        )
        assertEquals(
            listOf(
                Aviso(Tipo.Gol, "Juan", "Amaya"), Aviso(Tipo.Gol, "Juan", "Amaya"),
                Aviso(Tipo.Gol, "Pedro", "Amaya"),
                Aviso(Tipo.Amarilla, "Luis", "Ferro FC"),
            ),
            AvisosVideo.avisosNuevos(antes, ahora),
        )
        val roja = enCurso(visitor = listOf(JugadorVivo("Luis", amarillas = 1, rojas = 1)))
        assertEquals(listOf(Aviso(Tipo.Roja, "Luis", "Ferro FC")), AvisosVideo.avisosNuevos(enCurso(visitor = listOf(JugadorVivo("Luis", amarillas = 1))), roja))
    }

    @Test
    fun `sin lectura anterior, de otro partido o al quitar un gol no hay avisos`() {
        val ahora = enCurso(local = listOf(JugadorVivo("Juan", goles = 2)))
        assertTrue(AvisosVideo.avisosNuevos(null, ahora).isEmpty())
        assertTrue(AvisosVideo.avisosNuevos(enCurso(key = "Lunes-17:00"), ahora).isEmpty())
        assertTrue(AvisosVideo.avisosNuevos(ahora, enCurso(local = listOf(JugadorVivo("Juan", goles = 1)))).isEmpty())
        assertTrue(AvisosVideo.avisosNuevos(ahora, final(2, 0, "Amaya")).isEmpty())
    }

    @Test
    fun `el final se reconoce por los equipos porque ya no trae la clave`() {
        assertTrue(AvisosVideo.esDelPartido(enCurso(), "Lunes-18:00", "Amaya", "Ferro FC"))
        assertFalse(AvisosVideo.esDelPartido(enCurso(), "Lunes-19:00", "Amaya", "Ferro FC"))
        assertTrue(AvisosVideo.esDelPartido(final(1, 0, "Amaya"), "Lunes-18:00", " amaya", "FERRO FC"))
        assertFalse(AvisosVideo.esDelPartido(final(1, 0, "Amaya"), "Lunes-18:00", "Tigres", "Ferro FC"))
        assertNull(AvisosVideo.finalDe(enCurso(), "Lunes-18:00", "Amaya", "Ferro FC"))
        assertEquals(3, AvisosVideo.finalDe(final(3, 1, "Amaya"), "Lunes-18:00", "Amaya", "Ferro FC")?.local?.goles)
    }

    @Test
    fun `linea del ganador`() {
        assertEquals("Ganó Amaya", AvisosVideo.lineaGanador(final(3, 1, "Amaya")))
        assertEquals("Ganó Ferro FC en penales", AvisosVideo.lineaGanador(final(2, 2, "Ferro FC", desempate = "penales")))
        assertEquals("Empate · 2 puntos cada uno", AvisosVideo.lineaGanador(final(2, 2, "Empate", empate = true, desempate = "shootouts")))
        assertEquals("Empate", AvisosVideo.lineaGanador(final(1, 1, null)))
    }

    @Test
    fun `el marcador conserva las faltas al finalizar`() {
        val vivo = enCurso(local = listOf(JugadorVivo("Juan", goles = 2, faltas = 4)), visitor = listOf(JugadorVivo("Luis", faltas = 1)))
        val ultimo = AvisosVideo.ultimoDelPartido(null, vivo, "Lunes-18:00", "Amaya", "Ferro FC")
        val conFinal = AvisosVideo.ultimoDelPartido(ultimo, final(2, 0, "Amaya"), "Lunes-18:00", "Amaya", "Ferro FC")
        val m = AvisosVideo.marcadorDe(conFinal, "Amaya", "Ferro FC")
        assertEquals("2-0", m.goles)
        assertEquals(4, m.faltasLocal)
        assertEquals(1, m.faltasVisitor)
        // Lo de otro partido no cambia lo último que se sabe
        assertEquals(ultimo, AvisosVideo.ultimoDelPartido(ultimo, enCurso(key = "Lunes-19:00"), "Lunes-18:00", "Amaya", "Ferro FC"))
        assertEquals("0-0", AvisosVideo.marcadorDe(null, "Amaya", "Ferro FC").goles)
    }

    @Test
    fun `el tiempo fuera no pausa el reloj y las demas pantallas si`() {
        assertFalse(AvisosVideo.Espera.TiempoFuera.pausaReloj)
        assertTrue(AvisosVideo.Espera.entries.filter { it != AvisosVideo.Espera.TiempoFuera }.all { it.pausaReloj })
    }

    @Test
    fun `texto del aviso`() {
        assertEquals("Gol · Juan · Amaya", Aviso(Tipo.Gol, "Juan", "Amaya").texto)
        assertEquals("Amarilla · Luis · Ferro FC", Aviso(Tipo.Amarilla, "Luis", "Ferro FC").texto)
    }
}
