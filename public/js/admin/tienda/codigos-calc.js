// Códigos de barras leídos con la cámara o con un lector: funciones puras. Espejo de data/Codigos.kt en la app
// (mismos casos en scripts/codigos.test.mjs y CodigosTest.kt).

/**
 * Código como lo escribe un lector USB. La cámara a veces entrega un UPC-A (12 dígitos) como EAN-13 con un 0 al
 * inicio; se quita para que coincida con el que ya está en el catálogo.
 */
export function codigoLeido(texto) {
    const c = String(texto ?? '').trim();
    return /^0\d{12}$/.test(c) ? c.slice(1) : c;
}

/** Producto con ese código de barras (sin importar el 0 inicial de más), o null. */
export function productoPorCodigo(productos, texto) {
    const c = codigoLeido(texto);
    return (c && productos.find(p => p.codigo && codigoLeido(p.codigo) === c)) || null;
}
