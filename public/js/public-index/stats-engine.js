import { nombreDe, idDe } from './utils.js';

const norm = (s) => (s || "").trim().toUpperCase();
export const golesDe = (equipo) => (equipo?.jugadores || []).reduce((s, j) => s + (j.goles || 0), 0);

/** Ganador de un partido por goles o, si hubo empate, por shootouts. */
export function ganadorDe(g) {
    const l = golesDe(g.local), v = golesDe(g.visitor);
    if (l > v) return g.local.nombre;
    if (v > l) return g.visitor.nombre;
    return g.ganadorShootouts || null;
}

/**
 * Tabla (3 pts victoria, 2 victoria en shootouts, 1 derrota en shootouts, 0 derrota),
 * espejo de TablaPosiciones.kt en la app (que la usa para sembrar la liguilla): cambia ambos juntos.
 * goleadores y rachas de un torneo.
 * Los goleadores se agrupan por jugadorId (jugadores de la colección) o por nombre en partidos viejos.
 */
export function procesarEstadisticas(games, equiposBase) {
    const tabla = {};
    const goleadores = {};
    const rachas = {};

    // Para ligar partidos viejos (solo nombre) con el jugador de la plantilla
    const idPorNombre = {};
    equiposBase.forEach(eq => (eq.jugadores || []).forEach(j => {
        if (idDe(j)) idPorNombre[norm(nombreDe(j))] = idDe(j);
    }));

    equiposBase.forEach(eq => {
        const k = norm(eq.nombre);
        tabla[k] = { nombre: eq.nombre, pj: 0, pts: 0, pg: 0, pgs: 0, pps: 0, pp: 0, gf: 0, gc: 0, dg: 0 };
        rachas[k] = [];
    });

    const ordenados = [...games].sort((a, b) => new Date(a.timestamp || 0) - new Date(b.timestamp || 0));
    ordenados.forEach(g => {
        const kL = norm(g.local.nombre), kV = norm(g.visitor.nombre);
        const gL = golesDe(g.local), gV = golesDe(g.visitor);
        const ganadorS = norm(g.ganadorShootouts);

        [[g.local, g.local.nombre], [g.visitor, g.visitor.nombre]].forEach(([eq, equipo]) => {
            (eq.jugadores || []).forEach(j => {
                if (!(j.goles > 0)) return;
                const id = j.jugadorId || idPorNombre[norm(j.nombre)] || null;
                const key = id || "n:" + norm(j.nombre);
                goleadores[key] ??= { key, jugadorId: id, nombre: j.nombre, equipo, goles: 0 };
                goleadores[key].goles += j.goles;
                goleadores[key].equipo = equipo;
            });
        });

        const registrar = (k, pro, contra, rival) => {
            const t = tabla[k];
            if (!t) return;
            t.pj++; t.gf += pro; t.gc += contra; t.dg = t.gf - t.gc;
            let res;
            if (pro > contra) { t.pts += 3; t.pg++; res = 'G'; }
            else if (pro < contra) { t.pp++; res = 'P'; }
            else if (ganadorS === k) { t.pts += 2; t.pgs++; res = 'GS'; }
            else { t.pts += 1; t.pps++; res = 'PS'; }
            rachas[k].push({ res, rival, marcador: `${pro}-${contra}` });
        };
        registrar(kL, gL, gV, g.visitor.nombre);
        registrar(kV, gV, gL, g.local.nombre);
    });

    const tablaOrdenada = Object.values(tabla).sort((a, b) => b.pts - a.pts || b.dg - a.dg || b.gf - a.gf || a.nombre.localeCompare(b.nombre));
    tablaOrdenada.forEach(t => { t.racha = (rachas[norm(t.nombre)] || []).slice(-5); });
    const topGoleadores = Object.values(goleadores).sort((a, b) => b.goles - a.goles || a.nombre.localeCompare(b.nombre));

    return { tabla: tablaOrdenada, topGoleadores };
}

/**
 * Resultado guardado de un partido de la jornada: el más reciente entre esos dos equipos
 * jugado desde [desde] (inicio de la semana) y antes de [hasta] (inicio de la siguiente), si se da.
 */
export function buscarResultadoPartido(games, local, visita, desde, hasta) {
    const tL = norm(local), tV = norm(visita);
    const candidatos = (games || []).filter(g => {
        const gL = norm(g.local?.nombre), gV = norm(g.visitor?.nombre);
        const mismos = (gL === tL && gV === tV) || (gL === tV && gV === tL);
        if (!mismos) return false;
        if (!g.timestamp) return true;
        const f = new Date(g.timestamp);
        return (!desde || f >= desde) && (!hasta || f < hasta);
    });
    return candidatos.sort((a, b) => new Date(b.timestamp || 0) - new Date(a.timestamp || 0))[0] || null;
}

// ---------- Liguilla ----------

export const SECUENCIA_LIGUILLA = ["Dieciseisavos", "Octavos de Final", "Cuartos de Final", "Semifinales", "Final"];

/** Las rondas se guardan como lista de cruces o como { partidos, equiposEsperando }. */
export function rondaDe(valor) {
    if (Array.isArray(valor)) return { partidos: valor, equiposEsperando: [] };
    return { partidos: valor?.partidos || [], equiposEsperando: valor?.equiposEsperando || [] };
}

/** Rondas de la liguilla en orden, con el ganador y el marcador de cada cruce. */
export function cuadroLiguilla(torneo) {
    const config = torneo?.configLiguilla;
    if (!config) return [];
    const inicio = config.fechaInicio ? new Date(config.fechaInicio) : null;
    const games = (torneo.games || []).filter(g => !inicio || (g.timestamp && new Date(g.timestamp) >= inicio));
    return SECUENCIA_LIGUILLA
        .filter(nombre => config.rondas?.[nombre])
        .map(nombre => {
            const r = rondaDe(config.rondas[nombre]);
            return {
                nombre,
                actual: nombre === config.rondaActual && !config.campeon,
                equiposEsperando: r.equiposEsperando,
                cruces: r.partidos.map(c => {
                    const g = buscarResultadoPartido(games, c.local, c.visitante);
                    const marcador = g ? (norm(g.local.nombre) === norm(c.local)
                        ? [golesDe(g.local), golesDe(g.visitor)]
                        : [golesDe(g.visitor), golesDe(g.local)]) : null;
                    return { ...c, ganador: c.ganador || (g ? ganadorDe(g) : null), marcador, shootouts: !!g?.ganadorShootouts };
                }),
            };
        });
}
