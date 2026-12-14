// Comparar dos jugadores lado a lado: /jugador/{a}/vs/{b}. Solo web pública, sin lecturas nuevas:
// usa resumen/jugadores y los torneos que la web ya tiene.
import { normalizar, nombreDe, idDe } from './utils.js';
import { golesDe } from './stats-engine.js';

/** /jugador/{a}/vs/{b} (cabe en la reescritura /jugador/** del hosting). */
export const RUTA_COMPARAR = /^\/jugador\/([^/]+)\/vs\/([^/]+)\/?$/;
export const rutaComparar = (a, b) => `/jugador/${encodeURIComponent(a)}/vs/${encodeURIComponent(b)}`;

export function leerRutaComparar(pathname) {
    const m = RUTA_COMPARAR.exec(pathname || '');
    if (!m) return null;
    try { return { a: decodeURIComponent(m[1]), b: decodeURIComponent(m[2]) }; } catch { return null; }
}

const promedio = (total, partidos) => partidos ? (total || 0) / partidos : 0;

/** Renglones de la comparación; `menos` marca los que gana el que tiene menos (faltas). */
export const FILAS = [
    { clave: 'partidos', titulo: 'Partidos' },
    { clave: 'goles', titulo: 'Goles' },
    { clave: 'golesPorPartido', titulo: 'Goles por partido', decimales: 2 },
    { clave: 'torneos', titulo: 'Torneos' },
    { clave: 'campeonatos', titulo: 'Campeonatos' },
    { clave: 'campeonGoleador', titulo: 'Campeón goleador' },
    { clave: 'mvp', titulo: 'Jugador del partido' },
    { clave: 'faltasPorPartido', titulo: 'Faltas por partido', decimales: 2, menos: true },
];

const valor = (j, clave) => {
    if (clave === 'golesPorPartido') return promedio(j.goles, j.partidos);
    if (clave === 'faltasPorPartido') return promedio(j.faltas, j.partidos);
    return Number(j[clave]) || 0;
};

/**
 * Renglones con el valor de cada uno, quién gana ('a', 'b' o null si empatan) y el largo de su
 * barra (0 a 1, contra el mayor de los dos). Las faltas por partido solo cuentan si los dos jugaron.
 */
export function compararJugadores(a, b) {
    return FILAS.map(f => {
        const va = valor(a || {}, f.clave), vb = valor(b || {}, f.clave);
        const redondo = (v) => f.decimales ? +v.toFixed(f.decimales) : v;
        const ra = redondo(va), rb = redondo(vb);
        const sinDatos = f.menos && (!a?.partidos || !b?.partidos);
        let gana = null;
        if (!sinDatos && ra !== rb) gana = (f.menos ? ra < rb : ra > rb) ? 'a' : 'b';
        const max = Math.max(ra, rb);
        return {
            ...f,
            a: f.decimales ? ra.toFixed(f.decimales) : ra,
            b: f.decimales ? rb.toFixed(f.decimales) : rb,
            gana,
            pa: max > 0 ? ra / max : 0,
            pb: max > 0 ? rb / max : 0,
        };
    });
}

/** Cuántos renglones gana cada uno: { a, b }. */
export function marcadorComparacion(filas) {
    return filas.reduce((m, f) => { if (f.gana) m[f.gana]++; return m; }, { a: 0, b: 0 });
}

/**
 * Partidos en que los dos jugadores estuvieron en equipos contrarios (en cualquier torneo).
 * Los partidos viejos sin jugadorId se reconocen por el nombre en la plantilla del torneo.
 * { partidos: [{ torneoId, torneo, timestamp, equipoA, equipoB, golesEquipoA, golesEquipoB, golesA, golesB }], ganaA, ganaB, empates }
 */
export function frenteAFrente(idA, idB, torneos) {
    const partidos = [];
    (torneos || []).forEach(t => {
        const idPorNombre = {};
        (t.equipos || []).forEach(eq => (eq.jugadores || []).forEach(j => {
            if (idDe(j)) idPorNombre[normalizar(nombreDe(j))] = idDe(j);
        }));
        const idJ = (j) => j?.jugadorId || idPorNombre[normalizar(j?.nombre)] || null;
        (t.games || []).forEach(g => {
            if (!g?.local || !g?.visitor) return;
            const buscar = (id) => {
                for (const lado of [g.local, g.visitor]) {
                    const j = (lado.jugadores || []).find(x => idJ(x) === id);
                    if (j) return { lado, j };
                }
                return null;
            };
            const ea = buscar(idA), eb = buscar(idB);
            if (!ea || !eb || ea.lado === eb.lado) return;
            partidos.push({
                torneoId: t.id, torneo: t.nombre || '', timestamp: g.timestamp || null,
                equipoA: ea.lado.nombre, equipoB: eb.lado.nombre,
                golesEquipoA: golesDe(ea.lado), golesEquipoB: golesDe(eb.lado),
                golesA: ea.j.goles || 0, golesB: eb.j.goles || 0,
                ganador: golesDe(ea.lado) > golesDe(eb.lado) ? 'a' : golesDe(ea.lado) < golesDe(eb.lado) ? 'b'
                    : g.ganadorShootouts ? (normalizar(g.ganadorShootouts) === normalizar(ea.lado.nombre) ? 'a' : 'b') : null,
            });
        });
    });
    partidos.sort((x, y) => (y.timestamp || '').localeCompare(x.timestamp || ''));
    return {
        partidos,
        ganaA: partidos.filter(p => p.ganador === 'a').length,
        ganaB: partidos.filter(p => p.ganador === 'b').length,
        empates: partidos.filter(p => !p.ganador).length,
    };
}
