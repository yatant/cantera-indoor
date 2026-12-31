package com.blacklabs.cantera.admin.ui.transmision

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.RectF
import com.blacklabs.cantera.admin.data.Torneo
import com.blacklabs.cantera.admin.domain.AvisosVideo
import com.blacklabs.cantera.admin.domain.PantallasVideo
import com.blacklabs.cantera.admin.ui.transmision.DibujosAvisos.ALTO_ESPERA
import com.blacklabs.cantera.admin.ui.transmision.DibujosAvisos.ANCHO_ESPERA
import com.blacklabs.cantera.admin.ui.transmision.DibujosAvisos.BLANCO
import com.blacklabs.cantera.admin.ui.transmision.DibujosAvisos.FONDO
import com.blacklabs.cantera.admin.ui.transmision.DibujosAvisos.GRIS
import com.blacklabs.cantera.admin.ui.transmision.DibujosAvisos.NEGRO
import com.blacklabs.cantera.admin.ui.transmision.DibujosAvisos.ROJO
import com.blacklabs.cantera.admin.ui.transmision.DibujosAvisos.AMARILLO
import com.blacklabs.cantera.admin.ui.transmision.DibujosAvisos.ajustar
import com.blacklabs.cantera.admin.ui.transmision.DibujosAvisos.base
import com.blacklabs.cantera.admin.ui.transmision.DibujosAvisos.pincel

/**
 * Pantallas completas con datos del partido ([PantallasVideo.Tablero]): alineaciones, resumen, tabla del
 * torneo y goleadores. Mismo tamaño y estilo que las pantallas de espera; colores fijos porque van dentro del video.
 */
internal object DibujosPantallas {
    private const val W = ANCHO_ESPERA.toFloat()
    private const val FILA_RESALTADA = 0x66D22A2D

    /**
     * Fondo, título, línea roja y subtítulo. Regresa el lienzo listo para el contenido. Sin logo: arriba a la
     * izquierda lo taparía el marcador y el de La Cantera ya va arriba a la derecha como capa del video.
     */
    private const val ANCHO_TITULO = 380f

    private fun encabezado(context: Context, titulo: String, subtitulo: String): Pair<Bitmap, Canvas> {
        val bmp = Bitmap.createBitmap(ANCHO_ESPERA, ALTO_ESPERA, Bitmap.Config.ARGB_8888)
        val c = Canvas(bmp)
        c.drawColor(FONDO)
        val p = Paint(Paint.ANTI_ALIAS_FLAG)
        // El marcador del video tapa la esquina de arriba a la izquierda (hasta ~440 px) y el logo la derecha: el
        // título centrado cabe entre los dos; si es largo, la letra se achica
        val t = pincel(context, 64f, BLANCO, centro = true).ajustar(titulo.uppercase(), ANCHO_TITULO)
        c.drawText(titulo.uppercase(), W / 2, t.base(78f), t)
        p.color = ROJO
        c.drawRoundRect(RectF(W / 2 - 60f, 122f, W / 2 + 60f, 130f), 4f, 4f, p)
        if (subtitulo.isNotBlank()) {
            val s = pincel(context, 28f, GRIS, centro = true).ajustar(subtitulo.uppercase(), W - 360f)
            c.drawText(subtitulo.uppercase(), W / 2, s.base(160f), s)
        }
        return bmp to c
    }

