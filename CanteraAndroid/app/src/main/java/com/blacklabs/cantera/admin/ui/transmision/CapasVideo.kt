package com.blacklabs.cantera.admin.ui.transmision

import android.content.Context
import android.graphics.Bitmap
import android.os.SystemClock
import com.blacklabs.cantera.admin.domain.AnimacionVideo
import com.blacklabs.cantera.admin.domain.AnimacionVideo.Caja
import com.blacklabs.cantera.admin.domain.AnimacionVideo.Movimiento
import com.blacklabs.cantera.admin.domain.TirasVideo
import com.blacklabs.cantera.admin.domain.Transmision
import com.pedro.encoder.input.gl.render.filters.`object`.ImageObjectFilterRender
import com.pedro.library.view.GlInterface
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

/**
 * Las capas que van encima del video, de abajo hacia arriba: la repetición con la cámara en pequeño
 * ([FiltroRepeticion], apagada casi siempre), pantalla de espera (todo el video), marcador
 * (arriba a la izquierda), logo de La Cantera (arriba a la derecha), patrocinador (abajo a la derecha), mensaje o
 * narrador y, encima, el aviso de gol, tarjeta o jugador del partido (abajo a la izquierda, en el mismo lugar: el
 * mensaje se esconde mientras sale un aviso), resultado final y «¡GOL!» grande (al centro), la cinta de resultados
 * (abajo, de lado a lado), la presentación o despedida (todo el video) y el letrero de la repetición.
 *
 * Cada capa es un filtro de imagen que se pone una sola vez y luego solo cambia de dibujo o se oculta (alpha 0).
 * Empiezan con una imagen transparente: una capa sin imagen deja el video en negro. Las que tienen
 * [Movimiento] entran y salen animadas ([AnimacionVideo]): se mueven cambiando su lugar y tamaño ~30 veces por
 * segundo, sin volver a dibujar la imagen.
 */
internal class CapasVideo(private val context: Context, private val scope: CoroutineScope) {
    private val espera = ImageObjectFilterRender()
    private val marcador = ImageObjectFilterRender()
    private val logo = ImageObjectFilterRender()
    private val anuncio = ImageObjectFilterRender()
    private val texto = ImageObjectFilterRender()
    private val aviso = ImageObjectFilterRender()
    private val final = ImageObjectFilterRender()
    private val celebracion = ImageObjectFilterRender()
    /** La cinta va en dos copias, una tras otra, para que parezca que no se acaba; la etiqueta queda fija encima. */
    private val cintaA = ImageObjectFilterRender()
    private val cintaB = ImageObjectFilterRender()
    private val etiquetaCinta = ImageObjectFilterRender()
    private val portada = ImageObjectFilterRender()
    private val letrero = ImageObjectFilterRender()
    private val todas = listOf(
        espera, marcador, logo, anuncio, texto, aviso, final, celebracion, cintaA, cintaB, etiquetaCinta, portada, letrero,
    )

    /** El mensaje o narrador que debe verse (se esconde mientras haya aviso y regresa después). */
    private var dibujoTexto: Bitmap? = null

    /** Dónde queda cada capa animada cuando ya entró. */
    private val lugares = mutableMapOf<ImageObjectFilterRender, Caja>()
    private val animaciones = mutableMapOf<ImageObjectFilterRender, Job>()
    private val visibles = mutableSetOf<ImageObjectFilterRender>()

    /** La repetición va primero: así todas las demás capas quedan encima de ella. */
    val repeticion = FiltroRepeticion()

    /** Ya están en el video. Al cambiar la calidad hay que volver a ponerlas ([quitar]). */
    var puestas = false
        private set
    private var calidad = Transmision.Calidad.Media

    fun quitar() {
        puestas = false
        animaciones.values.forEach { it.cancel() }
        animaciones.clear()
        visibles.clear()
    }

