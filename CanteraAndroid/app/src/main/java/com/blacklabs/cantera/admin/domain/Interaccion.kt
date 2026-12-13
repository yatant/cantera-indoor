package com.blacklabs.cantera.admin.domain

import java.text.Normalizer
import java.time.LocalDate
import java.time.temporal.ChronoUnit

/**
 * Reglas puras de interacción (resaltar búsquedas, «Hoy/Ayer», cuánto falta, nombres repetidos o pegados).
 * Espejo del panel web: public/js/admin/comun/interaccion.js (mismos casos en InteraccionTest.kt y
 * scripts/interaccion.test.mjs).
 */
object Interaccion {
    /** Tramo de texto; [si] es true si coincide con la búsqueda. */
    data class Tramo(val t: String, val si: Boolean)

    private fun letra(c: String): String =
        Normalizer.normalize(c, Normalizer.Form.NFD).replace(Regex("\\p{M}"), "").lowercase()

    /**
     * Parte [texto] en tramos para resaltar lo que coincide con [busqueda], sin importar acentos ni mayúsculas.
     * Sin búsqueda, un solo tramo sin resaltar.
     */
    fun tramosCoincidencia(texto: String?, busqueda: String?): List<Tramo> {
        val t = texto.orEmpty()
        val q = busqueda.orEmpty().trim().codePoints().toArray().joinToString("") { letra(String(Character.toChars(it))) }
        if (t.isEmpty()) return emptyList()
        if (q.isEmpty()) return listOf(Tramo(t, false))
        val norm = StringBuilder()
        val origen = ArrayList<Int>()
        var pos = 0
        while (pos < t.length) {
            val cp = t.codePointAt(pos)
            val largo = Character.charCount(cp)
            val n = letra(t.substring(pos, pos + largo))
            for (k in n.indices) { norm.append(n[k]); origen.add(pos) }
            pos += largo
        }
        val tramos = mutableListOf<Tramo>()
        var desde = 0
        var i = norm.indexOf(q)
        while (i != -1) {
            val ini = origen[i]
            val ultimo = origen[i + q.length - 1]
            val fin = ultimo + Character.charCount(t.codePointAt(ultimo))
            if (ini > desde) tramos.add(Tramo(t.substring(desde, ini), false))
            tramos.add(Tramo(t.substring(ini, fin), true))
            desde = fin
            i = norm.indexOf(q, i + q.length)
        }
        if (desde < t.length) tramos.add(Tramo(t.substring(desde), false))
        return tramos
    }

    /** "Hoy", "Ayer" o "Mañana" si [dia] ("AAAA-MM-DD") cae cerca de [hoy]; si no, null. */
    fun diaRelativo(dia: String?, hoy: String?): String? {
        val d = runCatching { LocalDate.parse(dia.orEmpty().take(10)) }.getOrNull() ?: return null
        val h = runCatching { LocalDate.parse(hoy.orEmpty().take(10)) }.getOrNull() ?: return null
        return when (ChronoUnit.DAYS.between(h, d)) {
            0L -> "Hoy"
            -1L -> "Ayer"
            1L -> "Mañana"
            else -> null
        }
    }

    /** "en 5 min", "en 2 h", "en 1 h 30 min", "Ahora"; null si ya pasó o falta un día o más. */
    fun faltaPara(minutos: Long): String? {
        if (minutos < 0 || minutos >= 24 * 60) return null
        if (minutos == 0L) return "Ahora"
        if (minutos < 60) return "en $minutos min"
        val h = minutos / 60
        val r = minutos % 60
        return if (r != 0L) "en $h h $r min" else "en $h h"
    }

    /** ¿Mostrar el indicador de carga? Solo después de [retrasoMs], para que una carga rápida no parpadee. */
    fun mostrarCarga(cargando: Boolean, transcurridoMs: Long, retrasoMs: Long = 300): Boolean =
        cargando && transcurridoMs >= retrasoMs

    private fun clave(s: String): String =
        s.trim().replace(Regex("\\s+"), " ").codePoints().toArray().joinToString("") { letra(String(Character.toChars(it))) }

    /** Nombres repetidos (sin importar acentos, mayúsculas ni espacios de más) entre [nuevos] y [existentes]. */
    fun repetidos(nuevos: List<String>, existentes: List<String> = emptyList()): List<String> {
        val vistos = existentes.map(::clave).toMutableSet()
        val rep = mutableListOf<String>()
        for (n in nuevos) {
            val k = clave(n)
            if (k.isEmpty()) continue
            if (k in vistos) rep.add(n.trim())
            vistos.add(k)
        }
        return rep
    }

    /** Nombres pegados de una lista (uno por renglón, o separados por coma o punto y coma), limpios y sin vacíos. */
    fun nombresPegados(texto: String?): List<String> = texto.orEmpty().split(Regex("[\\n,;]+"))
        .map { it.replace(Regex("^\\s*(\\d+[.)-]|[-•*])\\s*"), "").trim().replace(Regex("\\s+"), " ") }
        .filter { it.isNotEmpty() }

    /**
     * ¿El día [dia] ("2026-12-11") cae en el [rango] contado hasta [hoy]? "hoy", "semana" (desde el lunes) o
     * cualquier otro valor ("mes": sin filtro). Para los atajos de fecha de los historiales. Espejo de enRango().
     */
    fun enRango(dia: String?, rango: String, hoy: String): Boolean {
        if (dia.isNullOrEmpty()) return false
        return when (rango) {
            "hoy" -> dia == hoy
            "semana" -> {
                val h = java.time.LocalDate.parse(hoy)
                val lunes = h.minusDays((h.dayOfWeek.value - 1).toLong()).toString()
                dia >= lunes && dia <= hoy
            }
            else -> true
        }
    }

    // ---------- Accesibilidad (espejo de comun/interaccion.js) ----------

    /** Lo que dice TalkBack en un botón que suma 1 (gol o falta): «Sumar gol a JUAN. Lleva 2». Espejo de etiquetaSumar(). */
    fun etiquetaSumar(que: String, nombre: String?, lleva: Int): String =
        "Sumar $que a ${nombre?.trim()?.ifEmpty { null } ?: "jugador"}. Lleva $lleva"

    /** Tarjetas en palabras para no depender del color: «1 amarilla», «2 amarillas y roja». Espejo de textoTarjetas(). */
    fun textoTarjetas(amarillas: Int, rojas: Int): String = buildList {
        if (amarillas > 0) add("$amarillas ${if (amarillas == 1) "amarilla" else "amarillas"}")
        if (rojas > 0) add("roja")
    }.joinToString(" y ")
}
