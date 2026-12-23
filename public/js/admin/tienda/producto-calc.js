/**
 * Alta y cambio de un producto: revisión del formulario y la ganancia que se muestra mientras se escribe.
 * Espejo en Android: data/ProductoForm.kt. Pruebas: scripts/producto.test.mjs ↔ ProductoFormTest.kt.
 */
import { parseCentavos } from './resumen.js';

/** Pasos del formulario (la vista previa con el código de barras queda fija arriba). */
export const PASOS_PRODUCTO = ['Código', 'Producto', 'Precio', 'Inventario'];

/** Paso (1 a 4) en el que está cada campo, para llevar ahí al usuario cuando su campo tiene error. */
const PASO_CAMPO = { codigo: 1, nombre: 2, categoria: 2, imagenUrl: 2, precio: 3, costo: 3, stock: 4, stockMinimo: 4 };
export const pasoDeCampo = (campo) => PASO_CAMPO[campo] || 1;

/**
 * Primer error del formulario, o '' si está bien.
 * [f]: { nombre, precio, costo, stock, stockMinimo, codigo, imagenUrl } como texto; [nuevo] si es alta;
 * [codigoRepetido](codigo) dice si otro producto ya usa ese código.
 */
export function errorProducto(f, { nuevo, codigoRepetido = () => false }) {
    if (!String(f.nombre || '').trim()) return 'Escribe el nombre del producto.';
    if (parseCentavos(f.precio) == null) return 'Escribe un precio válido (por ejemplo 25 o 25.50).';
    const costo = String(f.costo || '').trim();
    if (costo && parseCentavos(costo) == null) return 'El costo no es válido.';
    if (nuevo && !entero(f.stock)) return 'El stock inicial debe ser un número entero.';
    if (!entero(f.stockMinimo)) return 'El stock mínimo debe ser un número entero.';
    const codigo = String(f.codigo || '').trim();
    if (codigo && codigoRepetido(codigo)) return 'Ya hay otro producto con ese código de barras.';
    const foto = String(f.imagenUrl || '').trim();
    if (foto && !foto.startsWith('https://')) return 'La foto debe ser un enlace que empiece con https://';
    return '';
}

/**
 * Ganancia por pieza con el precio y el costo escritos (texto). null si falta alguno o no se puede leer.
 * { gananciaCent, porcentaje (sobre el precio, entero), tono: 'buena' (≥ 30 %), 'baja' (0–29 %) o 'perdida' (< 0) }.
 */
export function margenProducto(precio, costo) {
    const p = parseCentavos(precio), c = parseCentavos(costo);
    if (p == null || c == null || p <= 0 || c <= 0) return null;
    const gananciaCent = p - c;
    const porcentaje = Math.round((gananciaCent * 100) / p);
    return { gananciaCent, porcentaje, tono: gananciaCent < 0 ? 'perdida' : porcentaje >= 30 ? 'buena' : 'baja' };
}

/** Número entero de 0 en adelante escrito como texto. */
function entero(t) {
    return /^\d+$/.test(String(t ?? '').trim());
}

// ---------- Código de barras ----------
// Si el producto no trae código, se le genera uno interno: EAN-13 que empieza con «2» (el rango 20–29 es para
// uso dentro de la tienda; ningún fabricante lo usa) y que sirve para imprimir su etiqueta y escanearlo en la caja.

/** Dígito de control EAN/UPC de los primeros dígitos [base] (12 para EAN-13). */
export function digitoControl(base) {
    const d = String(base).split('').map(Number).reverse();
    const suma = d.reduce((t, n, i) => t + n * (i % 2 === 0 ? 3 : 1), 0);
    return (10 - (suma % 10)) % 10;
}

/** ¿[codigo] es un EAN-13 con su dígito de control correcto? */
export const ean13Valido = (codigo) => /^\d{13}$/.test(codigo || '') && digitoControl(codigo.slice(0, 12)) === Number(codigo[12]);

/** ¿Es un código interno de la tienda (EAN-13 válido que empieza con 2)? No se busca en Open Food Facts. */
export const esCodigoInterno = (codigo) => ean13Valido(codigo) && codigo[0] === '2';

/**
 * Código interno nuevo que no usa ningún producto de [existentes] (lista de códigos): «2» + 11 dígitos al azar
 * + dígito de control. [azar] devuelve un número en [0, 1) (Math.random; en las pruebas, uno fijo).
 */
export function generarCodigoInterno(existentes, azar = Math.random) {
    const usados = new Set(existentes || []);
    for (let intento = 0; intento < 50; intento++) {
        let base = '2';
        for (let i = 0; i < 11; i++) base += Math.floor(azar() * 10);
        const codigo = base + digitoControl(base);
        if (!usados.has(codigo)) return codigo;
    }
    return '';
}

const L = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011'];
const G = ['0100111', '0110011', '0011011', '0100001', '0011101', '0111001', '0000101', '0010001', '0001001', '0010111'];
const R = ['1110010', '1100110', '1101100', '1000010', '1011100', '1001110', '1010000', '1000100', '1001000', '1110100'];
const PARIDAD = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'];

/**
 * Las 95 barras de un EAN-13 ('1' negra, '0' blanca) para dibujarlo, o '' si no es EAN-13 ni UPC-A válido
 * (un UPC-A de 12 dígitos se dibuja como EAN-13 con un 0 al frente).
 */
export function barrasEan13(codigo) {
    const c = /^\d{12}$/.test(codigo || '') ? '0' + codigo : codigo;
    if (!ean13Valido(c)) return '';
    const par = PARIDAD[Number(c[0])];
    let b = '101';
    for (let i = 1; i <= 6; i++) b += (par[i - 1] === 'L' ? L : G)[Number(c[i])];
    b += '01010';
    for (let i = 7; i <= 12; i++) b += R[Number(c[i])];
    return b + '101';
}
