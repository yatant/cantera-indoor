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
