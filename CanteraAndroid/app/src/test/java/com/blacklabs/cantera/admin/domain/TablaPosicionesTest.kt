package com.blacklabs.cantera.admin.domain

import com.blacklabs.cantera.admin.data.Equipo
import com.blacklabs.cantera.admin.data.Game
import com.blacklabs.cantera.admin.data.GamePlayer
import com.blacklabs.cantera.admin.data.GameTeam
import com.blacklabs.cantera.admin.data.Torneo
import com.blacklabs.cantera.admin.data.TorneoStatus
import org.junit.Assert.assertEquals
import org.junit.Test

class TablaPosicionesTest {

    private fun torneo(equipos: List<String>, games: List<Game>) = Torneo(
        id = "t1", nombre = "Liga", status = TorneoStatus.Activo, equipos = equipos.map { Equipo(it) },
        horariosPermitidos = emptyList(), games = games, configLiguilla = null,
    )

    private fun g(local: String, gl: Int, visitor: String, gv: Int, shootouts: String? = null) =
        Game(GameTeam(local, listOf(GamePlayer("x", gl))), GameTeam(visitor, listOf(GamePlayer("y", gv))), shootouts)

    @Test
    fun `puntos igual que la web, incluidos los shootouts`() {
        val t = torneo(listOf("A", "B", "C"), listOf(g("A", 3, "B", 1), g("B", 2, "C", 2, shootouts = "C")))
        val tabla = TablaPosiciones.calcular(t).associateBy { it.nombre }
        assertEquals(3, tabla.getValue("A").pts)
        assertEquals(1, tabla.getValue("B").pts) // perdió con A y perdió en shootouts con C
        assertEquals(2, tabla.getValue("C").pts)
    }

    @Test
    fun `si siguen empatados despues de los shootouts, 2 puntos para cada uno`() {
        val empate = g("A", 1, "B", 1).copy(empateDesempate = true)
        val tabla = TablaPosiciones.calcular(torneo(listOf("A", "B"), listOf(empate))).associateBy { it.nombre }
        assertEquals(2, tabla.getValue("A").pts)
        assertEquals(2, tabla.getValue("B").pts)
        // Partidos viejos: empate sin ganador ni marca de empate sigue valiendo 1 punto
        val viejo = TablaPosiciones.calcular(torneo(listOf("A", "B"), listOf(g("A", 1, "B", 1)))).associateBy { it.nombre }
        assertEquals(1, viejo.getValue("A").pts)
        // Se guarda y se lee igual en Firestore
        assertEquals(true, empate.toMap()["empateDesempate"])
        assertEquals(null, g("A", 1, "B", 1).toMap()["empateDesempate"])
    }

    @Test
    fun `desempata por diferencia, goles a favor y nombre`() {
        val t = torneo(
            listOf("Zeta", "Beta", "Alfa", "Delta"),
            listOf(g("Zeta", 5, "Delta", 0), g("Beta", 2, "Delta", 0), g("Alfa", 4, "Delta", 2)),
        )
        // Zeta +5; Beta y Alfa +2 (Alfa con más goles); Delta último
        assertEquals(listOf("Zeta", "Alfa", "Beta", "Delta"), TablaPosiciones.orden(t))
        // Sin partidos, el orden es alfabético (como la web)
        assertEquals(listOf("Alfa", "Beta", "Delta", "Zeta"), TablaPosiciones.orden(t.copy(games = emptyList())))
    }

    @Test
    fun `la liguilla clasifica a los primeros de la tabla, no de la lista`() {
        val t = torneo(listOf("A", "B", "C", "D"), listOf(g("D", 3, "A", 0), g("C", 2, "B", 0)))
        assertEquals(listOf("C", "D"), Liguilla.clasificados(t, 2).sorted())
        assertEquals(listOf("D", "C", "B", "A"), TablaPosiciones.orden(t))
    }
}
