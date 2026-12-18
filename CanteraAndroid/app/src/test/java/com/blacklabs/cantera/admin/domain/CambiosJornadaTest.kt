package com.blacklabs.cantera.admin.domain

import com.blacklabs.cantera.admin.data.PartidoSemana
import com.blacklabs.cantera.admin.domain.CambiosJornada.Resumen
import org.junit.Assert.assertEquals
import org.junit.Test

/** Espejo de «cambios de la jornada» en scripts/jornada.test.mjs. */
class CambiosJornadaTest {
    private fun p(key: String, local: String, visitor: String?, torneoId: String = "t1") =
        key to PartidoSemana(key, local, visitor, torneoId, "Liga")

    @Test
    fun nuevosMovidosEditadosYQuitados() {
        val remotos = mapOf(p("Lunes-19:00", "A", "B"), p("Lunes-20:00", "C", "D"), p("Martes-19:00", "E", "F"))
        val locales = mapOf(p("Lunes-21:00", "A", "B"), p("Lunes-20:00", "C", "G"), p("Miércoles-19:00", "H", null))
        assertEquals(Resumen(1, 1, 1, 1), CambiosJornada.resumen(remotos, locales))
        assertEquals("1 nuevo, 1 movido, 1 editado y 1 quitado", CambiosJornada.texto(CambiosJornada.resumen(remotos, locales)))
        assertEquals(Resumen(0, 0, 0, 0), CambiosJornada.resumen(remotos, remotos))
        assertEquals("Sin cambios", CambiosJornada.texto(Resumen(0, 0, 0, 0)))
        assertEquals("3 nuevos y 2 quitados", CambiosJornada.texto(Resumen(3, 0, 0, 2)))
        assertEquals(Resumen(1, 0, 0, 0), CambiosJornada.resumen(emptyMap(), mapOf(p("Lunes-19:00", "A", "B"))))
        assertEquals(listOf("b", "c"), CambiosJornada.horariosNuevos(mapOf("a" to 1), mapOf("a" to 1, "b" to 2, "c" to 3)))
    }
}
