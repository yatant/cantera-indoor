// Salón de la fama (?s=salon): campeones de cada torneo, equipos con más títulos y récords de todos
// los tiempos. Sale de los torneos activos (que la web ya escucha) y de los de temporadas pasadas,
// que se piden una sola vez y el navegador reutiliza 3 días (ver public-app.js → pedirInactivos).
import { normalizar, nombreDe, idDe } from './utils.js';
import { procesarEstadisticas, golesDe, rondaDe } from './stats-engine.js';
import { claveResultado } from './resultados-torneo.js';

const ultimaFecha = (t) => (t.games || []).reduce((m, g) => (g?.timestamp && g.timestamp > m ? g.timestamp : m), '');

/** Subcampeón: el rival del campeón en la final (si se guardó la final). */
function subcampeonDe(t) {
    const campeon = t.configLiguilla?.campeon;
    const final = rondaDe(t.configLiguilla?.rondas?.Final).partidos[0];
    if (!campeon || !final?.local || !final?.visitante) return null;
    if (normalizar(final.local) === normalizar(campeon)) return final.visitante;
    if (normalizar(final.visitante) === normalizar(campeon)) return final.local;
    return null;
}

/**
 * Torneos con campeón, del más reciente al más viejo:
 * { torneoId, torneo, cancha, campeon, subcampeon, fecha, goleadores: [{ nombre, jugadorId, goles }] }.
 * Campeón goleador: los empatados con más goles (como lo suma la app al cerrar la final).
 */
export function campeones(torneos) {
    return (torneos || [])
        .filter(t => t?.configLiguilla?.campeon)
        .map(t => {
            const top = procesarEstadisticas(t.games || [], t.equipos || []).topGoleadores;
            const max = top[0]?.goles || 0;
            return {
                torneoId: t.id, torneo: t.nombre || '', cancha: t.cancha || null, status: t.status || null,
                campeon: t.configLiguilla.campeon,
                subcampeon: subcampeonDe(t),
                fecha: ultimaFecha(t) || null,
                goleadores: max > 0 ? top.filter(g => g.goles === max).map(g => ({ nombre: g.nombre, jugadorId: g.jugadorId, goles: g.goles })) : [],
            };
        })
        .sort((a, b) => (b.fecha || '').localeCompare(a.fecha || '') || a.torneo.localeCompare(b.torneo));
}

/**
 * Equipos con más títulos (el mismo nombre en distintos torneos cuenta junto). `torneoId` es el de su
 * título más reciente (la lista de campeones viene del más reciente al más viejo): abre su página.
 */
export function equiposMasGanadores(listaCampeones) {
    const r = {};
    (listaCampeones || []).forEach(c => {
        const k = normalizar(c.campeon);
        r[k] ??= { equipo: c.campeon, titulos: 0, finales: 0, torneos: [], torneoId: null };
        if (!r[k].titulos) { r[k].torneoId = c.torneoId || null; r[k].equipo = c.campeon; }
        r[k].titulos++;
        r[k].finales++;
        r[k].torneos.push(c.torneo);
        if (c.subcampeon) {
            const s = normalizar(c.subcampeon);
            r[s] ??= { equipo: c.subcampeon, titulos: 0, finales: 0, torneos: [], torneoId: null };
            r[s].finales++;
        }
    });
    return Object.values(r)
        .filter(e => e.titulos > 0)
        .sort((a, b) => b.titulos - a.titulos || b.finales - a.finales || a.equipo.localeCompare(b.equipo));
}

/**
 * Récords de todos los partidos guardados:
 * - mayorGoleada: la mayor diferencia (desempata más goles del ganador).
 * - masGoles: el partido con más goles entre los dos equipos.
 * - masGolesJugador: el jugador con más goles en un solo partido.
 * - hatTricks: jugadores con más partidos de 3 o más goles (los 5 primeros).
 * Cada partido trae { torneoId, torneo, clave, timestamp, local, visitor, marcador: [l, v] }.
 */
export function recordsHistoricos(torneos) {
    let mayorGoleada = null, masGoles = null, masGolesJugador = null;
    const tripletes = {};
    (torneos || []).forEach(t => {
        const idPorNombre = {};
        (t.equipos || []).forEach(eq => (eq.jugadores || []).forEach(j => {
            if (idDe(j)) idPorNombre[normalizar(nombreDe(j))] = idDe(j);
        }));
        (t.games || []).forEach(g => {
            if (!g?.local?.nombre || !g?.visitor?.nombre) return;
            const l = golesDe(g.local), v = golesDe(g.visitor);
            const partido = { torneoId: t.id, torneo: t.nombre || '', clave: claveResultado(g), timestamp: g.timestamp || null, local: g.local.nombre, visitor: g.visitor.nombre, marcador: [l, v] };
            const dif = Math.abs(l - v), alto = Math.max(l, v);
            if (dif > 0 && (!mayorGoleada || dif > mayorGoleada.dif || (dif === mayorGoleada.dif && alto > mayorGoleada.alto))) mayorGoleada = { ...partido, dif, alto };
            if (l + v > 0 && (!masGoles || l + v > masGoles.total)) masGoles = { ...partido, total: l + v };
            [[g.local, g.visitor], [g.visitor, g.local]].forEach(([lado, rival]) => (lado.jugadores || []).forEach(j => {
                const n = j.goles || 0;
                if (n <= 0) return;
                const id = j.jugadorId || idPorNombre[normalizar(j.nombre)] || null;
                if (!masGolesJugador || n > masGolesJugador.goles) masGolesJugador = { ...partido, nombre: j.nombre, jugadorId: id, equipo: lado.nombre, rival: rival.nombre, goles: n };
                if (n >= 3) {
                    const k = id || 'n:' + normalizar(j.nombre);
                    tripletes[k] ??= { key: k, jugadorId: id, nombre: j.nombre, veces: 0 };
                    tripletes[k].veces++;
                }
            }));
        });
    });
    return {
        mayorGoleada, masGoles, masGolesJugador,
        hatTricks: Object.values(tripletes).sort((a, b) => b.veces - a.veces || a.nombre.localeCompare(b.nombre)).slice(0, 5),
    };
}

/** Todo el salón de una vez. */
export function salonDeLaFama(torneos) {
    const lista = campeones(torneos);
    return { campeones: lista, equipos: equiposMasGanadores(lista), records: recordsHistoricos(torneos) };
}