    /** Pone las capas en el video con los tamaños de [calidad]. Falso si el video todavía no está listo. */
    fun poner(gl: GlInterface, calidad: Transmision.Calidad): Boolean {
        if (puestas) return true
        this.calidad = calidad
        runCatching {
            val vacia = Bitmap.createBitmap(4, 4, Bitmap.Config.ARGB_8888)
            todas.forEach { it.setImage(vacia); it.alpha = 0f }
            gl.clearFilters()
            gl.addFilter(repeticion)
            todas.forEach(gl::addFilter)
        }.onFailure { return false }
        puestas = true

        listOf(espera, letrero).forEach { it.setScale(100f, 100f); it.setPosition(0f, 0f) }

        val (anchoLogo, altoLogo) = escala(MarcadorVideo.LADO_LOGO, MarcadorVideo.LADO_LOGO, 0.08f)
        logo.setImage(MarcadorVideo.logo(context))
        logo.setScale(anchoLogo, altoLogo)
        logo.setPosition(Transmision.posicionDerecha(anchoLogo), 4f)
        logo.alpha = 0.9f

        // Lo de abajo queda por encima de donde va la cinta de resultados, para que no se tapen
        val abajo = DibujosTiras.ALTO_CINTA * 100f / DibujosAvisos.ALTO_ESPERA + 2.5f
        val (anchoAnuncio, altoAnuncio) = escala(DibujosPresentacion.ANCHO_ANUNCIO, DibujosPresentacion.ALTO_ANUNCIO, 0.3f)
        lugares[anuncio] = Caja(Transmision.posicionDerecha(anchoAnuncio), Transmision.posicionAbajo(altoAnuncio, abajo), anchoAnuncio, altoAnuncio)
        val (anchoAviso, altoAviso) = escala(DibujosPresentacion.ANCHO_TIRA, DibujosPresentacion.ALTO_TIRA, 0.36f)
        lugares[aviso] = Caja(3f, Transmision.posicionAbajo(altoAviso, abajo), anchoAviso, altoAviso)
        lugares[texto] = lugares.getValue(aviso)
        val (anchoFinal, altoFinal) = escala(DibujosAvisos.ANCHO_FINAL, DibujosAvisos.ALTO_FINAL, 0.52f)
        lugares[final] = Caja((100f - anchoFinal) / 2, (100f - altoFinal) / 2, anchoFinal, altoFinal)
        val (anchoGol, altoGol) = escala(DibujosPresentacion.ANCHO_GOL, DibujosPresentacion.ALTO_GOL, 0.56f)
        lugares[celebracion] = Caja((100f - anchoGol) / 2, (100f - altoGol) / 2, anchoGol, altoGol)
        lugares[portada] = Caja(0f, 0f, 100f, 100f)
        return true
    }

    private fun escala(ancho: Int, alto: Int, fraccion: Float) =
        Transmision.escalaMarcador(ancho, alto, calidad.ancho, calidad.alto, fraccionAncho = fraccion)

    /** Pone [dibujo] en [capa] y la muestra de golpe, o la oculta con null. */
    private fun mostrar(capa: ImageObjectFilterRender, dibujo: Bitmap?) {
        if (!puestas) return
        if (dibujo != null) {
            capa.setImage(dibujo)
            capa.alpha = 1f
        } else {
            capa.alpha = 0f
        }
    }

    /**
     * Pone [dibujo] en [capa] y la hace entrar con [movimiento]; con null la hace salir. [alSalir] corre cuando ya
     * terminó de salir (o enseguida si no se veía).
     */
    private fun animar(capa: ImageObjectFilterRender, dibujo: Bitmap?, movimiento: Movimiento, alSalir: () -> Unit = {}) {
        val lugar = lugares[capa]
        if (!puestas || lugar == null) { alSalir(); return }
        animaciones.remove(capa)?.cancel()
        val entrando = dibujo != null
        if (!entrando && capa !in visibles) { capa.alpha = 0f; alSalir(); return }
        if (entrando) { capa.setImage(dibujo); visibles += capa } else visibles -= capa
        val duracion = if (entrando) AnimacionVideo.ENTRA_MS else AnimacionVideo.SALE_MS
        animaciones[capa] = scope.launch {
            val inicio = SystemClock.uptimeMillis()
            while (true) {
                val p = AnimacionVideo.progreso(SystemClock.uptimeMillis() - inicio, duracion)
                val cuadro = AnimacionVideo.cuadro(lugar, movimiento, if (entrando) p else 1f - p, saliendo = !entrando)
                capa.setScale(cuadro.caja.ancho, cuadro.caja.alto)
                capa.setPosition(cuadro.caja.x, cuadro.caja.y)
                capa.alpha = cuadro.alpha
                if (p >= 1f) break
                delay(AnimacionVideo.CUADRO_MS)
            }
            if (!entrando) { capa.alpha = 0f; alSalir() }
        }
    }

