package com.blacklabs.cantera.admin.ui.transmision

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RectF
import com.blacklabs.cantera.admin.domain.TirasVideo
import com.blacklabs.cantera.admin.ui.transmision.DibujosAvisos.BLANCO
import com.blacklabs.cantera.admin.ui.transmision.DibujosAvisos.GRIS
import com.blacklabs.cantera.admin.ui.transmision.DibujosAvisos.ROJO
import com.blacklabs.cantera.admin.ui.transmision.DibujosAvisos.ajustar
import com.blacklabs.cantera.admin.ui.transmision.DibujosAvisos.base
import com.blacklabs.cantera.admin.ui.transmision.DibujosAvisos.pincel
import com.blacklabs.cantera.admin.ui.transmision.DibujosPresentacion.ALTO_TIRA
import com.blacklabs.cantera.admin.ui.transmision.DibujosPresentacion.ANCHO_TIRA
import com.blacklabs.cantera.admin.ui.transmision.DibujosPresentacion.FONDO_TIRA
import com.blacklabs.cantera.admin.ui.transmision.DibujosPresentacion.lienzo
import com.blacklabs.cantera.admin.ui.transmision.DibujosPresentacion.pintura
import com.blacklabs.cantera.admin.ui.transmision.DibujosPresentacion.renglones
import com.blacklabs.cantera.admin.ui.transmision.DibujosPresentacion.tira
import kotlin.math.max

/**
 * Tiras del video ([TirasVideo]): el nombre del narrador y el mensaje libre (en la franja de abajo a la
 * izquierda, del mismo tamaño que los avisos) y la cinta de resultados de hoy con su etiqueta. Colores fijos,
 * como los demás dibujos del video.
 */
internal object DibujosTiras {
    /** Alto de la cinta en un video de 1280 × 720. */
    const val ALTO_CINTA = 48

    /** Ancho mínimo de la cinta (todo el video) y máximo (lo que aguanta una imagen en la GPU de cualquier teléfono). */
    private const val ANCHO_MINIMO = 1280
    private const val ANCHO_MAXIMO = 4000
    private const val FONDO_CINTA = 0xF0111111.toInt()

    /** «NARRA» con un micrófono dibujado y el nombre. */
    fun narrador(context: Context, nombre: String): Bitmap =
        tira(context, "NARRA", ROJO, nombre, "LA CANTERA INDOOR") { c, r ->
            c.drawCircle(r.centerX(), r.centerY(), r.width() / 2, pintura(ROJO))
            val ancho = r.width() * 0.22f
            val arriba = r.top + r.height() * 0.2f
            val abajo = r.top + r.height() * 0.58f
            c.drawRoundRect(RectF(r.centerX() - ancho / 2, arriba, r.centerX() + ancho / 2, abajo), ancho / 2, ancho / 2, pintura(BLANCO))
            val trazo = pintura(BLANCO).apply { style = Paint.Style.STROKE; strokeWidth = 5f; strokeCap = Paint.Cap.ROUND }
            val arco = ancho * 0.9f
            c.drawArc(RectF(r.centerX() - arco, abajo - arco * 1.3f, r.centerX() + arco, abajo + arco * 0.5f), 0f, 180f, false, trazo)
            val pie = abajo + arco * 0.5f
            c.drawLine(r.centerX(), pie, r.centerX(), pie + r.height() * 0.1f, trazo)
        }

