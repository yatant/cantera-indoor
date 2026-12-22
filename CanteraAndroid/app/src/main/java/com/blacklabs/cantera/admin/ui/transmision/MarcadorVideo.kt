package com.blacklabs.cantera.admin.ui.transmision

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RectF
import android.graphics.Typeface
import androidx.core.content.res.ResourcesCompat
import androidx.core.graphics.drawable.toBitmap
import com.blacklabs.cantera.admin.R
import com.blacklabs.cantera.admin.domain.RelojPartido
import com.blacklabs.cantera.admin.domain.Transmision
import com.blacklabs.cantera.admin.ui.components.Visual

/**
 * Dibuja el marcador que va encima del video («OCO 2-1 EST»), como en la TV de la cancha.
 * Es un Bitmap y no Compose porque lo pinta la GPU dentro del video que se envía, no la pantalla.
 * Los colores son fijos (fondo oscuro, texto blanco) para que se lea igual sobre cualquier cancha;
 * la franja de cada equipo sale de [Visual.colorEquipo], la misma que usa toda la app.
 */
internal object MarcadorVideo {
    const val ANCHO = 600
    /** Franja de arriba (equipos y goles) y la de abajo (faltas). */
    private const val ALTO_GOLES = 96
    private const val ALTO_FALTAS = 40
    const val ALTO = ALTO_GOLES + ALTO_FALTAS

    private const val FONDO = 0xE60A0A0A.toInt()
    private const val CAJA_GOLES = 0xFFFFFFFF.toInt()
    private const val TEXTO = 0xFFFFFFFF.toInt()
    private const val TEXTO_GOLES = 0xFF0A0A0A.toInt()
    private const val FONDO_FALTAS = 0xE6262626.toInt()
    private const val TEXTO_FALTAS = 0xFFD4D4D4.toInt()
    private const val RELOJ_PAUSADO = 0xFFFACC15.toInt()

    private var fuente: Typeface? = null

    /** Color del equipo ya opaco: [Visual.colorEquipo] viene como 0xRRGGBB y sin alfa saldría transparente. */
    fun colorEquipo(nombre: String): Int = (0xFF000000L or Visual.colorEquipo(nombre)).toInt()

    fun fuente(context: Context): Typeface =
        fuente ?: (runCatching { ResourcesCompat.getFont(context, R.font.saira_condensada_800) }.getOrNull() ?: Typeface.DEFAULT_BOLD)
            .also { fuente = it }

    /**
     * [reloj]: lo que va al centro de la franja de abajo («2T · 12:34» o «1T», ver [RelojPartido.textoMarcador]),
     * o null para dejar ahí «FALTAS»; [pausado] lo pinta en amarillo para que se note que está detenido.
     */
    fun dibujar(context: Context, m: Transmision.Marcador, reloj: String? = null, pausado: Boolean = false): Bitmap {
        val bmp = Bitmap.createBitmap(ANCHO, ALTO, Bitmap.Config.ARGB_8888)
        val c = Canvas(bmp)
        val p = Paint(Paint.ANTI_ALIAS_FLAG)
        val radio = 14f

        // Fondo redondeado; todo lo demás se recorta a esa forma
        c.clipPath(Path().apply { addRoundRect(RectF(0f, 0f, ANCHO.toFloat(), ALTO.toFloat()), radio, radio, Path.Direction.CW) })
        c.drawColor(FONDO)

        // Franjas de color de cada equipo en las orillas
        val franja = 12f
        p.color = colorEquipo(m.local)
        c.drawRect(0f, 0f, franja, ALTO.toFloat(), p)
        p.color = colorEquipo(m.visitor)
        c.drawRect(ANCHO - franja, 0f, ANCHO.toFloat(), ALTO.toFloat(), p)

        // Caja blanca de los goles al centro
        val anchoCaja = 190f
        val cajaIzq = (ANCHO - anchoCaja) / 2
        p.color = CAJA_GOLES
        c.drawRoundRect(RectF(cajaIzq, 10f, cajaIzq + anchoCaja, ALTO_GOLES - 10f), 10f, 10f, p)

        // Textos
        p.typeface = fuente(context)
        p.textAlign = Paint.Align.CENTER
        p.textSize = 54f
        val base = ALTO_GOLES / 2f - (p.descent() + p.ascent()) / 2
        p.color = TEXTO
        val centroEquipo = (cajaIzq + franja) / 2
        c.drawText(m.abrevLocal, centroEquipo, base, p)
        c.drawText(m.abrevVisitor, ANCHO - centroEquipo, base, p)
        p.color = TEXTO_GOLES
        p.textSize = 60f
        val baseGoles = ALTO_GOLES / 2f - (p.descent() + p.ascent()) / 2
        c.drawText(m.goles, ANCHO / 2f, baseGoles, p)

        // Franja de faltas: las de cada equipo debajo de su nombre
        p.color = FONDO_FALTAS
        c.drawRect(franja, ALTO_GOLES.toFloat(), ANCHO - franja, ALTO.toFloat(), p)
        p.textSize = 28f
        p.letterSpacing = 0.08f
        val baseFaltas = ALTO_GOLES + ALTO_FALTAS / 2f - (p.descent() + p.ascent()) / 2
        if (reloj == null) {
            p.color = TEXTO_FALTAS
            c.drawText("FALTAS", ANCHO / 2f, baseFaltas, p)
            p.color = TEXTO
            c.drawText("${m.faltasLocal}", centroEquipo, baseFaltas, p)
            c.drawText("${m.faltasVisitor}", ANCHO - centroEquipo, baseFaltas, p)
        } else {
            // Con reloj: el tiempo al centro y «FALTAS 3» debajo de cada equipo
            p.textSize = 22f
            p.color = TEXTO_FALTAS
            val baseChica = ALTO_GOLES + ALTO_FALTAS / 2f - (p.descent() + p.ascent()) / 2
            c.drawText("FALTAS ${m.faltasLocal}", centroEquipo, baseChica, p)
            c.drawText("FALTAS ${m.faltasVisitor}", ANCHO - centroEquipo, baseChica, p)
            p.textSize = 32f
            p.letterSpacing = 0.04f
            p.color = if (pausado) RELOJ_PAUSADO else TEXTO
            c.drawText(reloj, ANCHO / 2f, ALTO_GOLES + ALTO_FALTAS / 2f - (p.descent() + p.ascent()) / 2, p)
        }
        p.letterSpacing = 0f
        return bmp
    }

