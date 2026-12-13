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
 * Tabla (3 pts victoria, 2 victoria en shootouts, 2 a cada uno si siguen empatados tras el desempate
 * (`empateDesempate`), 1 derrota en shootouts, 0 derrota),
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
        tabla[k] = { nombre: eq.nombre, pj: 0, pts: 0, pg: 0, pgs: 0, pes: 0, pps: 0, pp: 0, gf: 0, gc: 0, dg: 0 };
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
            else if (g.empateDesempate) { t.pts += 2; t.pes++; res = 'ES'; }
            else { t.pts += 1; t.pps++; res = 'PS'; }
            rachas[k].push({ res, rival, marcador: `${pro}-${contra}` });
        };
        registrar(kL, gL, gV, g.visitor.nombre);
        registrar(kV, gV, gL, g.local.nombre);
    });

    const tablaOrdenada = Object.values(tabla).sort((a, b) => b.pts - a.pts || b.dg - a.dg || b.gf - a.gf || a.nombre.localeCompare(b.nombre));
    tablaOrdenada.forEach(t => { t.racha = (rachas[norm(t.nombre)] || []).slice(-5); });
    const topGoleadores = Object.values(goleadores).sort((a, b) => b.goles - a.goles || a.nombre.localeCompare(b.nombre));

    return { tabla: tablaOrdenada, topGoleadores, juegoLimpio: mejorJuegoLimpio(games, equiposBase) };
}

/**
 * Equipo(s) con mejor juego limpio, solo con las faltas que ya se guardan en cada partido.
 * Por jugador y partido, la misma regla del marcador: 3 a 5 faltas = amarilla (1 punto),
 * 6 o más = roja (3 puntos). Gana el menor promedio de puntos por partido; si empatan, menos
 * faltas por partido. Devuelve los nombres empatados en el primer lugar, o [] si todavía no se
 * distingue nadie (sin partidos o todos los equipos iguales).
 */