    /** Mensaje libre en dos renglones a lo más, con el logo de La Cantera a la izquierda. */
    fun mensaje(context: Context, texto: String): Bitmap {
        val (bmp, c) = lienzo(ANCHO_TIRA, ALTO_TIRA)
        val w = ANCHO_TIRA.toFloat()
        val h = ALTO_TIRA.toFloat()
        c.drawRoundRect(RectF(0f, 0f, w, h), 22f, 22f, pintura(FONDO_TIRA))
        c.drawRoundRect(RectF(0f, 0f, 10f, h), 5f, 5f, pintura(ROJO))
        val logo = MarcadorVideo.logo(context)
        val lado = h - 36f
        val escala = minOf(lado / logo.width, lado / logo.height)
        val lw = logo.width * escala
        val lh = logo.height * escala
        val cx = 26f + lado / 2
        c.drawBitmap(logo, null, RectF(cx - lw / 2, h / 2 - lh / 2, cx + lw / 2, h / 2 + lh / 2), pintura())
        val izq = 26f + lado + 20f
        val ancho = w - izq - 24f
        val t = pincel(context, 22f, ROJO).apply { letterSpacing = 0.16f }
        c.drawText("LA CANTERA INDOOR", izq, t.base(32f), t)
        val lineas = renglones(texto, pincel(context, 36f, BLANCO), ancho, 2)
        // Un renglón va al centro de lo que queda; dos se reparten
        val centros = if (lineas.size == 1) listOf(h * 0.62f) else listOf(h * 0.5f, h * 0.8f)
        lineas.zip(centros).forEach { (r, y) ->
            val p = pincel(context, 36f, BLANCO).ajustar(r, ancho)
            c.drawText(r, izq, p.base(y), p)
        }
        return bmp
    }

    /** Etiqueta roja fija a la izquierda de la cinta: «RESULTADOS DE HOY». */
    fun etiquetaCinta(context: Context): Bitmap {
        val texto = "RESULTADOS DE HOY"
        val p = pincel(context, 22f, BLANCO).apply { letterSpacing = 0.12f }
        val h = ALTO_CINTA.toFloat()
        val ancho = p.measureText(texto) + 64f
        val (bmp, c) = lienzo(ancho.toInt() + 20, ALTO_CINTA)
        // Con la orilla derecha en diagonal
        c.drawPath(Path().apply { moveTo(0f, 0f); lineTo(ancho + 20f, 0f); lineTo(ancho, h); lineTo(0f, h); close() }, pintura(ROJO))
        c.drawText(texto, 28f, p.base(h / 2), p)
        return bmp
    }

    /**
     * La cinta que corre: cada resultado con su torneo en rojo y una bolita entre uno y otro. Al menos del ancho
     * del video (se repite pegada a sí misma para que no se acabe) y sin pasar de [ANCHO_MAXIMO].
     */
    fun cinta(context: Context, resultados: List<TirasVideo.Resultado>): Bitmap {
        val torneo = pincel(context, 20f, ROJO).apply { letterSpacing = 0.1f }
        val texto = pincel(context, 26f, BLANCO)
        val vacio = pincel(context, 24f, GRIS)
        val separacion = 70f
        val piezas = if (resultados.isEmpty()) listOf(null) else resultados
        fun anchoDe(r: TirasVideo.Resultado?) =
            if (r == null) vacio.measureText(SIN_RESULTADOS) + separacion
            else torneo.measureText(r.torneo.uppercase()) + 14f + texto.measureText(r.texto) + separacion
        val caben = mutableListOf<TirasVideo.Resultado?>()
        var total = 0f
        for (r in piezas) {
            val a = anchoDe(r)
            if (caben.isNotEmpty() && total + a > ANCHO_MAXIMO) break
            caben += r
            total += a
        }
        val ancho = max(total, ANCHO_MINIMO.toFloat())
        val (bmp, c) = lienzo(ancho.toInt(), ALTO_CINTA)
        val h = ALTO_CINTA.toFloat()
        c.drawRect(0f, 0f, ancho, h, pintura(FONDO_CINTA))
        c.drawRect(0f, 0f, ancho, 3f, pintura(ROJO))
        var x = 0f
        caben.forEach { r ->
            if (r == null) {
                c.drawText(SIN_RESULTADOS, x + separacion / 2, vacio.base(h / 2 + 1f), vacio)
            } else {
                val t = r.torneo.uppercase()
                c.drawText(t, x + separacion / 2, torneo.base(h / 2 + 1f), torneo)
                c.drawText(r.texto, x + separacion / 2 + torneo.measureText(t) + 14f, texto.base(h / 2 + 1f), texto)
            }
            x += anchoDe(r)
            c.drawCircle(x, h / 2 + 1f, 4f, pintura(GRIS))
        }
        return bmp
    }

    private const val SIN_RESULTADOS = "HOY TODAVÍA NO TERMINA NINGÚN OTRO PARTIDO"
}
