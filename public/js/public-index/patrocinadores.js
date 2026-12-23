/**
 * Patrocinadores: logos que salen en la TV y al pie de la web pública. Los da de alta el admin en
 * Cuenta → Patrocinadores (app y panel web). Funciones puras, espejo de data/Patrocinadores.kt
 * (pruebas: scripts/patrocinadores.test.mjs ↔ PatrocinadoresTest.kt).
 *
 * Todo vive en un solo documento, `publico/patrocinadores` (`lista`, `actualizado`): la TV lo escucha (1 lectura
 * más los cambios) y la web pública lo lee a lo más una vez cada VIGENCIA_MS por visitante (lo guarda en el navegador).
 */

export const RUTA_PATROCINADORES = ['publico', 'patrocinadores'];
export const MAX_PATROCINADORES = 20;
export const MAX_NOMBRE = 60;
export const MAX_URL = 500;
/** La descripción sale junto al logo en la transmisión en vivo de la app. */
export const MAX_DESCRIPCION = 90;
/** Cada cuánto la web pública vuelve a pedir la lista al servidor. */
export const VIGENCIA_MS = 6 * 60 * 60 * 1000;
/** Cada cuánto cambia el logo en la TV. */
export const ROTACION_MS = 8000;

/** true si [u] es una dirección http(s) válida (nada de javascript: ni data:). [soloHttps]: exige https. */
export function urlValida(u, soloHttps = false) {
    const t = String(u || '').trim();
    if (!t || t.length > MAX_URL || /\s/.test(t)) return false;
    return soloHttps ? /^https:\/\/[^/]+\.[^/]+/i.test(t) : /^https?:\/\/[^/]+\.[^/]+/i.test(t);
}

/** Lista limpia desde Firestore: sin entradas rotas, sin repetir id, a lo más MAX_PATROCINADORES. */
export function patrocinadoresDe(datos) {
    const vistos = new Set();
    return (Array.isArray(datos?.lista) ? datos.lista : []).flatMap(p => {
        const id = typeof p?.id === 'string' ? p.id : '';
        const nombre = typeof p?.nombre === 'string' ? p.nombre.trim().slice(0, MAX_NOMBRE) : '';
        const imagenUrl = typeof p?.imagenUrl === 'string' ? p.imagenUrl.trim() : '';
        if (!id || vistos.has(id) || !nombre || !urlValida(imagenUrl, true)) return [];
        vistos.add(id);
        const enlace = typeof p?.enlace === 'string' && urlValida(p.enlace) ? p.enlace.trim() : '';
        const descripcion = typeof p?.descripcion === 'string' ? p.descripcion.trim().slice(0, MAX_DESCRIPCION) : '';
        return [{ id, nombre, imagenUrl, enlace, descripcion, activo: p.activo !== false }];
    }).slice(0, MAX_PATROCINADORES);
}

/** Los que se muestran (activos), en el orden que puso el admin. */
export const activos = (lista) => (lista || []).filter(p => p.activo);

/** Error al guardar [p] (`{ id?, nombre, imagenUrl, enlace, descripcion }`) en [lista], o null si está bien. */
export function errorPatrocinador(p, lista) {
    const nombre = String(p?.nombre || '').trim();
    if (!nombre) return 'Escribe el nombre del patrocinador.';
    if (nombre.length > MAX_NOMBRE) return `El nombre es muy largo (máximo ${MAX_NOMBRE} letras).`;
    if (!urlValida(p.imagenUrl, true)) return 'Pega la dirección del logo; debe empezar con https://';
    if (String(p.enlace || '').trim() && !urlValida(p.enlace)) return 'El enlace debe empezar con https:// (o déjalo vacío).';
    if (String(p.descripcion || '').trim().length > MAX_DESCRIPCION) return `La descripción es muy larga (máximo ${MAX_DESCRIPCION} letras).`;
    if (!p.id && (lista || []).length >= MAX_PATROCINADORES) return `Caben hasta ${MAX_PATROCINADORES} patrocinadores.`;
    return null;
}

/** [lista] con [p] agregado (sin id) o reemplazado (con id). [nuevoId]: id para uno nuevo. */
export function conPatrocinador(lista, p, nuevoId) {
    const limpio = { nombre: p.nombre.trim(), imagenUrl: p.imagenUrl.trim(), enlace: String(p.enlace || '').trim(), descripcion: String(p.descripcion || '').trim(), activo: p.activo !== false };
    if (!p.id) return [...(lista || []), { id: nuevoId, ...limpio }];
    return (lista || []).map(x => (x.id === p.id ? { id: p.id, ...limpio } : x));
}

/** [lista] con el de [id] movido [paso] lugares (−1 sube, +1 baja). Sin cambio si se sale. */
export function moverPatrocinador(lista, id, paso) {
    const l = [...(lista || [])], i = l.findIndex(p => p.id === id), j = i + paso;
    if (i < 0 || j < 0 || j >= l.length) return l;
    [l[i], l[j]] = [l[j], l[i]];
    return l;
}

/** Logo que toca en la TV en el instante [ahoraMs] (cambia cada ROTACION_MS); null si no hay. */
export function patrocinadorEnTurno(lista, ahoraMs) {
    const a = activos(lista);
    return a.length ? a[Math.floor(ahoraMs / ROTACION_MS) % a.length] : null;
}

/** true si lo guardado en el navegador a las [guardadoMs] ya hay que pedirlo de nuevo. */
export const hayQueRefrescar = (guardadoMs, ahoraMs) => !Number.isFinite(guardadoMs) || ahoraMs - guardadoMs > VIGENCIA_MS || ahoraMs < guardadoMs;
