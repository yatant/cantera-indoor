package com.blacklabs.cantera.admin.data

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

// Open Food Facts (https://world.openfoodfacts.org): base abierta y gratuita de productos por código
// de barras. Al dar de alta un producto se consulta para llenar nombre, foto y categoría; el precio,
// el costo y el stock siempre los pone el admin. La web hace lo mismo en js/admin/tienda/openfoodfacts.js.

/** Lo que Open Food Facts sabe de un código de barras, ya listo para el catálogo. */
data class ProductoOff(
    /** Nombre sugerido: marca + nombre + contenido ("Coca-Cola 600ml"). */
    val nombre: String,
    val imagenUrl: String,
    /** Categoría del catálogo (Bebidas, Botanas, Dulces) o null si no se reconoce. */
    val categoria: String?,
)

sealed interface ResultadoOff {
    data class Encontrado(val producto: ProductoOff) : ResultadoOff
    data object NoEncontrado : ResultadoOff
    data object SinConexion : ResultadoOff
}

object OpenFoodFacts {
    private const val CAMPOS = "product_name,product_name_es,brands,quantity,image_front_url,image_url,categories_tags"

    /** Largo máximo del nombre en el catálogo (el mismo que la web). */
    const val MAX_NOMBRE = 80

    /** EAN-8, UPC-A (12), EAN-13 y GTIN-14: los que tiene un producto de tienda. */
    fun codigoValido(codigo: String) = codigo.length in setOf(8, 12, 13, 14) && codigo.all { it.isDigit() }

    suspend fun buscar(codigo: String): ResultadoOff = withContext(Dispatchers.IO) {
        if (!codigoValido(codigo)) return@withContext ResultadoOff.NoEncontrado
        try {
            val con = URL("https://world.openfoodfacts.org/api/v2/product/$codigo.json?fields=$CAMPOS")
                .openConnection() as HttpURLConnection
            con.connectTimeout = 8_000
            con.readTimeout = 8_000
            // Open Food Facts pide identificar la app; sin datos de contacto del usuario.
            con.setRequestProperty("User-Agent", "CanteraAdmin/1.0 (Android)")
            try {
                when (con.responseCode) {
                    200 -> parsear(con.inputStream.bufferedReader().use { it.readText() })
                        ?.let { ResultadoOff.Encontrado(it) } ?: ResultadoOff.NoEncontrado
                    404 -> ResultadoOff.NoEncontrado
                    else -> ResultadoOff.SinConexion
                }
            } finally {
                con.disconnect()
            }
        } catch (_: java.io.IOException) {
            ResultadoOff.SinConexion
        }
    }

    /** Respuesta de la API → producto, o null si no lo encontró o no trae nombre. */
    fun parsear(json: String): ProductoOff? {
        val raiz = JSONObject(json)
        if (raiz.optInt("status") != 1) return null
        val p = raiz.optJSONObject("product") ?: return null
        val nombre = sugerirNombre(
            nombre = p.optString("product_name_es").ifBlank { p.optString("product_name") },
            marcas = p.optString("brands"),
            cantidad = p.optString("quantity"),
        )
        if (nombre.isBlank()) return null
        val tags = p.optJSONArray("categories_tags")?.let { a -> List(a.length()) { a.optString(it) } }.orEmpty()
        val imagen = p.optString("image_front_url").ifBlank { p.optString("image_url") }
        return ProductoOff(nombre, imagen.takeIf { it.startsWith("https://") }.orEmpty(), categoriaDe(tags))
    }

    /**
     * "Coca-Cola" + "Coca-Cola" + "600ml" → "Coca-Cola 600ml"; "Pan blanco" + "Bimbo" → "Bimbo Pan blanco".
     * La marca va al inicio si el nombre no la trae, y el contenido al final si no lo trae ya.
     */
    fun sugerirNombre(nombre: String, marcas: String, cantidad: String): String {
        val base = nombre.trim()
        val marca = marcas.split(',').firstOrNull()?.trim().orEmpty()
        val cant = cantidad.trim()
        // Se compara sin espacios ni signos: "Coca cola" ya trae "Coca-Cola", "600ml" ya trae "600 ml"
        fun compacto(t: String) = normalizarNombre(t).filter { it.isLetterOrDigit() }
        val enBase = compacto(base)
        val partes = buildList {
            if (marca.isNotEmpty() && !enBase.contains(compacto(marca))) add(marca)
            if (base.isNotEmpty()) add(base)
            if (cant.isNotEmpty() && !enBase.contains(compacto(cant))) add(cant)
        }
        // Solo marca o solo contenido no sirve como nombre
        if (base.isEmpty()) return ""
        return partes.joinToString(" ").replace(Regex("\\s+"), " ").take(MAX_NOMBRE).trim()
    }

    private val CATEGORIAS = listOf(
        "Bebidas" to setOf("en:beverages", "en:waters", "en:sodas", "en:juices", "en:energy-drinks", "en:sports-drinks"),
        "Botanas" to setOf("en:salty-snacks", "en:chips-and-fries", "en:crisps", "en:popcorn", "en:nuts"),
        "Dulces" to setOf("en:confectioneries", "en:candies", "en:chocolates", "en:chewing-gum", "en:biscuits-and-cakes"),
    )

    /** Categorías de Open Food Facts → las del catálogo de la tienda. */
    fun categoriaDe(tags: List<String>): String? =
        CATEGORIAS.firstOrNull { (_, claves) -> tags.any { it in claves } }?.first
}
