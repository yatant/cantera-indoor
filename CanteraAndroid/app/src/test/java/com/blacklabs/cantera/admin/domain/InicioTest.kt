package com.blacklabs.cantera.admin.domain

import com.blacklabs.cantera.admin.data.Equipo
import com.blacklabs.cantera.admin.data.Game
import com.blacklabs.cantera.admin.data.GamePlayer
import com.blacklabs.cantera.admin.data.GameTeam
import com.blacklabs.cantera.admin.data.PartidoSemana
import com.blacklabs.cantera.admin.data.Torneo
import com.blacklabs.cantera.admin.data.TorneoStatus
import com.blacklabs.cantera.admin.data.Rol
import com.blacklabs.cantera.admin.data.ConfigLiguilla
import com.blacklabs.cantera.admin.data.Cruce
import com.blacklabs.cantera.admin.data.Ronda
import java.time.Instant
import java.time.LocalDate
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** Mismos casos que scripts/inicio.test.mjs del panel web. */
class InicioTest {

    private fun p(key: String, local: String, visitor: String?, torneoId: String, torneo: String, fin: Boolean = false) =
        PartidoSemana(key, local, visitor, torneoId, torneo, if (fin) "finalizado" else null)

    private val partidos = listOf(
        p("Lunes-17:30", "Tigres", "Lobos", "a", "Liga A"),
        p("Lunes-15:00", "Pumas", "Halcones", "a", "Liga A", fin = true),
        p("Lunes-15:50", "Rayos", "Toros", "b", "Copa B"),
        p("Lunes-16:40", "Águilas", null, "b", "Copa B"),
        p("Lunes-18:20", "", null, "", ""),
        p("Martes-15:30", "Tigres", "Rayos", "a", "Liga A", fin = true),
    )

    @Test
    fun `minutos de una hora`() {
        assertEquals(0, Inicio.minutosDe("00:00"))
        assertEquals(1050, Inicio.minutosDe("17:30"))
        assertEquals(545, Inicio.minutosDe("9:05"))
    }

    @Test
    fun `partidos del dia solo con local y en el orden del horario`() {
        val l = Inicio.partidosDelDia(partidos, "Lunes")
        assertEquals(listOf("15:00", "15:50", "16:40", "17:30"), l.map { it.hora })
        assertEquals("Pumas", l[0].local)
        assertTrue(l[0].finalizado)
        assertNull(l[2].visitor)
        assertEquals(emptyList<PartidoSemana>(), Inicio.partidosDelDia(partidos, "Sábado"))
    }

    @Test
    fun `resumen sin hora nada atrasado y siguiente es el primero con rival`() {
        val r = Inicio.resumenDelDia(partidos, "Lunes")
        assertEquals(4, r.total)
        assertEquals(1, r.jugados)
        assertEquals(3, r.pendientes)
        assertEquals(1, r.sinRival)
        assertEquals(emptyList<PartidoSemana>(), r.atrasados)
        assertEquals(listOf("15:50", "16:40", "17:30"), r.proximos.map { it.hora })
        assertEquals("15:50", r.siguiente?.hora)
    }

    @Test
    fun `resumen de hoy con rival y mas de una hora sin resultado se atrasa`() {
        val r = Inicio.resumenDelDia(partidos, "Lunes", Inicio.minutosDe("16:51"))
        assertEquals(listOf("15:50"), r.atrasados.map { it.hora })
        assertEquals(listOf("16:40", "17:30"), r.proximos.map { it.hora })
        assertEquals("17:30", r.siguiente?.hora)
        assertEquals(emptyList<PartidoSemana>(), Inicio.resumenDelDia(partidos, "Lunes", Inicio.minutosDe("15:50") + Inicio.ATRASO_MIN).atrasados)
    }

    @Test
    fun `el partido en vivo no se atrasa ni es el siguiente`() {
        val r = Inicio.resumenDelDia(partidos, "Lunes", Inicio.minutosDe("17:00"), "Lunes-15:50")
        assertEquals(emptyList<PartidoSemana>(), r.atrasados)
        assertEquals("15:50", r.enJuego?.hora)
        assertEquals("17:30", r.siguiente?.hora)
        assertNull(Inicio.resumenDelDia(partidos, "Lunes", null, "Lunes-15:00").enJuego)
    }

