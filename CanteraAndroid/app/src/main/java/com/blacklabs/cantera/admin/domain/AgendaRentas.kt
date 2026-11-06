package com.blacklabs.cantera.admin.domain

import com.blacklabs.cantera.admin.data.Horarios
import com.blacklabs.cantera.admin.data.PartidoSemana
import com.blacklabs.cantera.admin.data.Renta
import com.blacklabs.cantera.admin.data.minutosDe
import com.blacklabs.cantera.admin.data.textoHora
import java.time.DayOfWeek
import java.time.LocalDate

/**
 * Cuándo está ocupada una cancha en un día: partidos de la jornada y rentas. Sirve para no apartar
 * una renta encima de un partido de liga o de otra renta.
 */
object AgendaRentas {

    /** Si un partido es el último del día, se supone que dura esto. */
    const val DURACION_PARTIDO_MIN = 50

    data class Ocupado(val inicioMin: Int, val finMin: Int, val descripcion: String) {
        fun choca(inicio: Int, fin: Int) = inicio < finMin && inicioMin < fin
        val texto get() = "${textoHora(inicioMin)}–${textoHora(finMin)} $descripcion"
    }

    /** Nombre del día en [Horarios.dias] ("Lunes"…"Sábado"); null en domingo (no hay jornada). */
    fun diaJornada(fecha: LocalDate): String? =
        if (fecha.dayOfWeek == DayOfWeek.SUNDAY) null else Horarios.dias[fecha.dayOfWeek.value - 1]

    /**
     * Partidos de la jornada de ese día como intervalos. Cada partido dura hasta el siguiente horario
     * del esquema de la cancha (o [DURACION_PARTIDO_MIN] si es el último).
     */
    fun partidosDelDia(
        fecha: LocalDate,
        partidos: Map<String, PartidoSemana>,
        esquema: Map<String, List<String>>,
    ): List<Ocupado> {
        val dia = diaJornada(fecha) ?: return emptyList()
        val horas = esquema[dia].orEmpty().map(::minutosDe).sorted()
        return partidos.values.filter { it.dia == dia }.map { p ->
            val ini = minutosDe(p.hora)
            val fin = horas.firstOrNull { it > ini } ?: (ini + DURACION_PARTIDO_MIN)
            Ocupado(ini, fin, "${p.local} vs ${p.visitor ?: "?"} (liga)")
        }.sortedBy { it.inicioMin }
    }

    fun rentasDelDia(rentas: List<Renta>, fecha: String, canchaId: String, exceptoId: String? = null): List<Ocupado> =
        rentas.filter { it.fecha == fecha && it.canchaId == canchaId && !it.cancelada && it.id != exceptoId }
            .map { Ocupado(it.inicioMin, it.finMin, "renta de ${it.cliente}") }
            .sortedBy { it.inicioMin }

    /** Con qué choca una renta de [inicio] a [inicio] + [minutos]. Vacío = está libre. */
    fun choques(inicio: String, minutos: Int, ocupado: List<Ocupado>): List<Ocupado> {
        val ini = minutosDe(inicio)
        return ocupado.filter { it.choca(ini, ini + minutos) }
    }

    /** Todo lo ocupado del día, en orden, para mostrarlo al apartar. */
    fun agenda(partidos: List<Ocupado>, rentas: List<Ocupado>) = (partidos + rentas).sortedBy { it.inicioMin }
}
