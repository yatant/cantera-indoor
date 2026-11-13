// Puntos de venta, existencias por punto y catálogo de categorías: funciones puras (sin Firebase).
// Espejo de CanteraAndroid · data/Puntos.kt (PuntosVenta, Existencias, Categorias), con los mismos
// casos de prueba en scripts/puntos.test.mjs y PuntosTest.kt. Si cambias uno, cambia el otro.
// Ver POS.md → «Puntos de venta».

/** Punto de venta que existe siempre (aunque no tenga documento): ahí quedó el stock de antes de los puntos. */
export const PUNTO_PRINCIPAL = 'principal';
export const NOMBRE_PRINCIPAL = 'Principal';
export const MAX_NOMBRE_PUNTO = 40;
export const MAX_CATEGORIA = 40;
export const SIN_CATEGORIA = 'Sin categoría';

/** Categorías con las que empieza el catálogo (mientras no exista `pos_config/categorias`). */
export const CATEGORIAS_BASE = ['Bebidas', 'Botanas', 'Dulces', 'Comida', 'Artículos deportivos'];

const clave = (t) => String(t ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim().replace(/\s+/g, ' ');
const ordenEs = (a, b) => a.localeCompare(b, 'es', { sensitivity: 'base' });
const entero = (n) => (Number.isFinite(Number(n)) ? Math.trunc(Number(n)) : 0);

// ---------- Puntos de venta ----------

/**
 * Puntos para elegir (abrir turno, inventario, compras): el principal primero y luego por nombre.
 * Si el principal todavía no tiene documento, se agrega igual. Con [inactivos] incluye los desactivados.
 */
export function puntosDisponibles(lista, inactivos = false) {
    const todos = (lista || []).map(p => ({ id: p.id, nombre: (p.nombre || '').trim() || p.id, activo: p.activo !== false }));
    if (!todos.some(p => p.id === PUNTO_PRINCIPAL)) todos.push({ id: PUNTO_PRINCIPAL, nombre: NOMBRE_PRINCIPAL, activo: true });
    return todos.filter(p => inactivos || p.activo)
        .sort((a, b) => (b.id === PUNTO_PRINCIPAL) - (a.id === PUNTO_PRINCIPAL) || ordenEs(a.nombre, b.nombre));
}

/** Nombre del punto [id] (el id si ya no existe). */
export function nombrePunto(lista, id) {
    return puntosDisponibles(lista, true).find(p => p.id === (id || PUNTO_PRINCIPAL))?.nombre || id;
}

/** Error al guardar un punto con [nombre] ('' si está bien). [id] null = punto nuevo. */
export function errorPunto(nombre, lista, id = null) {
    const n = String(nombre ?? '').trim();
    if (!n) return 'Escribe el nombre del punto de venta.';
    if (n.length > MAX_NOMBRE_PUNTO) return `El nombre es muy largo (máximo ${MAX_NOMBRE_PUNTO} letras).`;
    if (puntosDisponibles(lista, true).some(p => p.id !== id && clave(p.nombre) === clave(n))) return 'Ya hay un punto de venta con ese nombre.';
    return '';
}

/** Error al desactivar el punto [id] ('' si se puede): siempre debe quedar al menos uno activo. */
export const errorDesactivar = (lista, id) =>
    puntosDisponibles(lista).some(p => p.id !== id) ? '' : 'Debe quedar al menos un punto de venta activo.';

// ---------- Existencias por punto ----------

const tieneMapa = (p) => p?.existencias != null && typeof p.existencias === 'object' && !Array.isArray(p.existencias);

/**
 * true si el producto es de antes de los puntos de venta: en Firestore solo tiene `stock` (que es del principal).
 * Las copias de conStockDe guardan el dato en `deAntes`, porque su `stock` ya es el del punto.
 */
export const esDeAntes = (p) => (typeof p?.deAntes === 'boolean' ? p.deAntes : !tieneMapa(p));

/** Existencias por punto: { puntoId: piezas }. Un producto de antes tiene todo su `stock` en el principal. */
export function existenciasDe(p) {
    if (tieneMapa(p)) return Object.fromEntries(Object.entries(p.existencias).map(([k, v]) => [k, entero(v)]));
    return { [PUNTO_PRINCIPAL]: entero(p?.stock) };
}

/** Piezas de [p] en [puntoId] (0 si nunca ha tenido ahí). */
export const existencia = (p, puntoId) => existenciasDe(p)[puntoId || PUNTO_PRINCIPAL] || 0;

/** Piezas de [p] sumando todos los puntos. */
export const existenciaTotal = (p) => Object.values(existenciasDe(p)).reduce((t, n) => t + n, 0);

/**
 * Copia de [p] con `stock` = sus piezas en [puntoId] (así la caja y el inventario del punto no cambian).
 * Lleva sus existencias completas y si es de antes, para poder escribir bien desde la copia.
 */
export const conStockDe = (p, puntoId) => ({ ...p, existencias: existenciasDe(p), deAntes: esDeAntes(p), stock: existencia(p, puntoId) });

/** true si [p] (con `stock` ya del punto) está en su mínimo o debajo. */
export const stockBajo = (p) => (p.stock || 0) <= (p.stockMinimo || 0);

/** Existencias completas después de sumar [delta] en [puntoId] (para escribir el mapa entero en una transacción). */
export function existenciasCon(p, puntoId, delta) {
    const ex = existenciasDe(p), k = puntoId || PUNTO_PRINCIPAL;
    ex[k] = (ex[k] || 0) + delta;
    return ex;
}

/**
 * Lo que la caja escribe en el producto al vender [piezas] en [puntoId] (sin transacción, también sin conexión).
 * - Producto con existencias: `{ incremento: -piezas }` en `existencias.{punto}` (no pisa otras ventas).
 * - Producto de antes: valores fijos del principal y del punto, para que nazca el mapa con el stock que tenía.
 * Devuelve { campos: { 'existencias.x': n }, incrementos: { 'existencias.x': n } }.
 */
export function cambiosVenta(p, puntoId, piezas) {
    const k = puntoId || PUNTO_PRINCIPAL;
    if (!esDeAntes(p)) return { campos: {}, incrementos: { [`existencias.${k}`]: -piezas } };
    const ex = existenciasCon(p, k, -piezas);
    return { campos: Object.fromEntries(Object.entries(ex).map(([id, n]) => [`existencias.${id}`, n])), incrementos: {} };
}

/** Cambio de stock de un movimiento: entrada suma, merma resta, ajuste deja lo contado. */
export function deltaMovimiento(tipo, cantidad, antes) {
    if (tipo === 'entrada' || tipo === 'inicial' || tipo === 'traspaso_entrada') return cantidad;
    if (tipo === 'merma' || tipo === 'compra_cancelada' || tipo === 'traspaso_salida') return -cantidad;
    return cantidad - antes; // ajuste
}

/** Error de un traspaso ('' si está bien). [disponible]: piezas del producto en el punto de origen. */
export function errorTraspaso({ origen, destino, cantidad, disponible, nombreOrigen }) {
    if (!origen || !destino) return 'Elige de qué punto sale y a cuál entra.';
    if (origen === destino) return 'El punto de origen y el de destino deben ser distintos.';
    if (!Number.isInteger(cantidad) || cantidad <= 0) return 'Escribe cuántas piezas pasan (un número entero).';
    if (cantidad > disponible) return `En ${nombreOrigen || 'el origen'} solo hay ${disponible} ${disponible === 1 ? 'pieza' : 'piezas'}.`;
    return '';
}

// ---------- Catálogo de categorías ----------

/** Texto de una categoría como se guarda: sin espacios de más y con la primera letra en mayúscula. */
export function limpiarCategoria(t) {
    const s = String(t ?? '').trim().replace(/\s+/g, ' ').slice(0, MAX_CATEGORIA);
    return s ? s[0].toLocaleUpperCase('es') + s.slice(1) : '';
}

/**
 * Categorías para elegir: las guardadas (o las base si aún no hay lista) más las que ya usan los productos,
 * sin repetir (sin importar acentos ni mayúsculas) y en orden alfabético. Nunca incluye «Sin categoría».
 */
export function unirCategorias(guardadas, productos = []) {
    const vistas = new Map();
    for (const c of [...(guardadas ?? CATEGORIAS_BASE), ...productos.map(p => p.categoria)]) {
        const limpia = limpiarCategoria(c);
        if (!limpia || clave(limpia) === clave(SIN_CATEGORIA) || vistas.has(clave(limpia))) continue;
        vistas.set(clave(limpia), limpia);
    }
    return [...vistas.values()].sort(ordenEs);
}

/**
 * Categoría con la que se guarda el producto: si ya existe una igual (sin importar acentos ni mayúsculas)
 * se usa esa, para no tener «bebidas» y «Bebidas». Vacía = «Sin categoría».
 */
export function categoriaParaGuardar(lista, texto) {
    const limpia = limpiarCategoria(texto);
    if (!limpia) return SIN_CATEGORIA;
    return (lista || []).find(c => clave(c) === clave(limpia)) || limpia;
}

/** true si [categoria] hay que agregarla al catálogo (no está y no es «Sin categoría»). */
export const esCategoriaNueva = (lista, categoria) =>
    clave(categoria) !== clave(SIN_CATEGORIA) && !!clave(categoria) && !(lista || []).some(c => clave(c) === clave(categoria));

/** Cuántos productos usan cada categoría (para no quitar del catálogo una que está en uso). */
export function usoCategorias(productos) {
    const uso = {};
    for (const p of productos || []) {
        const k = clave(p.categoria);
        if (k) uso[k] = (uso[k] || 0) + 1;
    }
    return (categoria) => uso[clave(categoria)] || 0;
}

/** Categorías que filtran lo que se escribe en el campo (sin acentos ni mayúsculas). */
export const filtrarCategorias = (lista, texto) => (lista || []).filter(c => clave(c).includes(clave(texto)));
