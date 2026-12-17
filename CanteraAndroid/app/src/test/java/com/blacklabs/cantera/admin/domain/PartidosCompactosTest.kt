package com.blacklabs.cantera.admin.domain

import com.blacklabs.cantera.admin.data.torneoFrom
import org.junit.Assert.assertEquals
import org.junit.Assert.assertSame
import org.junit.Assert.assertTrue
import org.junit.Test

/** Espejo de scripts/partidos-compactos.test.mjs: mismos casos. Firestore entrega los números como Long. */
class PartidosCompactosTest {

    private val equipos = listOf(
        mapOf("nombre" to "PORCINOS", "jugadores" to listOf(
            mapOf("nombre" to "ANA", "jugadorId" to "a1"), mapOf("nombre" to "BETO", "jugadorId" to "b2"), mapOf("nombre" to "VIEJO"),
        )),
        mapOf("nombre" to "CUATIZA", "jugadores" to listOf(mapOf("nombre" to "CARLOS", "jugadorId" to "c3"))),
    )
    private val nombres = PartidosCompactos.nombresPlantilla(equipos)
    private val completo = mapOf(
        "timestamp" to "2026-12-17T20:00:00.000Z",
        "local" to mapOf("nombre" to "PORCINOS", "jugadores" to listOf(
            mapOf("nombre" to "ANA", "goles" to 2L, "jugadorId" to "a1"),
            mapOf("nombre" to "BETO", "faltas" to 1L, "rojas" to 1L, "jugadorId" to "b2"),
            mapOf("nombre" to "VIEJO", "goles" to 1L),
        )),
        "visitor" to mapOf("nombre" to "CUATIZA", "jugadores" to listOf(
            mapOf("nombre" to "CARLOS", "jugadorId" to "c3"), mapOf("nombre" to "REFUERZO", "jugadorId" to "r9"),
        )),
        "ganadorShootouts" to "PORCINOS",
        "mvp" to mapOf("nombre" to "ANA", "equipo" to "PORCINOS", "jugadorId" to "a1"),
    )

    @Test
    fun `codifica id goles faltas y rojas sin los ceros del final`() {
        assertEquals("a1", PartidosCompactos.codificarJugador(mapOf("jugadorId" to "a1")))
        assertEquals("a1:2", PartidosCompactos.codificarJugador(mapOf("jugadorId" to "a1", "goles" to 2)))
        assertEquals("b2::1:1", PartidosCompactos.codificarJugador(mapOf("jugadorId" to "b2", "faltas" to 1L, "rojas" to 1L)))
    }

    @Test
    fun `compacta a los de la plantilla y deja completos a los demas`() {
        assertEquals(
            mapOf(
                "timestamp" to "2026-12-17T20:00:00.000Z",
                "local" to mapOf("nombre" to "PORCINOS", "j" to listOf("a1:2", "b2::1:1"), "jugadores" to listOf(mapOf("nombre" to "VIEJO", "goles" to 1L))),
                "visitor" to mapOf("nombre" to "CUATIZA", "j" to listOf("c3"), "jugadores" to listOf(mapOf("nombre" to "REFUERZO", "jugadorId" to "r9"))),
                "ganadorShootouts" to "PORCINOS",
                "mvp" to "a1",
            ),
            PartidosCompactos.compactarPartido(completo, nombres),
        )
    }

    @Test
    fun `expandir regresa el partido completo y compactar dos veces da lo mismo`() {
        val c = PartidosCompactos.compactarPartido(completo, nombres)
        assertEquals(completo, PartidosCompactos.expandirPartido(c, nombres))
        assertEquals(c, PartidosCompactos.compactarPartido(c, nombres))
    }

    @Test
    fun `un lado sin nadie compactable conserva jugadores y uno todo compacto ya no lo trae`() {
        val g = mapOf(
            "local" to mapOf("nombre" to "PORCINOS", "jugadores" to listOf(mapOf("nombre" to "ANA", "jugadorId" to "a1"))),
            "visitor" to mapOf("nombre" to "CUATIZA", "jugadores" to emptyList<Any?>()),
        )
        assertEquals(
            mapOf("local" to mapOf("nombre" to "PORCINOS", "j" to listOf("a1")), "visitor" to mapOf("nombre" to "CUATIZA", "jugadores" to emptyList<Any?>())),
            PartidosCompactos.compactarPartido(g, nombres),
        )
    }

    @Test
    fun `no compacta si el nombre no coincide, hay campos de mas o el MVP no es de su lado`() {
        val local = mapOf("nombre" to "PORCINOS", "jugadores" to listOf(
            mapOf("nombre" to "ANITA", "jugadorId" to "a1"), mapOf("nombre" to "BETO", "jugadorId" to "b2", "extra" to true),
        ))
        val mvp = mapOf("nombre" to "CARLOS", "equipo" to "PORCINOS", "jugadorId" to "c3")
        val g = mapOf(
            "local" to local,
            "visitor" to mapOf("nombre" to "CUATIZA", "jugadores" to listOf(mapOf("nombre" to "CARLOS", "jugadorId" to "c3"))),
            "mvp" to mvp,
        )
        val c = PartidosCompactos.compactarPartido(g, nombres) as Map<*, *>
        assertEquals(local, c["local"])
        assertEquals(mvp, c["mvp"])
        assertEquals(mapOf("nombre" to "CUATIZA", "j" to listOf("c3")), c["visitor"])
    }

