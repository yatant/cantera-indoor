package com.blacklabs.cantera.admin.domain

import com.blacklabs.cantera.admin.data.ConfigLiguilla
import com.blacklabs.cantera.admin.data.Cruce
import com.blacklabs.cantera.admin.data.Game
import com.blacklabs.cantera.admin.data.Ronda
import com.blacklabs.cantera.admin.data.Torneo
import com.blacklabs.cantera.admin.data.TorneoStatus
import java.time.Instant
import java.time.OffsetDateTime

/**
 * Lógica de liguilla (eliminación directa con resiembra).
 *
 * El cuadro se ajusta a la siguiente potencia de 2: los mejores sembrados pasan directo
 * (bye) a la ronda siguiente y el resto juega 1º vs último, 2º vs penúltimo, etc.
 * Ej.: 6 equipos → Cuartos con 3º-6º, 1º y 2º esperan en Semifinales.
 */
object Liguilla {

    val secuencia = listOf("Dieciseisavos", "Octavos de Final", "Cuartos de Final", "Semifinales", "Final")

    const val MIN_EQUIPOS = 2
    const val MAX_EQUIPOS = 32

    /** Lugares del cuadro: la potencia de 2 más pequeña que alcanza para [equipos]. */
    private fun cupo(equipos: Int): Int {
        var c = 2
        while (c < equipos) c *= 2
        return c
    }

    /** Nombre de la ronda según los lugares del cuadro (2 → Final, 4 → Semifinales…). */
    private fun nombreRonda(cupo: Int) = when (cupo) {
        2 -> "Final"
        4 -> "Semifinales"
        8 -> "Cuartos de Final"
        16 -> "Octavos de Final"
        else -> "Dieciseisavos"
    }

    /** Texto para el diálogo "Iniciar liguilla". */
    fun descripcion(equipos: Int): String {
        val cupo = cupo(equipos)
        val byes = cupo - equipos
        val ronda = nombreRonda(cupo)
        if (byes == 0) return "Arranca en $ronda"
        val quienes = if (byes == 1) "el 1º pasa" else "del 1º al ${byes}º pasan"
        return "Arranca en $ronda · $quienes directo a ${nombreRonda(cupo / 2)}"
    }

    /** Empareja 1º vs último, 2º vs penúltimo, etc. */
    fun crearCruces(equipos: List<String>): List<Cruce> {
        val res = mutableListOf<Cruce>()
        var i = 0
        var j = equipos.lastIndex
        while (i < j) {
            res += Cruce(equipos[i], equipos[j])
            i++; j--
        }
        return res
    }

    /**
     * Arma la ronda para [equipos] (ordenados por siembra). Devuelve el nombre de la ronda,
     * los equipos que juegan y las rondas nuevas (la que se juega y, si hay byes, la de espera).
     */
    private fun armarRonda(equipos: List<String>): Triple<String, List<String>, Map<String, Ronda>> {
        val cupo = cupo(equipos.size)
        val byes = cupo - equipos.size
        val ronda = nombreRonda(cupo)
        val juegan = equipos.drop(byes)
        val rondas = buildMap {
            put(ronda, Ronda(crearCruces(juegan)))
            if (byes > 0) put(nombreRonda(cupo / 2), Ronda(equiposEsperando = equipos.take(byes)))
        }
        return Triple(ronda, juegan, rondas)
    }

    /** Los [cantidad] mejores de la tabla de posiciones (la misma que muestra la web), en orden de siembra. */
    fun clasificados(torneo: Torneo, cantidad: Int): List<String> = TablaPosiciones.orden(torneo).take(cantidad)

    fun iniciar(torneo: Torneo, cantidad: Int): Result<ConfigLiguilla> {
        if (cantidad !in MIN_EQUIPOS..MAX_EQUIPOS) {
            return Result.failure(IllegalArgumentException("La liguilla admite de $MIN_EQUIPOS a $MAX_EQUIPOS equipos."))
        }
        if (torneo.equipos.size < cantidad) {
            return Result.failure(IllegalStateException("El torneo solo tiene ${torneo.equipos.size} equipos."))
        }
        val clasificados = clasificados(torneo, cantidad)
        val (ronda, juegan, rondas) = armarRonda(clasificados)
        return Result.success(
            ConfigLiguilla(
                rondaActual = ronda,
                equiposEnJuego = juegan,
                equiposClasificados = clasificados,
                rondas = rondas,
                fechaInicio = Instant.now().toString(),
            )
        )
    }

    // ---------- Resultados ----------

    private fun instante(texto: String?): Instant? = texto?.let {
        runCatching { Instant.parse(it) }.getOrNull()
            ?: runCatching { OffsetDateTime.parse(it).toInstant() }.getOrNull()
    }

