package com.blacklabs.cantera.admin.domain

import com.blacklabs.cantera.admin.data.Corto
import com.blacklabs.cantera.admin.data.Equipo
import com.blacklabs.cantera.admin.data.Game
import com.blacklabs.cantera.admin.data.GamePlayer
import com.blacklabs.cantera.admin.data.GameTeam
import com.blacklabs.cantera.admin.data.Horarios
import com.blacklabs.cantera.admin.data.JugadorEquipo
import com.blacklabs.cantera.admin.data.PartidoCorto
import com.blacklabs.cantera.admin.data.PartidoSemana
import com.blacklabs.cantera.admin.data.TipoTorneo
import com.blacklabs.cantera.admin.data.Torneo
import com.blacklabs.cantera.admin.data.TorneoStatus
import com.blacklabs.cantera.admin.data.partidosSemanaFrom
import com.blacklabs.cantera.admin.data.torneoFrom
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertSame
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test

/** Torneos cortos: eliminación directa y Mundial. Mismos casos que scripts/torneo-corto.test.mjs. */
class TorneoCortoTest {

    private val directa = TipoTorneo.Directa
    private val mundial = TipoTorneo.Mundial
    private fun equipos(n: Int) = (1..n).map { "EQ%02d".format(it) }

    // Del lunes 11 al domingo 17 de enero de 2027, seis horas por día
    private val horas = listOf("08:00", "09:00", "10:00", "11:00", "12:00", "13:00")
    private fun semana(dias: Int = 7) = (0 until dias).flatMap { d -> horas.map { "2027-01-${11 + d} $it" } }

    private fun torneo(tipo: TipoTorneo, n: Int, tercerLugar: Boolean = true): Torneo {
        val sorteo = equipos(n)
        val r = TorneoCorto.programar(TorneoCorto.armarPartidos(tipo, sorteo, tercerLugar), semana())
        assertNull(r.error)
        return Torneo(
            "t", "Copa", TorneoStatus.Activo, sorteo.map { Equipo(it) }, emptyList(), emptyList(), null, tipo = tipo,
            corto = Corto(sorteo, tercerLugar, semana(), r.partidos, publicado = true),
        )
    }

    private fun lado(nombre: String, goles: Int) = GameTeam(nombre, if (goles > 0) listOf(GamePlayer("x$nombre", goles)) else emptyList())
    private fun juego(id: String, p: PartidoCorto, local: String, visitante: String, gl: Int, gv: Int, des: String? = null) =
        Game(lado(local, gl), lado(visitante, gv), des, "${p.fecha}T${p.hora}:00.000Z", corto = id)

    /** Juega todo: gana siempre el de número más bajo. */
    private fun jugar(t0: Torneo, hasta: (TorneoCorto.Resuelto) -> Boolean = { true }): Torneo {
        var t = t0
        while (true) {
            val p = TorneoCorto.resolver(t).firstOrNull { it.definido && !it.jugado && hasta(it) } ?: return t
            val gana = p.local!! < p.visitante!!
            t = t.copy(games = t.games + juego(p.id, p.partido, p.local!!, p.visitante!!, if (gana) 2 else 0, if (gana) 0 else 2))
        }
    }

    @Test
    fun `la hora de un horario propio se elige de 10 en 10 minutos`() {
        assertEquals(24, TorneoCorto.HORAS_ELEGIR.size)
        assertEquals(listOf("00", "23"), listOf(TorneoCorto.HORAS_ELEGIR.first(), TorneoCorto.HORAS_ELEGIR.last()))
        assertEquals(listOf("00", "10", "20", "30", "40", "50"), TorneoCorto.MINUTOS_ELEGIR)
    }

