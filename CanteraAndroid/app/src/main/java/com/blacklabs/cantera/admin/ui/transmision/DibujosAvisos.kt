package com.blacklabs.cantera.admin.ui.transmision

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.RectF
import com.blacklabs.cantera.admin.domain.AvisosVideo
import com.blacklabs.cantera.admin.domain.Transmision

/**
 * Dibujos que salen encima del video además del marcador: el aviso de gol o tarjeta (abajo a la izquierda), el
 * resultado final (al centro) y la pantalla de espera (todo el video). Igual que [MarcadorVideo], son Bitmaps
 * con colores fijos porque los pinta la GPU dentro del video que se envía.
 */
internal object DibujosAvisos {
    const val ANCHO_AVISO = 760
    const val ALTO_AVISO = 120
    const val ANCHO_FINAL = 1000
    const val ALTO_FINAL = 470
    /** La pantalla de espera cubre todo el video (16:9 en las dos calidades). */
    const val ANCHO_ESPERA = 1280
    const val ALTO_ESPERA = 720

    internal const val FONDO = 0xF00A0A0A.toInt()
    internal const val BLANCO = 0xFFFFFFFF.toInt()
    internal const val NEGRO = 0xFF0A0A0A.toInt()
    internal const val GRIS = 0xFFA3A3A3.toInt()
    internal const val ROJO = 0xFFD22A2D.toInt()
    internal const val AMARILLO = 0xFFFACC15.toInt()
    internal const val ORO = 0xFFF5B301.toInt()

