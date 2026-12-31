package com.blacklabs.cantera.admin.ui.jornada

import android.content.ActivityNotFoundException
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.RectF
import android.graphics.Typeface
import android.widget.Toast
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import com.blacklabs.cantera.admin.R
import com.blacklabs.cantera.admin.data.Horarios
import com.blacklabs.cantera.admin.data.PartidoSemana
import com.blacklabs.cantera.admin.domain.AgendaRentas
import java.io.File
import java.time.LocalDate
import java.time.format.TextStyle
import java.util.Locale

/**
 * Jornada para compartir en Facebook (o WhatsApp): una imagen tipo póster y el texto para la publicación.
 * Facebook no deja que otra app ponga el texto de la publicación, así que el texto se copia al portapapeles
 * para pegarlo y la imagen se manda a Facebook. Mismo formato que public/js/admin/jornada/compartir.js.
 */
object JornadaCompartir {
    const val SITIO = "https://cantera-indoor.web.app"
    private val ES = Locale.forLanguageTag("es-MX")

    data class Partido(val hora: String, val local: String, val visitor: String, val torneo: String)
    data class Dia(val dia: String, val fecha: LocalDate, val partidos: List<Partido>)
    data class Datos(val dias: List<Dia>, val torneos: List<String>) {
        val total get() = dias.sumOf { it.partidos.size }
    }

    /** Partidos agrupados por día y en orden de hora; solo los días con partidos. */
    fun porDia(partidos: Collection<PartidoSemana>, domingo: LocalDate): Datos {
        val dias = (listOf(Horarios.DOMINGO) + Horarios.dias).mapNotNull { dia ->
            val del = partidos.filter { it.dia == dia }
                .map { Partido(it.hora, it.local, it.visitor ?: POR_DEFINIR, it.nombreTorneo) }
                .sortedBy { it.hora }
            if (del.isEmpty()) null else Dia(dia, AgendaRentas.fechaDelDia(domingo, dia), del)
        }
        return Datos(dias, partidos.map { it.nombreTorneo }.filter { it.isNotBlank() }.distinct())
    }

    /** "15:50" → "3:50 pm" (más claro para el público). */
    fun hora12(h: String): String {
        val (hh, mm) = h.split(":").map { it.toIntOrNull() ?: 0 }
        return "${if (hh % 12 == 0) 12 else hh % 12}:${mm.toString().padStart(2, '0')} ${if (hh < 12) "am" else "pm"}"
    }

    private fun mes(f: LocalDate) = f.month.getDisplayName(TextStyle.FULL, ES)
    private fun mesCorto(f: LocalDate) = f.month.getDisplayName(TextStyle.SHORT, ES).replace(".", "")
    private fun diaSemana(f: LocalDate) = f.dayOfWeek.getDisplayName(TextStyle.FULL, ES)

    /** "Del lunes 9 al sábado 14 de noviembre". */
    private fun rango(dias: List<Dia>): String {
        val a = dias.first().fecha
        val b = dias.last().fecha
        return when {
            a == b -> "${diaSemana(a).replaceFirstChar { it.uppercase() }} ${a.dayOfMonth} de ${mes(a)}"
            a.month == b.month -> "Del ${diaSemana(a)} ${a.dayOfMonth} al ${diaSemana(b)} ${b.dayOfMonth} de ${mes(b)}"
            else -> "Del ${diaSemana(a)} ${a.dayOfMonth} de ${mes(a)} al ${diaSemana(b)} ${b.dayOfMonth} de ${mes(b)}"
        }
    }

    /** Texto para la publicación. Con un solo torneo, el torneo va arriba; con varios, en cada partido. */
    fun texto(datos: Datos, nombreCancha: String): String = buildString {
        val varios = datos.torneos.size > 1
        appendLine("⚽ JORNADA DE LA SEMANA · $nombreCancha")
        if (datos.torneos.size == 1) appendLine("🏆 ${datos.torneos.first()}")
        appendLine(rango(datos.dias))
        appendLine()
        datos.dias.forEach { d ->
            appendLine("📅 ${d.dia.uppercase(ES)} ${d.fecha.dayOfMonth} DE ${mes(d.fecha).uppercase(ES)}")
            d.partidos.forEach { p ->
                appendLine("${hora12(p.hora)} · ${p.local} vs ${p.visitor}${if (varios && p.torneo.isNotBlank()) " (${p.torneo})" else ""}")
            }
            appendLine()
        }
        appendLine("📍 La Cantera Indoor")
        append("Tabla, resultados y partidos en vivo: $SITIO")
    }