    @Test fun `partidos y dias de cada formato con tercer lugar`() {
        fun cuenta(tipo: TipoTorneo, n: Int) = TorneoCorto.armarPartidos(tipo, equipos(n), true).let { l -> l.size to l.map { it.dia }.distinct().size }
        assertEquals(listOf(4 to 2, 5 to 3, 6 to 3, 7 to 3, 8 to 3), (4..8).map { cuenta(directa, it) })
        assertEquals(listOf(8 to 4, 12 to 6, 10 to 5, 13 to 5, 16 to 5, 13 to 5, 20 to 6, 23 to 6, 26 to 6), (4..12).map { cuenta(mundial, it) })
        assertEquals("Eliminación directa es para 4 a 8 equipos (hay 9).", TorneoCorto.errorEquipos(directa, 9))
        assertNull(TorneoCorto.errorEquipos(TipoTorneo.Liga, 30))
        assertTrue(TorneoCorto.armarPartidos(mundial, equipos(3)).isEmpty())
        assertEquals(listOf(4, 3, 3), TorneoCorto.gruposDe(equipos(10)).values.map { it.size })
    }

    @Test fun `todos juegan contra su grupo una vez y nadie juega dos veces el mismo dia`() {
        for ((tipo, ns) in listOf(directa to 4..8, mundial to 4..12)) for (n in ns) {
            val t = jugar(torneo(tipo, n))
            val l = TorneoCorto.resolver(t)
            assertTrue("$tipo $n", l.all { it.jugado })
            val porDia = l.flatMap { listOf("${it.fecha} ${it.local}", "${it.fecha} ${it.visitante}") }
            assertEquals("$tipo $n dos veces el mismo día", porDia.size, porDia.toSet().size)
            assertEquals(l.size, l.map { it.partido.horario }.toSet().size)
            if (tipo == mundial) for (g in TorneoCorto.gruposDe(t.corto!!.sorteo).values) for (a in g) for (b in g) if (a < b) {
                assertEquals(1, l.count { it.grupo != null && setOf(it.local, it.visitante) == setOf(a, b) })
            }
            assertEquals("EQ01", TorneoCorto.cerrar(t).campeon)
            // Ningún perdedor vuelve a jugar en la llave, salvo por el tercer lugar
            val fuera = mutableSetOf<String?>()
            for (p in l.filter { it.grupo == null }.sortedWith(compareBy({ it.dia }, { it.id != "T" }))) {
                if (p.id != "T") assertTrue("$tipo $n ${p.id}", p.local !in fuera && p.visitante !in fuera)
                fuera += if (p.ganador == p.local) p.visitante else p.local
            }
        }
    }

    @Test fun `los primeros cruces del Mundial nunca repiten rival del grupo`() {
        val azar = java.util.Random(7)
        repeat(400) {
            for (n in 6..12) {
                var t = torneo(mundial, n)
                t = t.copy(games = t.corto!!.partidos.filter { it.grupo != null }.map { p ->
                    val a = azar.nextInt(5)
                    val b = azar.nextInt(5)
                    juego(p.id, p, p.local!!, p.visitante!!, a, b, if (a == b) p.local else null)
                })
                val grupo = TorneoCorto.gruposDe(t.corto!!.sorteo).flatMap { (g, l) -> l.map { it to g } }.toMap()
                val primeros = TorneoCorto.resolver(t).filter { it.grupo == null && it.definido }
                assertEquals(if (n < 10) 2 else 4, primeros.size)
                primeros.forEach { assertNotEquals(grupo[it.local], grupo[it.visitante]) }
                val l = primeros.flatMap { listOf(it.local, it.visitante) }
                assertEquals(l.size, l.toSet().size)
                assertTrue(TorneoCorto.tablasGrupos(t).all { g -> g.tabla.take(if (n == 9) 1 else 2).all { it.nombre in l } })
            }
        }
    }

    @Test fun `Mundial de 4 o 5 tiene un solo grupo y la final es entre 1o y 2o`() {
        for (n in 4..5) {
            val t = torneo(mundial, n)
            val antes = TorneoCorto.resolver(t).first { it.id == "F" }
            assertEquals(listOf("1º A", "2º A"), listOf(antes.textoLocal, antes.textoVisitante))
            assertTrue(!antes.definido)
            val j = jugar(t) { it.grupo != null }
            val r = TorneoCorto.resolver(j).associateBy { it.id }
            assertEquals(listOf("EQ01", "EQ02", "EQ03", "EQ04"), listOf("F", "T").flatMap { listOf(r.getValue(it).local, r.getValue(it).visitante) })
            val llave = TorneoCorto.llaveDe(j)!!
            assertEquals("Final", llave.rondaActual)
            assertEquals(listOf("EQ01", "EQ02"), llave.equiposClasificados)
            assertEquals(TorneoStatus.Liguilla, TorneoCorto.conLlave(j).status)
            assertEquals(n, TorneoCorto.posibles(t.corto!!.partidos, "T").size)
        }
    }

