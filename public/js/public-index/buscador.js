// Buscador de toda la web: jugadores, equipos y torneos con lo que ya está cargado (0 lecturas).
import { normalizar, cercania, coincide } from './utils.js';

/** Letras mínimas para buscar (con una sola letra sale media liga). */
export const MIN_LETRAS = 2;

/**
 * Resultados de [q] ordenados por parecido:
 * - jugadores: de resumen/jugadores ({ id, nombre, … }).
 * - equipos: de los torneos (activos primero; un mismo nombre puede estar en varios torneos).
 * - torneos: por nombre.
 * Cada lista trae a lo más [max]. Con menos de MIN_LETRAS letras regresa listas vacías.
 */
export function buscarTodo(q, { jugadores = [], torneos = [] } = {}, max = 6) {
    const texto = (q || '').trim();
    const vacio = { jugadores: [], equipos: [], torneos: [], total: 0 };
    if (normalizar(texto).replace(/\s/g, '').length < MIN_LETRAS) return vacio;

    const ordenar = (lista, nombre, extra = () => 0) => lista
        .map(x => ({ x, p: Math.max(cercania(texto, nombre(x)), coincide(texto, nombre(x)) ? 1.2 : 0) }))
        .filter(r => r.p > 0)
        .map(r => ({ x: r.x, p: r.p + extra(r.x) }))
        .sort((a, b) => b.p - a.p || nombre(a.x).localeCompare(nombre(b.x)))
        .slice(0, max)
        .map(r => r.x);

    const activo = (t) => t.status === 'inactivo' ? 0 : 1;
    const equipos = [];
    [...torneos].sort((a, b) => activo(b) - activo(a)).forEach(t => (t.equipos || []).forEach(e => {
        if (e?.nombre) equipos.push({ nombre: e.nombre, torneoId: t.id, torneo: t.nombre || '', activo: !!activo(t), cancha: t.cancha || null });
    }));

    const r = {
        jugadores: ordenar(jugadores.filter(j => j?.nombre), j => j.nombre),
        // Un poco más arriba los equipos de torneos activos
        equipos: ordenar(equipos, e => e.nombre, e => e.activo ? 0.1 : 0),
        torneos: ordenar(torneos.filter(t => t?.nombre), t => t.nombre, t => activo(t) * 0.1),
    };
    r.total = r.jugadores.length + r.equipos.length + r.torneos.length;
    return r;
}

/**
 * Parte [texto] en trozos para resaltar lo que coincide con [q] (sin importar acentos ni mayúsculas).
 * Regresa [{ t, m }]: m = true en los trozos que coinciden con alguna palabra buscada.
 */
export function partesResaltadas(texto, q) {
    const t = String(texto || '');
    const palabras = normalizar(q).split(' ').filter(Boolean);
    if (!t || !palabras.length) return [{ t, m: false }];
    let plano = '';
    const origen = [];
    for (let i = 0; i < t.length; i++) {
        for (const c of t[i].normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()) { plano += c; origen.push(i); }
    }
    const marca = new Array(t.length).fill(false);
    palabras.forEach(p => {
        for (let k = plano.indexOf(p); k >= 0; k = plano.indexOf(p, k + p.length)) {
            for (let j = k; j < k + p.length; j++) marca[origen[j]] = true;
        }
    });
    const partes = [];
    for (let i = 0; i < t.length; i++) {
        const ult = partes[partes.length - 1];
        if (ult && ult.m === marca[i]) ult.t += t[i]; else partes.push({ t: t[i], m: marca[i] });
    }
    return partes;
}

/** Agrega [q] al inicio de las búsquedas recientes, sin repetir (sin importar acentos) y con un tope de [max]. */
export function agregarReciente(lista, q, max = 6) {
    const texto = (q || '').trim().replace(/\s+/g, ' ');
    if (normalizar(texto).replace(/\s/g, '').length < MIN_LETRAS) return lista || [];
    return [texto, ...(lista || []).filter(x => normalizar(x) !== normalizar(texto))].slice(0, max);
}

/**
 * El primer lugar de cada torneo que ya tiene partidos jugados, para sugerirlo en el buscador.
 * [statsPorId]: { [torneoId]: { tabla } } (stats-engine). Salen en el orden de [torneos].
 */
export function punterosDeTorneos(torneos, statsPorId) {
    return (torneos || []).map(t => {
        const f = statsPorId?.[t.id]?.tabla?.[0];
        return f && f.pj > 0 ? { equipo: f.nombre, pts: f.pts, pj: f.pj, torneoId: t.id, torneo: t.nombre || '' } : null;
    }).filter(Boolean);
}
