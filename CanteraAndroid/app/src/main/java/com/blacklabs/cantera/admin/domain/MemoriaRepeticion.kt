package com.blacklabs.cantera.admin.domain

/**
 * Los últimos segundos del video ya comprimido (H.264), para la repetición. Guarda un poco más de
 * [ventanaUs] y siempre empieza en un cuadro clave: un decodificador no puede arrancar a media secuencia.
 * Ocupa poco: 25 s a 4.5 Mbps son unos 14 MB. Se usa desde dos hilos (el codificador agrega y el reproductor
 * copia), por eso todo va sincronizado.
 */
class MemoriaRepeticion(private val ventanaUs: Long = VENTANA_S * 1_000_000L) {

    companion object {
        /** Segundos que se guardan: un poco más que la repetición más larga, para que siempre alcance. */
        const val VENTANA_S = 25

        /** Cuántos segundos se pueden repetir; el primero es el que viene elegido. */
        val DURACIONES = listOf(10, 15, 20)

        /** Segundos que dura la repetición si no se elige otra cosa. */
        val DURACION_S = DURACIONES.first()

        /** Velocidad en cámara lenta: la mitad. */
        const val LENTA = 0.5f
    }

    /** Un cuadro comprimido: sus bytes, su tiempo en microsegundos y si es cuadro clave. */
    class Cuadro(val datos: ByteArray, val tiempoUs: Long, val clave: Boolean)

    private val cuadros = ArrayDeque<Cuadro>()

    @Synchronized
    fun agregar(c: Cuadro) {
        // Hasta el primer cuadro clave no sirve de nada guardar
        if (cuadros.isEmpty() && !c.clave) return
        // El tiempo regresó (se reinició el codificador, p. ej. al cambiar de calidad): empezar de nuevo
        if (cuadros.isNotEmpty() && c.tiempoUs < cuadros.last().tiempoUs) {
            cuadros.clear()
            if (!c.clave) return
        }
        cuadros.addLast(c)
        recortar()
    }

    /** Quita del principio todo lo anterior al último cuadro clave que ya quedó fuera de la ventana. */
    private fun recortar() {
        val limite = cuadros.last().tiempoUs - ventanaUs
        var corte = 0
        cuadros.forEachIndexed { i, c -> if (i > 0 && c.clave && c.tiempoUs <= limite) corte = i }
        repeat(corte) { cuadros.removeFirst() }
    }

    @Synchronized
    fun vaciar() = cuadros.clear()

    /** Segundos guardados. */
    @Synchronized
    fun segundos(): Float = if (cuadros.size < 2) 0f else (cuadros.last().tiempoUs - cuadros.first().tiempoUs) / 1_000_000f

    /** Hay suficiente para repetir (al menos 2 segundos). */
    fun lista() = segundos() >= 2f

    /**
     * Copia de los últimos [segundos]: desde el último cuadro clave que queda antes de ese momento (así la
     * repetición dura un poco más, nunca menos) hasta el más nuevo. Vacía si no hay nada.
     */
    @Synchronized
    fun ultimos(segundos: Int = DURACION_S): List<Cuadro> {
        if (cuadros.isEmpty()) return emptyList()
        val desde = cuadros.last().tiempoUs - segundos * 1_000_000L
        var inicio = 0
        cuadros.forEachIndexed { i, c -> if (c.clave && c.tiempoUs <= desde) inicio = i }
        return cuadros.drop(inicio)
    }
}
