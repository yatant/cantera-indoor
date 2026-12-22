// Claves de transmisión en vivo que guarda el admin (Cuenta → Claves de transmisión), para que admin y árbitros
// elijan una al transmitir desde la app. Funciones puras, espejo de CanteraAndroid · data/ClavesTransmision.kt
// (pruebas: scripts/claves-transmision.test.mjs ↔ ClavesTransmisionTest.kt). Si cambias uno, cambia el otro.
// Todo vive en un documento, transmision/claves (lista, actualizado, actualizadoPor): 1 lectura y 1 escritura por cambio.

export const RUTA_CLAVES = ['transmision', 'claves'];
export const MAX_CLAVES = 20;
export const MAX_DESCRIPCION = 60;
export const MAX_CLAVE = 300;

/** Destinos como en Transmision.Destino de la app (el nombre se guarda tal cual). */
export const DESTINOS = [
    { id: 'Facebook', etiqueta: 'Facebook' },
    { id: 'YouTube', etiqueta: 'YouTube' },
    { id: 'Otro', etiqueta: 'Otro' },
];
const etiquetaDe = (d) => DESTINOS.find(x => x.id === d)?.etiqueta ?? d;

/** Mismo error que Transmision.errorConfig de la app: { campo, mensaje } o null. */
export function errorDestino(destino, servidor, clave) {
    const s = (servidor ?? '').trim();
    const c = (clave ?? '').trim();
    if (destino === 'Otro') {
        if (!s) return { campo: 'servidor', mensaje: 'Escribe la dirección del servidor (rtmp://…)' };
        if (!/^rtmps?:\/\//i.test(s)) return { campo: 'servidor', mensaje: 'La dirección debe empezar con rtmp:// o rtmps://' };
        if (!s.slice(s.indexOf('://') + 3).split('/')[0].trim()) return { campo: 'servidor', mensaje: 'Falta el nombre del servidor después de rtmp://' };
        return null;
    }
    if (!c) return { campo: 'clave', mensaje: `Pega la clave de transmisión de ${etiquetaDe(destino)}` };
    if (/\s/.test(c)) return { campo: 'clave', mensaje: 'La clave no lleva espacios: cópiala de nuevo' };
    if (c.includes('://')) return { campo: 'clave', mensaje: 'Pega solo la clave, no la dirección del servidor' };
    return null;
}

/** Lista limpia desde Firestore: sin entradas rotas, sin repetir id, a lo más MAX_CLAVES. */
export function clavesDe(datos) {
    const vistos = new Set();
    const lista = Array.isArray(datos?.lista) ? datos.lista : [];
    const fuera = [];
    for (const x of lista) {
        if (!x || typeof x !== 'object') continue;
        const id = typeof x.id === 'string' ? x.id : '';
        const descripcion = (typeof x.descripcion === 'string' ? x.descripcion.trim() : '').slice(0, MAX_DESCRIPCION);
        const destino = DESTINOS.some(d => d.id === x.destino) ? x.destino : null;
        const clave = typeof x.clave === 'string' ? x.clave.trim() : '';
        const servidor = typeof x.servidor === 'string' ? x.servidor.trim() : '';
        if (!id || vistos.has(id) || !descripcion || !destino || errorDestino(destino, servidor, clave)) continue;
        vistos.add(id);
        fuera.push({ id, descripcion, destino, servidor: destino === 'Otro' ? servidor : '', clave });
    }
    return fuera.slice(0, MAX_CLAVES);
}

/** { campo, mensaje } del primer error al guardar c en lista, o null si está bien. */
export function errorClave(c, lista) {
    const descripcion = (c.descripcion ?? '').trim();
    if (!descripcion) return { campo: 'descripcion', mensaje: 'Escribe una descripción, por ejemplo «Página de La Cantera».' };
    if (descripcion.length > MAX_DESCRIPCION) return { campo: 'descripcion', mensaje: `La descripción es muy larga (máximo ${MAX_DESCRIPCION} letras).` };
    if (lista.some(x => x.id !== (c.id || '') && x.descripcion.toLowerCase() === descripcion.toLowerCase())) {
        return { campo: 'descripcion', mensaje: 'Ya hay una clave con esa descripción.' };
    }
    if ((c.clave ?? '').trim().length > MAX_CLAVE) return { campo: 'clave', mensaje: 'La clave es muy larga.' };
    const e = errorDestino(c.destino, c.servidor, c.clave);
    if (e) return e;
    if (!c.id && lista.length >= MAX_CLAVES) return { campo: 'descripcion', mensaje: `Caben hasta ${MAX_CLAVES} claves.` };
    return null;
}

/** lista con c agregada (sin id, con nuevoId) o reemplazada (con id). */
export function conClave(lista, c, nuevoId) {
    const limpia = {
        id: c.id || nuevoId,
        descripcion: (c.descripcion ?? '').trim(),
        destino: c.destino,
        servidor: c.destino === 'Otro' ? (c.servidor ?? '').trim() : '',
        clave: (c.clave ?? '').trim(),
    };
    return c.id ? lista.map(x => (x.id === c.id ? limpia : x)) : [...lista, limpia];
}

/** Clave con casi todo oculto, como Transmision.claveOculta: «FB-1…xyz». */
export function claveOculta(clave) {
    const c = (clave ?? '').trim();
    return c.length <= 8 ? '•'.repeat(c.length) : `${c.slice(0, 4)}…${c.slice(-3)}`;
}

/** «Facebook · FB-1…xyz». */
export const resumenClave = (c) => `${etiquetaDe(c.destino)} · ${claveOculta(c.clave)}`;