    @Test
    fun `resumen sin partidos`() {
        val r = Inicio.resumenDelDia(emptyList(), "Lunes", 600)
        assertEquals(0, r.total)
        assertNull(r.siguiente)
    }

    @Test
    fun `actividad por torneo en la semana`() {
        assertEquals(
            listOf(Inicio.ActividadTorneo("a", "Liga A", 3, 2), Inicio.ActividadTorneo("b", "Copa B", 2, 0)),
            Inicio.actividadTorneos(partidos),
        )
        assertEquals(emptyList<Inicio.ActividadTorneo>(), Inicio.actividadTorneos(emptyList()))
        // De un torneo corto, el nombre va sin la ronda
        val final = com.blacklabs.cantera.admin.data.PartidoSemana("Lunes-15:00", "A", "B", "c", "Copa - Final", null, "F")
        assertEquals("Copa", Inicio.actividadTorneos(listOf(final)).first().nombre)
    }

    @Test
    fun `porcentaje entero`() {
        assertEquals(67, Inicio.porcentaje(2, 3))
        assertEquals(0, Inicio.porcentaje(0, 0))
    }

    @Test
    fun `avisos cada rol ve solo lo suyo y primero las alertas`() {
        val dia = Inicio.resumenDelDia(partidos, "Lunes", Inicio.minutosDe("16:51"))
        val turnos = listOf("Ana", "Luis")

        val admin = Inicio.avisos(Rol.Admin, dia, turnos, vencidoCent = 0, semanaCent = 150000)
        assertEquals(
            listOf("1 partido de hoy sin resultado", "1 partido de hoy sin rival", "$1,500.00 por pagar esta semana", "2 turnos de caja abiertos: Ana, Luis"),
            admin.map { it.texto },
        )
        assertEquals(listOf(Inicio.Tono.Alerta, Inicio.Tono.Alerta, Inicio.Tono.Info, Inicio.Tono.Info), admin.map { it.tono })

        assertEquals(listOf("Compras vencidas por $50.00"), Inicio.avisos(Rol.Admin, vencidoCent = 5000, semanaCent = 100).map { it.texto })
        assertEquals(listOf("1 partido de hoy sin resultado"), Inicio.avisos(Rol.Arbitro, dia, turnos, 0, 150000).map { it.texto })
        assertEquals(listOf(Inicio.Destino("tienda", "caja")), Inicio.avisos(Rol.Cajero, dia, turnos, 0, 150000, tieneTurno = false).map { it.destino })
        assertEquals(emptyList<Inicio.Aviso>(), Inicio.avisos(Rol.Cajero, tieneTurno = true))
        assertEquals(emptyList<Inicio.Aviso>(), Inicio.avisos(Rol.Cajero))
        assertEquals(listOf("1 turno de caja abierto: Ana"), Inicio.avisos(Rol.Admin, turnosAbiertos = listOf("Ana")).map { it.texto })
    }

    @Test
    fun `accesos directos solo los que el usuario puede abrir`() {
        val cajero = setOf(
            Inicio.Destino("tienda", "caja"), Inicio.Destino("cobros", "equipos"), Inicio.Destino("cobros", "rentas"),
            Inicio.Destino("cobros", "historial"), Inicio.Destino("cuenta", "index"),
        )
        assertEquals(
            listOf("Caja", "Cuotas de equipos", "Rentas", "Historial de cobros", "Mi cuenta"),
            Inicio.accesosPara({ it in cajero }).map { it.nombre },
        )
        val arbitro = setOf(Inicio.Destino("partidos", "index"), Inicio.Destino("cuenta", "index"))
        assertEquals(listOf("Llevar marcador", "Mi cuenta"), Inicio.accesosPara({ it in arbitro }).map { it.nombre })
        assertEquals(
            listOf("Llevar marcador", "Caja", "Cuotas de equipos", "Rentas"),
            Inicio.accesosPara({ true }, 4).map { it.nombre },
        )
        assertEquals(emptyList<Inicio.Acceso>(), Inicio.accesosPara({ false }))
    }

