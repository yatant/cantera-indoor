package com.blacklabs.cantera.admin.domain

/**
 * Reloj del partido que se ve en el marcador del video, con el tiempo en que van ([periodo]: 1.º a 4.º). Lo
 * lleva quien transmite (el árbitro no publica el tiempo): se inicia, se pausa y se reinicia. Inmutable y con la
 * hora pasada por fuera, para poder probarlo.
 */
data class RelojPartido(
    /** Milisegundos ya corridos antes de la última vez que se inició. */
    val acumuladoMs: Long = 0,
    /** Cuándo se inició por última vez (ms del reloj del teléfono); null si está en pausa. */
    val desdeMs: Long? = null,
    /** Tiempo en que van, de 1 a [PERIODOS]. */
    val periodo: Int = 1,
) {
    val corriendo get() = desdeMs != null

    /** Ya se usó: corre o se quedó en pausa con tiempo. Si no, el marcador no lo muestra. */
    val enUso get() = corriendo || acumuladoMs > 0

    fun iniciar(ahoraMs: Long) = if (corriendo) this else copy(desdeMs = ahoraMs)

    fun pausar(ahoraMs: Long) = if (!corriendo) this else copy(acumuladoMs = transcurridoMs(ahoraMs), desdeMs = null)

    /** Lo deja en 00:00 y en pausa; conserva el tiempo en que van. */
    fun aCero() = RelojPartido(periodo = periodo)

    /** Cambia el tiempo en que van (1 a [PERIODOS]); el reloj no se toca. */
    fun conPeriodo(n: Int) = copy(periodo = n.coerceIn(1, PERIODOS))

    /** «2T». */
    val etiquetaPeriodo get() = "${periodo}T"

    /** Lo que va al centro de la franja de abajo del marcador: «2T · 12:34», o solo «2T» si el reloj no se usa. */
    fun textoMarcador(ahoraMs: Long) = if (enUso) "$etiquetaPeriodo · ${texto(ahoraMs)}" else etiquetaPeriodo

    fun alternar(ahoraMs: Long) = if (corriendo) pausar(ahoraMs) else iniciar(ahoraMs)

    fun transcurridoMs(ahoraMs: Long) = acumuladoMs + (desdeMs?.let { (ahoraMs - it).coerceAtLeast(0) } ?: 0)

    fun segundos(ahoraMs: Long) = transcurridoMs(ahoraMs) / 1000

    /** «07:05»; pasando la hora, «1:02:03». */
    fun texto(ahoraMs: Long) = Transmision.duracion(segundos(ahoraMs))

    companion object {
        /** Cuántos tiempos puede tener un partido. */
        const val PERIODOS = 4
        val CERO = RelojPartido()
    }
}
