package com.blacklabs.cantera.admin.data

import java.io.ByteArrayOutputStream
import java.text.Normalizer

/**
 * Ticket de venta para la impresora térmica. Lógica espejo de `public/js/admin/tienda/ticket-calc.js`
 * (mismos casos en `TicketTest.kt` y `scripts/ticket.test.mjs`): si cambias uno, cambia el otro.
 *
 * [Ticket.lineas] arma los renglones (texto ya acomodado al ancho del papel) y [EscPos.ticket] los
 * convierte en bytes ESC/POS para mandarlos por Bluetooth. La web imprime los mismos renglones como HTML.
 */
data class TicketVenta(
    /** Id de la venta (`pos_ventas/{id}`): el folio son sus últimos 6 caracteres. */
    val ventaId: String,
    /** "2026-11-16T18:05:00" (hora local de la venta). */
    val fechaLocal: String,
    val cajero: String,
    /** Nombre del punto de venta; vacío si solo hay uno. */
    val punto: String = "",
    val items: List<ItemVenta>,
    /** "efectivo", "tarjeta" o "transferencia". */
    val metodo: String,
    val pagoConCent: Long? = null,
) {
    val totalCent get() = items.sumOf { it.subtotalCent }
    val cambioCent get() = pagoConCent?.let { (it - totalCent).coerceAtLeast(0) }
    val unidades get() = items.sumOf { it.cantidad }
}

/** Un renglón impreso. [grande] = doble de ancho y alto (cabe la mitad de columnas). */
data class LineaTicket(
    val texto: String,
    val centrado: Boolean = false,
    val negrita: Boolean = false,
    val grande: Boolean = false,
)

object Ticket {
    const val NEGOCIO = "LA CANTERA INDOOR"
    const val GRACIAS = "¡Gracias por tu compra!"

    /** Papel de 80 mm = 48 columnas; de 58 mm = 32 (letra normal, fuente A). */
    fun columnas(anchoMm: Int) = if (anchoMm <= 58) 32 else 48

    private val METODOS = mapOf("efectivo" to "Efectivo", "tarjeta" to "Tarjeta", "transferencia" to "Transferencia")

    /** Nombre del negocio: en grande si cabe (en 58 mm no cabe al doble de ancho). */
    private fun encabezado(columnas: Int) = LineaTicket(NEGOCIO, centrado = true, negrita = true, grande = NEGOCIO.length * 2 <= columnas)

    fun folio(ventaId: String) = ventaId.takeLast(6).uppercase()

    /** "2026-11-16T18:05:00" → "16/11/2026 18:05". */
    fun fecha(fechaLocal: String): String {
        if (fechaLocal.length < 16) return fechaLocal
        val (a, m, d) = fechaLocal.substring(0, 10).split("-")
        return "$d/$m/$a ${fechaLocal.substring(11, 16)}"
    }

    fun lineas(t: TicketVenta, columnas: Int): List<LineaTicket> = buildList {
        val sep = LineaTicket("-".repeat(columnas))
        add(encabezado(columnas))
        if (t.punto.isNotBlank()) add(LineaTicket(t.punto, centrado = true))
        add(sep)
        add(LineaTicket(renglon("Folio: ${folio(t.ventaId)}", fecha(t.fechaLocal), columnas).first()))
        envolver("Cajero: ${t.cajero}", columnas).forEach { add(LineaTicket(it)) }
        add(sep)
        t.items.forEach { i ->
            renglon("${i.cantidad} x ${i.nombre}", dinero(i.listaCent), columnas).forEach { add(LineaTicket(it)) }
            if (i.cantidad > 1) add(LineaTicket("    ${dinero(i.precioCent)} c/u"))
            if (i.promoCent > 0) renglon("  ${i.promo.ifEmpty { "Promoción" }}", "-${dinero(i.promoCent)}", columnas).forEach { add(LineaTicket(it)) }
        }
        add(sep)
        // Lo que se descontó con PIN (el resto del descuento de cada renglón es de su promoción, que va debajo de él)
        val manual = t.items.sumOf { it.descuentoCent - it.promoCent }
        if (manual > 0) {
            add(LineaTicket(renglon("Subtotal", dinero(t.totalCent + manual), columnas).first()))
            add(LineaTicket(renglon("Descuento", "-${dinero(manual)}", columnas).first()))
        }
        add(LineaTicket(renglon("TOTAL", dinero(t.totalCent), columnas / 2).first(), negrita = true, grande = true))
        add(LineaTicket(renglon("${t.unidades} piezas", METODOS[t.metodo] ?: t.metodo, columnas).first()))
        t.pagoConCent?.let { pago ->
            add(LineaTicket(renglon("Pagó con", dinero(pago), columnas).first()))
            add(LineaTicket(renglon("Cambio", dinero(t.cambioCent ?: 0), columnas).first(), negrita = true))
        }
        add(sep)
        add(LineaTicket(GRACIAS, centrado = true))
    }

    /** Ticket para probar la impresora: ancho, acentos y corte. */
    fun prueba(columnas: Int, fechaLocal: String): List<LineaTicket> = listOf(
        encabezado(columnas),
        LineaTicket("Prueba de impresora", centrado = true),
        LineaTicket(fecha(fechaLocal), centrado = true),
        LineaTicket("-".repeat(columnas)),
        LineaTicket(renglon("Papel", if (columnas <= 32) "58 mm" else "80 mm", columnas).first()),
        LineaTicket("Acentos: áéíóú ñ Ñ ¿? ¡!"),
        LineaTicket("1234567890".repeat(columnas / 10 + 1).take(columnas)),
        LineaTicket("-".repeat(columnas)),
        LineaTicket("Si lees todo bien, quedó lista.", centrado = true),
    )