    @Test fun `los mejores terceros se comparan por partido jugado`() {
        // En todos los grupos gana el de número más bajo: el 3º de A (4 equipos) ganó 1 de 3; los de B y C, 0 de 2
        val r = TorneoCorto.resolver(jugar(torneo(mundial, 10)) { it.grupo != null }).associateBy { it.id }
        val terceros = listOf(r.getValue("C1").visitante, r.getValue("C3").visitante)
        assertEquals(2, terceros.toSet().size)
        assertTrue("EQ07" in terceros)
    }

    @Test fun `programar pone una ronda por dia y dice cuanto falta`() {
        val l = TorneoCorto.armarPartidos(directa, equipos(8), true)
        val r = TorneoCorto.programar(l, semana(3)).partidos
        assertEquals(
            listOf("C1 11 08:00", "C2 11 09:00", "C3 11 10:00", "C4 11 11:00", "S1 12 08:00", "S2 12 09:00", "T 13 08:00", "F 13 09:00"),
            r.map { "${it.id} ${it.fecha.drop(8)} ${it.hora}" },
        )
        assertEquals("Faltan horarios: se necesitan 3 días con 4, 2 y 2 partidos, en ese orden.", TorneoCorto.programar(l, semana(2)).error)
        // Un día con pocos horarios se salta
        assertEquals(listOf("11", "12", "13"), TorneoCorto.programar(l, listOf("2027-01-10 08:00") + semana(3)).partidos.map { it.fecha.drop(8) }.distinct())
    }

    @Test fun `el Mundial cabe en 3 o en 2 dias con descanso si alcanzan los horarios`() {
        fun horas(dias: Int, n: Int) = (0 until dias).flatMap { d -> (0 until n).map { i -> val m = 480 + 50 * i; "2027-01-${11 + d} %02d:%02d".format(java.util.Locale.US, m / 60, m % 60) } }
        fun revisar(l: List<PartidoCorto>, descanso: Boolean) {
            assertEquals(l.size, l.map { it.horario }.distinct().size)
            for (a in l) for (b in l) if (a.dia < b.dia) {
                assertTrue("${a.id} antes de ${b.id}", a.horario < b.horario)
                if (descanso && a.fecha == b.fecha && TorneoCorto.posibles(l, a.id).any { it in TorneoCorto.posibles(l, b.id) }) {
                    assertTrue("${a.id} y ${b.id} sin descanso", TorneoCorto.minutos(b.hora) - TorneoCorto.minutos(a.hora) >= 100)
                }
            }
        }
        for (n in 4..12) {
            val l = TorneoCorto.armarPartidos(TipoTorneo.Mundial, equipos(n), true)
            val tres = TorneoCorto.programar(l, horas(3, 15))
            val dos = TorneoCorto.programar(l, horas(2, 17))
            val justo = TorneoCorto.programar(l, horas(2, (l.size + 1) / 2))
            assertEquals(false, tres.seguidos)
            revisar(tres.partidos, true)
            assertEquals(2, tres.partidos.groupBy { it.fecha }.values.maxOf { x -> x.map { it.dia }.distinct().size })
            assertEquals(false, dos.seguidos)
            revisar(dos.partidos, true)
            assertNull(justo.error)
            revisar(justo.partidos, false)
            // Con días de sobra sigue siendo una ronda por día
            assertEquals(l.maxOf { it.dia } + 1, TorneoCorto.programar(l, horas(7, 6)).partidos.map { it.fecha }.distinct().size)
            assertEquals("Faltan horarios: se necesitan ${l.size} horarios en 2 días o más.", TorneoCorto.programar(l, horas(1, 18)).error)
        }
        // Mover: el mismo día sí, pero no antes de la ronda anterior
        val l = TorneoCorto.programar(TorneoCorto.armarPartidos(TipoTorneo.Mundial, equipos(8), true), horas(2, 17)).partidos
        val s2 = l.first { it.id == "S2" }
        val g = l.last { it.grupo != null }
        assertEquals("Ahí no se puede: cada ronda va después de la anterior.", TorneoCorto.errorMover(l, "S2", "${s2.fecha} 23:00"))
        assertNull(TorneoCorto.errorMover(l, g.id, "${g.fecha} 21:20"))
    }

