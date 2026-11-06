package com.blacklabs.cantera.admin.domain

import com.blacklabs.cantera.admin.data.Cobro
import com.blacklabs.cantera.admin.data.TipoCobro
import com.blacklabs.cantera.admin.data.Torneo
import com.blacklabs.cantera.admin.data.normalizarNombre

/**
 * Estado de cuenta de los equipos de un torneo. Los cargos no se guardan: salen del torneo
 * (inscripción una vez por equipo + arbitraje por cada partido jugado en `games`), así que siempre
 * cuadran con los partidos reales. Los pagos son los `cobros` del equipo que no están cancelados.
 */
object CobranzaEquipos {

    data class EstadoCuenta(
        val equipo: String,
        val partidosJugados: Int,
        val inscripcionCent: Long,
        val arbitrajeCent: Long,
        val pagadoCent: Long,
        val pagos: List<Cobro>,
    ) {
        val cargosCent get() = inscripcionCent + arbitrajeCent

        /** Positivo: lo que debe. Negativo: saldo a favor. */
        val saldoCent get() = cargosCent - pagadoCent
        val debe get() = saldoCent > 0
    }

    /** Partidos jugados por equipo (por nombre normalizado, igual que la tabla de posiciones). */
    fun partidosPorEquipo(torneo: Torneo): Map<String, Int> {
        val cuenta = mutableMapOf<String, Int>()
        torneo.games.forEach { g ->
            listOf(g.local.nombre, g.visitor.nombre).forEach { n ->
                val k = normalizarNombre(n)
                cuenta[k] = (cuenta[k] ?: 0) + 1
            }
        }
        return cuenta
    }

    /**
     * Un estado de cuenta por equipo inscrito, primero los que más deben.
     * [cobros]: los del torneo (se ignoran los de otros torneos, los de rentas y los cancelados).
     */
    fun estados(torneo: Torneo, cobros: List<Cobro>): List<EstadoCuenta> {
        val partidos = partidosPorEquipo(torneo)
        val pagosPorEquipo = cobros
            .filter { it.tipo == TipoCobro.Equipo && it.torneoId == torneo.id && !it.cancelado }
            .groupBy { normalizarNombre(it.equipo) }
        return torneo.equipos.map { eq ->
            val k = normalizarNombre(eq.nombre)
            val jugados = partidos[k] ?: 0
            val pagos = pagosPorEquipo[k].orEmpty().sortedByDescending { it.fechaLocal }
            EstadoCuenta(
                equipo = eq.nombre,
                partidosJugados = jugados,
                inscripcionCent = torneo.cuotas.inscripcionCent,
                arbitrajeCent = torneo.cuotas.arbitrajeCent * jugados,
                pagadoCent = pagos.sumOf { it.montoCent },
                pagos = pagos,
            )
        }.sortedWith(compareByDescending<EstadoCuenta> { it.saldoCent }.thenBy { normalizarNombre(it.equipo) })
    }

    /** Lo que deben entre todos los equipos (los saldos a favor no restan). */
    fun porCobrar(estados: List<EstadoCuenta>) = estados.sumOf { it.saldoCent.coerceAtLeast(0) }

    /** Texto para mandar por WhatsApp con los equipos que deben. */
    fun mensajeAdeudos(torneo: Torneo, estados: List<EstadoCuenta>, dinero: (Long) -> String): String {
        val deudores = estados.filter { it.debe }
        if (deudores.isEmpty()) return "${torneo.nombre}: todos los equipos están al corriente. ¡Gracias!"
        return buildString {
            appendLine("*${torneo.nombre}* · equipos con saldo pendiente:")
            deudores.forEach { appendLine("• ${it.equipo}: ${dinero(it.saldoCent)}") }
            append("Pueden pagar en la caja de La Cantera Indoor.")
        }
    }
}
