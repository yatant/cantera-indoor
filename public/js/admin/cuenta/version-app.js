/**
 * Versión de la app Android que publica el admin (Cuenta → Versión de la app): avisa que hay una nueva u obliga a
 * actualizar. Funciones puras, espejo de domain/VersionApp.kt (pruebas: scripts/version-app.test.mjs ↔ VersionAppTest.kt).
 *
 * Un documento, `sistema/app`: `ultima` y `minima` son el versionCode; con una versión menor a `minima` no se puede
 * usar la app, y con una menor a `ultima` solo sale el aviso.
 */
export const RUTA_VERSION_APP = ['sistema', 'app'];
export const MAX_ENLACE = 500;
const MAX_NUMERO = 2100000000;
const SIN_VERSION = { ultima: 0, minima: 0, nombre: '', enlace: '' };

const entero = (v) => (Number.isInteger(v) && v >= 0 && v <= MAX_NUMERO ? v : 0);

/** Lo guardado en Firestore. Algo mal escrito no bloquea a nadie: se toma como si no hubiera versión publicada. */
export function versionDe(datos) {
    const ultima = entero(datos?.ultima), minima = entero(datos?.minima);
    if (ultima < 1 || minima > ultima) return { ...SIN_VERSION };
    const texto = (v) => (typeof v === 'string' ? v : '');
    const enlace = texto(datos.enlace);
    return { ultima, minima, nombre: texto(datos.nombre), enlace: enlace.startsWith('https://') ? enlace : '' };
}

/** 'al-dia', 'hay-nueva' u 'obligatoria' para la versión [instalada]. */
export function estadoVersion(v, instalada) {
    if (instalada < v.minima) return 'obligatoria';
    return instalada < v.ultima ? 'hay-nueva' : 'al-dia';
}

/** La última publicada es obligatoria. */
export const esObligatoria = (v) => v.ultima > 0 && v.minima === v.ultima;

/** Número escrito en el formulario, o 0 si no es un entero válido. */
export function numeroVersion(texto) {
    const t = String(texto ?? '').trim();
    if (!/^[0-9]{1,10}$/.test(t)) return 0;
    return entero(Number(t));
}

/** Error del formulario, o null si está bien. El enlace es opcional. */
export function errorVersion(numero, nombre, enlace) {
    const n = String(nombre || '').trim(), e = String(enlace || '').trim();
    if (!numeroVersion(numero)) return 'Escribe el número de versión, por ejemplo 3.';
    if (!/^\d{1,4}(\.\d{1,4}){1,3}$/.test(n)) return 'Escribe la versión como 1.2.0.';
    if (e && !e.startsWith('https://')) return 'El enlace debe empezar con https://';
    if (e.length > MAX_ENLACE) return `El enlace debe empezar con https:// y tener a lo más ${MAX_ENLACE} letras.`;
    return null;
}

/**
 * La mínima que se guarda al publicar [ultima]. Si no es obligatoria se queda la de antes; si la de antes era esa
 * misma versión (o una mayor), se quita la obligación.
 */
export function minimaAlGuardar(anterior, ultima, obligatoria) {
    if (obligatoria) return ultima;
    return anterior < ultima ? anterior : 0;
}