    /**
     * Copia el texto, dibuja una imagen por día y las manda juntas a Facebook (o abre «Compartir» si no
     * está instalado). Una por día para que en Facebook cada día se vea completo, como álbum.
     */
    fun compartir(context: Context, datos: Datos, nombreCancha: String, semanaId: String) {
        val texto = texto(datos, nombreCancha)
        context.getSystemService(ClipboardManager::class.java)
            ?.setPrimaryClip(ClipData.newPlainText("Jornada", texto))
        Toast.makeText(context, "Texto copiado: pégalo en la publicación", Toast.LENGTH_LONG).show()

        val carpeta = File(context.cacheDir, "recibos").apply { mkdirs() }
        carpeta.listFiles { f -> f.name.startsWith("jornada-") }?.forEach { it.delete() }  // las de la vez anterior
        val semana = "${datos.dias.first().fecha.dayOfMonth} ${mesCorto(datos.dias.first().fecha)} – " +
            "${datos.dias.last().fecha.dayOfMonth} ${mesCorto(datos.dias.last().fecha)}"
        val uris = ArrayList(datos.dias.mapIndexed { i, d ->
            val archivo = File(carpeta, "jornada-$semanaId-${i + 1}.png")
            val bmp = dibujar(context, datos.copy(dias = listOf(d)), nombreCancha, semana)
            archivo.outputStream().use { bmp.compress(Bitmap.CompressFormat.PNG, 100, it) }
            bmp.recycle()
            FileProvider.getUriForFile(context, "${context.packageName}.archivos", archivo)
        })
        val envio = (if (uris.size == 1) Intent(Intent.ACTION_SEND).putExtra(Intent.EXTRA_STREAM, uris.first())
            else Intent(Intent.ACTION_SEND_MULTIPLE).putParcelableArrayListExtra(Intent.EXTRA_STREAM, uris))
            .setType("image/png")
            .putExtra(Intent.EXTRA_TEXT, texto)
            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        try {
            context.startActivity(Intent(envio).setPackage(FACEBOOK))
        } catch (_: ActivityNotFoundException) {
            context.startActivity(Intent.createChooser(envio, "Compartir jornada"))
        }
    }

    // ---------- Imagen ----------

    private const val POR_DEFINIR = "Por definir"
    private const val FACEBOOK = "com.facebook.katana"
    private const val ANCHO = 1080
    private const val M = 64f
    private const val FONDO = 0xFF0D0D0E.toInt()
    private const val FILA = 0xFF17171A.toInt()
    private const val FILA_ALT = 0xFF121214.toInt()
    private const val ROJO = 0xFFD22A2D.toInt()
    private const val BLANCO = 0xFFFFFFFF.toInt()
    private const val GRIS = 0xFFA3A09D.toInt()
    private const val TENUE = 0xFF6F6C69.toInt()
    private const val LINEA = 0xFF26262A.toInt()

    private val condensada by lazy { Typeface.create("sans-serif-condensed", Typeface.BOLD_ITALIC) }
    private val condensadaNormal by lazy { Typeface.create("sans-serif-condensed", Typeface.BOLD) }

    private fun pincel(tam: Float, color: Int, tipo: Typeface = Typeface.DEFAULT_BOLD, alinear: Paint.Align = Paint.Align.LEFT) =
        Paint(Paint.ANTI_ALIAS_FLAG).apply { textSize = tam; this.color = color; typeface = tipo; textAlign = alinear }

    /** Escribe [t] achicando la letra hasta [min] para que quepa en [ancho]; si no cabe, lo corta con «…». */
    private fun Canvas.ajustado(t: String, x: Float, y: Float, ancho: Float, p: Paint, min: Float) {
        while (p.textSize > min && p.measureText(t) > ancho) p.textSize -= 2f
        var r = t
        while (r.length > 1 && p.measureText(r) > ancho) r = r.dropLast(2) + "…"
        drawText(r, x, y, p)
    }