    /** Solo cuentan los partidos jugados después de iniciar la liguilla (no los de temporada regular). */
    private fun esDeLiguilla(config: ConfigLiguilla, game: Game): Boolean {
        val inicio = instante(config.fechaInicio) ?: return true
        val jugado = instante(game.timestamp) ?: return false
        return !jugado.isBefore(inicio)
    }

    /** Partido de liguilla que decidió el cruce, si ya se jugó. */
    fun partidoDe(torneo: Torneo, cruce: Cruce): Game? {
        val config = torneo.configLiguilla ?: return null
        return torneo.games.lastOrNull { it.involucra(cruce.local, cruce.visitante) && esDeLiguilla(config, it) }
    }

    fun ganadorDe(torneo: Torneo, cruce: Cruce): String? = cruce.ganador ?: partidoDe(torneo, cruce)?.ganador

    /**
     * Estados que se pueden elegir al editar un torneo. «Liguilla» no se pone a mano: solo aparece si ya se inició con su
     * botón, para poder pausar el torneo y regresarlo. [actual]: el del borrador. Igual que estadosDisponibles de
     * torneos/dominio.js en el panel web.
     */
    fun estadosDisponibles(torneo: Torneo?, actual: TorneoStatus? = null): List<TorneoStatus> {
        val config = torneo?.configLiguilla
        val iniciada = actual == TorneoStatus.Liguilla || torneo?.status == TorneoStatus.Liguilla || (config != null && config.campeon == null)
        return if (iniciada) listOf(TorneoStatus.Activo, TorneoStatus.Liguilla, TorneoStatus.Inactivo)
        else listOf(TorneoStatus.Activo, TorneoStatus.Inactivo)
    }

    /** Cruces de la ronda actual que todavía no se juegan (los que hay que programar). */
    fun crucesPendientes(torneo: Torneo): List<Cruce> {
        val config = torneo.configLiguilla ?: return emptyList()
        if (config.campeon != null) return emptyList()
        return config.rondas[config.rondaActual]?.partidos.orEmpty()
            .filter { it.ganador == null && partidoDe(torneo, it) == null }
    }

    /** Equipos que esperan (bye) en rondas que todavía no empiezan. */
    fun equiposEsperando(config: ConfigLiguilla): List<String> {
        val actual = secuencia.indexOf(config.rondaActual)
        return config.rondas
            .filter { (nombre, ronda) -> secuencia.indexOf(nombre) > actual && ronda.partidos.isEmpty() }
            .values.flatMap { it.equiposEsperando }
    }

    // ---------- Avanzar ----------

    sealed interface Avance {
        data class Error(val mensaje: String) : Avance
        data class Listo(val siguiente: String, val config: ConfigLiguilla) : Avance
        data class Campeon(val campeon: String, val config: ConfigLiguilla) : Avance
    }

    /** Calcula la siguiente ronda usando los resultados registrados en `games`. */
    fun avanzar(torneo: Torneo): Avance {
        val config = torneo.configLiguilla ?: return Avance.Error("El torneo no tiene liguilla configurada.")
        config.campeon?.let { return Avance.Error("La liguilla ya terminó. Campeón: $it") }
        val ronda = config.rondaActual
        val cruces = config.rondas[ronda]?.partidos.orEmpty()
        if (cruces.isEmpty()) return Avance.Error("La ronda $ronda no tiene partidos.")

        val conGanador = cruces.map { cruce ->
            val ganador = ganadorDe(torneo, cruce)
            if (ganador == null) {
                val jugado = partidoDe(torneo, cruce) != null
                return Avance.Error(
                    if (jugado) "El partido ${cruce.local} vs ${cruce.visitante} no tiene ganador definido."
                    else "Falta jugar ${cruce.local} vs ${cruce.visitante}"
                )
            }
            cruce.copy(ganador = ganador)
        }
        val ganadores = conGanador.mapNotNull { it.ganador }

        // Se guarda el ganador de cada cruce y se liberan los byes ya usados
        val esperando = equiposEsperando(config)
        val rondasCerradas = config.rondas
            .filterValues { it.partidos.isNotEmpty() }
            .plus(ronda to Ronda(conGanador))

        val proximos = (esperando + ganadores).distinct()
            .sortedBy { config.equiposClasificados.indexOf(it).let { i -> if (i < 0) Int.MAX_VALUE else i } }

        if (proximos.size == 1) {
            val campeon = proximos.single()
            return Avance.Campeon(campeon, config.copy(equiposEnJuego = listOf(campeon), rondas = rondasCerradas, campeon = campeon))
        }

        val (siguiente, juegan, nuevas) = armarRonda(proximos)
        return Avance.Listo(
            siguiente,
            config.copy(rondaActual = siguiente, equiposEnJuego = juegan, rondas = rondasCerradas + nuevas),
        )
    }
}
