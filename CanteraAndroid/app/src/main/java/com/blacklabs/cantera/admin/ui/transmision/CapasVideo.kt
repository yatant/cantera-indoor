package com.blacklabs.cantera.admin.ui.transmision

import android.content.Context
import android.graphics.Bitmap
import com.blacklabs.cantera.admin.domain.Transmision
import com.pedro.encoder.input.gl.render.filters.`object`.ImageObjectFilterRender
import com.pedro.encoder.utils.gl.TranslateTo
import com.pedro.library.view.GlInterface

/**
 * Las capas que van encima del video, de abajo hacia arriba: la repetición con la cámara en pequeño
 * ([FiltroRepeticion], apagada casi siempre), pantalla de espera (todo el video), marcador
 * (arriba a la izquierda), logo de La Cantera (arriba a la derecha), anuncio de patrocinador (abajo a la
 * derecha), aviso de gol o tarjeta (abajo a la izquierda) y resultado final (al centro) y el letrero de la repetición.
 *
 * Cada capa es un filtro de imagen que se pone una sola vez y luego solo cambia de dibujo o se oculta (alpha 0).
 * Empiezan con una imagen transparente: una capa sin imagen deja el video en negro.
 */
internal class CapasVideo(private val context: Context) {
    private val espera = ImageObjectFilterRender()
    private val marcador = ImageObjectFilterRender()
    private val logo = ImageObjectFilterRender()
    private val anuncio = ImageObjectFilterRender()
    private val aviso = ImageObjectFilterRender()
    private val final = ImageObjectFilterRender()
    private val letrero = ImageObjectFilterRender()
    private val todas = listOf(espera, marcador, logo, anuncio, aviso, final, letrero)

    /** La repetición va primero: así todas las demás capas quedan encima de ella. */
    val repeticion = FiltroRepeticion()

    /** Ya están en el video. Al cambiar la calidad hay que volver a ponerlas ([quitar]). */
    var puestas = false
        private set
    private var calidad = Transmision.Calidad.Media

    fun quitar() { puestas = false }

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

        espera.setScale(100f, 100f)
        espera.setPosition(0f, 0f)
        letrero.setScale(100f, 100f)
        letrero.setPosition(0f, 0f)

        val (anchoLogo, altoLogo) = escala(MarcadorVideo.LADO_LOGO, MarcadorVideo.LADO_LOGO, 0.08f)
        logo.setImage(MarcadorVideo.logo(context))
        logo.setScale(anchoLogo, altoLogo)
        logo.setPosition(Transmision.posicionDerecha(anchoLogo), 4f)
        logo.alpha = 0.9f

        val (anchoAnuncio, altoAnuncio) = escala(MarcadorVideo.ANCHO_ANUNCIO, MarcadorVideo.ALTO_ANUNCIO, 0.24f)
        anuncio.setScale(anchoAnuncio, altoAnuncio)
        anuncio.setPosition(Transmision.posicionDerecha(anchoAnuncio), Transmision.posicionAbajo(altoAnuncio))

        val (anchoAviso, altoAviso) = escala(DibujosAvisos.ANCHO_AVISO, DibujosAvisos.ALTO_AVISO, 0.36f)
        aviso.setScale(anchoAviso, altoAviso)
        aviso.setPosition(3f, Transmision.posicionAbajo(altoAviso))

        val (anchoFinal, altoFinal) = escala(DibujosAvisos.ANCHO_FINAL, DibujosAvisos.ALTO_FINAL, 0.52f)
        final.setScale(anchoFinal, altoFinal)
        final.setPosition((100f - anchoFinal) / 2, (100f - altoFinal) / 2)
        return true
    }

    private fun escala(ancho: Int, alto: Int, fraccion: Float) =
        Transmision.escalaMarcador(ancho, alto, calidad.ancho, calidad.alto, fraccionAncho = fraccion)

    /** Pone [dibujo] en [capa] y la muestra, o la oculta con null. */
    private fun mostrar(capa: ImageObjectFilterRender, dibujo: Bitmap?) {
        if (!puestas) return
        if (dibujo != null) {
            capa.setImage(dibujo)
            capa.alpha = 1f
        } else {
            capa.alpha = 0f
        }
    }

    /** [reloj] y [pausado]: ver [MarcadorVideo.dibujar]. */
    fun marcador(m: Transmision.Marcador?, reloj: String? = null, pausado: Boolean = false) {
        if (!puestas) return
        if (m == null) { marcador.alpha = 0f; return }
        val (ancho, alto) = escala(MarcadorVideo.ANCHO, MarcadorVideo.ALTO, 0.3f)
        marcador.setImage(MarcadorVideo.dibujar(context, m, reloj, pausado))
        marcador.setScale(ancho, alto)
        marcador.setPosition(TranslateTo.TOP_LEFT)
        // Un poco separado de la orilla (en % del video)
        marcador.setPosition(3f, 4f)
        marcador.alpha = 1f
    }

    fun anuncio(dibujo: Bitmap?) = mostrar(anuncio, dibujo)
    fun aviso(dibujo: Bitmap?) = mostrar(aviso, dibujo)
    fun final(dibujo: Bitmap?) = mostrar(final, dibujo)
    fun espera(dibujo: Bitmap?) = mostrar(espera, dibujo)
    fun letrero(dibujo: Bitmap?) = mostrar(letrero, dibujo)
}
