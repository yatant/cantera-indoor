package com.blacklabs.cantera.admin.data

import org.junit.Assert.assertEquals
import org.junit.Test

class CanchasTest {
    @Test
    fun `futbol rapido conserva las rutas de siempre`() {
        assertEquals("2026-W45", Canchas.rapido.jornadaId("2026-W45"))
        assertEquals("partido", Canchas.rapido.enVivoId)
    }

    @Test
    fun `las canchas nuevas tienen su propia jornada y su propia TV`() {
        assertEquals("2026-W45_mini6", Canchas.mini6.jornadaId("2026-W45"))
        assertEquals("2026-W45_f7", Canchas.f7.jornadaId("2026-W45"))
        assertEquals("mini6", Canchas.mini6.enVivoId)
        assertEquals("f7", Canchas.f7.enVivoId)
    }

    @Test
    fun `torneos sin cancha o con una desconocida son de futbol rapido`() {
        assertEquals(Canchas.rapido, Canchas.de(null))
        assertEquals(Canchas.rapido, Canchas.de("otra"))
        assertEquals(Cancha.RAPIDO, torneoFrom("t1", mapOf("nombre" to "Viejo")).canchaId)
        assertEquals("f7", torneoFrom("t2", mapOf("nombre" to "Nuevo", "cancha" to "f7")).canchaId)
    }

    @Test
    fun `el desempate depende de la cancha`() {
        assertEquals(Desempate.Shootouts, Canchas.rapido.desempate)
        assertEquals(Desempate.Penales, Canchas.mini6.desempate)
        assertEquals(Desempate.Penales, Canchas.f7.desempate)
    }
}
