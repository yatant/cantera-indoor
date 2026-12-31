package com.blacklabs.cantera.admin.domain

import com.blacklabs.cantera.admin.data.Horarios
import com.blacklabs.cantera.admin.data.PartidoSemana
import com.blacklabs.cantera.admin.data.Renta
import java.time.LocalDate
import java.time.YearMonth
import kotlin.math.roundToInt
import kotlin.math.roundToLong

/**
 * Cobros → Ocupación (solo admin): cuántas horas se usó cada cancha contra las de su horario, y lo que dejaron
 * las rentas y el pádel. Espejo de public/js/admin/cobros/ocupacion-calc.js
 * (pruebas: OcupacionCanchasTest ↔ scripts/ocupacion.test.mjs).
 *
 * Lecturas por mes consultado: 1 jornada por semana y cancha de fútbol (~5 × 3), las rentas del mes (una consulta),
 * y del pádel la configuración y el documento del mes (2). No lee cobros ni torneos: la liga se cuenta en horas.
 */
object OcupacionCanchas {

    /** Si el partido es el último del día, se supone que dura esto (igual que AgendaRentas). */
    const val DURACION_PARTIDO_MIN = 50
    const val DURACION_PADEL_MIN = 60

    data class Cancha(val id: String, val nombre: String)

    /** Jornada de una cancha en la semana que empieza el [domingo] ("2026-11-08"). */
    data class Jornada(val canchaId: String, val domingo: String, val partidos: Map<String, PartidoSemana>)

    data class Padel(val canchas: List<Cancha>, val horario: Map<DiaPadel, HorarioDiaPadel>, val apartados: List<ApartadoPadel>)

    data class Dia(val horarioMin: Int = 0, val ocupadoMin: Int = 0) {
        val pct get() = pct(ocupadoMin, horarioMin)
    }

    data class Fila(
        val id: String,
        val nombre: String,
        /** "futbol" o "padel". */
        val tipo: String,
        val horarioMin: Int,
        val ligaMin: Int,
        val rentaMin: Int,
        val ocupadoMin: Int,
        val fueraMin: Int,
        val ingresosCent: Long,
        /** Lunes (0) a domingo (6). */
        val dias: List<Dia>,
    ) {
        val pct get() = pct(ocupadoMin, horarioMin)

        /** Lo que dejó cada hora rentada (rentas o pádel); null si no hubo rentas. */
        val rentaHoraCent get() = if (rentaMin > 0) (ingresosCent * 60.0 / rentaMin).roundToLong() else null
    }

    data class Total(val horarioMin: Int, val ocupadoMin: Int, val ingresosCent: Long) {
        val pct get() = pct(ocupadoMin, horarioMin)
    }

    data class Resultado(val canchas: List<Fila>, val total: Total)

    fun pct(parte: Int, total: Int): Int? = if (total > 0) (parte * 100.0 / total).roundToInt() else null

    fun minutosDe(h: String?): Int? {
        val m = Regex("^(\\d{1,2}):(\\d{2})$").find(h.orEmpty()) ?: return null
        return m.groupValues[1].toInt() * 60 + m.groupValues[2].toInt()
    }

    /** 0 = lunes … 6 = domingo. */
    fun indiceDia(fecha: String) = LocalDate.parse(fecha).dayOfWeek.value - 1

    /** Días que se cuentan del [mes]: todos, o hasta [hoy] si es el mes en curso. */
    fun diasDelPeriodo(mes: YearMonth, hoy: LocalDate): List<String> {
        val ultimo = if (YearMonth.from(hoy) == mes) hoy.dayOfMonth else mes.lengthOfMonth()
        return (1..ultimo).map { mes.atDay(it).toString() }
    }

    /** Domingos con que empiezan las semanas (jornadas) que tocan esos [dias]. */
    fun domingosDe(dias: List<String>): List<String> =
        dias.map { AgendaRentas.domingoDe(LocalDate.parse(it)).toString() }.distinct()

    /** Horario de la cancha de fútbol ese día: del primer horario al último + 50, o null. */
    fun ventanaFutbol(dia: String, esquema: Map<String, List<String>>): Pair<Int, Int>? {
        val horas = esquema[dia].orEmpty().mapNotNull(::minutosDe).sorted()
        return if (horas.isEmpty()) null else horas.first() to horas.last() + DURACION_PARTIDO_MIN
    }

    /** Un partido en ese horario: hasta el siguiente horario del esquema o 50 minutos (el último, o uno fuera del esquema). */
    fun intervaloSlot(dia: String, hora: String, esquema: Map<String, List<String>>): Pair<Int, Int> {
        val ini = minutosDe(hora) ?: 0
        if (hora !in esquema[dia].orEmpty()) return ini to ini + DURACION_PARTIDO_MIN
        val sig = esquema[dia].orEmpty().mapNotNull(::minutosDe).filter { it > ini }.minOrNull()
        return ini to (sig ?: (ini + DURACION_PARTIDO_MIN))
    }

