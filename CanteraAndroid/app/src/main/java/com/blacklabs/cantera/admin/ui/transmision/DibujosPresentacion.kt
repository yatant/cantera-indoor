package com.blacklabs.cantera.admin.ui.transmision

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RectF
import android.graphics.Shader
import com.blacklabs.cantera.admin.domain.AvisosVideo
import com.blacklabs.cantera.admin.domain.Transmision
import com.blacklabs.cantera.admin.ui.transmision.DibujosAvisos.AMARILLO
import com.blacklabs.cantera.admin.ui.transmision.DibujosAvisos.BLANCO
import com.blacklabs.cantera.admin.ui.transmision.DibujosAvisos.FONDO
import com.blacklabs.cantera.admin.ui.transmision.DibujosAvisos.GRIS
import com.blacklabs.cantera.admin.ui.transmision.DibujosAvisos.NEGRO
import com.blacklabs.cantera.admin.ui.transmision.DibujosAvisos.ORO
import com.blacklabs.cantera.admin.ui.transmision.DibujosAvisos.ROJO
import com.blacklabs.cantera.admin.ui.transmision.DibujosAvisos.ajustar
import com.blacklabs.cantera.admin.ui.transmision.DibujosAvisos.base
import com.blacklabs.cantera.admin.ui.transmision.DibujosAvisos.pincel
import java.time.LocalDate
import java.time.format.DateTimeFormatter
import java.util.Locale

/**
 * Dibujos que entran con animación encima del video (ver [CapasVideo]): la presentación y la despedida a todo el
 * video, el «¡GOL!» grande al centro, la tarjeta amarilla o roja, el jugador del partido y el patrocinador con su
 * descripción. Colores fijos, como [DibujosAvisos]: los pinta la GPU dentro del video que se envía.
 */
internal object DibujosPresentacion {
    const val ANCHO_GOL = 1000
    const val ALTO_GOL = 440
    const val ANCHO_TIRA = 760
    const val ALTO_TIRA = 140
    const val ANCHO_ANUNCIO = 760
    const val ALTO_ANUNCIO = 190

    private const val ANCHO = DibujosAvisos.ANCHO_ESPERA
    private const val ALTO = DibujosAvisos.ALTO_ESPERA
    internal const val FONDO_TIRA = 0xF2111111.toInt()

    internal fun lienzo(ancho: Int, alto: Int): Pair<Bitmap, Canvas> =
        Bitmap.createBitmap(ancho, alto, Bitmap.Config.ARGB_8888).let { it to Canvas(it) }

