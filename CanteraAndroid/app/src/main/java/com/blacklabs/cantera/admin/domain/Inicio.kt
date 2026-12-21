package com.blacklabs.cantera.admin.domain

import com.blacklabs.cantera.admin.data.Horarios
import com.blacklabs.cantera.admin.data.PartidoSemana
import com.blacklabs.cantera.admin.data.Rol
import com.blacklabs.cantera.admin.data.Torneo
import com.blacklabs.cantera.admin.data.dinero

/**
 * Inicio de la app: cálculos puros sobre datos que ya existen (jornada de la semana, turnos, compras).
 * Espejo de public/js/admin/inicio-calc.js del panel web; mismos casos en InicioTest.kt y scripts/inicio.test.mjs.
 */
object Inicio {
    /** Minutos después de su hora de inicio en que un partido sin resultado se avisa como pendiente. */
    const val ATRASO_MIN = 60

    /** Accesos directos que caben en la tarjeta. */
    const val MAX_ACCESOS = 8

    /** "17:30" → 1050. */
    fun minutosDe(hhmm: String): Int {
        val partes = hhmm.split(':')
        return (partes.getOrNull(0)?.toIntOrNull() ?: 0) * 60 + (partes.getOrNull(1)?.toIntOrNull() ?: 0)
    }

    /** Partidos programados de [dia] (los que ya tienen local), en el orden del horario. Igual que Partidos. */
    fun partidosDelDia(partidos: Collection<PartidoSemana>, dia: String): List<PartidoSemana> {
        val orden = Horarios.esquema[dia].orEmpty()
        return partidos.filter { it.dia == dia && it.local.isNotBlank() }
            .sortedWith(compareBy<PartidoSemana> { orden.indexOf(it.hora) }.thenBy { it.hora })
    }

    data class ResumenDia(
        val total: Int,
        val jugados: Int,
        val pendientes: Int,
        val sinRival: Int,
        val atrasados: List<PartidoSemana>,
        /** Los demás sin resultado (incluye los que no tienen rival y el que está en vivo). */
        val proximos: List<PartidoSemana>,
        val enJuego: PartidoSemana?,
        /** El primero de los próximos con rival que no está en vivo (el que se destaca). */
        val siguiente: PartidoSemana?,
    )

    /**
     * Resumen del día. [ahoraMin]: minutos desde la medianoche si [dia] es hoy; null si es otro día (nada se atrasa).
     * [enVivoKey]: clave del partido que transmite la TV de esa cancha, si hay uno.
     */
    fun resumenDelDia(partidos: Collection<PartidoSemana>, dia: String, ahoraMin: Int? = null, enVivoKey: String? = null): ResumenDia {
        val lista = partidosDelDia(partidos, dia)
        val enVivo = { p: PartidoSemana -> !p.finalizado && p.key == enVivoKey }
        val pendientes = lista.filter { !it.finalizado }
        val atrasado = { p: PartidoSemana -> ahoraMin != null && p.visitor != null && !enVivo(p) && ahoraMin - minutosDe(p.hora) > ATRASO_MIN }
        val proximos = pendientes.filterNot(atrasado)
        return ResumenDia(
            total = lista.size,
            jugados = lista.count { it.finalizado },
            pendientes = pendientes.size,
            sinRival = pendientes.count { it.visitor == null },
            atrasados = pendientes.filter(atrasado),
            proximos = proximos,
            enJuego = proximos.firstOrNull(enVivo),
            siguiente = proximos.firstOrNull { it.visitor != null && !enVivo(it) },
        )
    }

    data class ActividadTorneo(val id: String, val nombre: String, val programados: Int, val jugados: Int) {
        val pct get() = porcentaje(jugados, programados)
    }

    /** Partidos de la semana por torneo: programados y jugados. De más a menos partidos; empates por nombre. */
    fun actividadTorneos(partidos: Collection<PartidoSemana>): List<ActividadTorneo> {
        val por = LinkedHashMap<String, ActividadTorneo>()
        for (p in partidos) {
            if (p.local.isBlank()) continue
            val id = p.torneoId.ifBlank { p.nombreTorneo }
            val t = por[id] ?: ActividadTorneo(id, p.nombreTorneo.ifBlank { "Sin torneo" }, 0, 0)
            por[id] = t.copy(programados = t.programados + 1, jugados = t.jugados + if (p.finalizado) 1 else 0)
        }
        val colador = java.text.Collator.getInstance(java.util.Locale.forLanguageTag("es"))
        return por.values.sortedWith(compareByDescending<ActividadTorneo> { it.programados }.thenComparator { a, b -> colador.compare(a.nombre, b.nombre) })
    }

    /** Porcentaje entero de [parte] sobre [total] (0 si no hay total). */
    fun porcentaje(parte: Int, total: Int): Int = if (total > 0) Math.round(parte * 100.0 / total).toInt() else 0

    data class SuspendidoHoy(val hora: String, val torneo: String, val equipo: String, val nombre: String, val rival: String)