    internal fun pincel(context: Context, tamano: Float, color: Int, centro: Boolean = false) =
        Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG).apply {
            typeface = MarcadorVideo.fuente(context)
            textSize = tamano
            this.color = color
            textAlign = if (centro) Paint.Align.CENTER else Paint.Align.LEFT
        }

    /** Achica la letra hasta que [texto] quepa en [ancho]. */
    internal fun Paint.ajustar(texto: String, ancho: Float): Paint {
        while (textSize > 14f && measureText(texto) > ancho) textSize -= 2f
        return this
    }

    /** Línea base para centrar el texto en vertical alrededor de [centroY]. */
    internal fun Paint.base(centroY: Float) = centroY - (descent() + ascent()) / 2

    /** «GOL · Juan Pérez · AMAYA», con la franja del color del equipo o de la tarjeta. */
    fun aviso(context: Context, a: AvisosVideo.Aviso): Bitmap {
        val bmp = Bitmap.createBitmap(ANCHO_AVISO, ALTO_AVISO, Bitmap.Config.ARGB_8888)
        val c = Canvas(bmp)
        val p = Paint(Paint.ANTI_ALIAS_FLAG)
        p.color = FONDO
        c.drawRoundRect(RectF(0f, 0f, ANCHO_AVISO.toFloat(), ALTO_AVISO.toFloat()), 18f, 18f, p)

        // Bloque de la izquierda: color del equipo (gol) o de la tarjeta
        val anchoBloque = 210f
        val (fondoBloque, textoBloque) = when (a.tipo) {
            AvisosVideo.Tipo.Gol -> MarcadorVideo.colorEquipo(a.equipo) to BLANCO
            AvisosVideo.Tipo.Amarilla -> AMARILLO to NEGRO
            AvisosVideo.Tipo.Roja -> ROJO to BLANCO
        }
        p.color = fondoBloque
        c.drawRoundRect(RectF(10f, 10f, anchoBloque, ALTO_AVISO - 10f), 12f, 12f, p)
        val etiqueta = pincel(context, 52f, textoBloque, centro = true).ajustar(a.tipo.etiqueta, anchoBloque - 34f)
        c.drawText(a.tipo.etiqueta, (10f + anchoBloque) / 2, etiqueta.base(ALTO_AVISO / 2f), etiqueta)

        // Jugador y equipo
        val izq = anchoBloque + 26f
        val ancho = ANCHO_AVISO - izq - 24f
        val nombre = pincel(context, 50f, BLANCO).ajustar(a.jugador, ancho)
        c.drawText(a.jugador, izq, nombre.base(ALTO_AVISO * 0.38f), nombre)
        val equipo = pincel(context, 30f, GRIS).ajustar(a.equipo.uppercase(), ancho)
        c.drawText(a.equipo.uppercase(), izq, equipo.base(ALTO_AVISO * 0.76f), equipo)
        return bmp
    }

    /** Tarjeta del resultado: «FINAL», marcador, quién ganó y el jugador del partido. */
    fun final(context: Context, f: AvisosVideo.EstadoVivo): Bitmap {
        val bmp = Bitmap.createBitmap(ANCHO_FINAL, ALTO_FINAL, Bitmap.Config.ARGB_8888)
        val c = Canvas(bmp)
        val p = Paint(Paint.ANTI_ALIAS_FLAG)
        val w = ANCHO_FINAL.toFloat()
        p.color = FONDO
        c.drawRoundRect(RectF(0f, 0f, w, ALTO_FINAL.toFloat()), 28f, 28f, p)

        // Etiqueta FINAL
        val etiqueta = pincel(context, 34f, BLANCO, centro = true).apply { letterSpacing = 0.2f }
        val anchoEtiqueta = etiqueta.measureText("FINAL") + 60f
        p.color = ROJO
        c.drawRoundRect(RectF((w - anchoEtiqueta) / 2, 26f, (w + anchoEtiqueta) / 2, 82f), 28f, 28f, p)
        c.drawText("FINAL", w / 2, etiqueta.base(54f), etiqueta)

        // Equipos y marcador
        val filaY = 175f
        val goles = "${f.local.goles} - ${f.visitor.goles}"
        val marcador = pincel(context, 120f, BLANCO, centro = true)
        c.drawText(goles, w / 2, marcador.base(filaY), marcador)
        val anchoLado = (w - marcador.measureText(goles)) / 2 - 50f
        listOf(f.local.nombre to w * 0.17f, f.visitor.nombre to w * 0.83f).forEach { (nombre, x) ->
            p.color = MarcadorVideo.colorEquipo(nombre)
            c.drawRoundRect(RectF(x - 40f, filaY - 70f, x + 40f, filaY - 62f), 4f, 4f, p)
            val abrev = pincel(context, 76f, BLANCO, centro = true)
            c.drawText(Transmision.abreviatura(nombre), x, abrev.base(filaY - 8f), abrev)
            val completo = pincel(context, 26f, GRIS, centro = true).ajustar(nombre.uppercase(), anchoLado)
            c.drawText(nombre.uppercase(), x, completo.base(filaY + 50f), completo)
        }

        // Quién ganó
        val ganador = AvisosVideo.lineaGanador(f)
        val lineaGanador = pincel(context, 44f, BLANCO, centro = true).ajustar(ganador, w - 80f)
        c.drawText(ganador, w / 2, lineaGanador.base(300f), lineaGanador)

        // Jugador del partido
        if (f.mvp != null) {
            p.color = 0x33F5B301
            c.drawRoundRect(RectF(60f, 350f, w - 60f, ALTO_FINAL - 30f), 20f, 20f, p)
            val titulo = pincel(context, 26f, ORO, centro = true).apply { letterSpacing = 0.15f }
            c.drawText("JUGADOR DEL PARTIDO", w / 2, titulo.base(375f), titulo)
            val mvp = listOfNotNull(f.mvp, f.mvpEquipo?.uppercase()).joinToString(" · ")
            val nombre = pincel(context, 42f, BLANCO, centro = true).ajustar(mvp, w - 160f)
            c.drawText(mvp, w / 2, nombre.base(415f), nombre)
        }
        return bmp
    }

    /** Pantalla de espera a todo el video: logo, «Medio tiempo» y el partido. */
    fun espera(context: Context, e: AvisosVideo.Espera, partido: PartidoElegido?): Bitmap {
        val bmp = Bitmap.createBitmap(ANCHO_ESPERA, ALTO_ESPERA, Bitmap.Config.ARGB_8888)
        val c = Canvas(bmp)
        val w = ANCHO_ESPERA.toFloat()
        c.drawColor(FONDO)
        val p = Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG)
        val lado = 200f
        c.drawBitmap(MarcadorVideo.logo(context), null, RectF((w - lado) / 2, 70f, (w + lado) / 2, 70f + lado), p)

        val titulo = pincel(context, 110f, BLANCO, centro = true).ajustar(e.titulo.uppercase(), w - 120f)
        c.drawText(e.titulo.uppercase(), w / 2, titulo.base(370f), titulo)
        p.color = ROJO
        c.drawRoundRect(RectF(w / 2 - 70f, 432f, w / 2 + 70f, 442f), 5f, 5f, p)
        val detalle = pincel(context, 40f, GRIS, centro = true).ajustar(e.detalle, w - 120f)
        c.drawText(e.detalle, w / 2, detalle.base(490f), detalle)

        if (partido != null) {
            val linea = "${partido.local.uppercase()}  vs  ${partido.visitor.uppercase()}"
            val equipos = pincel(context, 48f, BLANCO, centro = true).ajustar(linea, w - 120f)
            c.drawText(linea, w / 2, equipos.base(585f), equipos)
            if (partido.torneo.isNotBlank()) {
                val torneo = pincel(context, 30f, GRIS, centro = true).ajustar(partido.torneo.uppercase(), w - 120f)
                c.drawText(partido.torneo.uppercase(), w / 2, torneo.base(635f), torneo)
            }
        }
        return bmp
    }
}