    internal fun pintura(color: Int = BLANCO) = Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG).apply { this.color = color }

    /** Fondo de las pantallas completas: oscuro, con dos franjas rojas en diagonal y una luz arriba. */
    private fun fondoCompleto(c: Canvas) {
        val w = ANCHO.toFloat()
        val h = ALTO.toFloat()
        c.drawColor(0xFF070707.toInt())
        val luz = pintura().apply { shader = LinearGradient(0f, 0f, 0f, h, 0x33D22A2D, 0x00000000, Shader.TileMode.CLAMP) }
        c.drawRect(0f, 0f, w, h, luz)
        val franja = pintura(ROJO)
        listOf(-60f to 0xFFD22A2D.toInt(), 30f to 0x66D22A2D).forEach { (corre, color) ->
            franja.color = color
            c.drawPath(Path().apply {
                moveTo(w - 330f + corre, 0f); lineTo(w - 270f + corre, 0f); lineTo(w - 520f + corre, h); lineTo(w - 580f + corre, h); close()
            }, franja)
            c.drawPath(Path().apply {
                moveTo(270f - corre, h); lineTo(330f - corre, h); lineTo(580f - corre, 0f); lineTo(520f - corre, 0f); close()
            }, franja)
        }
    }

    private fun logo(context: Context, c: Canvas, centroX: Float, arriba: Float, lado: Float) {
        c.drawBitmap(MarcadorVideo.logo(context), null, RectF(centroX - lado / 2, arriba, centroX + lado / 2, arriba + lado), pintura())
    }

    /** Texto centrado, achicado hasta que quepa. */
    private fun centrado(context: Context, c: Canvas, texto: String, y: Float, tamano: Float, color: Int, espacio: Float = 0f) {
        val p = pincel(context, tamano, color, centro = true).apply { letterSpacing = espacio }.ajustar(texto, ANCHO - 160f)
        c.drawText(texto, ANCHO / 2f, p.base(y), p)
    }

    /** «LA CANTERA PRESENTA», los equipos, el torneo y la fecha. */
    fun presentacion(context: Context, partido: PartidoElegido?): Bitmap {
        val (bmp, c) = lienzo(ANCHO, ALTO)
        fondoCompleto(c)
        logo(context, c, ANCHO / 2f, 60f, 190f)
        centrado(context, c, "LA CANTERA PRESENTA", 300f, 34f, GRIS, espacio = 0.3f)
        if (partido != null) {
            centrado(context, c, partido.local.uppercase(), 380f, 84f, BLANCO)
            val vs = pintura(ROJO)
            c.drawRoundRect(RectF(ANCHO / 2f - 46f, 428f, ANCHO / 2f + 46f, 474f), 23f, 23f, vs)
            centrado(context, c, "VS", 451f, 30f, BLANCO, espacio = 0.1f)
            centrado(context, c, partido.visitor.uppercase(), 530f, 84f, BLANCO)
            if (partido.torneo.isNotBlank()) centrado(context, c, partido.torneo.uppercase(), 610f, 30f, GRIS, espacio = 0.12f)
        } else {
            centrado(context, c, "TRANSMISIÓN EN VIVO", 450f, 96f, BLANCO)
        }
        val fecha = LocalDate.now().format(DateTimeFormatter.ofPattern("EEEE d 'de' MMMM", Locale.forLanguageTag("es-MX")))
        centrado(context, c, "EN VIVO · ${fecha.uppercase()}", 668f, 26f, ROJO, espacio = 0.2f)
        return bmp
    }

    /** «GRACIAS POR VER», el resultado y el jugador del partido (si ya lo hay). */
    fun despedida(context: Context, partido: PartidoElegido?, ultimo: AvisosVideo.EstadoVivo?, mvp: String?): Bitmap {
        val (bmp, c) = lienzo(ANCHO, ALTO)
        fondoCompleto(c)
        logo(context, c, ANCHO / 2f, 50f, 170f)
        centrado(context, c, "GRACIAS POR VER", 300f, 100f, BLANCO)
        val p = pintura(ROJO)
        c.drawRoundRect(RectF(ANCHO / 2f - 70f, 362f, ANCHO / 2f + 70f, 372f), 5f, 5f, p)
        if (partido != null) {
            val m = AvisosVideo.marcadorDe(ultimo, partido.local, partido.visitor)
            centrado(context, c, "${partido.local.uppercase()}  ${m.golesLocal} - ${m.golesVisitor}  ${partido.visitor.uppercase()}", 440f, 60f, BLANCO)
        }
        if (mvp != null) centrado(context, c, "★ JUGADOR DEL PARTIDO: ${mvp.uppercase()}", 520f, 34f, ORO, espacio = 0.06f)
        centrado(context, c, "LA CANTERA INDOOR · HIDALGO DEL PARRAL", 640f, 28f, GRIS, espacio = 0.2f)
        return bmp
    }

    /** «¡GOL!» grande con el color del equipo, quién lo metió y cómo va el marcador. */
    fun gol(context: Context, a: AvisosVideo.Aviso, marcador: String?): Bitmap {
        val (bmp, c) = lienzo(ANCHO_GOL, ALTO_GOL)
        val w = ANCHO_GOL.toFloat()
        val h = ALTO_GOL.toFloat()
        val color = MarcadorVideo.colorEquipo(a.equipo)
        val fondo = pintura().apply { shader = LinearGradient(0f, 0f, w, h, color, ROJO, Shader.TileMode.CLAMP) }
        c.drawRoundRect(RectF(0f, 0f, w, h), 36f, 36f, fondo)
        val sombra = pintura(0x55000000)
        c.drawRoundRect(RectF(0f, h - 150f, w, h), 36f, 36f, sombra)
        c.drawRect(0f, h - 150f, w, h - 110f, sombra)

        val grande = pincel(context, 200f, BLANCO, centro = true).apply { setShadowLayer(14f, 0f, 6f, 0x88000000.toInt()) }
        c.drawText("¡GOL!", w / 2, grande.base(150f), grande)
        val nombre = pincel(context, 58f, BLANCO, centro = true).ajustar(a.jugador.uppercase(), w - 80f)
        c.drawText(a.jugador.uppercase(), w / 2, nombre.base(h - 106f), nombre)
        val linea = listOfNotNull(a.equipo.uppercase(), marcador).joinToString("  ·  ")
        val abajo = pincel(context, 34f, 0xFFE5E5E5.toInt(), centro = true).apply { letterSpacing = 0.08f }.ajustar(linea, w - 80f)
        c.drawText(linea, w / 2, abajo.base(h - 44f), abajo)
        return bmp
    }

    /** Franja de abajo a la izquierda con un dibujo a la izquierda, un título de color y dos líneas. */
    internal fun tira(context: Context, titulo: String, colorTitulo: Int, nombre: String, detalle: String, icono: (Canvas, RectF) -> Unit): Bitmap {
        val (bmp, c) = lienzo(ANCHO_TIRA, ALTO_TIRA)
        val w = ANCHO_TIRA.toFloat()
        val h = ALTO_TIRA.toFloat()
        c.drawRoundRect(RectF(0f, 0f, w, h), 22f, 22f, pintura(FONDO_TIRA))
        c.drawRoundRect(RectF(0f, 0f, 10f, h), 5f, 5f, pintura(colorTitulo))
        icono(c, RectF(26f, 16f, 26f + h - 32f, h - 16f))
        val izq = h + 6f
        val ancho = w - izq - 24f
        val t = pincel(context, 24f, colorTitulo).apply { letterSpacing = 0.16f }.ajustar(titulo, ancho)
        c.drawText(titulo, izq, t.base(34f), t)
        val n = pincel(context, 50f, BLANCO).ajustar(nombre, ancho)
        c.drawText(nombre, izq, n.base(h * 0.53f), n)
        if (detalle.isNotBlank()) {
            val d = pincel(context, 26f, GRIS).ajustar(detalle, ancho)
            c.drawText(detalle, izq, d.base(h * 0.84f), d)
        }
        return bmp
    }

    /** Tarjeta amarilla o roja, dibujada ladeada, con el jugador y su equipo. */
    fun tarjeta(context: Context, a: AvisosVideo.Aviso): Bitmap {
        val roja = a.tipo == AvisosVideo.Tipo.Roja
        val color = if (roja) ROJO else AMARILLO
        return tira(context, if (roja) "TARJETA ROJA" else "TARJETA AMARILLA", color, a.jugador, a.equipo.uppercase()) { c, r ->
            c.save()
            c.rotate(-12f, r.centerX(), r.centerY())
            val alto = r.height() * 0.92f
            val ancho = alto * 0.7f
            val caja = RectF(r.centerX() - ancho / 2, r.centerY() - alto / 2, r.centerX() + ancho / 2, r.centerY() + alto / 2)
            c.drawRoundRect(RectF(caja).apply { offset(5f, 5f) }, 8f, 8f, pintura(0x66000000))
            c.drawRoundRect(caja, 8f, 8f, pintura(color))
            c.restore()
        }
    }

    /** Gol en la franja de abajo: se queda unos segundos después del «¡GOL!» grande. */
    fun golChico(context: Context, a: AvisosVideo.Aviso, marcador: String?): Bitmap {
        val color = MarcadorVideo.colorEquipo(a.equipo)
        return tira(context, "GOL", color, a.jugador, listOfNotNull(a.equipo.uppercase(), marcador).joinToString(" · ")) { c, r ->
            c.drawCircle(r.centerX(), r.centerY(), r.width() / 2, pintura(color))
            val p = pincel(context, 34f, BLANCO, centro = true)
            c.drawText("GOL", r.centerX(), p.base(r.centerY()), p)
        }
    }

    /** Jugador del partido: estrella dorada, nombre y lo que hizo («AMAYA · 2 goles»). */
    fun mvp(context: Context, nombre: String, equipo: String?, detalle: String): Bitmap =
        tira(context, "JUGADOR DEL PARTIDO", ORO, nombre, listOfNotNull(equipo?.uppercase(), detalle.ifBlank { null }).joinToString(" · ")) { c, r ->
            c.drawCircle(r.centerX(), r.centerY(), r.width() / 2, pintura(0x33F5B301))
            c.drawPath(estrella(r.centerX(), r.centerY(), r.width() * 0.4f), pintura(ORO))
        }

    private fun estrella(cx: Float, cy: Float, radio: Float) = Path().apply {
        for (i in 0 until 10) {
            val r = if (i % 2 == 0) radio else radio * 0.45f
            val ang = Math.toRadians(-90.0 + i * 36.0)
            val x = cx + (r * Math.cos(ang)).toFloat()
            val y = cy + (r * Math.sin(ang)).toFloat()
            if (i == 0) moveTo(x, y) else lineTo(x, y)
        }
        close()
    }

    /** Patrocinador: logo sobre blanco a la izquierda; a la derecha su nombre y su descripción (hasta 2 renglones). */
    fun anuncio(context: Context, nombre: String, descripcion: String, logo: Bitmap?): Bitmap {
        val (bmp, c) = lienzo(ANCHO_ANUNCIO, ALTO_ANUNCIO)
        val w = ANCHO_ANUNCIO.toFloat()
        val h = ALTO_ANUNCIO.toFloat()
        c.drawRoundRect(RectF(0f, 0f, w, h), 24f, 24f, pintura(FONDO_TIRA))
        val cuadro = RectF(16f, 16f, h - 16f, h - 16f)
        c.drawRoundRect(cuadro, 18f, 18f, pintura(BLANCO))
        if (logo != null && logo.width > 0 && logo.height > 0) {
            val area = RectF(cuadro).apply { inset(12f, 12f) }
            val escala = minOf(area.width() / logo.width, area.height() / logo.height)
            val lw = logo.width * escala
            val lh = logo.height * escala
            c.drawBitmap(logo, null, RectF(area.centerX() - lw / 2, area.centerY() - lh / 2, area.centerX() + lw / 2, area.centerY() + lh / 2), pintura())
        } else {
            val ini = pincel(context, 64f, NEGRO, centro = true)
            val letras = Transmision.abreviatura(nombre)
            c.drawText(letras, cuadro.centerX(), ini.ajustar(letras, cuadro.width() - 20f).base(cuadro.centerY()), ini)
        }

        val izq = h + 6f
        val ancho = w - izq - 24f
        val t = pincel(context, 22f, ROJO).apply { letterSpacing = 0.18f }
        c.drawText("PATROCINADOR", izq, t.base(38f), t)
        val n = pincel(context, 48f, BLANCO).ajustar(nombre, ancho)
        val sinDescripcion = descripcion.isBlank()
        c.drawText(nombre, izq, n.base(if (sinDescripcion) h * 0.58f else 84f), n)
        if (!sinDescripcion) {
            val d = pincel(context, 28f, 0xFFD4D4D4.toInt())
            renglones(descripcion, d, ancho, 2).forEachIndexed { i, r -> c.drawText(r, izq, d.base(126f + i * 36f), d) }
        }
        return bmp
    }

    /** Parte [texto] en a lo más [maximo] renglones de [ancho]; el último termina en «…» si no cabe. */
    internal fun renglones(texto: String, p: Paint, ancho: Float, maximo: Int): List<String> {
        val lineas = mutableListOf<String>()
        var actual = ""
        for (palabra in texto.trim().split(Regex("\\s+"))) {
            val prueba = if (actual.isEmpty()) palabra else "$actual $palabra"
            if (p.measureText(prueba) <= ancho || actual.isEmpty()) actual = prueba
            else { lineas += actual; actual = palabra }
        }
        if (actual.isNotEmpty()) lineas += actual
        if (lineas.size <= maximo) return lineas
        var ultimo = lineas.subList(maximo - 1, lineas.size).joinToString(" ")
        while (ultimo.isNotEmpty() && p.measureText("$ultimo…") > ancho) ultimo = ultimo.dropLast(1)
        return lineas.take(maximo - 1) + "${ultimo.trimEnd()}…"
    }
}
