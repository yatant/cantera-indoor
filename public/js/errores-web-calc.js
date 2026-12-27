// Errores de la web: qué se reporta, con qué datos y cómo se agrupan. Funciones puras (scripts/errores-web.test.mjs).
// agruparErrores es espejo de domain/ErroresWeb.kt en la app (ErroresWebTest.kt).

/** Errores distintos que manda cada navegador al día: uno roto en bucle no gasta escrituras. */
export const MAX_POR_DIA = 5;

/** Ruido que no es un fallo nuestro: extensiones, scripts de otros sitios, permisos negados y cortes de conexión. */
const RUIDO = /ResizeObserver loop|^Script error\.?$|extension:\/\/|Failed to fetch$|Load failed$|NetworkError when attempting|network connection was lost/i;
const NOMBRES_RUIDO = ['AbortError', 'NotAllowedError'];
const CODIGOS_RUIDO = /(^|\/)(unavailable|cancelled|network-request-failed)$/;
const ROBOTS = /bot|crawl|spider|headless|lighthouse/i;

export const seReporta = (e, navegador = '') => !!String(e?.mensaje || '').trim() && !RUIDO.test(e.mensaje) && !RUIDO.test(e.origen || '')
    && !NOMBRES_RUIDO.includes(e.nombre) && !CODIGOS_RUIDO.test(e.codigo || '') && !ROBOTS.test(navegador);

/** Sin datos personales: fuera correos, números largos (teléfonos) y lo que va después de ? o # en las direcciones. */
export const limpiarTexto = (t, max) => String(t || '')
    .replace(/((?:https?:\/)?\/[^\s?#]*)[?#][^\s:)]*/g, '$1')
    .replace(/[^\s@/"'<>]+@[^\s@/"'<>]+\.[a-z]+/gi, '(correo)').replace(/\d{7,}/g, '#').replace(/\s+/g, ' ').trim().slice(0, max);

/** "https://…/v/abc123/js/tv.js?x=1:20" → "/js/tv.js:20": así es el mismo error aunque cambie la versión. */
export const limpiarOrigen = (o) => limpiarTexto(String(o || '').replace(/^https?:\/\/(?:localhost(?::\d+)?|[^/]*canteraindoor[^/]*|cantera-indoor\.[^/]+)/, '').replace(/^\/v\/[^/]+/, ''), 200);

/** Página sin los ids: "/jugadores/abc123" → "/jugadores/…"; las del panel completas ("/admin/tienda/caja"). */
export function limpiarPagina(ruta) {
    const partes = String(ruta || '/').split(/[?#]/)[0].split('/').filter(Boolean);
    if (!partes.length) return '/';
    const visibles = partes[0] === 'admin' ? partes.slice(0, 3) : partes.slice(0, 1);
    return ('/' + visibles.join('/') + (partes.length > visibles.length ? '/…' : '')).slice(0, 80);
}

/** Del más específico al más general: Edge y Samsung también dicen «Chrome», y Chrome también dice «Safari». */
const NAVEGADORES = [[/Edg[A-Za-z]*\/(\d+)/, 'Edge'], [/SamsungBrowser\/(\d+)/, 'Samsung'], [/OPR\/(\d+)/, 'Opera'], [/(?:Firefox|FxiOS)\/(\d+)/, 'Firefox'],
    [/(?:Chrome|CriOS)\/(\d+)/, 'Chrome'], [/Version\/(\d+).*Safari/, 'Safari']];
const SISTEMAS = [[/Android/, 'Android'], [/iPhone|iPad/, 'iOS'], [/Windows/, 'Windows'], [/Mac OS/, 'Mac'], [/Linux|CrOS/, 'Linux']];
/** "Chrome 141 · Android": lo justo para repetir el fallo, sin guardar la huella completa del navegador. */
export function navegadorCorto(ua) {
    const s = String(ua || '');
    const n = NAVEGADORES.find(([r]) => r.test(s)), so = SISTEMAS.find(([r]) => r.test(s));
    return `${n ? `${n[1]} ${n[0].exec(s)[1]}` : 'Otro navegador'} · ${so ? so[1] : 'otro sistema'}`;
}

/** Huella corta (FNV-1a) del error: el mismo error el mismo día va al mismo documento y solo sube `veces`. */
export function huella(texto) {
    let h = 0x811c9dc5;
    for (let i = 0; i < texto.length; i++) h = Math.imul(h ^ texto.charCodeAt(i), 0x01000193) >>> 0;
    return h.toString(16).padStart(8, '0');
}

/**
 * Une los documentos del mismo error de varios días: [{ ids, mensaje, origen, pagina, navegador, veces, dias, ultimoDia }],
 * el más reciente primero. [docs]: { id, dia, mensaje, origen, pagina, navegador, veces }.
 */
export function agruparErrores(docs) {
    const grupos = new Map();
    for (const d of [...docs].sort((a, b) => b.dia.localeCompare(a.dia))) {
        const k = [d.mensaje, d.origen, d.pagina].join('\n');
        const g = grupos.get(k);
        if (g) { g.ids.push(d.id); g.veces += d.veces; g.dias++; } else {
            grupos.set(k, { ids: [d.id], mensaje: d.mensaje, origen: d.origen, pagina: d.pagina, navegador: d.navegador, veces: d.veces, dias: 1, ultimoDia: d.dia });
        }
    }
    return [...grupos.values()].sort((a, b) => b.ultimoDia.localeCompare(a.ultimoDia) || b.veces - a.veces);
}
