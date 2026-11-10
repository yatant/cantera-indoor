// Open Food Facts (https://world.openfoodfacts.org): base abierta y gratuita de productos por código de
// barras. Al dar de alta un producto se consulta para llenar nombre, foto y categoría; el precio, el costo
// y el stock siempre los pone el admin. Mismas reglas que la app (data/OpenFoodFacts.kt).

const CAMPOS = 'product_name,product_name_es,brands,quantity,image_front_url,image_url,categories_tags';

/** Largo máximo del nombre en el catálogo (maxlength del formulario). */
export const MAX_NOMBRE = 80;

/** EAN-8, UPC-A (12), EAN-13 y GTIN-14: los que tiene un producto de tienda. */
export const codigoValido = (c) => /^(\d{8}|\d{12,14})$/.test(c || '');

const compacto = (t) => (t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9ñ]/g, '');

/**
 * "Coca cola" + "Coca-Cola" + "600ml" → "Coca cola 600ml"; "Pan blanco" + "Bimbo" → "Bimbo Pan blanco".
 * La marca va al inicio si el nombre no la trae, y el contenido al final si no lo trae ya.
 */
export function sugerirNombre(nombre, marcas, cantidad) {
    const base = (nombre || '').trim();
    if (!base) return '';
    const marca = (marcas || '').split(',')[0].trim();
    const cant = (cantidad || '').trim();
    const enBase = compacto(base);
    const partes = [];
    if (marca && !enBase.includes(compacto(marca))) partes.push(marca);
    partes.push(base);
    if (cant && !enBase.includes(compacto(cant))) partes.push(cant);
    return partes.join(' ').replace(/\s+/g, ' ').slice(0, MAX_NOMBRE).trim();
}

const CATEGORIAS = [
    ['Bebidas', ['en:beverages', 'en:waters', 'en:sodas', 'en:juices', 'en:energy-drinks', 'en:sports-drinks']],
    ['Botanas', ['en:salty-snacks', 'en:chips-and-fries', 'en:crisps', 'en:popcorn', 'en:nuts']],
    ['Dulces', ['en:confectioneries', 'en:candies', 'en:chocolates', 'en:chewing-gum', 'en:biscuits-and-cakes']],
];

/** Categorías de Open Food Facts → las del catálogo de la tienda (o null). */
export function categoriaDe(tags) {
    const t = new Set(tags || []);
    return CATEGORIAS.find(([, claves]) => claves.some(c => t.has(c)))?.[0] ?? null;
}

/** Respuesta de la API → { nombre, imagenUrl, categoria }, o null si no lo encontró o no trae nombre. */
export function parsear(json) {
    if (json?.status !== 1 || !json.product) return null;
    const p = json.product;
    const nombre = sugerirNombre(p.product_name_es || p.product_name, p.brands, p.quantity);
    if (!nombre) return null;
    const imagen = p.image_front_url || p.image_url || '';
    return { nombre, imagenUrl: imagen.startsWith('https://') ? imagen : '', categoria: categoriaDe(p.categories_tags) };
}

/**
 * Busca el código en Open Food Facts. Devuelve el producto o null si no está.
 * Lanza un error si no se pudo consultar (sin conexión o la API falló).
 */
export async function buscarEnOpenFoodFacts(codigo) {
    if (!codigoValido(codigo)) return null;
    const res = await fetch(`https://world.openfoodfacts.org/api/v2/product/${codigo}.json?fields=${CAMPOS}`);
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`Open Food Facts respondió ${res.status}`);
    return parsear(await res.json());
}