    @Test
    fun `suspendidos por roja que juegan hoy, solo de partidos pendientes con rival`() {
        fun lado(nombre: String, vararg js: GamePlayer) = GameTeam(nombre, js.toList())
        val torneos = listOf(
            Torneo(
                "a", "Liga A", TorneoStatus.Activo, listOf(Equipo("Tigres")), emptyList(),
                listOf(
                    // Tigres: Ana fue expulsada pero ya jugaron otro después → cumplió
                    Game(lado("Tigres", GamePlayer("Ana", faltas = 6)), lado("Pumas")),
                    Game(lado("Halcones"), lado("Tigres", GamePlayer("Juan", faltas = 6), GamePlayer("Luis", faltas = 2))),
                    Game(lado("Lobos", GamePlayer("Leo", faltas = 1, rojas = 1)), lado("Pumas")),
                ),
                null,
            ),
        )
        val dia = Inicio.resumenDelDia(partidos, "Lunes")
        assertEquals(
            listOf(
                Inicio.SuspendidoHoy("17:30", "Liga A", "Tigres", "Juan", "Halcones"),
                Inicio.SuspendidoHoy("17:30", "Liga A", "Lobos", "Leo", "Pumas"),
            ),
            Inicio.suspendidosHoy(dia, torneos),
        )
        assertEquals(emptyList<Inicio.SuspendidoHoy>(), Inicio.suspendidosHoy(null, torneos))
        assertEquals(emptyList<Inicio.SuspendidoHoy>(), Inicio.suspendidosHoy(dia, emptyList()))
        val avisos = Inicio.avisos(Rol.Arbitro, suspendidos = Inicio.suspendidosHoy(dia, torneos))
        assertEquals(
            listOf(
                "Juan (Tigres) no puede jugar a las 17:30: roja contra Halcones",
                "Leo (Lobos) no puede jugar a las 17:30: roja contra Pumas",
            ),
            avisos.map { it.texto },
        )
        assertEquals(Inicio.Tono.Alerta, avisos[0].tono)
        assertEquals(emptyList<Inicio.Aviso>(), Inicio.avisos(Rol.Cajero, suspendidos = Inicio.suspendidosHoy(dia, torneos)))
    }
    // ---------- Tienda (Inicio.tienda): mismos casos que scripts/inicio.test.mjs ----------

    private fun par(cent: Long, tickets: Long = 0) = mapOf("cent" to cent, "tickets" to tickets)
    private val diario: Map<String, Any?> = mapOf(
        "ventasCent" to 100000L, "costoCent" to 60000L, "numTickets" to 20L,
        "productos" to mapOf(
            "a" to mapOf("nombre" to "Agua", "unidades" to 10L, "cent" to 15000L),
            "r" to mapOf("nombre" to "Refresco", "unidades" to 10L, "cent" to 25000L),
            "p" to mapOf("nombre" to "Papas", "unidades" to 4L, "cent" to 8000L),
            "x" to mapOf("nombre" to "Chicle", "unidades" to 2L, "cent" to 1000L),
            "z" to mapOf("nombre" to "Cero", "unidades" to 0L, "cent" to 0L),
        ),
        "metodos" to mapOf("efectivo" to par(70000, 15), "tarjeta" to par(30000, 5), "transferencia" to par(0, 0)),
        "horas" to mapOf("17" to par(30000, 6), "19" to par(40000, 6), "15" to par(30000, 8)),
        "cancelaciones" to mapOf("tickets" to 2L, "cent" to 4500L),
        "cortesias" to mapOf("tickets" to 1L, "costoCent" to 1200L),
    )
    private val mensual: Map<String, Any?> = mapOf("ventasCent" to 500000L, "costoCent" to 300000L, "dias" to mapOf("01" to par(100000), "03" to par(150000), "05" to par(250000)))
    private val anterior: Map<String, Any?> = mapOf("ventasCent" to 900000L, "dias" to mapOf("01" to par(200000), "04" to par(200000), "06" to par(500000)))

    @Test
    fun `tienda ganancia y margen de hoy y del mes`() {
        val t = Inicio.tienda(diario, mensual, anterior, "2026-12-05")
        assertEquals(100000L, t.hoyCent)
        assertEquals(20L, t.hoyTickets)
        assertEquals(40000L, t.hoyGananciaCent)
        assertEquals(40, t.hoyMargenPct)
        assertEquals(200000L, t.mesGananciaCent)
        assertEquals(40, t.mesMargenPct)
    }