    @Test
    fun `los partidos viejos con jugadores como texto no cambian al expandir`() {
        val viejo = mapOf(
            "local" to mapOf("nombre" to "PORCINOS", "jugadores" to listOf("ANA", "BETO")),
            "visitor" to mapOf("nombre" to "CUATIZA", "jugadores" to listOf("CARLOS")),
        )
        assertSame(viejo, PartidosCompactos.expandirPartido(viejo, nombres))
    }

    @Test
    fun `torneoFrom rearma los compactos con la plantilla del torneo`() {
        val t = torneoFrom("t", mapOf("nombre" to "T", "equipos" to equipos, "games" to listOf(PartidosCompactos.compactarPartido(completo, nombres))))
        val g = t.games.single()
        assertEquals(listOf("ANA", "BETO", "VIEJO"), g.local.jugadores.map { it.nombre })
        assertEquals(2, g.local.jugadores[0].goles)
        assertEquals(1, g.local.jugadores[1].rojas)
        assertEquals("a1", g.mvp?.jugadorId)
        assertEquals("PORCINOS", g.mvp?.equipo)
        assertEquals("ANA", g.mvp?.nombre)
    }

    @Test
    fun `si alguien sale de la plantilla recompactar lo guarda otra vez con su nombre`() {
        val c = listOf(PartidosCompactos.compactarPartido(completo, nombres))
        val sinBeto = listOf(
            mapOf("nombre" to "PORCINOS", "jugadores" to listOf(mapOf("nombre" to "ANA", "jugadorId" to "a1"), mapOf("nombre" to "VIEJO"))),
            equipos[1],
        )
        val r = PartidosCompactos.recompactar(c, equipos, sinBeto)
        assertEquals(
            mapOf("nombre" to "PORCINOS", "j" to listOf("a1:2"), "jugadores" to listOf(
                mapOf("nombre" to "BETO", "faltas" to 1L, "rojas" to 1L, "jugadorId" to "b2"), mapOf("nombre" to "VIEJO", "goles" to 1L),
            )),
            (r[0] as Map<*, *>)["local"],
        )
        // Sin recompactar, el nombre se perdería
        val sinNombre = PartidosCompactos.expandirPartido(c[0], PartidosCompactos.nombresPlantilla(sinBeto)) as Map<*, *>
        val beto = ((sinNombre["local"] as Map<*, *>)["jugadores"] as List<*>).map { it as Map<*, *> }.first { it["jugadorId"] == "b2" }
        assertEquals(PartidosCompactos.SIN_NOMBRE, beto["nombre"])
    }

    @Test
    fun `recompactar aplica el cambio sobre el formato completo`() {
        fun renombrar(j: Any?) = (j as Map<*, *>).let { if (it["jugadorId"] == "a1") it + ("nombre" to "ANA MARÍA") else it }
        val renombrados = listOf(mapOf("nombre" to "PORCINOS", "jugadores" to (equipos[0]["jugadores"] as List<*>).map(::renombrar)), equipos[1])
        val r = PartidosCompactos.recompactar(listOf(PartidosCompactos.compactarPartido(completo, nombres)), equipos, renombrados) { gs ->
            gs.map { g ->
                val gm = g as Map<*, *>
                val local = gm["local"] as Map<*, *>
                gm + mapOf("local" to local + ("jugadores" to (local["jugadores"] as List<*>).map(::renombrar)), "mvp" to renombrar(gm["mvp"]))
            }
        }
        val g = r[0] as Map<*, *>
        assertEquals(listOf("a1:2", "b2::1:1"), (g["local"] as Map<*, *>)["j"])
        assertEquals("a1", g["mvp"])
    }

    @Test
    fun `un partido tipico pesa menos de la mitad`() {
        val plantilla = (0 until 7).map { mapOf("nombre" to "JUGADOR NUMERO $it APELLIDO", "jugadorId" to "id$it".padEnd(20, 'x')) }
        val visit = plantilla.map { it + ("jugadorId" to (it["jugadorId"] as String).replaceFirst('x', 'y')) }
        val eqs = listOf(mapOf("nombre" to "LOCALES FC", "jugadores" to plantilla), mapOf("nombre" to "VISITANTES FC", "jugadores" to visit))
        val g = mapOf(
            "timestamp" to "2026-12-17T20:00:00.000Z",
            "local" to mapOf("nombre" to "LOCALES FC", "jugadores" to plantilla.mapIndexed { i, j -> if (i < 3) j + ("goles" to 1L) else j }),
            "visitor" to mapOf("nombre" to "VISITANTES FC", "jugadores" to visit),
            "mvp" to mapOf("nombre" to plantilla[0]["nombre"], "equipo" to "LOCALES FC", "jugadorId" to plantilla[0]["jugadorId"]),
        )
        val antes = TamanoTorneo.estimar(mapOf("games" to listOf(g)))
        val despues = TamanoTorneo.estimar(mapOf("games" to PartidosCompactos.compactar(listOf(g), eqs)))
        assertTrue("$despues vs $antes", despues < antes / 2)
    }
}
