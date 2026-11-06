package com.blacklabs.cantera.admin.domain

import com.blacklabs.cantera.admin.data.Canchas
import com.blacklabs.cantera.admin.data.Equipo
import com.blacklabs.cantera.admin.data.Game
import com.blacklabs.cantera.admin.data.GamePlayer
import com.blacklabs.cantera.admin.data.GameTeam
import com.blacklabs.cantera.admin.data.Horarios
import com.blacklabs.cantera.admin.data.JugadorEquipo
import com.blacklabs.cantera.admin.data.PartidoSemana
import com.blacklabs.cantera.admin.data.Torneo
import com.blacklabs.cantera.admin.data.TorneoStatus
import com.blacklabs.cantera.admin.data.normalizarNombre
import com.blacklabs.cantera.admin.data.torneoFrom
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.Duration
import java.time.Instant
import kotlin.random.Random

/**
 * Prueba de escritorio de una temporada completa, sin Firebase:
 * 5 torneos × 12 equipos × 12 jugadores, horarios aleatorios, 11 jornadas con el generador,
 * resultados aleatorios (goles, faltas y shootouts) y liguilla con 4, 6, 7, 8 y 12 clasificados
 * hasta tener campeón. Cada paso pasa por toMap() → torneoFrom(), como si se guardara en Firestore.
 */
class SimulacionTorneosTest {

    private val semillas = listOf(1L, 7L, 2026L, 42L, 99L)
    private val clasificadosPorTorneo = listOf(4, 6, 7, 8, 12)
    private val cancha = Canchas.rapido
    private val todosLosSlots = Horarios.dias.flatMap { d -> cancha.esquema[d].orEmpty().map { Horarios.slotKey(d, it) } }

    private class Sim(val rnd: Random) {
        val problemas = mutableListOf<String>()
        val log = StringBuilder()
        fun p(s: String) { log.appendLine(s) }
        fun error(s: String) { problemas += s; log.appendLine("  ❌ $s") }
    }

    // ---------- Tabla igual que la web (stats-engine.js) ----------

    data class Fila(val nombre: String, var pj: Int = 0, var pts: Int = 0, var gf: Int = 0, var gc: Int = 0) {
        val dg get() = gf - gc
    }

    private fun tabla(t: Torneo, games: List<Game>): List<Fila> {
        val filas = t.equipos.associate { normalizarNombre(it.nombre) to Fila(it.nombre) }
        games.forEach { g ->
            val gl = g.local.goles; val gv = g.visitor.goles
            fun reg(nombre: String, pro: Int, contra: Int) {
                val f = filas[normalizarNombre(nombre)] ?: return
                f.pj++; f.gf += pro; f.gc += contra
                f.pts += when {
                    pro > contra -> 3
                    pro < contra -> 0
                    g.ganadorShootouts == nombre -> 2
                    else -> 1
                }
            }
            reg(g.local.nombre, gl, gv); reg(g.visitor.nombre, gv, gl)
        }
        return filas.values.sortedWith(
            compareByDescending<Fila> { it.pts }.thenByDescending { it.dg }.thenByDescending { it.gf }.thenBy { it.nombre }
        )
    }

    // ---------- Simular un partido como lo guarda MatchViewModel.finalizar ----------

    private fun jugar(sim: Sim, t: Torneo, local: String, visitor: String, cuando: Instant): Game {
        fun equipo(nombre: String): GameTeam {
            val plantilla = t.equipos.first { it.nombre == nombre }.jugadores
            val goles = sim.rnd.nextInt(0, 9) // 0 a 8 goles
            val porJugador = IntArray(plantilla.size)
            repeat(goles) { porJugador[sim.rnd.nextInt(plantilla.size)]++ }
            return GameTeam(nombre, plantilla.mapIndexed { i, j ->
                val faltas = if (sim.rnd.nextInt(100) < 15) sim.rnd.nextInt(1, 4) else 0
                GamePlayer(j.nombre, porJugador[i], faltas, j.jugadorId)
            })
        }
        val l = equipo(local); val v = equipo(visitor)
        val shootouts = if (l.goles == v.goles) (if (sim.rnd.nextBoolean()) local else visitor) else null
        return Game(l, v, shootouts, cuando.toString())
    }

