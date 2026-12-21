package com.blacklabs.cantera.admin.domain

import com.blacklabs.cantera.admin.data.Equipo
import com.blacklabs.cantera.admin.data.Game
import com.blacklabs.cantera.admin.data.GamePlayer
import com.blacklabs.cantera.admin.data.GameTeam
import com.blacklabs.cantera.admin.data.PartidoSemana
import com.blacklabs.cantera.admin.data.Torneo
import com.blacklabs.cantera.admin.data.TorneoStatus
import com.blacklabs.cantera.admin.data.Rol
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
}
