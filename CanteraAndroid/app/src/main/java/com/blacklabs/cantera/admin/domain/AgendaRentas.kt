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
        return partidos.values.filter { it.dia == dia }.map { p ->
            val (ini, fin) = intervaloSlot(dia, p.hora, esquema)
            Ocupado(ini, fin, "${p.local} vs ${p.visitor ?: "?"} (liga)")
        }.sortedBy { it.inicioMin }
    }

    /** Minutos de inicio y fin de un partido en ese horario: hasta el siguiente del esquema o [DURACION_PARTIDO_MIN]. */
    fun intervaloSlot(dia: String, hora: String, esquema: Map<String, List<String>>): Pair<Int, Int> {
        val ini = minutosDe(hora)
        val fin = esquema[dia].orEmpty().map(::minutosDe).filter { it > ini }.minOrNull() ?: (ini + DURACION_PARTIDO_MIN)
        return ini to fin
    }

    /** Domingo con que empieza la semana de [fecha] (domingo a sábado, igual que [Horarios.semanaId]). */
    fun domingoDe(fecha: LocalDate): LocalDate = fecha.minusDays((fecha.dayOfWeek.value % 7).toLong())

    /** Fecha del [dia] ("Lunes"…"Sábado") en la semana que empieza el [domingo]. */
    fun fechaDelDia(domingo: LocalDate, dia: String): LocalDate = domingo.plusDays(Horarios.dias.indexOf(dia) + 1L)

    /**
     * Rentas apartadas que caen en cada horario de la jornada de la semana que empieza el [domingo].
     * Solo trae los horarios con alguna renta. Sirve para avisar en el tablero (horario rentado o partido
     * encima de una renta) y para que el autogenerador no use esos horarios.
     */
    fun rentasPorSlot(
        domingo: LocalDate,
        esquema: Map<String, List<String>>,
        rentas: List<Renta>,
        canchaId: String,
    ): Map<String, List<Renta>> {
        val activas = rentas.filter { it.canchaId == canchaId && !it.cancelada }
        if (activas.isEmpty()) return emptyMap()
        return buildMap {
            for (dia in Horarios.dias) {
                val fecha = fechaDelDia(domingo, dia).toString()
                val delDia = activas.filter { it.fecha == fecha }
                if (delDia.isEmpty()) continue
                for (hora in esquema[dia].orEmpty()) {
                    val (ini, fin) = intervaloSlot(dia, hora, esquema)
                    val choca = delDia.filter { it.inicioMin < fin && ini < it.finMin }.sortedBy { it.inicioMin }
                    if (choca.isNotEmpty()) put(Horarios.slotKey(dia, hora), choca)
                }
            }
        }
    }

    /** "18:00–19:30 Juan Pérez", para avisos. */
    fun textoRenta(r: Renta) = "${r.inicio}–${r.fin} ${r.cliente}"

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
