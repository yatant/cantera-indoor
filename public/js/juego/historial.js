// Copa Cantera: estadísticas que se guardan en el teléfono (localStorage), sin Firestore: partidos,
// y por cada jugador real goles, asistencias, tiros, faltas, tarjetas, atajadas, robos, súper usados,
// partidos jugados y cuántas veces lo elegiste. Lógica pura (pruebas en scripts/juego.test.mjs);
// juego.js lo lee y escribe al terminar cada partido.

export const CLAVE_HISTORIAL = 'copaCanteraHistorial';
const VERSION = 1;
/** Lo que se cuenta de cada jugador. */
export const CAMPOS = ['pj', 'goles', 'asistencias', 'tiros', 'faltas', 'amarillas', 'rojas', 'atajadas', 'robos', 'supers', 'elegido'];
/** Máximo de jugadores que se guardan (para no crecer sin fin): se quedan los de más partidos. */
export const MAX_JUGADORES = 400;

export function nuevoHistorial() {
    return { v: VERSION, partidos: 0, ganados: 0, empatados: 0, perdidos: 0, golesFavor: 0, golesContra: 0, jugadores: {} };
}

/** Lee lo guardado; si está roto o es de otra versión, empieza de nuevo. */
export function leerHistorial(texto) {
    try {
        const h = JSON.parse(texto || 'null');
        if (!h || h.v !== VERSION || typeof h.jugadores !== 'object') return nuevoHistorial();
        return h;
    } catch { return nuevoHistorial(); }
}

const num = (v) => (Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);
function fila(h, id, nombre) {
    const j = h.jugadores[id] || (h.jugadores[id] = { nombre: nombre || id });
    if (nombre) j.nombre = nombre;
    return j;
}

/**
 * Suma un partido. `jugadores` = [{ id, nombre }] de los que jugaron (los dos equipos), `registro`
 * = partido.registro del motor y `goles` = [tuyos, del rival]. `cuenta` = false para no sumar el
 * resultado (p. ej. 2 jugadores, donde no hay "tuyo").
 */
export function sumarPartido(h, { jugadores = [], registro = {}, goles = [0, 0], cuenta = true }) {
    if (cuenta) {
        h.partidos++;
        const [a, b] = goles.map(num);
        h.golesFavor += a; h.golesContra += b;
        if (a > b) h.ganados++; else if (a === b) h.empatados++; else h.perdidos++;
    }
    for (const { id, nombre } of jugadores) {
        if (!id || String(id).startsWith('refuerzo-')) continue;
        const j = fila(h, id, nombre);
        j.pj = num(j.pj) + 1;
        const r = registro[id] || {};
        for (const c of CAMPOS) if (c !== 'pj' && c !== 'elegido' && r[c]) j[c] = num(j[c]) + num(r[c]);
    }
    recortar(h);
    return h;
}

/** Suma 1 a «elegido» de cada jugador de tu equipo (al empezar un torneo). */
export function sumarElegidos(h, jugadores) {
    for (const { id, nombre } of jugadores) {
        if (!id) continue;
        const j = fila(h, id, nombre);
        j.elegido = num(j.elegido) + 1;
    }
    recortar(h);
    return h;
}

function recortar(h) {
    const ids = Object.keys(h.jugadores);
    if (ids.length <= MAX_JUGADORES) return;
    ids.sort((a, b) => (num(h.jugadores[b].pj) + num(h.jugadores[b].elegido)) - (num(h.jugadores[a].pj) + num(h.jugadores[a].elegido)));
    for (const id of ids.slice(MAX_JUGADORES)) delete h.jugadores[id];
}

/** Valor para ordenar: un campo, o 'tarjetas' (amarillas + 3 × rojas) o 'faltistas' (faltas + tarjetas). */
export function valor(j, campo) {
    if (campo === 'tarjetas') return num(j.amarillas) + 3 * num(j.rojas);
    if (campo === 'faltistas') return num(j.faltas) + num(j.amarillas) + 3 * num(j.rojas);
    return num(j[campo]);
}

/** Los `n` primeros por `campo` (solo los que tienen algo), con empates por partidos jugados. */
export function ranking(h, campo, n = 10) {
    return Object.entries(h.jugadores)
        .map(([id, j]) => ({ id, ...j, valor: valor(j, campo) }))
        .filter(j => j.valor > 0)
        .sort((a, b) => b.valor - a.valor || num(a.pj) - num(b.pj) || String(a.nombre).localeCompare(String(b.nombre), 'es'))
        .slice(0, n);
}

/** Los `n` primeros de un objeto { id: número } (goleadores o elecciones de Firestore). */
export function rankingDe(objeto, n = 10) {
    return Object.entries(objeto || {}).filter(([, v]) => num(v) > 0).sort((a, b) => num(b[1]) - num(a[1])).slice(0, n);
}
