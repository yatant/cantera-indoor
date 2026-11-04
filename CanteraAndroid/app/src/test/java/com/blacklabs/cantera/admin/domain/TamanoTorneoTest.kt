package com.blacklabs.cantera.admin.domain

import com.blacklabs.cantera.admin.data.Equipo
import com.blacklabs.cantera.admin.data.Game
import com.blacklabs.cantera.admin.data.GamePlayer
import com.blacklabs.cantera.admin.data.GameTeam
import com.blacklabs.cantera.admin.data.JugadorEquipo
import com.blacklabs.cantera.admin.data.Torneo
import com.blacklabs.cantera.admin.data.TorneoStatus
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class TamanoTorneoTest {

    @Test
    fun `cuenta texto, numeros, mapas y listas como Firestore`() {
        // "a": "hola" → 2 + 5 ; "n": 3 → 2 + 8 ; "m": {"b": true} → 2 + (2 + 1) ; "l": [1, 2] → 2 + 16
        val datos = mapOf("a" to "hola", "n" to 3L, "m" to mapOf("b" to true), "l" to listOf(1L, 2L))
        val base = TamanoTorneo.estimar(emptyMap(), "id")
        assertEquals(7 + 10 + 5 + 18, TamanoTorneo.estimar(datos, "id") - base)
    }

    private fun partido(i: Int) = Game(
        local = GameTeam("EQUIPO LOCAL $i", (1..8).map { GamePlayer("JUGADOR LOCAL NUMERO $it", goles = 1, faltas = 1, jugadorId = "abcdefghij0123456789") }),
        visitor = GameTeam("EQUIPO VISITANTE $i", (1..8).map { GamePlayer("JUGADOR VISITA NUMERO $it", goles = 1, jugadorId = "abcdefghij0123456789") }),
        timestamp = "2026-11-04T20:00:00.000Z",
    )

    private fun torneo(partidos: Int) = Torneo(
        id = "t1", nombre = "LIGA", status = TorneoStatus.Activo,
        equipos = (1..12).map { e -> Equipo("EQUIPO $e", (1..10).map { JugadorEquipo("JUGADOR $it", "abcdefghij0123456789") }) },
        horariosPermitidos = emptyList(), games = (1..partidos).map(::partido), configLiguilla = null,
    )

    @Test
    fun `una liga normal queda muy lejos del aviso`() {
        assertNull(TamanoTorneo.aviso("LIGA", TamanoTorneo.estimar(torneo(150))))
    }

    @Test
    fun `avisa al acercarse al limite`() {
        val bytes = TamanoTorneo.estimar(torneo(900))
        assertTrue(bytes in TamanoTorneo.AVISO_BYTES until TamanoTorneo.LIMITE_BYTES * 2)
        assertNotNull(TamanoTorneo.aviso("LIGA", bytes))
    }
}
