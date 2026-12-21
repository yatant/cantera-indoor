package com.blacklabs.cantera.admin.domain

import com.blacklabs.cantera.admin.data.Turno
import org.junit.Assert.assertEquals
import org.junit.Test

/** Mismos casos que scripts/cortes.test.mjs del panel. */
class CortesCajerosTest {

    private var n = 0
    private fun t(cajeroId: String, nombre: String, dif: Long, abierto: Boolean = false) =
        Turno("t${n++}", cajeroId, nombre, 0, abierto, null, diferenciaCent = if (abierto) null else dif)

    private val turnos = listOf(
        t("u1", "Ana", 0), t("u1", "Ana", -5000), t("u1", "Ana", 2000),
        t("u2", "Beto", -500), t("u2", "Beto", 0),
        t("u3", "Ciro", 0), t("u3", "Ciro", -99999, abierto = true),
    )

    @Test
    fun `totales solo de los cortes cerrados`() {
        assertEquals(CortesCajeros.Totales(6, 5500, 2000), CortesCajeros.totales(turnos))
        assertEquals(CortesCajeros.Totales(0, 0, 0), CortesCajeros.totales(emptyList()))
    }

    @Test
    fun `por cajero - primero a quien mas le falto, luego por nombre`() {
        assertEquals(
            listOf(
                CortesCajeros.Cajero("u1", "Ana", 3, 1, 5000, 2000, -3000),
                CortesCajeros.Cajero("u2", "Beto", 2, 1, 500, 0, -500),
                CortesCajeros.Cajero("u3", "Ciro", 1, 1, 0, 0, 0),
            ),
            CortesCajeros.porCajero(turnos),
        )
    }
}
