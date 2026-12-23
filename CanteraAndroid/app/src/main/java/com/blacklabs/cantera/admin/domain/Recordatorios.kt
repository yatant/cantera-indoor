package com.blacklabs.cantera.admin.domain

import java.time.LocalDate

/**
 * Mensajes de recordatorio para WhatsApp (rentas de cancha y escuelita). Sin lecturas: usan lo que la
 * pantalla ya tiene (la renta y sus cobros; los meses que debe un alumno). Igual que
 * `admin/comun/recordatorios.js` del panel (mismos casos en RecordatoriosTest.kt y recordatorios.test.mjs).
 */
object Recordatorios {

    private val DIAS = listOf("lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo")
    private val MESES = listOf("enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre")

    /** "2026-12-21" → "lunes 21 de diciembre" (sin depender del idioma del teléfono). */
    fun fechaLarga(iso: String): String = runCatching {
        val f = LocalDate.parse(iso)
        "${DIAS[f.dayOfWeek.value - 1]} ${f.dayOfMonth} de ${MESES[f.monthValue - 1]}"
    }.getOrDefault(iso)

    /** "2026-10" → "octubre"; si es de otro año que [anioRef], "octubre 2025". */
    fun nombreMesCorto(mes: String, anioRef: Int): String {
        val partes = mes.split("-")
        val a = partes.getOrNull(0)?.toIntOrNull() ?: return mes
        val m = partes.getOrNull(1)?.toIntOrNull()?.takeIf { it in 1..12 } ?: return mes
        return if (a == anioRef) MESES[m - 1] else "${MESES[m - 1]} $a"
    }

    /** 125000 → "$1,250"; 125050 → "$1,250.50". */
    fun pesos(cent: Long): String {
        val c = kotlin.math.abs(cent)
        val entero = (c / 100).toString().reversed().chunked(3).joinToString(",").reversed()
        val dec = c % 100
        return "${if (cent < 0) "-" else ""}\$$entero${if (dec != 0L) "." + dec.toString().padStart(2, '0') else ""}"
    }

    /**
     * Enlace a WhatsApp con el mensaje ya escrito, o null si no hay teléfono. Con 10 dígitos se le pone
     * la lada de México (igual que enlaceWhatsApp del panel).
     */
    fun enlaceWhatsApp(telefono: String, texto: String): String? {
        val d = com.blacklabs.cantera.admin.data.Contacto.limpiarTelefono(telefono)
        if (d.isEmpty()) return null
        return "https://wa.me/52$d?text=" + java.net.URLEncoder.encode(texto, "UTF-8").replace("+", "%20")
    }

    private fun lista(xs: List<String>) = if (xs.size <= 1) xs.firstOrNull().orEmpty() else "${xs.dropLast(1).joinToString(", ")} y ${xs.last()}"

    private fun primerNombre(t: String) = t.trim().split(Regex("\\s+")).firstOrNull().orEmpty()

    /** Recordatorio de una renta de cancha. Si queda saldo lo dice; si ya está pagada, también. */
    fun mensajeRenta(cliente: String, canchaNombre: String, fecha: String, inicio: String, fin: String, precioCent: Long, pagadoCent: Long): String {
        val nombre = primerNombre(cliente)
        val falta = (precioCent - pagadoCent).coerceAtLeast(0)
        val pago = when {
            precioCent == 0L -> ""
            falta > 0 && pagadoCent > 0 -> " Llevas ${pesos(pagadoCent)} pagados; quedan ${pesos(falta)}."
            falta > 0 -> " El total es ${pesos(falta)}."
            else -> " Ya está pagada."
        }
        val hola = if (nombre.isBlank()) "Hola" else "Hola $nombre"
        return "$hola, te recordamos tu renta en La Cantera Indoor: $canchaNombre, ${fechaLarga(fecha)} de $inicio a $fin.$pago ¡Te esperamos!"
    }

    /**
     * Recordatorio de pago de la escuelita al tutor. [debe]: meses vencidos ("2026-10", …) como los da
     * Cobranza.mesesQueDebe. [cuotaCent]: la cuota mensual (0 = no se dice el total). [anio]: el año actual.
     * Sin meses vencidos queda el saludo de siempre.
     */
    fun mensajeEscuela(alumno: String, tutor: String, debe: List<String>, cuotaCent: Long, anio: Int): String {
        val nombre = primerNombre(tutor)
        val saludo = "${if (nombre.isBlank()) "Hola" else "Hola $nombre"}, le escribimos de la escuelita de La Cantera sobre $alumno"
        if (debe.isEmpty()) return "$saludo."
        val meses = debe.sorted().map { nombreMesCorto(it, anio) }
        val n = debe.size
        val total = if (cuotaCent > 0) " (${pesos(cuotaCent * n)} en total)" else ""
        val cuantos = if (n == 1) " el mes de" else " $n meses:"
        return "$saludo: tiene pendiente$cuantos ${lista(meses)}$total. Si ya pagó, por favor ignore este mensaje. ¡Gracias!"
    }
}