    /** Minutos de la unión de [intervalos], separados en dentro y fuera de [ventana]. */
    fun unionMinutos(intervalos: List<Pair<Int, Int>>, ventana: Pair<Int, Int>?): Pair<Int, Int> {
        val unidos = mutableListOf<IntArray>()
        intervalos.filter { it.second > it.first }.sortedBy { it.first }.forEach { (a, b) ->
            val u = unidos.lastOrNull()
            if (u != null && a <= u[1]) u[1] = maxOf(u[1], b) else unidos += intArrayOf(a, b)
        }
        var total = 0
        var dentro = 0
        for ((a, b) in unidos.map { it[0] to it[1] }) {
            total += b - a
            if (ventana != null) dentro += maxOf(0, minOf(b, ventana.second) - maxOf(a, ventana.first))
        }
        return dentro to (total - dentro)
    }

    /** Horas que se pueden rentar de pádel ese día según el horario (en minutos, en pasos de 1 hora). */
    fun ventanaPadel(h: HorarioDiaPadel?): Pair<Int, Int>? {
        if (h == null || !h.abierto) return null
        val abre = minutosDe(h.abre) ?: return null
        val cierra = (if (h.cierra == "24:00") 1440 else minutosDe(h.cierra)) ?: return null
        if (cierra - abre < DURACION_PADEL_MIN) return null
        return abre to abre + (cierra - abre) / DURACION_PADEL_MIN * DURACION_PADEL_MIN
    }

    private class Acumulado(val c: Cancha, val tipo: String) {
        var horario = 0; var liga = 0; var renta = 0; var ocupado = 0; var fuera = 0; var ingresos = 0L
        val dias = Array(7) { intArrayOf(0, 0) }

        fun sumarDia(i: Int, ventana: Pair<Int, Int>?, liga: List<Pair<Int, Int>>, rentas: List<Pair<Int, Int>>) {
            val h = ventana?.let { it.second - it.first } ?: 0
            val (dentro, fueraDia) = unionMinutos(liga + rentas, ventana)
            horario += h
            this.liga += liga.sumOf { it.second - it.first }
            renta += rentas.sumOf { maxOf(0, it.second - it.first) }
            ocupado += dentro
            fuera += fueraDia
            dias[i][0] += h
            dias[i][1] += dentro
        }

        fun fila() = Fila(c.id, c.nombre, tipo, horario, liga, renta, ocupado, fuera, ingresos, dias.map { Dia(it[0], it[1]) })
    }

    /** Ocupación del periodo [dias] (de [diasDelPeriodo]). Una fila por cancha (fútbol primero, luego pádel) y el total. */
    fun calcular(
        dias: List<String>,
        esquema: Map<String, List<String>>,
        canchas: List<Cancha> = emptyList(),
        jornadas: List<Jornada> = emptyList(),
        rentas: List<Renta> = emptyList(),
        padel: Padel? = null,
    ): Resultado {
        val enPeriodo = dias.toSet()
        val filas = mutableListOf<Fila>()

        for (c in canchas) {
            val f = Acumulado(c, "futbol")
            val porSemana = jornadas.filter { it.canchaId == c.id }.associate { it.domingo to it.partidos }
            val deRentas = rentas.filter { it.canchaId == c.id && !it.cancelada && it.fecha in enPeriodo }
            for (d in dias) {
                val fecha = LocalDate.parse(d)
                val dia = Horarios.diaDeFecha(fecha) // en domingo solo hay partidos de torneos cortos
                val ventana = ventanaFutbol(dia, esquema)
                val domingo = AgendaRentas.domingoDe(fecha).toString()
                val liga = porSemana[domingo].orEmpty().entries
                    .filter { (k, p) -> Horarios.diaDe(k) == dia && !p.visitor.isNullOrBlank() }
                    .map { (k, _) -> intervaloSlot(dia, Horarios.horaDe(k), esquema) }
                val delDia = deRentas.filter { it.fecha == d }
                val rs = delDia.mapNotNull { r -> minutosDe(r.inicio)?.let { it to it + r.minutos } }
                f.sumarDia(indiceDia(d), ventana, liga, rs)
                f.ingresos += delDia.sumOf { it.precioCent }
            }
            filas += f.fila()
        }

        for (c in padel?.canchas.orEmpty()) {
            val f = Acumulado(c, "padel")
            val suyos = padel!!.apartados.filter { it.cancha == c.id && it.fecha in enPeriodo }
            for (d in dias) {
                val ventana = ventanaPadel(padel.horario[DiaPadel.entries[indiceDia(d)]])
                val ap = suyos.filter { it.fecha == d && minutosDe(it.inicio) != null }
                f.sumarDia(indiceDia(d), ventana, emptyList(), ap.map { a -> minutosDe(a.inicio)!!.let { it to it + a.minutos } })
                f.ingresos += ap.sumOf { it.precioCent }
            }
            filas += f.fila()
        }

        val total = Total(filas.sumOf { it.horarioMin }, filas.sumOf { it.ocupadoMin }, filas.sumOf { it.ingresosCent })
        return Resultado(filas, total)
    }
}
