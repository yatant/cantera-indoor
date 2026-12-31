package com.blacklabs.cantera.admin.domain

import com.blacklabs.cantera.admin.data.PartidoSemana
import com.blacklabs.cantera.admin.data.Rol
import com.blacklabs.cantera.admin.data.Torneo
import com.blacklabs.cantera.admin.data.TorneoStatus
import com.blacklabs.cantera.admin.data.dinero
import com.blacklabs.cantera.admin.data.normalizarNombre
import java.time.Instant
import java.time.LocalDate
import java.time.YearMonth

/**
 * Inicio de la app: cálculos puros sobre datos que ya existen (jornada de la semana, torneos activos,
 * resúmenes de la tienda, turnos, compras).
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
        return partidos.filter { it.dia == dia && it.local.isNotBlank() }.sortedBy { it.hora }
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
        val atrasado = { p: PartidoSemana -> ahoraMin != null && p.visitor != null && !p.porDefinir && !enVivo(p) && ahoraMin - minutosDe(p.hora) > ATRASO_MIN }
        val proximos = pendientes.filterNot(atrasado)
        return ResumenDia(
            total = lista.size,
            jugados = lista.count { it.finalizado },
            pendientes = pendientes.size,
            sinRival = pendientes.count { it.visitor == null },
            atrasados = pendientes.filter(atrasado),
            proximos = proximos,
            enJuego = proximos.firstOrNull(enVivo),
            siguiente = proximos.firstOrNull { it.visitor != null && !it.porDefinir && !enVivo(it) },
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
            val t = por[id] ?: ActividadTorneo(
                // Los de torneos cortos traen también la ronda: «Copa - Final»
                id, (if (p.corto != null) p.nombreTorneo.substringBeforeLast(" - ") else p.nombreTorneo).ifBlank { "Sin torneo" }, 0, 0,
            )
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
     * turnos abiertos ([turnosAbiertos]: nombres de sus cajeros), ventas canceladas y cortesías de hoy ([tienda]);
 * cajero, si no tiene turno ([tieneTurno] null: no se sabe).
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
        tienda: Tienda? = null,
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
            tienda?.cancelaciones?.takeIf { it.tickets > 0 }?.let { c ->
                a += Aviso(Tono.Info, Destino("tienda", "ventas"), "${plural(c.tickets.toInt(), "venta cancelada", "ventas canceladas")} hoy por ${dinero(c.cent)}")
            }
            tienda?.cortesias?.takeIf { it.tickets > 0 }?.let { c ->
                a += Aviso(Tono.Info, Destino("tienda", "estadisticas"), "${plural(c.tickets.toInt(), "cortesía", "cortesías")} hoy (costo ${dinero(c.cent)})")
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
    // ---------- Tienda: lo de hoy y del mes con los resúmenes que ya se leen ----------

    /** Productos que salen en «Lo más vendido hoy». */
    const val MAX_MAS_VENDIDOS = 3

    private val METODOS = mapOf("efectivo" to "Efectivo", "tarjeta" to "Tarjeta", "transferencia" to "Transferencia")
    private val colador get() = java.text.Collator.getInstance(java.util.Locale.forLanguageTag("es"))

    data class Vendido(val id: String, val nombre: String, val unidades: Long, val cent: Long)
    data class Metodo(val id: String, val nombre: String, val cent: Long, val tickets: Long, val pct: Int)
    data class Hora(val hora: Int, val cent: Long, val tickets: Long)
    data class DiaMes(val dia: Int, val cent: Long)
    /** Tickets y dinero (en cortesías, [cent] es su costo). */
    data class Conteo(val tickets: Long, val cent: Long)

    data class Tienda(
        val hoyCent: Long,
        val hoyTickets: Long,
        val hoyGananciaCent: Long,
        val hoyMargenPct: Int?,
        val mesCent: Long,
        val mesGananciaCent: Long,
        val mesMargenPct: Int?,
        val mismoDiaCent: Long,
        val anteriorMismoDiaCent: Long,
        val variacionPct: Int?,
        val masVendidos: List<Vendido>,
        val metodos: List<Metodo>,
        val horaPico: Hora?,
        val porHora: List<Hora>,
        val porDia: List<DiaMes>,
        val cancelaciones: Conteo,
        val cortesias: Conteo,
    )

    private fun Any?.cent(): Long = (this as? Number)?.toLong() ?: 0
    private fun Map<String, Any?>?.sub(k: String): Map<*, *>? = this?.get(k) as? Map<*, *>
    private fun margen(ventas: Long, ganancia: Long): Int? = if (ventas > 0) Math.round(ganancia * 100.0 / ventas).toInt() else null
    private fun hastaDia(r: Map<String, Any?>?, dia: Int): Long =
        r.sub("dias").orEmpty().entries.filter { (k, _) -> ((k as? String)?.toIntOrNull() ?: Int.MAX_VALUE) <= dia }
            .sumOf { (_, v) -> (v as? Map<*, *>)?.get("cent").cent() }

    /**
     * Tienda en el Inicio, solo con resúmenes (pos_resumen_diario de hoy y pos_resumen_mensual de este mes y del
     * anterior; null si no existen). [hoy]: "2026-12-21". Igual que tiendaInicio del panel web.
     * Ganancia = ventas − costo de lo vendido (sin gastos ni cortesías). La comparación es del mes hasta hoy contra el
     * anterior hasta el mismo día (null si el anterior no vendió).
     */
    fun tienda(diario: Map<String, Any?>?, mensual: Map<String, Any?>?, anterior: Map<String, Any?>?, hoy: String): Tienda {
        val dia = hoy.substring(8, 10).toInt()
        val corteAnterior = minOf(dia, YearMonth.parse(hoy.take(7)).minusMonths(1).lengthOfMonth())
        val hoyCent = diario?.get("ventasCent").cent()
        val mesCent = mensual?.get("ventasCent").cent()
        val hoyGanancia = hoyCent - diario?.get("costoCent").cent()
        val mesGanancia = mesCent - mensual?.get("costoCent").cent()
        val mismoDia = hastaDia(mensual, dia)
        val antes = hastaDia(anterior, corteAnterior)
        val col = colador
        val masVendidos = diario.sub("productos").orEmpty().mapNotNull { (k, v) ->
            val p = v as? Map<*, *> ?: return@mapNotNull null
            val id = k as? String ?: return@mapNotNull null
            Vendido(id, (p["nombre"] as? String).orEmpty().ifBlank { id }, p["unidades"].cent(), p["cent"].cent())
        }.filter { it.unidades > 0 }
            .sortedWith(compareByDescending<Vendido> { it.unidades }.thenByDescending { it.cent }.thenComparator { a, b -> col.compare(a.nombre, b.nombre) })
            .take(MAX_MAS_VENDIDOS)
        val metodos = diario.sub("metodos").orEmpty().mapNotNull { (k, v) ->
            val id = k as? String ?: return@mapNotNull null
            val x = v as? Map<*, *>
            val cent = x?.get("cent").cent()
            Metodo(id, METODOS[id] ?: id.replaceFirstChar { it.uppercase() }.ifBlank { "Otro" }, cent, x?.get("tickets").cent(),
                if (hoyCent > 0) Math.round(cent * 100.0 / hoyCent).toInt() else 0)
        }.filter { it.tickets > 0 }
            .sortedWith(compareByDescending<Metodo> { it.cent }.thenComparator { a, b -> col.compare(a.nombre, b.nombre) })
        val horas = diario.sub("horas").orEmpty().mapNotNull { (k, v) ->
            val h = (k as? String)?.toIntOrNull() ?: return@mapNotNull null
            val x = v as? Map<*, *>
            Hora(h, x?.get("cent").cent(), x?.get("tickets").cent())
        }.filter { it.tickets > 0 }
        val horaPico = horas.sortedWith(compareByDescending<Hora> { it.tickets }.thenByDescending { it.cent }.thenBy { it.hora }).firstOrNull()
        val porHora = if (horas.isEmpty()) emptyList() else (horas.minOf { it.hora }..horas.maxOf { it.hora }).map { h ->
            horas.firstOrNull { it.hora == h } ?: Hora(h, 0, 0)
        }
        val dias = mensual.sub("dias").orEmpty()
        val porDia = (1..dia).map { d -> DiaMes(d, (dias[d.toString().padStart(2, '0')] as? Map<*, *>)?.get("cent").cent()) }
        val canc = diario.sub("cancelaciones")
        val cort = diario.sub("cortesias")
        return Tienda(
            hoyCent = hoyCent, hoyTickets = diario?.get("numTickets").cent(), hoyGananciaCent = hoyGanancia, hoyMargenPct = margen(hoyCent, hoyGanancia),
            mesCent = mesCent, mesGananciaCent = mesGanancia, mesMargenPct = margen(mesCent, mesGanancia),
            mismoDiaCent = mismoDia, anteriorMismoDiaCent = antes,
            variacionPct = Tablero.variacionPct(mismoDia, antes)?.let { Math.round(it).toInt() },
            masVendidos = masVendidos, metodos = metodos, horaPico = horaPico, porHora = porHora, porDia = porDia,
            cancelaciones = Conteo(canc?.get("tickets").cent(), canc?.get("cent").cent()),
            cortesias = Conteo(cort?.get("tickets").cent(), cort?.get("costoCent").cent()),
        )
    }

    /** 9 → "09:00"; para la hora pico. */
    fun textoHora(h: Int) = "${h.toString().padStart(2, '0')}:00"

    // ---------- Liga: estado de los torneos y figuras de la semana (con los torneos activos que ya llegan) ----------

    /** % de la primera vuelta desde el que un torneo en fase regular se marca «Vuelta por cerrar». */
    const val VUELTA_CERCA_PCT = 80

    enum class Fase { Liguilla, Campeon, Regular }

    data class EstadoTorneo(
        val id: String,
        val nombre: String,
        val fase: Fase,
        val lider: String? = null,
        val liderPts: Int = 0,
        val jugados: Int = 0,
        val vuelta: Int = 0,
        val pct: Int = 0,
        val aviso: String? = null,
        val ronda: String? = null,
        val pendientes: Int = 0,
        val campeon: String? = null,
        /** Eliminación directa o Mundial. */
        val corto: Boolean = false,
    )

    /**
     * Cómo va cada torneo activo. El sistema no guarda cuántas jornadas tiene la fase regular: se toma como
     * referencia una vuelta (todos contra todos una vez: n·(n−1)/2 partidos). Primero los de liguilla; luego los
     * más avanzados. Igual que estadoTorneos del panel web.
     */
    fun estadoTorneos(torneos: List<Torneo>): List<EstadoTorneo> {
        val col = colador
        return torneos.map { t ->
            val c = t.configLiguilla
            val nombre = t.nombre.ifBlank { "Torneo" }
            val corto = TorneoCorto.esCorto(t)
            if (t.status == TorneoStatus.Liguilla && c != null) {
                if (c.campeon != null) EstadoTorneo(t.id, nombre, Fase.Campeon, campeon = c.campeon, corto = corto)
                else EstadoTorneo(t.id, nombre, Fase.Liguilla, ronda = c.rondaActual.ifBlank { null }, pendientes = Liguilla.crucesPendientes(t).size, corto = corto)
            } else {
                val n = t.equipos.size
                // En un torneo corto la fase regular es la de grupos (y no hay un solo líder)
                val vuelta = if (corto) t.corto?.partidos.orEmpty().count { it.grupo != null } else n * (n - 1) / 2
                val jugados = t.games.size
                val pct = if (vuelta > 0) minOf(100, Math.round(jugados * 100.0 / vuelta).toInt()) else 0
                val lider = if (jugados > 0 && !corto) TablaPosiciones.calcular(t).firstOrNull() else null
                EstadoTorneo(
                    t.id, nombre, Fase.Regular, lider = lider?.nombre, liderPts = lider?.pts ?: 0, jugados = jugados, vuelta = vuelta, pct = pct,
                    aviso = when { corto -> null; vuelta > 0 && jugados >= vuelta -> "Vuelta completa"; pct >= VUELTA_CERCA_PCT -> "Vuelta por cerrar"; else -> null },
                    corto = corto,
                )
            }
        }.sortedWith(compareBy<EstadoTorneo> { it.fase.ordinal }.thenByDescending { it.pct }.thenComparator { a, b -> col.compare(a.nombre, b.nombre) })
    }

    /** Goleadores que salen en la tarjeta de la semana. */
    const val MAX_GOLEADORES = 3

    data class Goleador(val nombre: String, val equipo: String, val torneo: String, val goles: Int)
    data class Expulsado(val nombre: String, val equipo: String, val torneo: String, val rival: String)
    data class Figuras(val partidos: Int, val goles: Int, val goleadores: List<Goleador>, val expulsados: List<Expulsado>)

    /**
     * Figuras de la semana en los torneos activos: partidos con `timestamp` desde [desde] (lunes 00:00).
     * Goleadores (top MAX_GOLEADORES; empate por nombre) y expulsados (roja, o FALTAS_ROJA faltas en partidos viejos).
     * Igual que figurasSemana del panel web.
     */
    fun figurasSemana(torneos: List<Torneo>, desde: Instant): Figuras {
        val goleadores = LinkedHashMap<String, Goleador>()
        val expulsados = mutableListOf<Expulsado>()
        var partidos = 0
        var goles = 0
        for (t in torneos) for (g in t.games) {
            val cuando = g.timestamp?.let { runCatching { Instant.parse(it) }.getOrNull() } ?: continue
            if (cuando.isBefore(desde)) continue
            partidos++
            for ((lado, otro) in listOf(g.local to g.visitor, g.visitor to g.local)) for (j in lado.jugadores) {
                goles += j.goles
                if (j.goles > 0) {
                    val k = "${t.id}|${j.jugadorId ?: normalizarNombre(j.nombre)}|${normalizarNombre(lado.nombre)}"
                    val x = goleadores[k] ?: Goleador(j.nombre, lado.nombre, t.nombre, 0)
                    goleadores[k] = x.copy(goles = x.goles + j.goles)
                }
                if (Suspensiones.fueExpulsado(j)) expulsados += Expulsado(j.nombre, lado.nombre, t.nombre, otro.nombre)
            }
        }
        val col = colador
        return Figuras(
            partidos, goles,
            goleadores.values.sortedWith(compareByDescending<Goleador> { it.goles }.thenComparator { a, b -> col.compare(a.nombre, b.nombre) }).take(MAX_GOLEADORES),
            expulsados,
        )
    }

    /** Lunes de la semana de [fecha]; el domingo cuenta en la semana que termina. */
    fun lunesDe(fecha: LocalDate): LocalDate = fecha.minusDays((fecha.dayOfWeek.value - 1).toLong())
}
