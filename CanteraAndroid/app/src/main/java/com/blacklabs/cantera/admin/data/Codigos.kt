package com.blacklabs.cantera.admin.data

/**
 * Códigos de barras leídos con la cámara o con un lector. Espejo de `public/js/admin/tienda/codigos-calc.js`
 * (mismos casos en `CodigosTest.kt` y `scripts/codigos.test.mjs`).
 */
object Codigos {
    private val UPC_CON_CERO = Regex("^0\\d{12}$")

    /**
     * Código como lo escribe un lector USB. La cámara a veces entrega un UPC-A (12 dígitos) como EAN-13 con un 0 al
     * inicio; se quita para que coincida con el que ya está en el catálogo.
     */
    fun leido(texto: String?): String {
        val c = texto.orEmpty().trim()
        return if (UPC_CON_CERO.matches(c)) c.drop(1) else c
    }

    /** Producto con ese código de barras (sin importar el 0 inicial de más), o null. */
    fun producto(productos: List<Producto>, texto: String?): Producto? {
        val c = leido(texto)
        return if (c.isEmpty()) null else productos.firstOrNull { it.codigo.isNotEmpty() && leido(it.codigo) == c }
    }
}