    // ---- Logo de Cantera (arriba a la derecha) ----

    const val LADO_LOGO = 256

    /** Logo de La Cantera (res/drawable/logo_cantera.xml) en un cuadro transparente. */
    fun logo(context: Context): Bitmap {
        val d = androidx.core.content.ContextCompat.getDrawable(context, R.drawable.logo_cantera)
        return d?.toBitmap(LADO_LOGO, LADO_LOGO) ?: Bitmap.createBitmap(LADO_LOGO, LADO_LOGO, Bitmap.Config.ARGB_8888)
    }

    // ---- Anuncio de patrocinador (abajo a la derecha) ----

    const val ANCHO_ANUNCIO = 520
    const val ALTO_ANUNCIO = 200
    private const val TEXTO_ANUNCIO = 0xFF525252.toInt()

    /**
     * Tarjeta blanca con «PATROCINADOR» y el [logo] del patrocinador ajustado sin deformarse. Si no se pudo bajar
     * su imagen, va su [nombre] en letras grandes.
     */
    fun anuncio(context: Context, nombre: String, logo: Bitmap?): Bitmap {
        val bmp = Bitmap.createBitmap(ANCHO_ANUNCIO, ALTO_ANUNCIO, Bitmap.Config.ARGB_8888)
        val c = Canvas(bmp)
        val p = Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG)
        p.color = CAJA_GOLES
        c.drawRoundRect(RectF(0f, 0f, ANCHO_ANUNCIO.toFloat(), ALTO_ANUNCIO.toFloat()), 18f, 18f, p)

        p.typeface = fuente(context)
        p.textAlign = Paint.Align.LEFT
        p.textSize = 24f
        p.color = TEXTO_ANUNCIO
        p.letterSpacing = 0.12f
        c.drawText("PATROCINADOR", 22f, 38f, p)
        p.letterSpacing = 0f

        val area = RectF(22f, 52f, ANCHO_ANUNCIO - 22f, ALTO_ANUNCIO - 16f)
        if (logo != null && logo.width > 0 && logo.height > 0) {
            val escala = minOf(area.width() / logo.width, area.height() / logo.height)
            val w = logo.width * escala
            val h = logo.height * escala
            val izq = area.centerX() - w / 2
            val arriba = area.centerY() - h / 2
            c.drawBitmap(logo, null, RectF(izq, arriba, izq + w, arriba + h), p)
        } else {
            p.color = TEXTO_GOLES
            p.textAlign = Paint.Align.CENTER
            p.textSize = 64f
            while (p.measureText(nombre) > area.width() && p.textSize > 28f) p.textSize -= 4f
            c.drawText(nombre, area.centerX(), area.centerY() - (p.descent() + p.ascent()) / 2, p)
        }
        return bmp
    }
}