    /**
     * [izq] a la izquierda y [der] a la derecha en [columnas]. Si no caben, [izq] se parte en varios
     * renglones y [der] va en el primero.
     */
    fun renglon(izq: String, der: String, columnas: Int): List<String> {
        val espacio = columnas - der.length - 1
        if (izq.length <= espacio) return listOf(izq + " ".repeat(columnas - izq.length - der.length) + der)
        if (espacio < 4) return listOf(izq.take(columnas)) + listOf(der.padStart(columnas))
        val primero = envolver(izq, espacio)
        val resto = envolver(primero.drop(1).joinToString(" "), columnas)
        return listOf(primero[0].padEnd(espacio) + " " + der) + resto.filter { it.isNotEmpty() }
    }

    /** Parte [texto] en renglones de máximo [columnas], por palabras (corta las que no caben). */
    fun envolver(texto: String, columnas: Int): List<String> {
        val renglones = mutableListOf<String>()
        var actual = ""
        texto.trim().split(Regex("\\s+")).filter { it.isNotEmpty() }.forEach { p0 ->
            var p = p0
            while (p.length > columnas) {
                if (actual.isNotEmpty()) { renglones += actual; actual = "" }
                renglones += p.take(columnas); p = p.drop(columnas)
            }
            actual = when {
                actual.isEmpty() -> p
                actual.length + 1 + p.length <= columnas -> "$actual $p"
                else -> { renglones += actual; p }
            }
        }
        if (actual.isNotEmpty() || renglones.isEmpty()) renglones += actual
        return renglones
    }
}

/** Comandos ESC/POS (estándar de las impresoras térmicas de tickets). Solo en la app: la web imprime HTML. */
object EscPos {
    private const val ESC = 0x1B
    private const val GS = 0x1D

    /** Letras del español en la página de códigos 850 (`ESC t 2`), que traen casi todas las impresoras. */
    private val CP850 = mapOf(
        'á' to 0xA0, 'é' to 0x82, 'í' to 0xA1, 'ó' to 0xA2, 'ú' to 0xA3, 'ñ' to 0xA4, 'Ñ' to 0xA5,
        'ü' to 0x81, 'Ü' to 0x9A, '¿' to 0xA8, '¡' to 0xAD, 'Á' to 0xB5, 'É' to 0x90, 'Í' to 0xD6,
        'Ó' to 0xE0, 'Ú' to 0xE9, '°' to 0xF8,
    )

    /** "Cañón ¿sí?" → "Canon ?si?": por si la impresora no tiene la página 850. */
    fun sinAcentos(texto: String): String =
        Normalizer.normalize(texto, Normalizer.Form.NFD).replace(Regex("\\p{Mn}+"), "").replace("¿", "").replace("¡", "")

    /** Texto a bytes: ASCII tal cual, acentos en CP850 (o sin acentos), lo demás como "?". */
    fun texto(texto: String, sinAcentos: Boolean): ByteArray {
        val s = if (sinAcentos) sinAcentos(texto) else texto
        return ByteArray(s.length) { i ->
            val c = s[i]
            when {
                c.code in 0x20..0x7E -> c.code.toByte()
                !sinAcentos && c in CP850 -> CP850.getValue(c).toByte()
                else -> sinAcentos(c.toString()).singleOrNull()?.takeIf { it.code in 0x20..0x7E }?.code?.toByte() ?: '?'.code.toByte()
            }
        }
    }

    /** Ticket completo: inicia, pone cada renglón con su estilo, avanza el papel y corta. */
    fun ticket(lineas: List<LineaTicket>, sinAcentos: Boolean = false, cortar: Boolean = true): ByteArray {
        val out = ByteArrayOutputStream()
        fun cmd(vararg b: Int) = b.forEach { out.write(it) }
        cmd(ESC, '@'.code) // reinicia la impresora
        if (!sinAcentos) cmd(ESC, 't'.code, 2) // página de códigos 850 (Multilingual Latin I)
        lineas.forEach { l ->
            cmd(ESC, 'a'.code, if (l.centrado) 1 else 0)
            cmd(ESC, 'E'.code, if (l.negrita) 1 else 0)
            cmd(GS, '!'.code, if (l.grande) 0x11 else 0x00)
            out.write(texto(l.texto, sinAcentos))
            cmd(0x0A)
        }
        cmd(ESC, 'a'.code, 0); cmd(ESC, 'E'.code, 0); cmd(GS, '!'.code, 0)
        cmd(ESC, 'd'.code, 4) // avanza 4 renglones para que el corte no se coma el final
        if (cortar) cmd(GS, 'V'.code, 66, 0) // corte parcial
        return out.toByteArray()
    }
}

/** Resultado de [PosRepository.registrarVenta]: id de `pos_ventas/{id}` y si el servidor ya la confirmó. */
data class VentaRegistrada(val id: String, val confirmada: Boolean)

/** Ticket de una venta recién cobrada en la caja. */
fun VentaNueva.ticket(ventaId: String, punto: String = puntoNombre) = TicketVenta(
    ventaId = ventaId,
    fechaLocal = momento.withNano(0).toString(),
    cajero = cajeroNombre,
    punto = punto,
    items = items,
    metodo = metodo.value,
    pagoConCent = pagoConCent,
)
