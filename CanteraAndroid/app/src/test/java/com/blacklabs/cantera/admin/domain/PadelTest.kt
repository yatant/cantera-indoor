package com.blacklabs.cantera.admin.domain

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** Mismos casos que scripts/padel.test.mjs del panel web. */
class PadelTest {

    private fun horario(vararg cambios: Pair<DiaPadel, HorarioDiaPadel>) = Padel.horarioPorDefecto() + cambios

    @Test
    fun `sin documento usa el horario por defecto y precio 0`() {
        val c = Padel.config(null)
        assertFalse(c.configurado)
        assertEquals(0L, c.precioHoraCent)
        assertEquals(HorarioDiaPadel(true, "08:00", "22:00"), c.horario[DiaPadel.Domingo])
        assertEquals(14, Padel.horasDelDia(c, "2026-11-16").size)
    }

    @Test
    fun `lee el horario guardado y repone los dias invalidos`() {
        val c = Padel.config(
            mapOf(
                "precioHoraCent" to 35000L,
                "horario" to mapOf(
                    "lunes" to mapOf("abierto" to false, "abre" to "07:00", "cierra" to "23:00"),
                    "martes" to mapOf("abre" to "7", "cierra" to "23:00"),
                ),
            ),
        )
        assertTrue(c.configurado)
        assertEquals(35000L, c.precioHoraCent)
        assertFalse(c.horario[DiaPadel.Lunes]!!.abierto)
        assertEquals(HorarioDiaPadel(true, "08:00", "22:00"), c.horario[DiaPadel.Martes])
        assertEquals(0L, Padel.config(mapOf("precioHoraCent" to -5L)).precioHoraCent)
    }

    @Test
    fun `dia de la semana de una fecha`() {
        assertEquals(DiaPadel.Lunes, Padel.diaDe("2026-11-16"))
        assertEquals(DiaPadel.Sabado, Padel.diaDe("2026-11-14"))
        assertEquals(DiaPadel.Domingo, Padel.diaDe("2026-11-15"))
    }

    @Test
    fun `horas del dia - rentas de 1 hora que caben antes de cerrar`() {
        val c = ConfigPadel(
            horario = horario(
                DiaPadel.Sabado to HorarioDiaPadel(true, "07:30", "10:00"),
                DiaPadel.Domingo to HorarioDiaPadel(true, "22:00", "24:00"),
                DiaPadel.Lunes to HorarioDiaPadel(false, "08:00", "22:00"),
            ),
        )
        assertEquals(listOf("07:30", "08:30"), Padel.horasDelDia(c, "2026-11-14"))
        assertEquals(listOf("22:00", "23:00"), Padel.horasDelDia(c, "2026-11-15"))
        assertEquals(emptyList<String>(), Padel.horasDelDia(c, "2026-11-16"))
    }

    @Test
    fun `valida el horario antes de guardar`() {
        assertNull(Padel.errorHorario(horario()))
        assertEquals("Martes: escribe las horas como 08:00.", Padel.errorHorario(horario(DiaPadel.Martes to HorarioDiaPadel(true, "9:00", "22:00"))))
        assertEquals("Viernes: cierra al menos 1 hora después de abrir.", Padel.errorHorario(horario(DiaPadel.Viernes to HorarioDiaPadel(true, "21:30", "22:00"))))
        assertNull(Padel.errorHorario(horario(DiaPadel.Viernes to HorarioDiaPadel(false, "21:30", "22:00"))))
        assertEquals(1440, Padel.minutos("24:00"))
        assertNull(Padel.minutos("25:00"))
    }

    @Test
    fun `un documento por mes y un id por cancha y hora`() {
        assertEquals("2026-11", Padel.mesDe("2026-11-30"))
        assertEquals("2026-11-14_1800_negra", Padel.idApartado("2026-11-14", "18:00", "negra"))
    }

    @Test
    fun `valida nombre y telefono de quien aparta`() {
        assertEquals("Escribe el nombre de quien aparta.", Padel.errorApartado(" ", "5512345678"))
        assertEquals("Escribe un teléfono de 10 dígitos.", Padel.errorApartado("Ana", "55 1234"))
        assertNull(Padel.errorApartado("Ana", "55 1234 5678"))
        assertNull(Padel.errorApartado("Ana", "+52 55 1234 5678"))
    }

    @Test
    fun `apartados ordenados y tabla del dia con las dos canchas`() {
        fun a(cancha: String, fecha: String, inicio: String, nombre: String) =
            mapOf("cancha" to cancha, "fecha" to fecha, "inicio" to inicio, "minutos" to 60L, "nombre" to nombre, "telefono" to "5511111111", "precioCent" to 30000L)
        val datos = mapOf(
            "mes" to "2026-11",
            "apartados" to mapOf(
                "2026-11-14_0900_azul" to a("azul", "2026-11-14", "09:00", "Beto"),
                "2026-11-14_0900_negra" to a("negra", "2026-11-14", "09:00", "Ana"),
                "2026-11-14_0600_negra" to a("negra", "2026-11-14", "06:00", "Temprano"),
                "2026-11-15_1000_negra" to a("negra", "2026-11-15", "10:00", "Otro día"),
            ),
        )
        val lista = Padel.apartados(datos)
        assertEquals(listOf("Temprano", "Ana", "Beto", "Otro día"), lista.map { it.nombre })
        val c = ConfigPadel(30000, horario(DiaPadel.Sabado to HorarioDiaPadel(true, "08:00", "11:00")), true)
        val t = Padel.tablaDelDia(c, lista, "2026-11-14")
        assertEquals(listOf("06:00", "08:00", "09:00", "10:00"), t.map { it.hora })
        assertTrue(t[0].fuera)
        assertFalse(t[1].fuera)
        assertEquals(listOf("Ana", "Beto"), t[2].celdas.map { it.apartado?.nombre })
        assertEquals(listOf(null, null), t[1].celdas.map { it.apartado })
        assertEquals(0, Padel.apartados(null).size)
    }
}
