package com.blacklabs.cantera.admin.domain

/**
 * Cómo entran y salen las capas que van encima del video de la transmisión: la presentación y la despedida, la
 * celebración del gol, las tarjetas, el jugador del partido y los patrocinadores. Todo en % del video, como las
 * capas de la librería. Solo cuentas: los dibujos están en ui/transmision.
 */
object AnimacionVideo {

    /** Lo que tarda en entrar una capa. */
    const val ENTRA_MS = 450L

    /** Lo que tarda en salir. */
    const val SALE_MS = 350L

    /** Cada cuánto se mueve la capa mientras entra o sale (unos 30 cuadros por segundo). */
    const val CUADRO_MS = 33L

    /** Lo que dura el «¡GOL!» grande al centro antes de quedar el aviso chico abajo. */
    const val GOL_GRANDE_MS = 2_800L

    /** Segundos de la presentación al empezar a transmitir. */
    const val DURACION_PRESENTACION = 7

    /** Segundos de la despedida antes de cortar la transmisión. */
    const val DURACION_DESPEDIDA = 10

    /** Segundos que se ve el jugador del partido después del resultado final. */
    const val DURACION_MVP = 10

    /** Lugar y tamaño de una capa, en % del video. */
    data class Caja(val x: Float, val y: Float, val ancho: Float, val alto: Float)

    /** Cómo se ve una capa en un instante: dónde está y qué tan visible (0 a 1). */
    data class Cuadro(val caja: Caja, val alpha: Float)

    enum class Movimiento {
        /** Se desliza desde la orilla izquierda (avisos de abajo a la izquierda). */
        DesdeIzquierda,

        /** Se desliza desde la orilla derecha (patrocinadores). */
        DesdeDerecha,

        /** Crece desde el centro con un pequeño rebote (gol, resultado final). */
        Crecer,

        /** Aparece y se acerca poquito (pantallas completas). */
        Acercar,
    }

    /** Qué tanto va (0 a 1) a los [ms] de una animación de [duracion]. */
    fun progreso(ms: Long, duracion: Long): Float =
        if (duracion <= 0) 1f else (ms.toFloat() / duracion).coerceIn(0f, 1f)

    /** Arranca rápido y llega despacio. */
    fun suave(t: Float): Float {
        val r = 1f - t.coerceIn(0f, 1f)
        return 1f - r * r * r
    }

    /** Cuánto tarda la cámara en vivo en hacerse pantallita al empezar la repetición, y en crecer de vuelta al acabar. */
    const val REPETICION_ENTRA_MS = 650L
    const val REPETICION_SALE_MS = 500L

    /** Avanza [actual] (0 = cámara a pantalla completa, 1 = pantallita) lo que toca en [ms], hacia 1 si [entrando]. */
    fun avanzarRepeticion(actual: Float, entrando: Boolean, ms: Long): Float =
        if (entrando) (actual + ms.toFloat() / REPETICION_ENTRA_MS).coerceAtMost(1f)
        else (actual - ms.toFloat() / REPETICION_SALE_MS).coerceAtLeast(0f)

    /**
     * Dónde va la cámara en vivo cuando la animación de la repetición va en [t]: de todo el video (0) a [destino] (1),
     * acelerando y frenando suave. También qué tan redondas sus esquinas: de 0 a [radio].
     */
    fun pantallita(t: Float, destino: Caja, radio: Float): Pair<Caja, Float> {
        val c = t.coerceIn(0f, 1f)
        if (c == 1f) return destino to radio
        val e = c * c * (3f - 2f * c)
        val caja = Caja(destino.x * e, destino.y * e, 1f + (destino.ancho - 1f) * e, 1f + (destino.alto - 1f) * e)
        return caja to radio * e
    }

    /** Como [suave] pero se pasa un poquito y regresa: se siente que «rebota». */
    fun rebote(t: Float): Float {
        val x = t.coerceIn(0f, 1f) - 1f
        val c = 1.70158f
        return 1f + (c + 1f) * x * x * x + c * x * x
    }

    /**
     * Cómo se ve una capa que va a [destino] con [movimiento] cuando va en [t] (0 = fuera, 1 = en su lugar).
     * Al salir se llama con [t] de 1 a 0 y [saliendo]: sin rebote, para que no brinque al irse.
     */
    fun cuadro(destino: Caja, movimiento: Movimiento, t: Float, saliendo: Boolean = false): Cuadro {
        val p = t.coerceIn(0f, 1f)
        val s = suave(p)
        return when (movimiento) {
            Movimiento.DesdeIzquierda -> Cuadro(
                destino.copy(x = -destino.ancho + (destino.x + destino.ancho) * s), (p * 2f).coerceAtMost(1f),
            )
            Movimiento.DesdeDerecha -> Cuadro(
                destino.copy(x = 100f + (destino.x - 100f) * s), (p * 2f).coerceAtMost(1f),
            )
            Movimiento.Crecer -> Cuadro(alCentro(destino, 0.6f + 0.4f * if (saliendo) s else rebote(p)), s)
            Movimiento.Acercar -> Cuadro(alCentro(destino, 1.08f - 0.08f * s), s)
        }
    }

    /** [caja] con su tamaño por [escala], sin moverse de su centro. */
    fun alCentro(caja: Caja, escala: Float): Caja {
        val ancho = caja.ancho * escala
        val alto = caja.alto * escala
        return Caja(caja.x + (caja.ancho - ancho) / 2, caja.y + (caja.alto - alto) / 2, ancho, alto)
    }

    /** «AMA 2 - 1 FER»: el marcador corto que acompaña al gol. */
    fun marcadorCorto(e: AvisosVideo.EstadoVivo): String =
        "${Transmision.abreviatura(e.local.nombre)} ${e.local.goles} - ${e.visitor.goles} ${Transmision.abreviatura(e.visitor.nombre)}"

    /** «2 goles · 1 amarilla» de [jugador] en el partido; vacío si no se encuentra o no hizo nada. */
    fun detalleJugador(e: AvisosVideo.EstadoVivo?, jugador: String): String {
        if (e == null) return ""
        val j = (e.local.jugadores + e.visitor.jugadores).firstOrNull { it.nombre.trim().equals(jugador.trim(), ignoreCase = true) }
            ?: return ""
        return PantallasVideo.LineaResumen(j.nombre, j.goles, j.amarillas, j.rojas).detalle
    }
}