    @Test
    fun `tienda contra el mes anterior al mismo dia`() {
        val t = Inicio.tienda(diario, mensual, anterior, "2026-12-05")
        assertEquals(500000L, t.mismoDiaCent)
        assertEquals(400000L, t.anteriorMismoDiaCent)
        assertEquals(25, t.variacionPct)
        assertNull(Inicio.tienda(null, mensual, null, "2026-12-05").variacionPct)
        val feb = mapOf<String, Any?>("dias" to mapOf("28" to par(1000)))
        assertEquals(100, Inicio.tienda(null, mapOf("dias" to mapOf("31" to par(2000))), feb, "2027-03-31").variacionPct)
    }

    @Test
    fun `tienda lo mas vendido de hoy por piezas empate por dinero`() {
        val t = Inicio.tienda(diario, null, null, "2026-12-05")
        assertEquals(listOf("Refresco", "Agua", "Papas"), t.masVendidos.map { it.nombre })
        assertEquals(Inicio.MAX_MAS_VENDIDOS, t.masVendidos.size)
    }

    @Test
    fun `tienda metodos hora pico y ventas por hora`() {
        val t = Inicio.tienda(diario, null, null, "2026-12-05")
        assertEquals(listOf("Efectivo" to 70, "Tarjeta" to 30), t.metodos.map { it.nombre to it.pct })
        assertEquals(Inicio.Hora(15, 30000, 8), t.horaPico)
        assertEquals(listOf(15 to 8L, 16 to 0L, 17 to 6L, 18 to 0L, 19 to 6L), t.porHora.map { it.hora to it.tickets })
        assertEquals("09:00", Inicio.textoHora(9))
        val e = Inicio.tienda(mapOf("horas" to mapOf("12" to par(10, 2), "13" to par(20, 2))), null, null, "2026-12-05")
        assertEquals(13, e.horaPico?.hora)
    }

    @Test
    fun `tienda ventas por dia del mes hasta hoy`() {
        assertEquals(listOf(100000L, 0L, 150000L, 0L, 250000L), Inicio.tienda(null, mensual, null, "2026-12-05").porDia.map { it.cent })
    }

    @Test
    fun `tienda sin resumenes todo en cero`() {
        val t = Inicio.tienda(null, null, null, "2026-12-02")
        assertEquals(0L, t.hoyCent)
        assertNull(t.hoyMargenPct)
        assertNull(t.horaPico)
        assertTrue(t.masVendidos.isEmpty())
        assertTrue(t.porHora.isEmpty())
        assertEquals(listOf(0L, 0L), t.porDia.map { it.cent })
        assertEquals(Inicio.Conteo(0, 0), t.cancelaciones)
    }

    @Test
    fun `avisos de cancelaciones y cortesias de hoy solo para admin`() {
        val tienda = Inicio.tienda(diario, null, null, "2026-12-05")
        val textos = Inicio.avisos(Rol.Admin, tienda = tienda).map { it.texto }
        assertTrue(textos.joinToString(" | "), textos.any { it.startsWith("2 ventas canceladas hoy por") })
        assertTrue(textos.any { it.startsWith("1 cortesía hoy (costo") })
        assertEquals(emptyList<Inicio.Aviso>(), Inicio.avisos(Rol.Arbitro, tienda = tienda))
    }

    // ---------- Liga (estadoTorneos, figurasSemana) ----------

    private fun jug(nombre: String, goles: Int = 0, faltas: Int = 0, rojas: Int = 0) = GamePlayer(nombre, goles = goles, faltas = faltas, rojas = rojas)
    private fun juego(ts: String, local: GameTeam, visitor: GameTeam) = Game(local, visitor, timestamp = ts)
    private val eq4 = listOf("A", "B", "C", "D").map { Equipo(it) }
    private fun torneo(id: String, nombre: String, status: TorneoStatus = TorneoStatus.Activo, games: List<Game> = emptyList(), config: ConfigLiguilla? = null) =
        Torneo(id, nombre, status, eq4, emptyList(), games, config)

