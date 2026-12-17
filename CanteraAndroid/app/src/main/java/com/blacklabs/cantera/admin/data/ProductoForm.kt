package com.blacklabs.cantera.admin.data

/**
 * Alta y cambio de un producto: revisión del formulario, la ganancia que se muestra mientras se escribe
 * y el código de barras interno. Espejo: public/js/admin/tienda/producto-calc.js.
 * Pruebas: ProductoFormTest.kt ↔ scripts/producto.test.mjs (mismos casos).
 */
object ProductoForm {

    /** Lo que se escribe en el formulario (todo como texto, igual que en el panel). */
    data class Datos(
        val nombre: String,
        val precio: String,
        val costo: String,
        val stock: String,
        val stockMinimo: String,
        val codigo: String,
        val imagenUrl: String,
    )

    /** Pasos del formulario (la vista previa con el código de barras queda fija arriba). */
    val PASOS = listOf("Código", "Producto", "Precio", "Inventario")

    /** Paso (1 a 4) en el que está cada campo, para llevar ahí al usuario cuando su campo tiene error. */
    fun pasoDeCampo(campo: String?): Int = when (campo) {
        "codigo" -> 1
        "nombre", "categoria", "imagenUrl" -> 2
        "precio", "costo" -> 3
        "stock", "stockMinimo" -> 4
        else -> 1
    }

    /** Primer error del formulario, o null si está bien. [codigoRepetido] dice si otro producto ya usa ese código. */
    fun error(f: Datos, nuevo: Boolean, codigoRepetido: (String) -> Boolean = { false }): String? {
        if (f.nombre.isBlank()) return "Escribe el nombre del producto."
        if (parseCentavos(f.precio) == null) return "Escribe un precio válido (por ejemplo 25 o 25.50)."
        val costo = f.costo.trim()
        if (costo.isNotEmpty() && parseCentavos(costo) == null) return "El costo no es válido."
        if (nuevo && !entero(f.stock)) return "El stock inicial debe ser un número entero."
        if (!entero(f.stockMinimo)) return "El stock mínimo debe ser un número entero."
        val codigo = f.codigo.trim()
        if (codigo.isNotEmpty() && codigoRepetido(codigo)) return "Ya hay otro producto con ese código de barras."
        val foto = f.imagenUrl.trim()
        if (foto.isNotEmpty() && !foto.startsWith("https://")) return "La foto debe ser un enlace que empiece con https://"
        return null
    }

    enum class Tono { Buena, Baja, Perdida }

    /** Ganancia por pieza; [porcentaje] sobre el precio, redondeado. Buena ≥ 30 %, Baja 0–29 %, Perdida < 0. */
    data class Margen(val gananciaCent: Long, val porcentaje: Int, val tono: Tono)

    /** Ganancia con el precio y el costo escritos, o null si falta alguno o no se puede leer. */
    fun margen(precio: String, costo: String): Margen? {
        val p = parseCentavos(precio) ?: return null
        val c = parseCentavos(costo) ?: return null
        if (p <= 0 || c <= 0) return null
        val g = p - c
        // Igual que Math.round de JS: redondea .5 hacia arriba (también en negativos)
        val pct = Math.floorDiv(g * 200 + p, 2 * p).toInt()
        val tono = when { g < 0 -> Tono.Perdida; pct >= 30 -> Tono.Buena; else -> Tono.Baja }
        return Margen(g, pct, tono)
    }

    private fun entero(t: String) = t.trim().let { it.isNotEmpty() && it.all(Char::isDigit) }

    // ---------- Código de barras ----------
    // Si el producto no trae código, se le genera uno interno: EAN-13 que empieza con «2» (el rango 20–29 es
    // para uso dentro de la tienda; ningún fabricante lo usa), para su etiqueta y para escanearlo en la caja.

    /** Dígito de control EAN/UPC de los primeros dígitos [base] (12 para EAN-13). */
    fun digitoControl(base: String): Int {
        val suma = base.reversed().mapIndexed { i, ch -> (ch - '0') * (if (i % 2 == 0) 3 else 1) }.sum()
        return (10 - suma % 10) % 10
    }

    /** ¿[codigo] es un EAN-13 con su dígito de control correcto? */
    fun ean13Valido(codigo: String) =
        codigo.length == 13 && codigo.all(Char::isDigit) && digitoControl(codigo.take(12)) == codigo[12] - '0'

    /** ¿Es un código interno de la tienda (EAN-13 válido que empieza con 2)? No se busca en Open Food Facts. */
    fun esCodigoInterno(codigo: String) = ean13Valido(codigo) && codigo[0] == '2'

    /**
     * Código interno nuevo que no usa ningún producto de [existentes]: «2» + 11 dígitos al azar + dígito de
     * control. [azar] devuelve un número en [0, 1) (Math.random; en las pruebas, uno fijo).
     */
    fun generarCodigoInterno(existentes: Collection<String>, azar: () -> Double = Math::random): String {
        val usados = existentes.toSet()
        repeat(50) {
            val base = "2" + (1..11).joinToString("") { (azar() * 10).toInt().toString() }
            val codigo = base + digitoControl(base)
            if (codigo !in usados) return codigo
        }
        return ""
    }

    private val L = listOf("0001101", "0011001", "0010011", "0111101", "0100011", "0110001", "0101111", "0111011", "0110111", "0001011")
    private val G = listOf("0100111", "0110011", "0011011", "0100001", "0011101", "0111001", "0000101", "0010001", "0001001", "0010111")
    private val R = listOf("1110010", "1100110", "1101100", "1000010", "1011100", "1001110", "1010000", "1000100", "1001000", "1110100")
    private val PARIDAD = listOf("LLLLLL", "LLGLGG", "LLGGLG", "LLGGGL", "LGLLGG", "LGGLLG", "LGGGLL", "LGLGLG", "LGLGGL", "LGGLGL")

    /**
     * Las 95 barras de un EAN-13 ('1' negra, '0' blanca) para dibujarlo, o "" si no es EAN-13 ni UPC-A válido
     * (un UPC-A de 12 dígitos se dibuja como EAN-13 con un 0 al frente).
     */
    fun barrasEan13(codigo: String): String {
        val c = if (codigo.length == 12 && codigo.all(Char::isDigit)) "0$codigo" else codigo
        if (!ean13Valido(c)) return ""
        val par = PARIDAD[c[0] - '0']
        val b = StringBuilder("101")
        for (i in 1..6) b.append((if (par[i - 1] == 'L') L else G)[c[i] - '0'])
        b.append("01010")
        for (i in 7..12) b.append(R[c[i] - '0'])
        return b.append("101").toString()
    }
}
