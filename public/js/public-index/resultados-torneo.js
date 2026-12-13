/**
 * RESULTADOS DEL TORNEO (web pública)
 * Lista completa de partidos jugados, paginada de 5 en 5, y la clave con la que se abre
 * (y se comparte) el detalle de uno de ellos.
 */

import { DIAS } from './utils.js';

export const RESULTADOS_POR_PAGINA = 5;

/** Partidos jugados con los dos equipos, del más reciente al más viejo. */
export const resultadosOrdenados = (games) =>
    (games || []).filter(g => g?.local?.nombre && g?.visitor?.nombre)
        .sort((a, b) => new Date(b.timestamp || 0) - new Date(a.timestamp || 0));

/** Total de páginas (al menos 1, aunque no haya partidos). */
export const totalPaginas = (n, porPagina = RESULTADOS_POR_PAGINA) => Math.max(1, Math.ceil(n / porPagina));

/** Página [pagina] (empieza en 1, se ajusta al rango) de [lista]: { items, pagina, total, desde, hasta }. */
export function paginar(lista, pagina, porPagina = RESULTADOS_POR_PAGINA) {
    const total = totalPaginas(lista.length, porPagina);
    const p = Math.min(Math.max(1, Math.floor(pagina) || 1), total);
    const ini = (p - 1) * porPagina;
    const items = lista.slice(ini, ini + porPagina);
    return { items, pagina: p, total, desde: items.length ? ini + 1 : 0, hasta: ini + items.length };
}

/**
 * Clave estable de un partido jugado (va en el enlace ?r=…): la hora en que se guardó en base 36.
 * Si dos partidos se guardaron en el mismo milisegundo, los equipos los distinguen.
 */
export const claveResultado = (g) => {
    const t = new Date(g?.timestamp || 0).getTime();
    return Number.isFinite(t) && t > 0 ? t.toString(36) : '';
};

/** El partido de [games] con esa clave (null si ya no existe). */
export const buscarResultado = (games, clave) =>
    clave ? (games || []).find(g => g?.local?.nombre && g?.visitor?.nombre && claveResultado(g) === clave) || null : null;

/**
 * Partido jugado con la forma de un partido de la jornada, para abrirlo en la misma hoja de detalle:
 * { key, torneoId, torneo, dia, hora, fechaTexto, local, visitor, finalizado, resultado, esResultado }.
 */
export function partidoDeResultado(g, torneo) {
    const f = g?.timestamp ? new Date(g.timestamp) : null;
    const valida = f && !Number.isNaN(f.getTime());
    const dia = valida ? (['Domingo', ...DIAS][f.getDay()]) : '';
    const hora = valida ? `${String(f.getHours()).padStart(2, '0')}:${String(f.getMinutes()).padStart(2, '0')}` : '';
    const fecha = valida ? `${f.getDate()} ${f.toLocaleDateString('es-MX', { month: 'short' }).replace('.', '')}` : '';
    return {
        key: 'r-' + claveResultado(g),
        torneoId: torneo?.id || '',
        torneo: torneo?.nombre || '',
        dia,
        hora,
        fechaTexto: valida ? `${dia} ${fecha} · ${hora}` : '',
        local: g.local.nombre,
        visitor: g.visitor.nombre,
        finalizado: true,
        resultado: g,
        esResultado: true,
    };
}