    @Test fun `programar no empalma a los jugadores que juegan en otra cancha`() {
        val l = TorneoCorto.armarPartidos(directa, equipos(4))
        val oc = mapOf("2027-01-11 08:00" to listOf("EQ01"), "2027-01-12 08:00" to listOf("eq03"))
        val r = TorneoCorto.programar(l, semana(2), oc).partidos.associateBy { it.id }
        assertEquals("09:00", r.getValue("S1").hora)
        assertEquals("08:00", r.getValue("S2").hora)
        assertEquals("09:00", r.getValue("F").hora) // EQ03 podría llegar a la final
        assertEquals(equipos(4), TorneoCorto.posibles(l, "F").sorted())
        assertTrue("otra cancha a esa hora" in TorneoCorto.programar(l, listOf("2027-01-11 08:00", "2027-01-11 09:00", "2027-01-12 08:00"), oc).error!!)
    }

    @Test fun `horarios propios a cualquier dia y hora sin encimarse`() {
        fun e(l: List<String>, f: String, h: String, o: List<TorneoCorto.Ocupado> = emptyList(), ahora: String = "") = TorneoCorto.errorHorario(l, f, h, o, ahora)
        assertNull(e(emptyList(), "2027-01-17", "08:00")) // domingo
        assertEquals("Choca con tu horario de las 10:00: cada juego dura 50 minutos.", e(listOf("2027-01-15 10:00"), "2027-01-15", "10:49"))
        assertNull(e(listOf("2027-01-15 10:00"), "2027-01-15", "10:50"))
        assertEquals("El partido terminaría después de medianoche.", e(emptyList(), "2027-01-15", "23:30"))
        assertEquals("Choca con renta de Juan.", e(emptyList(), "2027-01-15", "12:30", listOf(TorneoCorto.Ocupado(780, 840, "renta de Juan"))))
        assertEquals("Ese horario ya pasó.", e(emptyList(), "2027-01-15", "09:00", ahora = "2027-01-15 09:30"))
        assertEquals("Estos torneos duran una semana cuando mucho.", e(listOf("2027-01-08 10:00"), "2027-01-15", "10:00"))
        assertNull(e(listOf("2027-01-09 10:00"), "2027-01-15", "10:00"))
        assertEquals("Escribe una hora.", e(emptyList(), "2027-01-15", "9:00"))
        assertEquals(
            listOf(emptyList(), listOf("15:00"), listOf("16:40", "17:30"), listOf("17:30")),
            listOf("10:00", "14:30", "17:00", "17:30").map { TorneoCorto.bloqueaLiga("2027-01-15", it, Horarios.esquema) },
        )
        assertTrue(TorneoCorto.bloqueaLiga("2027-01-17", "18:00", Horarios.esquema).isEmpty())
    }

    @Test fun `mover un partido respeta el orden de las rondas`() {
        val l = TorneoCorto.programar(TorneoCorto.armarPartidos(directa, equipos(8)), semana(3)).partidos
        assertNull(TorneoCorto.errorMover(l, "C1", "2027-01-11 13:00"))
        assertEquals("Ahí no se puede: cada ronda va después de la anterior.", TorneoCorto.errorMover(l, "C1", "2027-01-12 13:00"))
        // Con otro de la misma ronda se intercambian; con uno ya jugado, no
        assertNull(TorneoCorto.errorMover(l, "C1", "2027-01-11 09:00"))
        assertEquals(listOf("09:00", "08:00"), TorneoCorto.moverPartido(l, "C1", "2027-01-11 09:00").take(2).map { it.hora })
        assertEquals("Ese horario ya tiene partido.", TorneoCorto.errorMover(l, "C1", "2027-01-11 09:00", setOf("C2")))
        assertEquals("Ese partido ya se jugó.", TorneoCorto.errorMover(l, "C1", "2027-01-11 13:00", setOf("C1")))
        assertEquals("13:00", TorneoCorto.moverPartido(l, "C1", "2027-01-11 13:00").first().hora)
    }

