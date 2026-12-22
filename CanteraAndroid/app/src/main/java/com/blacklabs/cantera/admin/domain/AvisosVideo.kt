package com.blacklabs.cantera.admin.domain

/**
 * Lo que sale encima del video además del marcador: avisos de gol y tarjeta, el resultado final con el
 * jugador del partido y las pantallas de espera. Todo sale de `en_vivo/{cancha}`, lo mismo que lee la TV.
 */
object AvisosVideo {

    /** Segundos que se ve cada aviso de gol o tarjeta. */
    const val DURACION_AVISO = 6

    /** Segundos que se ve el resultado final (luego entra el jugador del partido). */
    const val DURACION_FINAL = 12

    data class JugadorVivo(val nombre: String, val goles: Int = 0, val faltas: Int = 0, val amarillas: Int = 0, val rojas: Int = 0)

    data class EquipoVivo(val nombre: String, val goles: Int = 0, val jugadores: List<JugadorVivo> = emptyList()) {
        val faltas get() = jugadores.sumOf { it.faltas }
    }

    /** Lo que publica el árbitro en `en_vivo/{cancha}`: partido en curso ([enCurso]) o recién finalizado. */
    data class EstadoVivo(
        val enCurso: Boolean,
        /** Solo mientras está en curso; al finalizar no viene. */
        val partidoKey: String?,
        val local: EquipoVivo,
        val visitor: EquipoVivo,
        /** Al finalizar: nombre del equipo ganador (null o «Empate» si no hubo). */
        val ganador: String? = null,
        val mvp: String? = null,
        val mvpEquipo: String? = null,
        val empate: Boolean = false,
        /** Al finalizar: «shootouts» o «penales» si se decidió así; null si no hubo desempate. */
        val desempate: String? = null,
    ) {
        val porDesempate get() = desempate != null
    }

    enum class Tipo(val etiqueta: String) { Gol("GOL"), Amarilla("AMARILLA"), Roja("ROJA") }

    data class Aviso(val tipo: Tipo, val jugador: String, val equipo: String) {
        /** Para TalkBack y la consola. */
        val texto get() = "${tipo.etiqueta.lowercase().replaceFirstChar { it.uppercase() }} · $jugador · $equipo"
    }

    /** [pausaReloj]: al ponerla se pausa el reloj del partido. En el tiempo fuera el reloj sigue corriendo. */
    enum class Espera(val titulo: String, val detalle: String, val pausaReloj: Boolean = true) {
        EmpiezaEnBreve("Empieza en breve", "En unos minutos arranca el partido"),
        MedioTiempo("Medio tiempo", "Ya regresamos con el segundo tiempo"),
        TiempoFuera("Tiempo fuera", "El partido sigue en un momento", pausaReloj = false),
        VolvemosEnseguida("Volvemos enseguida", "No te vayas"),
    }

    private fun mismoNombre(a: String, b: String) = a.trim().equals(b.trim(), ignoreCase = true)

    /**
     * [e] es del partido elegido: en curso, si trae su clave; finalizado (ya sin clave), si son los mismos equipos.
     */
    fun esDelPartido(e: EstadoVivo?, partidoKey: String, local: String, visitor: String): Boolean = when {
        e == null -> false
        e.enCurso -> e.partidoKey == partidoKey
        else -> mismoNombre(e.local.nombre, local) && mismoNombre(e.visitor.nombre, visitor)
    }

    /**
     * Avisos nuevos entre dos lecturas en curso del mismo partido: un aviso por cada gol, amarilla o roja que
     * subió. Sin lectura anterior (se abrió la consola a medio partido o se cambió de partido) no hay avisos:
     * no se anuncia de golpe lo que ya pasó. Si el árbitro quita un gol, no se avisa nada.
     */
    fun avisosNuevos(antes: EstadoVivo?, ahora: EstadoVivo?): List<Aviso> {
        if (antes == null || ahora == null || !antes.enCurso || !ahora.enCurso) return emptyList()
        if (antes.partidoKey == null || antes.partidoKey != ahora.partidoKey) return emptyList()
        return avisosEquipo(antes.local, ahora.local) + avisosEquipo(antes.visitor, ahora.visitor)
    }

    private fun avisosEquipo(antes: EquipoVivo, ahora: EquipoVivo): List<Aviso> = ahora.jugadores.flatMap { j ->
        val previo = antes.jugadores.firstOrNull { mismoNombre(it.nombre, j.nombre) } ?: JugadorVivo(j.nombre)
        List((j.goles - previo.goles).coerceAtLeast(0)) { Aviso(Tipo.Gol, j.nombre, ahora.nombre) } +
            List((j.amarillas - previo.amarillas).coerceAtLeast(0)) { Aviso(Tipo.Amarilla, j.nombre, ahora.nombre) } +
            List((j.rojas - previo.rojas).coerceAtLeast(0)) { Aviso(Tipo.Roja, j.nombre, ahora.nombre) }
    }

    /** Resultado final del partido elegido para la tarjeta grande, o null si [e] no es su final. */
    fun finalDe(e: EstadoVivo?, partidoKey: String, local: String, visitor: String): EstadoVivo? =
        e?.takeIf { !it.enCurso && esDelPartido(it, partidoKey, local, visitor) }

    /** Línea del ganador en la tarjeta final: «Ganó AMAYA», «Ganó AMAYA en shootouts», «Empate». */
    fun lineaGanador(f: EstadoVivo): String {
        val ganador = f.ganador?.takeIf { !f.empate && !mismoNombre(it, "Empate") }
            ?: return if (f.porDesempate) "Empate · 2 puntos cada uno" else "Empate"
        return if (f.porDesempate) "Ganó $ganador en ${f.desempate}" else "Ganó $ganador"
    }

    /** El marcador del video para el partido: lo último que se sabe de él (en curso o final); si no, 0-0. */
    fun marcadorDe(ultimo: EstadoVivo?, local: String, visitor: String): Transmision.Marcador =
        if (ultimo == null) Transmision.Marcador(local, visitor, 0, 0)
        else Transmision.Marcador(
            local, visitor, ultimo.local.goles, ultimo.visitor.goles, ultimo.local.faltas, ultimo.visitor.faltas,
        )

    /**
     * Junta la última lectura útil del partido: la nueva si es suya; la final no trae jugadores, así que conserva
     * las faltas de la lectura anterior.
     */
    fun ultimoDelPartido(anterior: EstadoVivo?, nuevo: EstadoVivo?, partidoKey: String, local: String, visitor: String): EstadoVivo? {
        if (!esDelPartido(nuevo, partidoKey, local, visitor)) return anterior
        nuevo!!
        if (nuevo.enCurso || anterior == null) return nuevo
        return nuevo.copy(
            local = nuevo.local.copy(jugadores = nuevo.local.jugadores.ifEmpty { anterior.local.jugadores }),
            visitor = nuevo.visitor.copy(jugadores = nuevo.visitor.jugadores.ifEmpty { anterior.visitor.jugadores }),
        )
    }
}