    /**
     * Jugadores suspendidos por roja que tienen partido hoy (de los que faltan por jugar, con rival). Sale de los
     * torneos activos que Inicio ya tiene: 0 lecturas. En el orden del horario. Igual que suspendidosHoy del panel.
     */
    fun suspendidosHoy(dia: ResumenDia?, torneos: List<Torneo>): List<SuspendidoHoy> {
        if (dia == null) return emptyList()
        val pendientes = (dia.atrasados + dia.proximos).filter { it.visitor != null }.sortedBy { minutosDe(it.hora) }
        return pendientes.flatMap { p ->
            val t = torneos.firstOrNull { it.id == p.torneoId } ?: return@flatMap emptyList()
            listOfNotNull(p.local, p.visitor).flatMap { equipo ->
                Suspensiones.pendientes(t.games, equipo).map { SuspendidoHoy(p.hora, t.nombre.ifBlank { p.nombreTorneo }, equipo, it.nombre, it.rival) }
            }
        }
    }

    enum class Tono { Alerta, Info }

    /** A dónde lleva un aviso o un acceso: sección y, si la tiene, pestaña (mismos ids que la web). */
    data class Destino(val seccion: String, val pestana: String? = null)

    data class Aviso(val tono: Tono, val destino: Destino, val texto: String)

    private fun plural(n: Int, uno: String, varios: String) = "$n ${if (n == 1) uno else varios}"

    /**
     * Avisos del inicio según el rol, solo con lo que ese rol ya puede ver:
     * admin y árbitro, partidos de hoy sin resultado y suspendidos que juegan hoy ([suspendidos]); admin, partidos sin rival, compras vencidas o por vencer y
     * turnos abiertos ([turnosAbiertos]: nombres de sus cajeros); cajero, si no tiene turno ([tieneTurno] null: no se sabe).
     * Primero las alertas.
     */
    fun avisos(
        rol: Rol,
        dia: ResumenDia? = null,
        turnosAbiertos: List<String> = emptyList(),
        vencidoCent: Long = 0,
        semanaCent: Long = 0,
        tieneTurno: Boolean? = null,
        suspendidos: List<SuspendidoHoy> = emptyList(),
    ): List<Aviso> {
        val a = mutableListOf<Aviso>()
        if ((rol == Rol.Admin || rol == Rol.Arbitro) && dia != null && dia.atrasados.isNotEmpty()) {
            a += Aviso(Tono.Alerta, Destino("partidos"), "${plural(dia.atrasados.size, "partido", "partidos")} de hoy sin resultado")
        }
        if (rol == Rol.Admin || rol == Rol.Arbitro) {
            suspendidos.forEach { x ->
                a += Aviso(Tono.Alerta, Destino("partidos"), "${x.nombre} (${x.equipo}) no puede jugar a las ${x.hora}: roja contra ${x.rival}")
            }
        }
        if (rol == Rol.Admin) {
            if (dia != null && dia.sinRival > 0) a += Aviso(Tono.Alerta, Destino("jornada"), "${plural(dia.sinRival, "partido", "partidos")} de hoy sin rival")
            if (vencidoCent > 0) a += Aviso(Tono.Alerta, Destino("tienda", "compras"), "Compras vencidas por ${dinero(vencidoCent)}")
            else if (semanaCent > 0) a += Aviso(Tono.Info, Destino("tienda", "compras"), "${dinero(semanaCent)} por pagar esta semana")
            if (turnosAbiertos.isNotEmpty()) {
                val n = turnosAbiertos.size
                val nombres = turnosAbiertos.filter { it.isNotBlank() }.joinToString(", ")
                a += Aviso(Tono.Info, Destino("tienda", "cortes"), "${plural(n, "turno", "turnos")} de caja abierto${if (n == 1) "" else "s"}${if (nombres.isNotEmpty()) ": $nombres" else ""}")
            }
        }
        if (rol == Rol.Cajero && tieneTurno == false) {
            a += Aviso(Tono.Info, Destino("tienda", "caja"), "No tienes turno abierto. Ábrelo en Caja para cobrar.")
        }
        return a.sortedBy { if (it.tono == Tono.Alerta) 0 else 1 }
    }

    data class Acceso(val destino: Destino, val nombre: String)

    /** Accesos directos, en orden de uso (mismos que ACCESOS en la web). */
    val ACCESOS = listOf(
        Acceso(Destino("partidos", "index"), "Llevar marcador"),
        Acceso(Destino("tienda", "caja"), "Caja"),
        Acceso(Destino("cobros", "equipos"), "Cuotas de equipos"),
        Acceso(Destino("cobros", "rentas"), "Rentas"),
        Acceso(Destino("jornada"), "Jornada"),
        Acceso(Destino("torneos"), "Torneos"),
        Acceso(Destino("tienda", "tablero"), "Tablero del mes"),
        Acceso(Destino("jugadores", "index"), "Jugadores"),
        Acceso(Destino("cobros", "historial"), "Historial de cobros"),
        Acceso(Destino("cuenta", "index"), "Mi cuenta"),
    )

    /** Accesos que puede abrir quien cumple [puede] (sección y pestaña), hasta [max]. */
    fun accesosPara(puede: (Destino) -> Boolean, max: Int = MAX_ACCESOS): List<Acceso> =
        ACCESOS.filter { puede(it.destino) }.take(max)
}