    @Test fun `la llave sale de los resultados y la lee el Salon`() {
        var t = torneo(mundial, 12)
        assertEquals(TorneoStatus.Activo, TorneoCorto.conLlave(t).status)
        assertNull(TorneoCorto.llaveDe(t))
        t = jugar(t) { it.grupo != null }
        val c = TorneoCorto.conLlave(t)
        assertEquals(TorneoStatus.Liguilla, c.status)
        assertEquals("Cuartos de Final", c.configLiguilla!!.rondaActual)
        assertEquals(8, c.configLiguilla!!.equiposClasificados.size)
        assertEquals("Ganador C1" to "Ganador C2", c.configLiguilla!!.rondas.getValue("Semifinales").partidos.first().let { it.local to it.visitante })
        t = jugar(t)
        val cierre = TorneoCorto.cerrar(t)
        assertFalse(cierre.faltaTercero)
        val fin = t.copy(configLiguilla = cierre.config)
        assertSame(fin, TorneoCorto.conLlave(fin))
        assertTrue(cierre.config!!.rondas.values.flatMap { it.partidos }.all { it.ganador != null && Liguilla.partidoDe(fin, it) != null })
        assertNotNull(ResumenesTorneo.entradaSalon(fin))
        assertEquals("El torneo ya terminó. Campeón: EQ01", TorneoCorto.cerrar(fin).error)
        // Directa: la llave existe desde que se publica
        val d = torneo(directa, 6)
        assertEquals(TorneoStatus.Liguilla, TorneoCorto.conLlave(d).status)
        assertNull(TorneoCorto.conLlave(d.copy(corto = d.corto!!.copy(publicado = false))).configLiguilla)
        assertEquals("Falta jugar la final.", TorneoCorto.cerrar(d).error)
    }

    @Test fun `solo en grupos se puede quedar empatados`() {
        assertEquals(listOf(false, true, true, true, true, false), listOf("GA1", "C1", "S1", "T", "F", null).map(TorneoCorto::exigeGanador))
        assertEquals(
            listOf("1º A", "Ganador C1", "Perdedor S1", "Mejor 3º", "Mejor 2º", "Por definir"),
            listOf("1A", "G:C1", "P:S1", "T1", "M2", null).map(TorneoCorto::etiquetaOrigen),
        )
    }

    @Test fun `las jornadas se reparten por semana y se llenan con los resultados`() {
        var t = torneo(directa, 8)
        val horarios = listOf("15", "16", "17").flatMap { d -> horas.map { "2027-01-$d $it" } }
        t = t.copy(corto = t.corto!!.copy(partidos = TorneoCorto.programar(TorneoCorto.armarPartidos(directa, t.corto!!.sorteo, true), horarios).partidos))
        val (viernes, domingo) = TorneoCorto.porSemana(t).values.toList()
        assertEquals(listOf("Viernes-08:00", "Viernes-09:00", "Viernes-10:00", "Viernes-11:00", "Sábado-08:00", "Sábado-09:00"), viernes.keys.toList())
        assertEquals(listOf("Domingo-08:00", "Domingo-09:00"), domingo.keys.toList())
        assertEquals(
            mapOf(
                "local" to mapOf("nombre" to "Ganador S1"), "visitor" to mapOf("nombre" to "Ganador S2"), "torneoId" to "t",
                "nombreTorneo" to "Copa - Final", "corto" to "F", "porDefinir" to true,
            ),
            domingo.getValue("Domingo-09:00").toMap(),
        )
        t = jugar(t) { it.dia == 0 }
        val cambios = TorneoCorto.porActualizar(viernes, t)
        assertEquals(
            listOf("Sábado-08:00 EQ01 EQ04 false", "Sábado-09:00 EQ02 EQ03 false"),
            cambios.map { (k, p) -> "$k ${p.local} ${p.visitor} ${p.porDefinir}" },
        )
        assertTrue(TorneoCorto.porActualizar(viernes + cambios, t).isEmpty())
    }

