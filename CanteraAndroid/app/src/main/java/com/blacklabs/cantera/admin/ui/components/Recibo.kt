package com.blacklabs.cantera.admin.ui.components

import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.RectF
import android.graphics.Typeface
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import com.blacklabs.cantera.admin.R
import com.blacklabs.cantera.admin.data.Cobro
import com.blacklabs.cantera.admin.data.MetodoPago
import com.blacklabs.cantera.admin.data.TipoCobro
import com.blacklabs.cantera.admin.data.dinero
import java.io.File
import java.time.LocalDate
import java.time.format.DateTimeFormatter
import java.util.Locale

/**
 * Recibo de pago para compartir por WhatsApp (imagen PNG). Se dibuja en el dispositivo, no se sube a
 * ningún lado: se guarda en la caché y se comparte con FileProvider (`xml/archivos_compartidos.xml`).
 */
data class Recibo(
    val folio: String,
    /** "2026-11-06". */
    val dia: String,
    val hora: String,
    val deQuien: String,
    val concepto: String,
    /** Renglón extra: torneo, renta, mes de la escuelita… */
    val detalle: String,
    val montoCent: Long,
    val metodo: String,
    /** "Saldo pendiente: $300.00" o null. */
    val saldo: String? = null,
    val recibio: String,
)

fun Cobro.recibo(saldoCent: Long? = null) = Recibo(
    folio = folio,
    dia = dia,
    hora = hora,
    deQuien = deQuien,
    concepto = concepto.label,
    detalle = when (tipo) {
        TipoCobro.Equipo -> torneoNombre
        TipoCobro.Renta -> "Renta del ${fechaRecibo(rentaFecha)}"
        TipoCobro.Padel -> "Pádel del ${fechaRecibo(rentaFecha)}" +
            com.blacklabs.cantera.admin.domain.Padel.horaYCancha(padelId).let { if (it.isEmpty()) "" else " · $it" }
    },
    montoCent = montoCent,
    metodo = MetodoPago.etiqueta(metodo),
    saldo = saldoCent?.let { if (it > 0) "Saldo pendiente: ${dinero(it)}" else "Cuenta al corriente" },
    recibio = registradoNombre,
)

private val ES = Locale.forLanguageTag("es-MX")

private fun fechaRecibo(dia: String) = runCatching {
    LocalDate.parse(dia).format(DateTimeFormatter.ofPattern("d 'de' MMMM 'de' yyyy", ES))
}.getOrDefault(dia)

/** Dibuja el recibo y abre "Compartir" (WhatsApp, correo, guardar…). */
fun compartirRecibo(context: Context, r: Recibo) {
    val archivo = File(File(context.cacheDir, "recibos").apply { mkdirs() }, "recibo-${r.folio}.png")
    archivo.outputStream().use { dibujar(context, r).compress(Bitmap.CompressFormat.PNG, 100, it) }
    val uri = FileProvider.getUriForFile(context, "${context.packageName}.archivos", archivo)
    val envio = Intent(Intent.ACTION_SEND)
        .setType("image/png")
        .putExtra(Intent.EXTRA_STREAM, uri)
        .putExtra(Intent.EXTRA_TEXT, "Recibo ${r.folio} · ${r.concepto} · ${dinero(r.montoCent)} · La Cantera Indoor")
        .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
    context.startActivity(Intent.createChooser(envio, "Compartir recibo"))
}

private const val ANCHO = 1080
private const val ALTO = 1400
private const val ROJO = 0xFFD22A2D.toInt()
private const val TINTA = 0xFF171717.toInt()
private const val GRIS = 0xFF737170.toInt()
private const val LINEA = 0xFFE7E4E2.toInt()

private fun dibujar(context: Context, r: Recibo): Bitmap {
    val bmp = Bitmap.createBitmap(ANCHO, ALTO, Bitmap.Config.ARGB_8888)
    val c = Canvas(bmp)
    c.drawColor(android.graphics.Color.WHITE)

    // Franja roja con el logo y el nombre
    val franja = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = ROJO }
    c.drawRect(0f, 0f, ANCHO.toFloat(), 260f, franja)
    ContextCompat.getDrawable(context, R.drawable.logo_cantera)?.let { logo ->
        logo.setBounds(64, 50, 224, 210)
        logo.draw(c)
    }
    val blanco = texto(56f, android.graphics.Color.WHITE, negrita = true)
    c.drawText("LA CANTERA INDOOR", 260f, 130f, blanco)
    c.drawText("Recibo de pago", 260f, 195f, texto(40f, android.graphics.Color.WHITE))

    var y = 350f
    c.drawText("Folio ${r.folio}", 64f, y, texto(36f, GRIS))
    val fecha = "${fechaRecibo(r.dia)}${if (r.hora.isNotBlank()) " · ${r.hora}" else ""}"
    c.drawText(fecha, (ANCHO - 64).toFloat(), y, texto(36f, GRIS).apply { textAlign = Paint.Align.RIGHT })

    y += 110f
    c.drawText("Recibimos de", 64f, y, texto(34f, GRIS))
    y += 72f
    c.drawText(recortar(r.deQuien, 30), 64f, y, texto(60f, TINTA, negrita = true))

    y += 110f
    c.drawText("Concepto", 64f, y, texto(34f, GRIS))
    y += 64f
    c.drawText(recortar(r.concepto, 38), 64f, y, texto(46f, TINTA))
    if (r.detalle.isNotBlank()) {
        y += 58f
        c.drawText(recortar(r.detalle, 44), 64f, y, texto(38f, GRIS))
    }

    // Monto en una caja
    y += 80f
    val caja = RectF(64f, y, (ANCHO - 64).toFloat(), y + 220f)
    c.drawRoundRect(caja, 36f, 36f, Paint(Paint.ANTI_ALIAS_FLAG).apply { color = 0xFFFDE3E3.toInt() })
    c.drawText("Monto", 112f, y + 70f, texto(34f, GRIS))
    c.drawText(dinero(r.montoCent), 112f, y + 170f, texto(92f, ROJO, negrita = true))
    c.drawText(r.metodo, (ANCHO - 112).toFloat(), y + 170f, texto(40f, TINTA).apply { textAlign = Paint.Align.RIGHT })

    y += 300f
    r.saldo?.let {
        c.drawText(it, 64f, y, texto(44f, TINTA, negrita = true))
        y += 80f
    }
    c.drawLine(64f, y, (ANCHO - 64).toFloat(), y, Paint().apply { color = LINEA; strokeWidth = 3f })
    y += 60f
    c.drawText("Recibió: ${recortar(r.recibio, 40)}", 64f, y, texto(34f, GRIS))
    c.drawText("Gracias por tu pago", 64f, (ALTO - 70).toFloat(), texto(34f, GRIS))
    return bmp
}

private fun texto(tam: Float, color: Int, negrita: Boolean = false) = Paint(Paint.ANTI_ALIAS_FLAG).apply {
    textSize = tam
    this.color = color
    typeface = Typeface.create(Typeface.SANS_SERIF, if (negrita) Typeface.BOLD else Typeface.NORMAL)
}

private fun recortar(t: String, max: Int) = if (t.length <= max) t else t.take(max - 1) + "…"
