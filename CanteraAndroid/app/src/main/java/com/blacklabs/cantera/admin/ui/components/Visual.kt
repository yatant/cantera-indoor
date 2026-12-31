package com.blacklabs.cantera.admin.ui.components

import java.text.Normalizer

/**
 * Lógica de las piezas visuales (escudos, avatares, saludo, rol y tema), sin Compose para poder probarla.
 * Espejo del panel web: public/js/admin/comun/visual.js (mismos casos en VisualTest.kt y scripts/visual.test.mjs).
 */
object Visual {
    /** Mismos 16 colores que la web (PALETA_EQUIPOS en public-index/portada.js), en 0xRRGGBB. */
    val PALETA_EQUIPOS = longArrayOf(
        0xe11d48, 0x2563eb, 0x16a34a, 0xd97706, 0x7c3aed, 0x0891b2, 0xdb2777, 0x65a30d,
        0xea580c, 0x4f46e5, 0x0d9488, 0xc026d3, 0xca8a04, 0xdc2626, 0x0284c7, 0x9333ea,
    )
    const val GRIS = 0x737373L

    /** Igual que `normalizar` de la web: sin acentos, minúsculas, un solo espacio y sin orillas. */
    private fun normalizar(texto: String): String =
        Normalizer.normalize(texto, Normalizer.Form.NFD)
            .replace(Regex("[\\u0300-\\u036f]"), "")
            .lowercase()
            .replace(Regex("\\s+"), " ")
            .trim()

    /** Color fijo de un equipo (0xRRGGBB), sale de su nombre con el mismo FNV-1a de la web. */
    fun colorEquipo(nombre: String?): Long {
        val n = normalizar(nombre.orEmpty())
        if (n.isEmpty()) return GRIS
        var h = -2128831035 // 2166136261 como Int
        for (c in n) h = (h xor c.code) * 16777619
        return PALETA_EQUIPOS[((h.toLong() and 0xFFFFFFFFL) % PALETA_EQUIPOS.size).toInt()]
    }

    /** Hasta 2 letras: la primera de las 2 primeras palabras, o las 2 primeras de una sola. */
    fun iniciales(nombre: String?): String {
        val palabras = nombre.orEmpty().trim().split(Regex("\\s+")).filter { it.isNotEmpty() }
        if (palabras.isEmpty()) return "?"
        val letras = if (palabras.size > 1) "${palabras[0][0]}${palabras[1][0]}" else palabras[0].take(2)
        return letras.uppercase()
    }

    /** Saludo según la hora (0–23): mañana de 5 a 11, tarde de 12 a 18 y noche el resto. */
    fun saludo(hora: Int): String = when (hora) {
        in 5..11 -> "Buenos días"
        in 12..18 -> "Buenas tardes"
        else -> "Buenas noches"
    }

    data class Rol(val nombre: String, val color: Long)

    /** Nombre y color de cada rol (mismos que ROLES en la web). */
    fun rolDe(rol: String?): Rol = when (rol) {
        "admin" -> Rol("Administrador", 0xdc2626)
        "arbitro" -> Rol("Árbitro", 0xd97706)
        "cajero" -> Rol("Cajero", 0x16a34a)
        else -> Rol("Sin rol", GRIS)
    }

    /**
     * Color de acento de cada sección (0xRRGGBB), mismos que ACENTOS en la web (comun/visual.js · colorSeccion).
     * Pinta la sección elegida en la barra, el subrayado del título y los estados vacíos. El rojo sigue para acciones.
     */
    fun colorSeccion(id: String?): Long = when (id) {
        // Rojo de marca: el inicio es la portada del panel
        "inicio" -> 0xd22a2d
        "torneos" -> 0xd97706
        "jornada" -> 0x4f46e5
        "partidos" -> 0x16a34a
        "tienda" -> 0xea580c
        "cobros" -> 0x0d9488
        "escuela" -> 0x7c3aed
        "jugadores" -> 0x0284c7
        "cuenta" -> 0xdb2777
        else -> GRIS
    }

    /**
     * Tono de una barra de porcentaje (ocupación, avance de la jornada): "bajo" (<40), "medio" (<75) o "alto".
     * Espejo de tonoPorcentaje en comun/visual.js; el color sale de [colorTono] (ámbar, azul, verde).
     */
    fun tonoPorcentaje(pct: Number?): String {
        val p = pct?.toDouble() ?: 0.0
        return if (p < 40) "bajo" else if (p < 75) "medio" else "alto"
    }
    fun colorTono(tono: String): Long = when (tono) { "bajo" -> 0xd97706; "medio" -> 0x0284c7; "alto" -> 0x16a34a; else -> GRIS }

    /**
     * Tipo de entrada de la bitácora, para su color e icono: "quita" (cancelar, quitar, eliminar), "autoriza"
     * (fuera de regla, cortesías, descuentos), "ajusta" (inventario, recálculos, archivar) o "cambia". Espejo de tonoAccion.
     */
    fun tonoAccion(accion: String?): String {
        val a = accion.orEmpty()
        return when {
            Regex("cancel|quitado|eliminado").containsMatchIn(a) -> "quita"
            a in setOf("elegibilidad_forzada", "cortesia", "pin_cortesia", "descuento") -> "autoriza"
            a in setOf("inventario", "resumen_recalculado", "torneo_archivado") -> "ajusta"
            else -> "cambia"
        }
    }
    fun colorAccion(tono: String): Long = when (tono) { "quita" -> 0xdc2626; "autoriza" -> 0x7c3aed; "ajusta" -> 0xd97706; "cambia" -> 0x0284c7; else -> GRIS }

    /** Tema en 3 pasos: automático (null) → oscuro → claro → automático. Mismos valores que la web ('dark'/'light'). */
    fun siguienteTema(tema: String?): String? = when (tema) {
        "dark" -> "light"
        "light" -> null
        else -> "dark"
    }

    fun nombreTema(tema: String?): String = when (tema) {
        "dark" -> "Tema oscuro"
        "light" -> "Tema claro"
        else -> "Tema automático"
    }
}