    private fun partido(k: String, l: String, v: String, id: String, corto: String? = null, status: String? = null, porDefinir: Boolean = false) =
        k to PartidoSemana(k, l, v, id, if (corto != null) "Copa - Final" else "Liga", status, corto, porDefinir)

    @Test fun `Jornada nunca borra ni pisa los partidos de un torneo corto`() {
        val v10 = partido("Viernes-10:00", "A", "B", "t", "F")
        val v11 = partido("Viernes-11:00", "A", "B", "t", "F")
        val v17 = partido("Viernes-17:00", "A", "B", "t", "F")
        val lunes = partido("Lunes-15:00", "C", "D", "l")
        val v1640 = partido("Viernes-16:40", "C", "D", "l")
        assertEquals(mapOf(v10), TorneoCorto.conservarCortos(emptyMap(), mapOf(v10)))
        // El tablero trae una copia vieja: manda el servidor
        assertEquals(mapOf(lunes, v11), TorneoCorto.conservarCortos(mapOf(v10, lunes), mapOf(v11)))
        assertTrue("ya está apartado por Copa - Final" in assertThrows(IllegalStateException::class.java) { TorneoCorto.conservarCortos(mapOf(v1640), mapOf(v17)) }.message!!)
        assertTrue("choca con otro partido" in assertThrows(IllegalStateException::class.java) { TorneoCorto.ponerEnJornada(mapOf(v1640), mapOf(v17), "t") }.message!!)
        assertEquals(mapOf(lunes, v17), TorneoCorto.ponerEnJornada(mapOf(v10, lunes), mapOf(v17), "t"))
        assertEquals(
            mapOf("Viernes-16:40" to "Viernes-17:00", "Viernes-17:30" to "Viernes-17:00"),
            TorneoCorto.bloqueadosPorCortos(mapOf(v17, lunes), listOf("Viernes-15:50", "Viernes-16:40", "Viernes-17:30", "Lunes-15:00")),
        )
        assertTrue(TorneoCorto.clavesChocan("Viernes-17:00", "Viernes-17:49"))
        assertFalse(TorneoCorto.clavesChocan("Viernes-17:00", "Viernes-17:50") || TorneoCorto.clavesChocan("Viernes-17:00", "Sábado-17:00"))
        assertEquals(listOf("Domingo", "Lunes"), TorneoCorto.diasConPartidos(mapOf(partido("Domingo-08:00", "A", "B", "t", "F")), listOf("Lunes")))
        assertEquals(listOf("10:00", "15:00"), TorneoCorto.horasDelDia(mapOf(v10), "Viernes", mapOf("Viernes" to listOf("15:00"))))
        assertEquals(mapOf(lunes, v11), TorneoCorto.conCortos(mapOf(lunes, v10), mapOf(v11, partido("Martes-15:30", "X", "Y", "l"))))
    }

    @Test fun `con partidos jugados el sorteo no cambia y los jugados conservan su horario`() {
        val t = torneo(directa, 8)
        val c = t.corto!!
        val j = jugar(t) { it.id == "C1" }.games
        assertTrue(TorneoCorto.guardarCorto(c, c).publicado)
        val movido = c.copy(partidos = TorneoCorto.moverPartido(c.partidos, "C1", "2027-01-11 13:00"))
        assertFalse(TorneoCorto.guardarCorto(c, movido).publicado)
        assertEquals("08:00", TorneoCorto.guardarCorto(c, movido, j).partidos.first().hora)
        assertThrows(IllegalStateException::class.java) { TorneoCorto.guardarCorto(c, c.copy(partidos = TorneoCorto.armarPartidos(directa, c.sorteo.reversed(), true)), j) }
        assertFalse(TorneoCorto.guardarCorto(null, c).publicado)
        val r = TorneoCorto.renombrarCorto(c) { if (it == "EQ01") "NUEVO" else it }
        assertEquals("NUEVO", r.sorteo.first())
        assertEquals("NUEVO", r.partidos.first().local)
        assertEquals(listOf("A", "B", "D"), TorneoCorto.ajustarSorteo(listOf("C", "A", "B"), listOf("A", "B", "D")))
    }