    /** Lo que haría Firestore: guardar y volver a leer el torneo. */
    private fun guardarYLeer(t: Torneo): Torneo = torneoFrom(
        t.id,
        buildMap {
            put("nombre", t.nombre)
            put("status", t.status.value)
            put("equipos", t.equipos.map { it.toMap() })
            put("horariosPermitidos", t.horariosPermitidos)
            put("games", t.games.map { it.toMap() })
            put("configLiguilla", t.configLiguilla?.toMap())
            put("cancha", t.canchaId)
        },
    )

    private fun crearTorneos(sim: Sim): MutableList<Torneo> = MutableList(5) { i ->
        val n = i + 1
        // Horarios aleatorios: entre 8 y 16 por torneo (6 partidos por semana como mínimo)
        val horarios = todosLosSlots.shuffled(sim.rnd).take(sim.rnd.nextInt(8, 17))
        Torneo(
            id = "t$n", nombre = "Torneo $n", status = TorneoStatus.Activo,
            equipos = List(12) { e ->
                val eq = "T$n Equipo ${'A' + e}"
                Equipo(eq, List(12) { j -> JugadorEquipo("$eq Jugador ${j + 1}", "j-$n-$e-$j") })
            },
            horariosPermitidos = horarios, games = emptyList(), configLiguilla = null, canchaId = cancha.id,
        )
    }

    /** Revisa una jornada generada; devuelve los partidos por torneo. */
    private fun revisarJornada(sim: Sim, torneos: List<Torneo>, r: JornadaGenerator.Resultado, etiqueta: String) {
        val porTorneo = r.partidos.values.groupBy { it.torneoId }
        for (t in torneos) {
            val ps = porTorneo[t.id].orEmpty()
            val nombres = t.equipos.map { it.nombre }.toSet()
            ps.forEach { p ->
                if (p.key !in t.horariosPermitidos) sim.error("$etiqueta ${t.nombre}: ${p.key} no es horario del torneo")
                if (p.local !in nombres || p.visitor !in nombres) sim.error("$etiqueta ${t.nombre}: equipo ajeno en ${p.key}")
                if (p.local == p.visitor) sim.error("$etiqueta ${t.nombre}: ${p.local} contra sí mismo")
            }
            val veces = ps.flatMap { listOfNotNull(it.local, it.visitor) }.groupingBy { it }.eachCount()
            veces.filterValues { it > 2 }.forEach { (e, v) -> sim.error("$etiqueta ${t.nombre}: $e juega $v veces") }
        }
    }