    /** [reloj] y [pausado]: ver [MarcadorVideo.dibujar]. */
    fun marcador(m: Transmision.Marcador?, reloj: String? = null, pausado: Boolean = false) {
        if (!puestas) return
        if (m == null) { marcador.alpha = 0f; return }
        val (ancho, alto) = escala(MarcadorVideo.ANCHO, MarcadorVideo.ALTO, 0.3f)
        marcador.setImage(MarcadorVideo.dibujar(context, m, reloj, pausado))
        marcador.setScale(ancho, alto)
        // Un poco separado de la orilla (en % del video)
        marcador.setPosition(3f, 4f)
        marcador.alpha = 1f
    }

    fun anuncio(dibujo: Bitmap?) = animar(anuncio, dibujo, Movimiento.DesdeDerecha)

    /** Aviso del partido: si hay mensaje o narrador, se hace a un lado mientras tanto y regresa al salir el aviso. */
    fun aviso(dibujo: Bitmap?, alSalir: () -> Unit = {}) {
        if (dibujo != null && texto in visibles) animar(texto, null, Movimiento.DesdeIzquierda)
        animar(aviso, dibujo, Movimiento.DesdeIzquierda) {
            val pendiente = dibujoTexto
            if (dibujo == null && pendiente != null && texto !in visibles) animar(texto, pendiente, Movimiento.DesdeIzquierda)
            alSalir()
        }
    }

    /** Mensaje libre o narrador abajo a la izquierda; null lo quita. Si hay aviso, sale cuando el aviso se vaya. */
    fun texto(dibujo: Bitmap?) {
        dibujoTexto = dibujo
        if (dibujo != null && aviso in visibles) return
        animar(texto, dibujo, Movimiento.DesdeIzquierda)
    }

    /**
     * Cinta de resultados abajo de lado a lado, corriendo hacia la izquierda sin parar, con su [etiqueta] fija a la
     * izquierda; null la quita.
     */
    fun cinta(dibujo: Bitmap?, etiqueta: Bitmap?) {
        animaciones.remove(cintaA)?.cancel()
        if (!puestas) return
        if (dibujo == null || etiqueta == null) {
            listOf(cintaA, cintaB, etiquetaCinta).forEach { it.alpha = 0f }
            return
        }
        val (ancho, alto) = escala(dibujo.width, dibujo.height, dibujo.width / DibujosAvisos.ANCHO_ESPERA.toFloat())
        val y = 100f - alto
        listOf(cintaA, cintaB).forEach { it.setImage(dibujo); it.setScale(ancho, alto); it.alpha = 1f }
        val (anchoEtiqueta, altoEtiqueta) = escala(etiqueta.width, etiqueta.height, etiqueta.width / DibujosAvisos.ANCHO_ESPERA.toFloat())
        etiquetaCinta.setImage(etiqueta)
        etiquetaCinta.setScale(anchoEtiqueta, altoEtiqueta)
        etiquetaCinta.setPosition(0f, 100f - altoEtiqueta)
        etiquetaCinta.alpha = 1f
        animaciones[cintaA] = scope.launch {
            val inicio = SystemClock.uptimeMillis()
            while (true) {
                val x = -TirasVideo.desplazamiento(SystemClock.uptimeMillis() - inicio, ancho, TirasVideo.velocidadPorcentaje)
                cintaA.setPosition(x, y)
                cintaB.setPosition(x + ancho, y)
                delay(AnimacionVideo.CUADRO_MS)
            }
        }
    }

    fun final(dibujo: Bitmap?) = animar(final, dibujo, Movimiento.Crecer)
    fun celebracion(dibujo: Bitmap?) = animar(celebracion, dibujo, Movimiento.Crecer)
    fun portada(dibujo: Bitmap?) = animar(portada, dibujo, Movimiento.Acercar)
    fun espera(dibujo: Bitmap?) = mostrar(espera, dibujo)
    private var esperaEnVivo: Job? = null

    /**
     * El letrero de la repetición ([lenta]), o lo quita con null. Primero sale solo el de arriba y la etiqueta
     * «EN VIVO» hasta que la cámara terminó de encogerse a la pantallita, para que no quede flotando.
     */
    fun letreroRepeticion(lenta: Boolean?) {
        esperaEnVivo?.cancel()
        if (lenta == null) { mostrar(letrero, null); return }
        mostrar(letrero, DibujosPantallas.letreroRepeticion(context, lenta, enVivo = false))
        esperaEnVivo = scope.launch {
            delay(AnimacionVideo.REPETICION_ENTRA_MS + 250)
            mostrar(letrero, DibujosPantallas.letreroRepeticion(context, lenta))
        }
    }
}
