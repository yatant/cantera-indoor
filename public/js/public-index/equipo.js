// Página de cada equipo: /equipo/{torneoId}/{nombre}. Solo existe en la web pública (no tiene espejo
// en la app: es para el público). No gasta lecturas: sale del torneo que la web ya escucha (o de los
// torneos de temporadas pasadas, que ya se guardan en el navegador 3 días).
import { normalizar, nombreDe, idDe } from './utils.js';
import { procesarEstadisticas, golesDe, resultadoPara } from './stats-engine.js';
import { claveResultado } from './resultados-torneo.js';

/** /equipo/{torneoId}/{nombre} (el hosting la reescribe a index.html, como /jugador/…). */
export const RUTA_EQUIPO = /^\/equipo\/([^/]+)\/([^/]+)\/?$/;

export const rutaEquipo = (torneoId, nombre) => `/equipo/${encodeURIComponent(torneoId)}/${encodeURIComponent(nombre)}`;

/** { torneoId, equipo } de la dirección, o null si no es la página de un equipo. */
export function leerRutaEquipo(pathname) {
    const m = RUTA_EQUIPO.exec(pathname || '');
    if (!m) return null;
    try { return { torneoId: decodeURIComponent(m[1]), equipo: decodeURIComponent(m[2]) }; } catch { return null; }
}

/** El equipo [nombre] del torneo (sin importar acentos ni mayúsculas), o null. */
export const equipoDe = (torneo, nombre) =>
    (torneo?.equipos || []).find(e => normalizar(e.nombre) === normalizar(nombre)) || null;

const lados = (g, nombre) => {
    const esLocal = normalizar(g.local?.nombre) === normalizar(nombre);
    const esVisita = normalizar(g.visitor?.nombre) === normalizar(nombre);
    if (!esLocal && !esVisita) return null;
    return esLocal ? [g.local, g.visitor] : [g.visitor, g.local];
};

/**
 * Todo lo de un equipo en su torneo: lugar en la tabla, su fila, partidos jugados (el más reciente
 * primero), goleadores del equipo, MVP de sus partidos, mayor victoria y si fue campeón.
 * null si el torneo no tiene ese equipo.
 */
export function resumenEquipo(torneo, nombre) {
    const eq = equipoDe(torneo, nombre);
    if (!torneo || !eq) return null;
    const games = (torneo.games || []).filter(g => g?.local?.nombre && g?.visitor?.nombre);
    const { tabla } = procesarEstadisticas(games, torneo.equipos || []);
    const i = tabla.findIndex(f => normalizar(f.nombre) === normalizar(eq.nombre));

    // Para ligar partidos viejos (solo nombre) con la ficha del jugador
    const idPorNombre = {};
    (eq.jugadores || []).forEach(j => { if (idDe(j)) idPorNombre[normalizar(nombreDe(j))] = idDe(j); });

    const goles = {};
    const mvps = [];
    const partidos = [];
    games.forEach(g => {
        const par = lados(g, eq.nombre);
        if (!par) return;
        const [propio, rival] = par;
        (propio.jugadores || []).forEach(j => {
            if (!(j.goles > 0)) return;
            const id = j.jugadorId || idPorNombre[normalizar(j.nombre)] || null;
            const k = id || 'n:' + normalizar(j.nombre);
            goles[k] ??= { key: k, jugadorId: id, nombre: j.nombre, goles: 0, partidos: 0 };
            goles[k].goles += j.goles;
            goles[k].partidos++;
        });
        if (g.mvp?.nombre && normalizar(g.mvp.equipo) === normalizar(eq.nombre)) mvps.push({ ...g.mvp, timestamp: g.timestamp || null });
        partidos.push({
            clave: claveResultado(g), timestamp: g.timestamp || null,
            rival: rival.nombre, pro: golesDe(propio), contra: golesDe(rival),
            resultado: resultadoPara(g, eq.nombre),
            mvp: g.mvp?.nombre && normalizar(g.mvp.equipo) === normalizar(eq.nombre) ? g.mvp.nombre : null,
        });
    });
    partidos.sort((a, b) => (b.timestamp || '').localeCompare(a.timestamp || ''));

    const mayorVictoria = partidos.filter(p => p.pro > p.contra)
        .sort((a, b) => (b.pro - b.contra) - (a.pro - a.contra) || b.pro - a.pro)[0] || null;

    // MVP del equipo: el que más veces fue jugador del partido
    const porMvp = {};
    mvps.forEach(m => {
        const k = m.jugadorId || 'n:' + normalizar(m.nombre);
        porMvp[k] ??= { key: k, jugadorId: m.jugadorId || idPorNombre[normalizar(m.nombre)] || null, nombre: m.nombre, veces: 0 };
        porMvp[k].veces++;
    });

    const campeon = torneo.configLiguilla?.campeon;
    return {
        torneoId: torneo.id, torneo: torneo.nombre || '', status: torneo.status || null,
        equipo: eq.nombre,
        posicion: i < 0 ? null : i + 1, total: tabla.length, fila: i < 0 ? null : tabla[i],
        partidos,
        goleadores: Object.values(goles).sort((a, b) => b.goles - a.goles || a.nombre.localeCompare(b.nombre)),
        mvps: Object.values(porMvp).sort((a, b) => b.veces - a.veces || a.nombre.localeCompare(b.nombre)),
        mayorVictoria,
        campeon: !!campeon && normalizar(campeon) === normalizar(eq.nombre),
        plantilla: (eq.jugadores || []).map(j => ({ nombre: nombreDe(j), id: idDe(j) })).filter(j => j.nombre),
    };
}
