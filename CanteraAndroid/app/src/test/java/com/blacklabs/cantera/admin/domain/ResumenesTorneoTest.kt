package com.blacklabs.cantera.admin.domain

import com.blacklabs.cantera.admin.data.ConfigLiguilla
import com.blacklabs.cantera.admin.data.Cruce
import com.blacklabs.cantera.admin.data.Equipo
import com.blacklabs.cantera.admin.data.Game
import com.blacklabs.cantera.admin.data.GameMvp
import com.blacklabs.cantera.admin.data.GamePlayer
import com.blacklabs.cantera.admin.data.GameTeam
import com.blacklabs.cantera.admin.data.JugadorEquipo
import com.blacklabs.cantera.admin.data.Ronda
import com.blacklabs.cantera.admin.data.Torneo
import com.blacklabs.cantera.admin.data.TorneoStatus
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** Espejo de scripts/resumenes-torneo.test.mjs (entradaSalon e historialesDeTorneo): mismos casos. */
class ResumenesTorneoTest {
    private fun j(nombre: String, goles: Int = 0, id: String? = null, faltas: Int = 0) = GamePlayer(nombre, goles, faltas, id)
    private fun partido(ts: String, local: String, jl: List<GamePlayer>, visitor: String, jv: List<GamePlayer>, shootouts: String? = null, mvp: GameMvp? = null) =
        Game(GameTeam(local, jl), GameTeam(visitor, jv), ganadorShootouts = shootouts, timestamp = ts, mvp = mvp)

    private val cerrado = Torneo(
        id = "liga1", nombre = "Liga Libre", status = TorneoStatus.Inactivo,
        equipos = listOf(
            Equipo("Tigres", listOf(JugadorEquipo("Ana Ruiz", "a"), JugadorEquipo("BETO"))),
            Equipo("Pumas", listOf(JugadorEquipo("Carlos", "c"))),
            Equipo("Leones", listOf(JugadorEquipo("Dani", "d"))),
        ),
        horariosPermitidos = emptyList(),
        games = listOf(
            partido("2026-11-02T20:00:00.000Z", "Tigres", listOf(j("Ana Ruiz", 3, "a", faltas = 2), j("BETO", 1)), "Pumas", listOf(j("Carlos", 1, "c")), mvp = GameMvp("Ana Ruiz", "Tigres", "a")),
            partido("2026-11-09T20:00:00.000Z", "Leones", listOf(j("X", 2)), "Tigres", listOf(j("ana ruiz", 1))),
            partido("2026-11-16T20:00:00.000Z", "Pumas", listOf(j("Carlos", 2, "c")), "Leones", listOf(j("X", 2)), shootouts = "Pumas"),
        ),
        configLiguilla = ConfigLiguilla("Final", emptyList(), emptyList(), mapOf("Final" to Ronda(listOf(Cruce("Pumas", "Tigres")))), campeon = "Tigres"),
        canchaId = "rapido",
    )

    private val p02 = mapOf("ts" to "2026-11-02T20:00:00.000Z", "l" to 4, "v" to 1, "ln" to "Tigres", "vn" to "Pumas")

    @Test
    fun `entrada del salon campeon subcampeon goleadores equipos y records`() {
        assertEquals(
            mapOf(
                "n" to "Liga Libre", "c" to "rapido", "camp" to "Tigres", "sub" to "Pumas", "f" to "2026-11-16T20:00:00.000Z",
                "gol" to listOf(mapOf("n" to "Ana Ruiz", "id" to "a", "g" to 4), mapOf("n" to "X", "id" to null, "g" to 4)),
                "eqs" to listOf("Tigres", "Pumas", "Leones"),
                "mg" to p02, "mt" to p02,
                "mj" to p02 + mapOf("n" to "Ana Ruiz", "id" to "a", "eq" to "Tigres", "rv" to "Pumas", "g" to 3),
                "ht" to listOf(mapOf("k" to "a", "id" to "a", "n" to "Ana Ruiz", "x" to 1)),
            ),
            ResumenesTorneo.entradaSalon(cerrado),
        )
        assertNull(ResumenesTorneo.entradaSalon(cerrado.copy(configLiguilla = null)))
    }

    @Test
    fun `historiales del torneo por jugador vinculado`() {
        val h = ResumenesTorneo.historiales(cerrado)
        assertEquals(listOf("a", "c", "d"), h.keys.sorted())
        assertEquals(
            mapOf(
                "n" to "Liga Libre", "c" to "rapido", "eq" to "Tigres", "camp" to true, "gol" to true,
                "p" to listOf(
                    mapOf("ts" to "2026-11-02T20:00:00.000Z", "eq" to "Tigres", "rv" to "Pumas", "pro" to 4, "con" to 1, "r" to "G", "g" to 3, "f" to 2, "mvp" to true),
                    mapOf("ts" to "2026-11-09T20:00:00.000Z", "eq" to "Tigres", "rv" to "Leones", "pro" to 1, "con" to 2, "r" to "P", "g" to 1, "f" to 0, "mvp" to false),
                ),
            ),
            h["a"],
        )
        assertEquals(false, h["c"]!!["camp"])
        assertEquals(false, h["c"]!!["gol"])
        @Suppress("UNCHECKED_CAST")
        assertEquals(listOf("P", "GS"), (h["c"]!!["p"] as List<Map<String, Any?>>).map { it["r"] })
        assertEquals(emptyList<Any>(), h["d"]!!["p"])
        assertEquals(emptyMap<String, Any>(), ResumenesTorneo.historiales(cerrado.copy(configLiguilla = null)))
    }

    @Test
    fun `una entrada tipica deja espacio para mas de 1400 torneos`() {
        val e = ResumenesTorneo.entradaSalon(cerrado)!!
        val bytes = ResumenesTorneo.tamanoAprox(mapOf("abcdefghijklmnopqrst" to e))
        assertTrue("pesa $bytes B", ResumenesTorneo.AVISO_SALON_BYTES / bytes >= 1400)
    }
}