    @Test fun `jugadores en otra cancha por horas que se enciman y por quien podria llegar`() {
        fun eq(nombre: String, id: String) = Equipo(nombre, listOf(JugadorEquipo(id, id)))
        var corto = torneo(directa, 4).copy(id = "c", equipos = (1..4).map { eq("EQ0$it", "j$it") })
        val liga = Torneo("l", "Liga", TorneoStatus.Activo, listOf(eq("OSOS", "j3"), eq("PUMAS", "x")), emptyList(), emptyList(), null, canchaId = "mini6")
        // La final (sin definir) aparta a los cuatro en las otras canchas, de 49 minutos antes a 49 después
        val final = partido("Viernes-17:00", "Ganador S1", "Ganador S2", "c", "F", porDefinir = true)
        val o = Empalmes.ocupados("mini6", listOf(corto, liga), mapOf("rapido" to mapOf(final)), listOf("Viernes-16:40", "Viernes-17:30", "Viernes-18:20"))
        assertEquals(setOf("Viernes-16:40", "Viernes-17:00", "Viernes-17:30"), o.keys)
        assertEquals("OSOS", o.getValue("Viernes-16:40").first().equipo)
        // Y al revés: el torneo no pone a EQ03 mientras OSOS juega
        corto = corto.copy(corto = corto.corto!!.copy(horarios = listOf("2027-01-15 17:00", "2027-01-15 18:20")))
        val c = Empalmes.ocupadosCorto(corto, listOf(liga), mapOf("2027-W3" to mapOf("mini6" to mapOf(partido("Viernes-17:30", "OSOS", "PUMAS", "l")))))
        assertEquals(mapOf("2027-01-15 17:00" to listOf("EQ03")), c.mapValues { (_, l) -> l.map { it.equipo } })
    }

    @Test fun `el autogenerador no programa torneos cortos ni usa los horarios que apartan`() {
        val viernes = Horarios.esquema.getValue("Viernes")
        val liga = Torneo("l", "Liga", TorneoStatus.Activo, equipos(8).map { Equipo(it) }, viernes.map { "Viernes-$it" }, emptyList(), null)
        val corto = partido("Viernes-17:00", "EQ01", "EQ02", "t", "C1")
        val r = JornadaGenerator.generar(listOf(liga, torneo(directa, 8).copy(horariosPermitidos = listOf("Lunes-15:00"))), mapOf(corto), llenar = true)
        assertEquals(corto.second, r.partidos["Viernes-17:00"])
        assertTrue(listOf("Viernes-16:40", "Viernes-17:30", "Lunes-15:00").none { it in r.partidos })
        assertEquals(viernes.size - 2, r.agregados)
        assertTrue(r.sinPartido.isEmpty())
    }

    /** Lo que guarda la app se vuelve a leer igual (mismos campos que escribe el panel). */
    @Test fun `ida y vuelta por Firestore`() {
        val t = jugar(torneo(mundial, 9)) { it.grupo != null }
        val datos = mapOf(
            "nombre" to t.nombre, "status" to "activo", "tipo" to "mundial", "equipos" to t.equipos.map { it.toMap() },
            "games" to t.games.map { it.toMap() }, "corto" to t.corto!!.toMap(),
        )
        val leido = torneoFrom("t", datos)
        assertEquals(t.corto, leido.corto)
        assertEquals(TorneoStatus.Liguilla, leido.status)
        assertEquals("Semifinales", leido.configLiguilla?.rondaActual)
        assertEquals(t.games.map { it.corto }, leido.games.map { it.corto })
        val semana = TorneoCorto.porSemana(t).values.first()
        assertEquals(semana, partidosSemanaFrom(mapOf("partidos" to semana.mapValues { it.value.toMap() })))
    }
}
