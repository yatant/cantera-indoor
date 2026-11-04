package com.blacklabs.cantera.admin.domain

import com.blacklabs.cantera.admin.data.Equipo
import com.blacklabs.cantera.admin.data.JugadorEquipo
import org.junit.Assert.assertEquals
import org.junit.Test

class MezclarEquiposTest {

    private fun j(nombre: String, id: String? = null) = JugadorEquipo(nombre, id)

    private val base = listOf(
        Equipo("Tigres", listOf(j("Ana", "a"), j("Beto", "b"))),
        Equipo("Leones", listOf(j("Caro", "c"))),
    )

    @Test
    fun `sin cambios remotos guarda el borrador tal cual`() {
        val editados = listOf(Equipo("Tigres", listOf(j("Ana", "a"))), Equipo("Leones", listOf(j("Caro", "c"), j("Dani", "d"))))
        assertEquals(editados, MezclarEquipos.mezclar(base, editados, base))
    }

    @Test
    fun `conserva el refuerzo que agrego el arbitro mientras se editaba`() {
        val remotos = listOf(base[0].copy(jugadores = base[0].jugadores + j("Refuerzo", "r")), base[1])
        val editados = listOf(base[0], base[1].copy(jugadores = base[1].jugadores + j("Dani", "d")))

        val esperado = listOf(
            Equipo("Tigres", listOf(j("Ana", "a"), j("Beto", "b"), j("Refuerzo", "r"))),
            Equipo("Leones", listOf(j("Caro", "c"), j("Dani", "d"))),
        )
        assertEquals(esperado, MezclarEquipos.mezclar(base, editados, remotos))
    }

    @Test
    fun `respeta los jugadores que el admin quito`() {
        val editados = listOf(base[0].copy(jugadores = listOf(j("Ana", "a"))), base[1])
        assertEquals(editados, MezclarEquipos.mezclar(base, editados, base))
    }

    @Test
    fun `el refuerzo sigue a su equipo aunque el admin lo haya renombrado`() {
        val remotos = listOf(base[0].copy(jugadores = base[0].jugadores + j("Refuerzo", "r")), base[1])
        val editados = listOf(base[0].copy(nombre = "Tigres FC"), base[1])
        val renombres = RenombrarEquipos(mapOf("Tigres" to "Tigres FC"))

        val resultado = MezclarEquipos.mezclar(base, editados, remotos, renombres)
        assertEquals(Equipo("Tigres FC", listOf(j("Ana", "a"), j("Beto", "b"), j("Refuerzo", "r"))), resultado[0])
    }

    @Test
    fun `si el admin borro el equipo no lo revive`() {
        val remotos = listOf(base[0].copy(jugadores = base[0].jugadores + j("Refuerzo", "r")), base[1])
        val editados = listOf(base[1])
        assertEquals(editados, MezclarEquipos.mezclar(base, editados, remotos))
    }

    @Test
    fun `no duplica un refuerzo que el admin movio a otro equipo`() {
        val remotos = listOf(base[0].copy(jugadores = base[0].jugadores + j("Refuerzo", "r")), base[1])
        // El admin ya había agregado al mismo jugador en Leones
        val editados = listOf(base[0], base[1].copy(jugadores = base[1].jugadores + j("Refuerzo", "r")))
        assertEquals(editados, MezclarEquipos.mezclar(base, editados, remotos))
    }

    @Test
    fun `refuerzos sin jugadorId se comparan por nombre sin acentos`() {
        val baseViejo = listOf(Equipo("Tigres", listOf(j("José Pérez"))))
        val remotos = listOf(Equipo("Tigres", listOf(j("José Pérez"), j("Luis"))))
        val editados = listOf(Equipo("TIGRES", listOf(j("JOSE PEREZ"))))

        val esperado = listOf(Equipo("TIGRES", listOf(j("JOSE PEREZ"), j("Luis"))))
        assertEquals(esperado, MezclarEquipos.mezclar(baseViejo, editados, remotos))
    }

    @Test
    fun `agrega al final un equipo creado desde otro dispositivo`() {
        val remotos = base + Equipo("Pumas", listOf(j("Eva", "e")))
        val resultado = MezclarEquipos.mezclar(base, base, remotos)
        assertEquals(base + Equipo("Pumas", listOf(j("Eva", "e"))), resultado)
    }
}
