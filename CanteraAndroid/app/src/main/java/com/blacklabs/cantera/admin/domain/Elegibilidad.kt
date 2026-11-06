package com.blacklabs.cantera.admin.domain

import com.blacklabs.cantera.admin.data.Equipo
import com.blacklabs.cantera.admin.data.normalizarNombre
import java.time.LocalDate

/**
 * Si un jugador puede entrar a la plantilla de un equipo:
 * - no puede estar ya en otro equipo del mismo torneo;
 * - después de la fecha límite de refuerzos del torneo ya no se agregan jugadores.
 *
 * La app bloquea; solo un administrador puede autorizarlo y queda en la bitácora.
 */
object Elegibilidad {

    sealed interface Motivo {
        val texto: String

        data class EnOtroEquipo(val equipo: String) : Motivo {
            override val texto get() = "ya está en $equipo"
        }

        data class FueraDeFecha(val limite: String) : Motivo {
            override val texto get() = "pasó la fecha límite de refuerzos (${limite})"
        }
    }

    /**
     * Motivos por los que [jugadorId] / [nombre] no puede entrar a [destino]. Vacío = puede.
     * Se busca por id y, para plantillas viejas sin id, por nombre normalizado.
     */
    fun revisar(
        equipos: List<Equipo>,
        destino: String,
        jugadorId: String?,
        nombre: String,
        limiteRefuerzos: String?,
        hoy: LocalDate,
    ): List<Motivo> = buildList {
        val clave = normalizarNombre(nombre)
        val otro = equipos.firstOrNull { eq ->
            normalizarNombre(eq.nombre) != normalizarNombre(destino) && eq.jugadores.any { j ->
                (jugadorId != null && j.jugadorId == jugadorId) || (j.jugadorId == null && normalizarNombre(j.nombre) == clave)
            }
        }
        if (otro != null) add(Motivo.EnOtroEquipo(otro.nombre))
        if (fueraDeFecha(limiteRefuerzos, hoy)) add(Motivo.FueraDeFecha(limiteRefuerzos!!))
    }

    /** El límite es inclusivo: ese día todavía se puede. */
    fun fueraDeFecha(limite: String?, hoy: LocalDate): Boolean {
        val l = limite?.let { runCatching { LocalDate.parse(it) }.getOrNull() } ?: return false
        return hoy.isAfter(l)
    }

    fun texto(nombre: String, motivos: List<Motivo>) = "$nombre ${motivos.joinToString(" y ") { it.texto }}"
}