    private fun dibujar(context: Context, datos: Datos, nombreCancha: String, semana: String): Bitmap {
        val varios = datos.torneos.size > 1
        val enc = 330f; val dia = 90f; val sep = 24f; val pie = 190f
        val x = M + 230f
        val anchoEq = ANCHO - M - 28f - x
        // Cada partido en un renglón si cabe con letra de 32 o más; si no, local arriba y «vs visitante» abajo
        fun tamUnaLinea(p: Partido): Float {
            var t = 38f
            while (t >= 32f) {
                val a = pincel(t, BLANCO).run { measureText(p.local) + measureText(p.visitor) } +
                    pincel(t * .8f, TENUE, Typeface.DEFAULT).measureText("  vs  ")
                if (a <= anchoEq) return t
                t -= 2f
            }
            return 0f
        }
        val tams = datos.dias.associateWith { d -> d.partidos.map(::tamUnaLinea) }
        fun altoDe(p: Partido, tam: Float) = (if (tam > 0f) 80f else 124f) + if (varios && p.torneo.isNotBlank()) 34f else 0f
        val alto = enc + pie + datos.dias.sumOf { d ->
            (dia + sep + d.partidos.indices.sumOf { altoDe(d.partidos[it], tams.getValue(d)[it]).toDouble() }).toDouble()
        }.toFloat()

        val bmp = Bitmap.createBitmap(ANCHO, alto.toInt(), Bitmap.Config.ARGB_8888)
        val c = Canvas(bmp)
        c.drawColor(FONDO)
        val relleno = Paint(Paint.ANTI_ALIAS_FLAG)

        // Encabezado: logo, JORNADA, cancha · fechas y torneo
        relleno.color = ROJO
        c.drawRect(0f, 0f, ANCHO.toFloat(), 14f, relleno)
        ContextCompat.getDrawable(context, R.drawable.logo_cantera)?.let { it.setBounds(M.toInt(), 62, M.toInt() + 150, 212); it.draw(c) }
        val xT = M + 180f
        c.drawText("JORNADA", xT, 168f, pincel(118f, BLANCO, condensada))
        c.ajustado(
            "$nombreCancha · $semana".uppercase(ES),
            xT, 222f, ANCHO - xT - M, pincel(44f, ROJO, condensada), 28f,
        )
        c.ajustado(
            if (datos.torneos.size == 1) datos.torneos.first() else "${datos.torneos.size} torneos · La Cantera Indoor",
            M, 290f, ANCHO - 2 * M, pincel(34f, GRIS), 26f,
        )

        var y = enc
        datos.dias.forEach { d ->
            // Día: barra roja con el nombre y la fecha
            relleno.color = ROJO
            c.drawRoundRect(RectF(M, y, ANCHO - M, y + dia - 16f), 14f, 14f, relleno)
            c.drawText("${d.dia.uppercase(ES)} ${d.fecha.dayOfMonth} ${mes(d.fecha).uppercase(ES)}", M + 28f, y + 53f, pincel(46f, BLANCO, condensada))
            c.drawText(
                if (d.partidos.size == 1) "1 PARTIDO" else "${d.partidos.size} PARTIDOS",
                ANCHO - M - 28f, y + 51f, pincel(32f, BLANCO, condensadaNormal, Paint.Align.RIGHT),
            )
            y += dia
            d.partidos.forEachIndexed { i, p ->
                val tam = tams.getValue(d)[i]
                val altoFila = altoDe(p, tam)
                relleno.color = if (i % 2 == 1) FILA_ALT else FILA
                c.drawRect(M, y - 4f, ANCHO - M, y + altoFila - 10f, relleno)
                val base = y + 50f
                c.drawText(hora12(p.hora).uppercase(ES), M + 28f, base, pincel(42f, BLANCO, condensadaNormal))
                val colorVis = if (p.visitor == POR_DEFINIR) GRIS else BLANCO
                var yTorneo = base + 38f
                if (tam > 0f) {
                    var xx = x
                    val eq = pincel(tam, BLANCO)
                    c.drawText(p.local, xx, base, eq); xx += eq.measureText(p.local)
                    val vs = pincel(tam * .8f, TENUE, Typeface.DEFAULT)
                    c.drawText("  vs  ", xx, base, vs); xx += vs.measureText("  vs  ")
                    c.drawText(p.visitor, xx, base, pincel(tam, colorVis))
                } else {
                    c.ajustado(p.local, x, base, anchoEq, pincel(36f, BLANCO), 30f)
                    val vs = pincel(29f, TENUE, Typeface.DEFAULT)
                    c.drawText("vs ", x, base + 44f, vs)
                    val w = vs.measureText("vs ")
                    c.ajustado(p.visitor, x + w, base + 44f, anchoEq - w, pincel(36f, colorVis), 30f)
                    yTorneo = base + 82f
                }
                if (varios && p.torneo.isNotBlank()) c.ajustado(p.torneo, x, yTorneo, anchoEq, pincel(26f, GRIS, Typeface.DEFAULT), 22f)
                y += altoFila
            }
            y += sep
        }

        // Pie: dónde ver tabla y resultados
        relleno.color = LINEA
        c.drawRect(M, y + 10f, ANCHO - M, y + 12f, relleno)
        c.drawText("LA CANTERA INDOOR", ANCHO / 2f, y + 88f, pincel(52f, BLANCO, condensada, Paint.Align.CENTER))
        c.drawText(
            "Tabla, resultados y partidos en vivo · ${SITIO.removePrefix("https://")}",
            ANCHO / 2f, y + 140f, pincel(30f, GRIS, Typeface.DEFAULT, Paint.Align.CENTER),
        )
        return bmp
    }
}
