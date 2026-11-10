package com.blacklabs.cantera.admin.domain

import org.junit.Assert.assertEquals
import org.junit.Test

class RenombrarJugadorTest {

    private val cambio = RenombrarJugador("j1", "JUAN PEREZ", "JUAN PÉREZ LÓPEZ")

    private val equipos = listOf(
        mapOf("nombre" to "TIGRES", "jugadores" to listOf(
            mapOf("nombre" to "JUAN PEREZ", "jugadorId" to "j1"),
            mapOf("nombre" to "ANA", "jugadorId" to "j2"),
        )),
        mapOf("nombre" to "LEONES", "jugadores" to listOf(
            // Homónimo en otro equipo, sin id: no es él
            "JUAN PEREZ",
        ), "color" to "rojo"),
    )

    @Test
    fun `encuentra sus equipos por id`() {
        assertEquals(setOf("TIGRES"), cambio.equiposDelJugador(equipos))
    }

    @Test
    fun `cambia su nombre en la plantilla sin tocar a los demas ni otros campos`() {
        @Suppress("UNCHECKED_CAST")
        val r = cambio.equipos(equipos) as List<Map<String, Any?>>
        val tigres = r[0]["jugadores"] as List<*>
        assertEquals(mapOf("nombre" to "JUAN PÉREZ LÓPEZ", "jugadorId" to "j1"), tigres[0])
        assertEquals(mapOf("nombre" to "ANA", "jugadorId" to "j2"), tigres[1])
        assertEquals(equipos[1], r[1])
    }

    @Test
    fun `cambia su nombre en partidos con id, en partidos viejos de su equipo y en el MVP`() {
        val games = listOf(
            mapOf(
                "timestamp" to "t1",
                "local" to mapOf("nombre" to "TIGRES", "jugadores" to listOf(
                    mapOf("nombre" to "JUAN PEREZ", "goles" to 2, "jugadorId" to "j1"),
                )),
                "visitor" to mapOf("nombre" to "LEONES", "jugadores" to listOf(mapOf("nombre" to "JUAN PEREZ", "goles" to 1))),
                "mvp" to mapOf("nombre" to "JUAN PEREZ", "equipo" to "TIGRES", "jugadorId" to "j1"),
            ),
            // Partido viejo: sin ids, se reconoce por nombre solo en su equipo
            mapOf(
                "local" to mapOf("nombre" to "tigres", "jugadores" to listOf("Juan Pérez", mapOf("nombre" to "ANA"))),
                "visitor" to mapOf("nombre" to "LEONES", "jugadores" to listOf("JUAN PEREZ")),
                "mvp" to mapOf("nombre" to "JUAN PEREZ", "equipo" to "LEONES"),
            ),
        )
        val r = cambio.games(games, setOf("TIGRES"))
        val g1 = r[0] as Map<*, *>
        assertEquals("t1", g1["timestamp"])
        assertEquals(mapOf("nombre" to "JUAN PÉREZ LÓPEZ", "goles" to 2, "jugadorId" to "j1"), ((g1["local"] as Map<*, *>)["jugadores"] as List<*>)[0])
        assertEquals("JUAN PEREZ", (((g1["visitor"] as Map<*, *>)["jugadores"] as List<*>)[0] as Map<*, *>)["nombre"])
        assertEquals("JUAN PÉREZ LÓPEZ", (g1["mvp"] as Map<*, *>)["nombre"])

        val g2 = r[1] as Map<*, *>
        assertEquals(listOf("JUAN PÉREZ LÓPEZ", mapOf("nombre" to "ANA")), (g2["local"] as Map<*, *>)["jugadores"])
        assertEquals(listOf("JUAN PEREZ"), (g2["visitor"] as Map<*, *>)["jugadores"])
        assertEquals("JUAN PEREZ", (g2["mvp"] as Map<*, *>)["nombre"])
    }
}
