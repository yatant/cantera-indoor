package com.blacklabs.cantera.admin.domain

import com.blacklabs.cantera.admin.domain.SugerenciaMvp.Candidato
import com.blacklabs.cantera.admin.domain.SugerenciaMvp.Sugerido
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/** Espejo de scripts/mvp.test.mjs: mismos casos. */
class SugerenciaMvpTest {
    private fun j(goles: Int, faltas: Int = 0, asistencia: Boolean = true) = Candidato(goles, faltas, 0, asistencia)

    @Test
    fun sugerenciaDeMvp() {
        assertEquals(Sugerido("local", 1), SugerenciaMvp.sugerir(listOf(j(1), j(3)), listOf(j(2)), "local"))
        assertEquals(Sugerido("visitor", 0), SugerenciaMvp.sugerir(listOf(j(2)), listOf(j(2)), "visitor"))
        assertEquals(Sugerido("visitor", 0), SugerenciaMvp.sugerir(listOf(j(2, faltas = 3)), listOf(j(2, faltas = 1)), null))
        assertEquals(Sugerido("local", 1), SugerenciaMvp.sugerir(listOf(j(5, asistencia = false), j(1)), emptyList(), "local"))
        assertNull(SugerenciaMvp.sugerir(listOf(j(0)), listOf(j(0)), "local"))
        assertNull(SugerenciaMvp.sugerir(emptyList(), emptyList(), null))
    }

    @Test
    fun ladoGanador() {
        assertEquals("local", SugerenciaMvp.ladoGanador(3, 1, null, "A"))
        assertEquals("visitor", SugerenciaMvp.ladoGanador(0, 2, null, "A"))
        assertEquals("local", SugerenciaMvp.ladoGanador(1, 1, "A", "A"))
        assertEquals("visitor", SugerenciaMvp.ladoGanador(1, 1, "B", "A"))
        assertNull(SugerenciaMvp.ladoGanador(1, 1, null, "A"))
    }
}
