// Unificar dos jugadores que son la misma persona: [queda] se conserva y [quita] desaparece.
// Lógica pura sobre los datos tal como vienen de Firestore (no se pierden campos que no conocemos).
// Espejo de domain/UnificarJugadores.kt (mismos casos en scripts/unificar.test.mjs y UnificarJugadoresTest.kt).
import { normalizarNombre } from '../comun/nombres.js';

/** Campos de estadística que se suman al unificar. */
export const CAMPOS_STATS = ['partidos', 'goles', 'faltas', 'torneos', 'campeonatos', 'campeonGoleador', 'mvp'];

/** Estadísticas de los dos sumadas; el año de nacimiento es el de [queda] o, si no tiene, el de [quita]. */
export function sumarFichas(queda, quita) {
    const r = Object.fromEntries(CAMPOS_STATS.map(k => [k, (queda?.[k] || 0) + (quita?.[k] || 0)]));
    r.anioNacimiento = queda?.anioNacimiento || quita?.anioNacimiento || null;
    return r;
}

/** Equipos donde está [id] (por su jugadorId). */
const equiposCon = (equipos, id) => new Set((equipos || [])
    .filter(e => (e?.jugadores || []).some(j => j?.jugadorId === id)).map(e => normalizarNombre(e?.nombre)));

/**
 * Cambia a [quita] por [queda] ({ id, nombre }) en las plantillas y partidos de un torneo. Si después
 * quedan dos veces en el mismo equipo o en el mismo lado de un partido, se juntan (goles y faltas se suman).
 * Las entradas viejas sin jugadorId se reconocen por el nombre de [quita] dentro de sus equipos.
 * Regresa { equipos, games, cambio }.
 */
export function unificarEnTorneo(equipos, games, quita, queda) {
    const suyos = equiposCon(equipos, quita.id);
    const nombreQuita = normalizarNombre(quita.nombre);
    let cambio = false;
    const esQuita = (j, enSuEquipo) => (j && typeof j === 'object')
        ? (j.jugadorId ? j.jugadorId === quita.id : enSuEquipo && normalizarNombre(j.nombre) === nombreQuita)
        : (typeof j === 'string' && enSuEquipo && normalizarNombre(j) === nombreQuita);
    const cambiar = (j) => { cambio = true; return typeof j === 'string' ? { nombre: queda.nombre, jugadorId: queda.id } : { ...j, nombre: queda.nombre, jugadorId: queda.id }; };
    /** Junta las entradas repetidas de [queda] en una lista (suma goles, faltas y rojas). */
    const juntar = (lista) => {
        const r = [];
        for (const j of lista) {
            const previo = j?.jugadorId === queda.id ? r.find(x => x?.jugadorId === queda.id) : null;
            if (!previo) { r.push(j); continue; }
            cambio = true;
            for (const k of ['goles', 'faltas', 'rojas']) if (j[k]) previo[k] = (previo[k] || 0) + j[k];
        }
        return r;
    };
    const nuevosEquipos = (equipos || []).map(e => !e?.jugadores ? e : {
        ...e, jugadores: juntar(e.jugadores.map(j => (j?.jugadorId === quita.id ? cambiar(j) : j))),
    });
    const nuevosGames = (games || []).map(g => {
        if (!g || typeof g !== 'object') return g;
        const r = { ...g };
        for (const lado of ['local', 'visitor']) {
            const l = g[lado];
            if (!l?.jugadores) continue;
            const en = suyos.has(normalizarNombre(l.nombre));
            r[lado] = { ...l, jugadores: juntar(l.jugadores.map(j => (esQuita(j, en) ? cambiar(j) : j)).map(j => (j && typeof j === 'object' ? { ...j } : j))) };
        }
        if (g.mvp && esQuita(g.mvp, suyos.has(normalizarNombre(g.mvp.equipo)))) r.mvp = cambiar(g.mvp);
        return r;
    });
    return { equipos: nuevosEquipos, games: nuevosGames, cambio };
}

/**
 * Junta dos documentos historial_jugadores ({ torneos: { id: entrada } }). Si los dos jugaron el mismo
 * torneo, se juntan sus partidos (sin repetir) y basta con que uno haya sido campeón o goleador.
 */
export function unificarHistoriales(queda, quita) {
    const r = { ...(queda?.torneos || {}) };
    for (const [id, e] of Object.entries(quita?.torneos || {})) {
        const a = r[id];
        if (!a) { r[id] = e; continue; }
        const clave = (p) => `${p.ts}|${p.rv}`;
        const vistos = new Set((a.p || []).map(clave));
        r[id] = {
            ...a, eq: a.eq || e.eq, camp: !!(a.camp || e.camp), gol: !!(a.gol || e.gol),
            p: [...(a.p || []), ...(e.p || []).filter(p => !vistos.has(clave(p)))].sort((x, y) => (x.ts || '').localeCompare(y.ts || '')),
        };
    }
    return { torneos: r };
}

/** Cambia a [quita] por [queda] en las entradas de resumen/salon (goleadores, récord y hat-tricks). Regresa { torneos, cambio }. */
export function unificarSalon(torneos, quita, queda) {
    let cambio = false;
    const r = {};
    for (const [id, e] of Object.entries(torneos || {})) {
        const aparece = (e.gol || []).some(g => g.id === quita.id) || e.mj?.id === quita.id || (e.ht || []).some(h => h.id === quita.id);
        if (!aparece) { r[id] = e; continue; }
        cambio = true;
        const n = { ...e };
        if (e.gol) n.gol = e.gol.map(g => (g.id === quita.id ? { ...g, id: queda.id, n: queda.nombre } : g));
        if (e.mj?.id === quita.id) n.mj = { ...e.mj, id: queda.id, n: queda.nombre };
        if (e.ht) {
            n.ht = [];
            for (const h of e.ht) {
                const x = h.id === quita.id ? { ...h, k: queda.id, id: queda.id, n: queda.nombre } : { ...h };
                const previo = n.ht.find(y => y.k === x.k);
                if (previo) previo.x += x.x; else n.ht.push(x);
            }
        }
        r[id] = n;
    }
    return { torneos: r, cambio };
}