    @Test
    fun `estado de torneos fase regular con lider y avance de la vuelta`() {
        val games = listOf(
            juego("2026-12-14T20:00:00Z", GameTeam("A", listOf(jug("Ana", 2))), GameTeam("B", listOf(jug("Beto")))),
            juego("2026-12-15T20:00:00Z", GameTeam("C", listOf(jug("Caro", 1))), GameTeam("D", emptyList())),
            juego("2026-12-16T20:00:00Z", GameTeam("A", listOf(jug("Ana", 1))), GameTeam("C", emptyList())),
            juego("2026-12-17T20:00:00Z", GameTeam("B", listOf(jug("Beto", 1))), GameTeam("D", emptyList())),
            juego("2026-12-18T20:00:00Z", GameTeam("A", emptyList()), GameTeam("D", listOf(jug("Dani", 1)))),
        )
        val t = Inicio.estadoTorneos(listOf(torneo("t", "Liga", games = games))).single()
        assertEquals(Inicio.Fase.Regular, t.fase)
        assertEquals(6, t.vuelta)
        assertEquals(5, t.jugados)
        assertEquals(83, t.pct)
        assertEquals("Vuelta por cerrar", t.aviso)
        assertEquals("A", t.lider)
        assertEquals(6, t.liderPts)
        val vacio = Inicio.estadoTorneos(listOf(torneo("v", "Nuevo"))).single()
        assertNull(vacio.lider)
        assertNull(vacio.aviso)
    }

    @Test
    fun `estado de torneos liguilla y campeon van primero`() {
        val lig = torneo("l", "Copa", TorneoStatus.Liguilla, config = ConfigLiguilla(
            "Semifinales", emptyList(), listOf("A", "B", "C", "D"),
            mapOf("Semifinales" to Ronda(listOf(Cruce("A", "D"), Cruce("B", "C")))),
        ))
        val camp = torneo("c", "Clausura", TorneoStatus.Liguilla, config = ConfigLiguilla("Final", emptyList(), emptyList(), emptyMap(), campeon = "B"))
        val l = Inicio.estadoTorneos(listOf(torneo("r", "Apertura"), camp, lig))
        assertEquals(listOf(Inicio.Fase.Liguilla, Inicio.Fase.Campeon, Inicio.Fase.Regular), l.map { it.fase })
        assertEquals("Semifinales", l[0].ronda)
        assertEquals(2, l[0].pendientes)
        assertEquals("B", l[1].campeon)
    }

    @Test
    fun `figuras de la semana goleadores y expulsados desde el lunes`() {
        val games = listOf(
            juego("2026-12-10T20:00:00Z", GameTeam("A", listOf(jug("Viejo", 9))), GameTeam("B", emptyList())),
            juego("2026-12-15T20:00:00Z", GameTeam("A", listOf(jug("Ana", 2), jug("Bruno", 1))), GameTeam("B", listOf(jug("Beto", 1, rojas = 1)))),
            juego("2026-12-16T20:00:00Z", GameTeam("a ", listOf(jug("ana", 1))), GameTeam("C", listOf(jug("Caro", 3), jug("Ciro", faltas = 6)))),
            juego("sin fecha", GameTeam("A", listOf(jug("Ana", 5))), GameTeam("C", emptyList())),
        )
        val f = Inicio.figurasSemana(listOf(torneo("t", "Liga", games = games)), Instant.parse("2026-12-14T06:00:00Z"))
        assertEquals(2, f.partidos)
        assertEquals(8, f.goles)
        assertEquals(listOf("Ana" to 3, "Caro" to 3, "Beto" to 1), f.goleadores.map { it.nombre to it.goles })
        assertEquals(Inicio.MAX_GOLEADORES, f.goleadores.size)
        assertEquals(listOf("Beto" to "A", "Ciro" to "a "), f.expulsados.map { it.nombre to it.rival })
    }

    @Test
    fun `lunes de la semana el domingo cuenta en la que termina`() {
        assertEquals(LocalDate.of(2026, 12, 14), Inicio.lunesDe(LocalDate.of(2026, 12, 20)))
        assertEquals(LocalDate.of(2026, 12, 21), Inicio.lunesDe(LocalDate.of(2026, 12, 21)))
    }
}