export function mejorJuegoLimpio(games, equiposBase) {
    const equipos = {};
    equiposBase.forEach(eq => { equipos[norm(eq.nombre)] = { nombre: eq.nombre, pj: 0, pts: 0, faltas: 0 }; });
    games.forEach(g => [g.local, g.visitor].forEach(eq => {
        const e = equipos[norm(eq?.nombre)];
        if (!e) return;
        e.pj++;
        (eq.jugadores || []).forEach(j => {
            const f = j.faltas || 0;
            e.faltas += f;
            e.pts += f >= 6 ? 3 : f >= 3 ? 1 : 0;
        });
    }));
    const jugaron = Object.values(equipos).filter(e => e.pj > 0);
    if (jugaron.length < 2) return [];
    // Comparación sin decimales: a.pts/a.pj contra b.pts/b.pj
    const cmp = (a, b) => (a.pts * b.pj - b.pts * a.pj) || (a.faltas * b.pj - b.faltas * a.pj);
    const mejor = jugaron.reduce((m, e) => (cmp(e, m) < 0 ? e : m));
    const empatados = jugaron.filter(e => cmp(e, mejor) === 0);
    return empatados.length === jugaron.length ? [] : empatados.map(e => e.nombre);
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

// ---------- Historial de un jugador ----------

/** "G", "GS", "ES", "PS" o "P" desde el punto de vista de [equipo] (mismas letras que la racha de la tabla). */
export function resultadoPara(g, equipo) {
    const esLocal = norm(g.local.nombre) === norm(equipo);
    const pro = golesDe(esLocal ? g.local : g.visitor), contra = golesDe(esLocal ? g.visitor : g.local);
    if (pro > contra) return 'G';
    if (pro < contra) return 'P';
    if (norm(g.ganadorShootouts) === norm(equipo)) return 'GS';
    return g.empateDesempate ? 'ES' : 'PS';
}

/**
 * Historial de un jugador de la colección en los torneos dados (activos e inactivos):
 * - porTorneo: equipo, partidos, goles, MVP y si fue campeón o campeón goleador en cada torneo.
 * - partidos: cada partido que jugó, del más reciente al más viejo.
 * Los partidos viejos no traen jugadorId: se le reconoce por su nombre en la plantilla del torneo.
 */
export function historialJugador(jugadorId, torneos) {
    const porTorneo = [];
    const partidos = [];
    (torneos || []).forEach(t => {
        const idPorNombre = {};
        let equipo = null;
        (t.equipos || []).forEach(eq => (eq.jugadores || []).forEach(j => {
            if (!idDe(j)) return;
            idPorNombre[norm(nombreDe(j))] = idDe(j);
            if (idDe(j) === jugadorId) equipo = eq.nombre;
        }));
        const esEl = (j) => j && (j.jugadorId ? j.jugadorId === jugadorId : idPorNombre[norm(j.nombre)] === jugadorId);

        const resumen = { torneoId: t.id, torneo: t.nombre, status: t.status, equipo, pj: 0, goles: 0, mvp: 0, campeon: false, goleador: false, ultimo: null };
        (t.games || []).forEach(g => {
            if (!g?.local || !g?.visitor) return;
            for (const [lado, rival] of [[g.local, g.visitor], [g.visitor, g.local]]) {
                const j = (lado.jugadores || []).find(esEl);
                if (!j) continue;
                const mvp = !!g.mvp && (g.mvp.jugadorId ? g.mvp.jugadorId === jugadorId : norm(g.mvp.nombre) === norm(j.nombre) && norm(g.mvp.equipo) === norm(lado.nombre));
                resumen.pj++;
                resumen.goles += j.goles || 0;
                if (mvp) resumen.mvp++;
                resumen.equipo ??= lado.nombre;
                if (!resumen.ultimo || (g.timestamp || '') > resumen.ultimo) resumen.ultimo = g.timestamp || resumen.ultimo;
                partidos.push({
                    torneoId: t.id, torneo: t.nombre, timestamp: g.timestamp || null,
                    equipo: lado.nombre, rival: rival.nombre,
                    pro: golesDe(lado), contra: golesDe(rival),
                    resultado: resultadoPara(g, lado.nombre),
                    goles: j.goles || 0, faltas: j.faltas || 0, mvp,
                });
                break;
            }
        });
        if (!resumen.equipo) return; // no jugó ni está inscrito en este torneo

        const campeon = t.configLiguilla?.campeon;
        resumen.campeon = !!campeon && norm(campeon) === norm(resumen.equipo);
        // Campeón goleador: solo cuando el torneo ya terminó (como lo suma la app al cerrar la final)
        if (campeon) {
            const top = procesarEstadisticas(t.games || [], t.equipos || []).topGoleadores;
            const max = top[0]?.goles || 0;
            resumen.goleador = max > 0 && top.some(x => x.goles === max && x.jugadorId === jugadorId);
        }
        porTorneo.push(resumen);
    });

    const activo = (r) => r.status === 'inactivo' ? 0 : 1;
    porTorneo.sort((a, b) => activo(b) - activo(a) || (b.ultimo || '').localeCompare(a.ultimo || '') || (a.torneo || '').localeCompare(b.torneo || ''));
    partidos.sort((a, b) => (b.timestamp || '').localeCompare(a.timestamp || ''));
    return { porTorneo, partidos };
}

/**
 * Veces que cada jugador fue MVP, contadas desde los partidos guardados ({ jugadorId: n }).
 * La app solo suma `mvp` a jugadores vinculados en la plantilla; si el MVP jugó con un nombre
 * sin vincular, aquí se le reconoce por su nombre en las plantillas del torneo (como en su historial).
 */
export function mvpPorJugador(torneos) {
    const cuenta = {};
    (torneos || []).forEach(t => {
        const idPorNombre = {};
        (t.equipos || []).forEach(eq => (eq.jugadores || []).forEach(j => {
            if (idDe(j)) idPorNombre[norm(nombreDe(j))] = idDe(j);
        }));
        (t.games || []).forEach(g => {
            if (!g?.mvp?.nombre) return;
            const id = g.mvp.jugadorId || idPorNombre[norm(g.mvp.nombre)];
            if (id) cuenta[id] = (cuenta[id] || 0) + 1;
        });
    });
    return cuenta;
}