    /** Nombre del equipo con su franja de color, centrado en [centroX]. */
    private fun equipo(context: Context, c: Canvas, nombre: String, centroX: Float, y: Float, ancho: Float) {
        val p = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = MarcadorVideo.colorEquipo(nombre) }
        c.drawRoundRect(RectF(centroX - ancho / 2, y, centroX + ancho / 2, y + 8f), 4f, 4f, p)
        val t = pincel(context, 40f, BLANCO, centro = true).ajustar(nombre.uppercase(), ancho)
        c.drawText(nombre.uppercase(), centroX, t.base(y + 40f), t)
    }

    fun alineaciones(context: Context, partido: PartidoElegido, local: PantallasVideo.Lista, visitor: PantallasVideo.Lista): Bitmap {
        val (bmp, c) = encabezado(context, PantallasVideo.Tablero.Alineaciones.titulo, partido.torneo)
        listOf(W * 0.27f to (partido.local to local), W * 0.73f to (partido.visitor to visitor)).forEach { (x, par) ->
            val (nombre, lista) = par
            equipo(context, c, nombre, x, 190f, 500f)
            val linea = pincel(context, 29f, BLANCO, centro = true)
            if (lista.nombres.isEmpty()) {
                val g = pincel(context, 28f, GRIS, centro = true)
                c.drawText("Sin plantilla registrada", x, g.base(300f), g)
            }
            lista.nombres.forEachIndexed { i, n ->
                val p = Paint(linea).ajustar(n, 480f)
                c.drawText(n, x, p.base(270f + i * 34f), p)
            }
            if (lista.mas > 0) {
                val g = pincel(context, 26f, GRIS, centro = true)
                c.drawText("y ${lista.mas} más", x, g.base(270f + lista.nombres.size * 34f + 4f), g)
            }
        }
        // Raya al centro entre los dos equipos
        c.drawRect(W / 2 - 1f, 200f, W / 2 + 1f, 680f, Paint().apply { color = 0x33FFFFFF })
        return bmp
    }

    /** Goles y tarjetas de cada equipo, con el marcador arriba. [estado]: lo último del partido en `en_vivo`. */
    fun resumen(context: Context, partido: PartidoElegido, estado: AvisosVideo.EstadoVivo?): Bitmap {
        val (bmp, c) = encabezado(context, PantallasVideo.Tablero.Resumen.titulo, partido.torneo)
        val gl = estado?.local?.goles ?: 0
        val gv = estado?.visitor?.goles ?: 0
        // Marcador grande al centro
        val caja = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = BLANCO }
        c.drawRoundRect(RectF(W / 2 - 110f, 195f, W / 2 + 110f, 285f), 16f, 16f, caja)
        val goles = pincel(context, 64f, NEGRO, centro = true)
        c.drawText("$gl - $gv", W / 2, goles.base(240f), goles)
        listOf(
            Triple(W * 0.25f, partido.local, estado?.local),
            Triple(W * 0.75f, partido.visitor, estado?.visitor),
        ).forEach { (x, nombre, eq) ->
            equipo(context, c, nombre, x, 200f, 420f)
            val lineas = PantallasVideo.resumen(eq)
            if (lineas.isEmpty()) {
                val g = pincel(context, 28f, GRIS, centro = true)
                c.drawText("Sin goles ni tarjetas", x, g.base(340f), g)
            }
            lineas.forEachIndexed { i, l ->
                val y = 320f + i * 62f
                val n = pincel(context, 32f, BLANCO, centro = true).ajustar(l.nombre, 440f)
                c.drawText(l.nombre, x, n.base(y), n)
                val color = when {
                    l.rojas > 0 -> ROJO
                    l.amarillas > 0 && l.goles == 0 -> AMARILLO
                    else -> GRIS
                }
                val d = pincel(context, 24f, color, centro = true).ajustar(l.detalle, 440f)
                c.drawText(l.detalle, x, d.base(y + 28f), d)
            }
        }
        return bmp
    }

    /** Tabla del torneo con los dos equipos del partido resaltados. */
    fun tabla(context: Context, partido: PartidoElegido, filas: List<PantallasVideo.FilaTabla>): Bitmap {
        val (bmp, c) = encabezado(context, PantallasVideo.Tablero.Tabla.titulo, partido.torneo)
        val izq = 200f
        val der = W - 200f
        val cols = listOf(der - 260f to "PJ", der - 140f to "DG", der - 20f to "PTS")
        val cabeza = pincel(context, 24f, GRIS)
        c.drawText("#", izq + 10f, cabeza.base(200f), cabeza)
        c.drawText("EQUIPO", izq + 80f, cabeza.base(200f), cabeza)
        cols.forEach { (x, t) -> c.drawText(t, x - cabeza.measureText(t), cabeza.base(200f), cabeza) }
        if (filas.isEmpty()) {
            val g = pincel(context, 30f, GRIS, centro = true)
            c.drawText("Todavía no hay partidos jugados", W / 2, g.base(380f), g)
        }
        filas.forEachIndexed { i, f ->
            val arriba = 225f + i * 56f
            val centro = arriba + 26f
            if (f.delPartido) {
                c.drawRoundRect(RectF(izq - 10f, arriba, der + 10f, arriba + 52f), 12f, 12f, Paint(Paint.ANTI_ALIAS_FLAG).apply { color = FILA_RESALTADA })
            }
            c.drawRoundRect(
                RectF(izq + 56f, arriba + 10f, izq + 64f, arriba + 42f), 4f, 4f,
                Paint(Paint.ANTI_ALIAS_FLAG).apply { color = MarcadorVideo.colorEquipo(f.nombre) },
            )
            val texto = pincel(context, 30f, BLANCO)
            c.drawText("${f.grupo}${f.lugar}", izq + 10f, texto.base(centro), texto)
            val nombre = Paint(texto).ajustar(f.nombre.uppercase(), der - izq - 420f)
            c.drawText(f.nombre.uppercase(), izq + 80f, nombre.base(centro), nombre)
            listOf("${f.pj}", PantallasVideo.diferencia(f.dg), "${f.pts}").zip(cols).forEach { (v, col) ->
                c.drawText(v, col.first - texto.measureText(v), texto.base(centro), texto)
            }
        }
        return bmp
    }

    /** La pantalla [t] del [partido] con los datos de su [torneo] y lo último de `en_vivo` ([estado]). */
    fun de(context: Context, t: PantallasVideo.Tablero, partido: PartidoElegido, torneo: Torneo?, estado: AvisosVideo.EstadoVivo?): Bitmap =
        when (t) {
            PantallasVideo.Tablero.Alineaciones -> alineaciones(
                context, partido, PantallasVideo.alineacion(torneo, partido.local), PantallasVideo.alineacion(torneo, partido.visitor),
            )
            PantallasVideo.Tablero.Resumen -> resumen(context, partido, estado)
            PantallasVideo.Tablero.Tabla -> tabla(context, partido, PantallasVideo.tabla(torneo, partido.local, partido.visitor))
            PantallasVideo.Tablero.Goleadores -> goleadores(context, partido, PantallasVideo.goleadores(torneo, partido.local, partido.visitor))
        }

    /** Goleadores del torneo: lugar, jugador con el color de su equipo, equipo y goles; los del partido resaltados. */
    fun goleadores(context: Context, partido: PartidoElegido, filas: List<PantallasVideo.Goleador>): Bitmap {
        val (bmp, c) = encabezado(context, PantallasVideo.Tablero.Goleadores.titulo, partido.torneo)
        val izq = 200f
        val der = W - 200f
        val columnaEquipo = izq + 520f
        val cabeza = pincel(context, 24f, GRIS)
        c.drawText("#", izq + 10f, cabeza.base(200f), cabeza)
        c.drawText("JUGADOR", izq + 80f, cabeza.base(200f), cabeza)
        c.drawText("EQUIPO", columnaEquipo, cabeza.base(200f), cabeza)
        c.drawText("GOLES", der - 20f - cabeza.measureText("GOLES"), cabeza.base(200f), cabeza)
        if (filas.isEmpty()) {
            val g = pincel(context, 30f, GRIS, centro = true)
            c.drawText("Todavía no hay goles en el torneo", W / 2, g.base(380f), g)
        }
        filas.forEachIndexed { i, f ->
            val arriba = 225f + i * 56f
            val centro = arriba + 26f
            if (f.delPartido) {
                c.drawRoundRect(RectF(izq - 10f, arriba, der + 10f, arriba + 52f), 12f, 12f, Paint(Paint.ANTI_ALIAS_FLAG).apply { color = FILA_RESALTADA })
            }
            c.drawRoundRect(
                RectF(izq + 56f, arriba + 10f, izq + 64f, arriba + 42f), 4f, 4f,
                Paint(Paint.ANTI_ALIAS_FLAG).apply { color = MarcadorVideo.colorEquipo(f.equipo) },
            )
            val texto = pincel(context, 30f, BLANCO)
            c.drawText("${f.lugar}", izq + 10f, texto.base(centro), texto)
            val nombre = Paint(texto).ajustar(f.nombre.uppercase(), columnaEquipo - izq - 100f)
            c.drawText(f.nombre.uppercase(), izq + 80f, nombre.base(centro), nombre)
            val equipo = pincel(context, 26f, GRIS).ajustar(f.equipo.uppercase(), der - columnaEquipo - 140f)
            c.drawText(f.equipo.uppercase(), columnaEquipo, equipo.base(centro), equipo)
            val goles = pincel(context, 34f, BLANCO)
            c.drawText("${f.goles}", der - 20f - goles.measureText("${f.goles}"), goles.base(centro), goles)
        }
        return bmp
    }

    /**
     * Letrero de la repetición, del tamaño de todo el video y transparente: «REPETICIÓN» arriba al centro (con
     * «CÁMARA LENTA» si va lenta) y «EN VIVO» encima de la pantallita de la cámara ([FiltroRepeticion]).
     */
    /** El letrero de arriba y, con [enVivo], la etiqueta «EN VIVO» sobre la pantallita (ya que llegó a la esquina). */
    fun letreroRepeticion(context: Context, lenta: Boolean, enVivo: Boolean = true): Bitmap {
        val bmp = Bitmap.createBitmap(ANCHO_ESPERA, ALTO_ESPERA, Bitmap.Config.ARGB_8888)
        val c = Canvas(bmp)
        val p = Paint(Paint.ANTI_ALIAS_FLAG)
        val texto = if (lenta) "REPETICIÓN · CÁMARA LENTA" else "REPETICIÓN"
        val t = pincel(context, 40f, BLANCO, centro = true)
        val ancho = t.measureText(texto) + 96f
        p.color = ROJO
        c.drawRoundRect(RectF(W / 2 - ancho / 2, 28f, W / 2 + ancho / 2, 92f), 32f, 32f, p)
        // Flecha de «otra vez»: un círculo abierto a la izquierda del texto
        val cx = W / 2 - ancho / 2 + 38f
        p.style = Paint.Style.STROKE
        p.strokeWidth = 5f
        p.color = BLANCO
        c.drawArc(RectF(cx - 13f, 47f, cx + 13f, 73f), 40f, 290f, false, p)
        p.style = Paint.Style.FILL
        c.drawText(texto, W / 2 + 14f, t.base(60f), t)
        if (!enVivo) return bmp

        // «EN VIVO» pegado arriba de la pantallita (sus medidas vienen en fracción con el origen abajo)
        val x = FiltroRepeticion.PANTALLITA_X * W
        val arriba = (1f - FiltroRepeticion.PANTALLITA_Y - FiltroRepeticion.PANTALLITA_LADO) * ALTO_ESPERA
        val v = pincel(context, 24f, BLANCO)
        val anchoVivo = v.measureText("EN VIVO") + 44f
        p.color = ROJO
        c.drawRoundRect(RectF(x, arriba - 44f, x + anchoVivo, arriba - 8f), 18f, 18f, p)
        p.color = BLANCO
        c.drawCircle(x + 16f, arriba - 26f, 6f, p)
        c.drawText("EN VIVO", x + 30f, v.base(arriba - 26f), v)
        return bmp
    }
}