    private fun simular(semilla: Long): Sim {
        val sim = Sim(Random(semilla))
        val torneos = crearTorneos(sim)
        val inicioTemporada = Instant.now().minus(Duration.ofDays(120))
        sim.p("════ Semilla $semilla ════")
        torneos.forEach { sim.p("${it.nombre}: ${it.horariosPermitidos.size} horarios") }

        // ---------- Temporada regular: 11 jornadas ----------
        val sinPartidoPorTorneo = mutableMapOf<String, Int>()
        for (semana in 1..11) {
            val r = JornadaGenerator.generar(torneos, emptyMap(), cancha)
            revisarJornada(sim, torneos, r, "J$semana")
            r.sinPartido.forEach { e ->
                val t = torneos.first { t -> t.equipos.any { it.nombre == e } }
                sinPartidoPorTorneo[t.nombre] = (sinPartidoPorTorneo[t.nombre] ?: 0) + 1
            }
            val base = inicioTemporada.plus(Duration.ofDays(7L * semana))
            torneos.replaceAll { t ->
                val juegos = r.partidos.values.filter { it.torneoId == t.id }.sortedBy { todosLosSlots.indexOf(it.key) }
                    .mapIndexed { i, p -> jugar(sim, t, p.local, p.visitor!!, base.plusSeconds(60L * i)) }
                guardarYLeer(t.copy(games = t.games + juegos))
            }
        }

        sim.p("— Temporada regular —")
        for (t in torneos) {
            val pj = t.equipos.associate { e -> e.nombre to t.games.count { it.local.nombre == e.nombre || it.visitor.nombre == e.nombre } }
            val pares = t.games.groupingBy { listOf(it.local.nombre, it.visitor.nombre).sorted() }.eachCount()
            val posibles = 66
            val repetidos = pares.values.sumOf { it - 1 }
            val faltan = posibles - pares.size
            val bytes = TamanoTorneo.estimar(t)
            sim.p(
                "${t.nombre}: ${t.games.size} partidos · PJ por equipo ${pj.values.min()}–${pj.values.max()} · " +
                    "cruces distintos ${pares.size}/$posibles (faltan $faltan, repetidos $repetidos) · " +
                    "sin partido en alguna semana: ${sinPartidoPorTorneo[t.nombre] ?: 0} · documento ${bytes / 1024} KB"
            )
            if (bytes > TamanoTorneo.LIMITE_BYTES) sim.error("${t.nombre}: el documento pasa de 1 MiB")
            if (pares.size != posibles) sim.error("${t.nombre}: $faltan cruces sin jugarse y $repetidos repetidos en la vuelta")
            if (pj.values.any { it != 11 }) sim.error("${t.nombre}: no todos jugaron 11 partidos")
        }

        // ---------- Liguilla ----------
        // La liguilla se siembra con la tabla de posiciones; se compara contra un cálculo independiente.
        torneos.replaceAll { t ->
            val orden = tabla(t, t.games).map { it.nombre }
            val conTabla = t
            val cantidad = clasificadosPorTorneo[t.id.removePrefix("t").toInt() - 1]
            if (TablaPosiciones.orden(t) != orden) sim.error("${t.nombre}: la tabla de la app no coincide con la de la web")
            val config = Liguilla.iniciar(conTabla, cantidad).getOrElse {
                sim.error("${t.nombre}: no se pudo iniciar liguilla con $cantidad: ${it.message}"); return@replaceAll t
            }
            sim.p("${t.nombre} (${cantidad} clasificados): ${Liguilla.descripcion(cantidad)} · ${config.rondaActual} · " +
                "cruces ${config.rondas[config.rondaActual]?.partidos?.joinToString { "${it.local.takeLast(1)}-${it.visitante.takeLast(1)}" }} · " +
                "esperan ${Liguilla.equiposEsperando(config).map { it.takeLast(1) }}")
            if (config.equiposClasificados != orden.take(cantidad)) sim.error("${t.nombre}: los clasificados no son los primeros de la tabla")
            guardarYLeer(conTabla.copy(status = TorneoStatus.Liguilla, configLiguilla = config))
        }

        val eliminados = torneos.associate { it.id to mutableSetOf<String>() }
        val rondasVistas = torneos.associate { it.id to mutableListOf(it.configLiguilla!!.rondaActual) }
        val partidosLiguilla = mutableMapOf<String, Int>()
        val campeones = mutableMapOf<String, String>()
        var semana = 0
        var momento = Instant.now().plusSeconds(60)
        while (campeones.size < torneos.size && semana < 20) {
            semana++
            val activos = torneos.filter { it.id !in campeones }
            val r = JornadaGenerator.generar(activos, emptyMap(), cancha)
            revisarJornada(sim, activos, r, "L$semana")
            torneos.replaceAll { t ->
                if (t.id in campeones) return@replaceAll t
                val config = t.configLiguilla!!
                val ps = r.partidos.values.filter { it.torneoId == t.id }.sortedBy { todosLosSlots.indexOf(it.key) }
                ps.forEach { p ->
                    if (p.local in eliminados.getValue(t.id) || p.visitor in eliminados.getValue(t.id))
                        sim.error("L$semana ${t.nombre}: juega un eliminado (${p.local} vs ${p.visitor})")
                    if (!p.nombreTorneo.endsWith(config.rondaActual)) sim.error("L$semana ${t.nombre}: nombre de jornada '${p.nombreTorneo}'")
                }
                val pendientes = Liguilla.crucesPendientes(t)
                if (pendientes.isNotEmpty() && ps.isEmpty()) sim.error("L$semana ${t.nombre}: hay cruces pendientes y no se programó ninguno")
                val juegos = ps.map { p -> momento = momento.plusSeconds(60); jugar(sim, t, p.local, p.visitor!!, momento) }
                partidosLiguilla[t.id] = (partidosLiguilla[t.id] ?: 0) + juegos.size
                var actualizado = guardarYLeer(t.copy(games = t.games + juegos))

                // Avanzar ronda solo cuando ya se jugaron todos los cruces
                if (Liguilla.crucesPendientes(actualizado).isEmpty()) {
                    when (val a = Liguilla.avanzar(actualizado)) {
                        is Liguilla.Avance.Error -> sim.error("L$semana ${t.nombre}: ${a.mensaje}")
                        is Liguilla.Avance.Listo -> {
                            val cerrada = a.config.rondas[config.rondaActual]!!.partidos
                            cerrada.forEach { c -> eliminados.getValue(t.id) += if (c.ganador == c.local) c.visitante else c.local }
                            rondasVistas.getValue(t.id) += a.siguiente
                            actualizado = guardarYLeer(actualizado.copy(configLiguilla = a.config))
                        }
                        is Liguilla.Avance.Campeon -> {
                            campeones[t.id] = a.campeon
                            a.config.rondas.getValue("Final").partidos.forEach { c ->
                                eliminados.getValue(t.id) += if (c.ganador == c.local) c.visitante else c.local
                            }
                            actualizado = guardarYLeer(actualizado.copy(configLiguilla = a.config))
                            val cierre = EstadisticasTorneo.alCerrar(actualizado, a.campeon)
                            val campeonatos = cierre.stats.values.sumOf { it.campeonatos }
                            val torneosSumados = cierre.stats.values.sumOf { it.torneos }
                            if (campeonatos != 12) sim.error("${t.nombre}: se sumaron $campeonatos campeonatos (esperado 12)")
                            if (torneosSumados != 144) sim.error("${t.nombre}: se sumaron $torneosSumados torneos (esperado 144)")
                            sim.p("${t.nombre}: 🏆 ${a.campeon} · goleador ${cierre.goleadores.joinToString()} (${cierre.golesGoleador})")
                        }
                    }
                }
                actualizado
            }
        }

        sim.p("— Liguilla —")
        for (t in torneos) {
            val cantidad = t.configLiguilla!!.equiposClasificados.size
            val esperadas = cantidad - 1
            val jugados = partidosLiguilla[t.id] ?: 0
            val clasificados = t.configLiguilla!!.equiposClasificados
            val campeon = campeones[t.id]
            sim.p("${t.nombre}: rondas ${rondasVistas[t.id]} · partidos de liguilla $jugados (esperados $esperadas) · campeón ${campeon ?: "—"}")
            if (campeon == null) sim.error("${t.nombre}: la liguilla no terminó")
            if (jugados != esperadas) sim.error("${t.nombre}: se jugaron $jugados partidos de liguilla, debían ser $esperadas")
            if (campeon != null && campeon !in clasificados) sim.error("${t.nombre}: el campeón no estaba clasificado")
            if (rondasVistas.getValue(t.id).last() != "Final") sim.error("${t.nombre}: la última ronda no fue la Final")
            if (eliminados.getValue(t.id).size != cantidad - 1) sim.error("${t.nombre}: ${eliminados.getValue(t.id).size} eliminados, esperados ${cantidad - 1}")
        }
        sim.p("Semanas de liguilla: $semana")
        return sim
    }

    @Test
    fun `temporada completa con liguilla de 4, 6, 7, 8 y 12 equipos`() {
        val sims = semillas.map(::simular)
        sims.forEach { println(it.log) }
        val problemas = sims.flatMap { it.problemas }
        println("PROBLEMAS: ${problemas.size}")
        problemas.distinct().forEach { println(" - $it") }
        assertTrue("Problemas encontrados:\n" + problemas.joinToString("\n"), problemas.isEmpty())
    }
}
