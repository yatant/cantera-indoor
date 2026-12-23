package com.blacklabs.cantera.admin.domain

/**
 * Versión de la app Android que publica el admin (Cuenta → Versión de la app): avisa que hay una nueva u obliga a
 * actualizar. Funciones puras, espejo de public/js/admin/cuenta/version-app.js
 * (pruebas: VersionAppTest ↔ scripts/version-app.test.mjs).
 *
 * Un documento, `sistema/app`: [ultima] y [minima] son el `versionCode`; con una versión menor a [minima] no se
 * puede usar la app, y con una menor a [ultima] solo sale el aviso.
 */
data class VersionApp(val ultima: Int = 0, val minima: Int = 0, val nombre: String = "", val enlace: String = "") {
    enum class Estado { AlDia, HayNueva, Obligatoria }

    fun estado(instalada: Int): Estado = when {
        instalada < minima -> Estado.Obligatoria
        instalada < ultima -> Estado.HayNueva
        else -> Estado.AlDia
    }

    /** La última publicada es obligatoria. */
    val obligatoria get() = ultima > 0 && minima == ultima

    companion object {
        const val MAX_ENLACE = 500
        private const val MAX_NUMERO = 2_100_000_000
        private val NOMBRE = Regex("^\\d{1,4}(\\.\\d{1,4}){1,3}$")

        /** Lo guardado en Firestore. Algo mal escrito no bloquea a nadie: se toma como si no hubiera versión publicada. */
        fun de(datos: Map<String, Any?>?): VersionApp {
            val ultima = entero(datos?.get("ultima"))
            val minima = entero(datos?.get("minima"))
            if (ultima < 1 || minima > ultima) return VersionApp()
            val enlace = (datos?.get("enlace") as? String).orEmpty()
            return VersionApp(ultima, minima, (datos?.get("nombre") as? String).orEmpty(), if (enlace.startsWith("https://")) enlace else "")
        }

        private fun entero(v: Any?): Int = (v as? Long)?.takeIf { it in 0..MAX_NUMERO }?.toInt() ?: (v as? Int)?.takeIf { it >= 0 } ?: 0

        /** Número escrito en el formulario, o 0 si no es un entero válido. */
        fun numero(texto: String): Int = texto.trim().takeIf { t -> t.length in 1..10 && t.all { it in '0'..'9' } }
            ?.toLong()?.takeIf { it in 1..MAX_NUMERO }?.toInt() ?: 0

        /** Error del formulario, o null si está bien. El enlace es opcional. */
        fun error(numero: String, nombre: String, enlace: String): String? = when {
            numero(numero) == 0 -> "Escribe el número de versión, por ejemplo 3."
            !NOMBRE.matches(nombre.trim()) -> "Escribe la versión como 1.2.0."
            enlace.isNotBlank() && !enlace.trim().startsWith("https://") -> "El enlace debe empezar con https://"
            enlace.trim().length > MAX_ENLACE -> "El enlace debe empezar con https:// y tener a lo más $MAX_ENLACE letras."
            else -> null
        }

        /**
         * La mínima que se guarda al publicar [ultima]. Si no es obligatoria se queda la de antes; si la de antes era
         * esa misma versión (o una mayor), se quita la obligación.
         */
        fun minimaAlGuardar(anterior: Int, ultima: Int, obligatoria: Boolean): Int = when {
            obligatoria -> ultima
            anterior < ultima -> anterior
            else -> 0
        }
    }
}
