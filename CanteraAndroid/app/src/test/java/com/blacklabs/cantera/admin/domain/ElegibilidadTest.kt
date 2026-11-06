package com.blacklabs.cantera.admin.domain

import com.blacklabs.cantera.admin.data.Equipo
import com.blacklabs.cantera.admin.data.JugadorEquipo
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.LocalDate

class ElegibilidadTest {

    private val equipos = listOf(
        Equipo("Tigres", listOf(JugadorEquipo("Juan Pérez", "j1"), JugadorEquipo("PEDRO LÓPEZ"))),
        Equipo("Leones", listOf(JugadorEquipo("Luis", "j3"))),
    )
    private val hoy = LocalDate.of(2026, 11, 20)

    @Test
    fun `un jugador libre antes del limite puede entrar`() {
        assertTrue(Elegibilidad.revisar(equipos, "Leones", "j9", "Nuevo", "2026-12-01", hoy).isEmpty())
    }

    @Test
    fun `no puede estar en otro equipo del torneo, por id o por nombre en plantillas viejas`() {
        val porId = Elegibilidad.revisar(equipos, "Leones", "j1", "Juan Pérez", null, hoy)
        assertEquals(listOf(Elegibilidad.Motivo.EnOtroEquipo("Tigres")), porId)
        val porNombre = Elegibilidad.revisar(equipos, "Leones", "j7", "Pedro Lopez", null, hoy)
        assertEquals(listOf(Elegibilidad.Motivo.EnOtroEquipo("Tigres")), porNombre)
    }

    @Test
    fun `su propio equipo no cuenta como otro`() {
        assertTrue(Elegibilidad.revisar(equipos, "tigres", "j1", "Juan Pérez", null, hoy).isEmpty())
    }

    @Test
    fun `el dia limite todavia se puede y al dia siguiente ya no`() {
        assertFalse(Elegibilidad.fueraDeFecha("2026-11-20", hoy))
        assertTrue(Elegibilidad.fueraDeFecha("2026-11-19", hoy))
        assertFalse(Elegibilidad.fueraDeFecha(null, hoy))
        assertFalse(Elegibilidad.fueraDeFecha("no es fecha", hoy))
    }

    @Test
    fun `junta los dos motivos en un solo texto`() {
        val m = Elegibilidad.revisar(equipos, "Leones", "j1", "Juan Pérez", "2026-11-01", hoy)
        assertEquals(2, m.size)
        assertEquals("Juan Pérez ya está en Tigres y pasó la fecha límite de refuerzos (2026-11-01)", Elegibilidad.texto("Juan Pérez", m))
    }
}
