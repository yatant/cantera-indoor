// Resúmenes de torneos cerrados: la web pública ya no descarga torneos archivados.
//
//  - resumen/salon (1 documento, 1 lectura): una entrada compacta por torneo con campeón
//    (campeón, subcampeón, campeones de goleo, equipos, récords y hat-tricks). Así el Salón de la
//    fama y el buscador cuestan 1 lectura, haya 10 o 1,000 torneos. ~0.8 KB por torneo: caben unos
//    1,200 en el límite de 1 MiB (aviso con AVISO_SALON_BYTES, igual que TamanoTorneo).
//  - historial_jugadores/{jugadorId} (1 lectura al abrir una ficha): por torneo cerrado, su equipo,
//    si fue campeón o campeón goleador y cada partido que jugó. ~4 KB por torneo y jugador.
//
// Los escriben el panel y la app al cerrar la final (y «Recalcular resúmenes» en Torneos, que los
// arma desde los torneos guardados, que siguen siendo la fuente de verdad).
// Espejo de domain/ResumenesTorneo.kt de la app (mismos casos en scripts/resumenes-torneo.test.mjs
// y ResumenesTorneoTest.kt). La web los convierte de vuelta al formato de salon.js y stats-engine.js.
import { normalizar as norm, nombreDe, idDe } from './utils.js';
import { golesDe, procesarEstadisticas, rondaDe, resultadoPara } from './stats-engine.js';
import { campeones, equiposMasGanadores, recordsHistoricos } from './salon.js';
import { claveResultado } from './resultados-torneo.js';

/** Bytes a partir de los que el panel y la app avisan que resumen/salon se acerca a 1 MiB. */
export const AVISO_SALON_BYTES = 900 * 1024;
/** Arriba de esto ya no se agrega el torneo a resumen/salon (el límite de Firestore es 1 MiB por documento). */
export const LIMITE_SALON_BYTES = 1000 * 1024;

/** Tamaño aproximado de un documento (como lo cuenta Firestore: texto UTF-8 de nombres y valores). */
export const tamanoAprox = (obj) => new TextEncoder().encode(JSON.stringify(obj ?? null)).length;

const ultimaFecha = (t) => (t.games || []).reduce((m, g) => (g?.timestamp && g.timestamp > m ? g.timestamp : m), '');

function subcampeonDe(t) {
    const campeon = t.configLiguilla?.campeon;
    const final = rondaDe(t.configLiguilla?.rondas?.Final).partidos[0];
    if (!campeon || !final?.local || !final?.visitante) return null;
    if (norm(final.local) === norm(campeon)) return final.visitante;
    if (norm(final.visitante) === norm(campeon)) return final.local;
    return null;
}

/** Partido compacto de un récord: fecha, goles y equipos (local / visitante). */
const partidoCorto = (p) => p && { ts: p.timestamp || null, l: p.marcador[0], v: p.marcador[1], ln: p.local, vn: p.visitor };

/** Entrada de resumen/salon de un torneo con campeón (null si aún no tiene campeón). */
export function entradaSalon(t) {
    const campeon = t?.configLiguilla?.campeon;
    if (!campeon) return null;
    const top = procesarEstadisticas(t.games || [], t.equipos || []).topGoleadores;
    const max = top[0]?.goles || 0;
    const r = recordsHistoricos([t]);
    // Todos los hat-tricks del torneo (recordsHistoricos solo deja los 5 primeros)
    const ht = {};
    const idPorNombre = {};
    (t.equipos || []).forEach(eq => (eq.jugadores || []).forEach(j => { if (idDe(j)) idPorNombre[norm(nombreDe(j))] = idDe(j); }));
    (t.games || []).forEach(g => {
        if (!g?.local?.nombre || !g?.visitor?.nombre) return;
        [g.local, g.visitor].forEach(lado => (lado.jugadores || []).forEach(j => {
            if ((j.goles || 0) < 3) return;
            const id = j.jugadorId || idPorNombre[norm(j.nombre)] || null;
            const k = id || 'n:' + norm(j.nombre);
            ht[k] ??= { k, id, n: j.nombre, x: 0 };
            ht[k].x++;
        }));
    });
    const mj = r.masGolesJugador;
    return {
        n: t.nombre || '',
        c: t.cancha || null,
        camp: campeon,
        sub: subcampeonDe(t),
        f: ultimaFecha(t) || null,
        gol: max > 0 ? top.filter(g => g.goles === max).map(g => ({ n: g.nombre, id: g.jugadorId || null, g: g.goles })) : [],
        eqs: (t.equipos || []).map(e => e?.nombre).filter(Boolean),
        mg: partidoCorto(r.mayorGoleada),
        mt: partidoCorto(r.masGoles),
        mj: mj ? { ...partidoCorto(mj), n: mj.nombre, id: mj.jugadorId || null, eq: mj.equipo, rv: mj.rival, g: mj.goles } : null,
        ht: Object.values(ht),
    };
}

/**
 * Historial de cada jugador vinculado en un torneo con campeón: { jugadorId: entrada }.
 * Misma lógica que historialJugador (stats-engine.js), guardada por torneo.
 */
export function historialesDeTorneo(t) {
    const campeon = t?.configLiguilla?.campeon;
    if (!campeon) return {};
    const idPorNombre = {}, equipoDe = {};
    (t.equipos || []).forEach(eq => (eq.jugadores || []).forEach(j => {
        if (!idDe(j)) return;
        idPorNombre[norm(nombreDe(j))] = idDe(j);
        equipoDe[idDe(j)] = eq.nombre; // como historialJugador: el último equipo donde está inscrito
    }));
    const top = procesarEstadisticas(t.games || [], t.equipos || []).topGoleadores;
    const max = top[0]?.goles || 0;
    const goleadores = new Set(max > 0 ? top.filter(x => x.goles === max && x.jugadorId).map(x => x.jugadorId) : []);

    const res = {};
    const entrada = (id) => (res[id] ??= { n: t.nombre || '', c: t.cancha || null, eq: equipoDe[id] || null, camp: false, gol: false, p: [] });
    (t.games || []).forEach(g => {
        if (!g?.local || !g?.visitor) return;
        for (const [lado, rival] of [[g.local, g.visitor], [g.visitor, g.local]]) {
            for (const j of lado.jugadores || []) {
                const id = j?.jugadorId || idPorNombre[norm(j?.nombre)] || null;
                if (!id) continue;
                const e = entrada(id);
                if (e.p.some(x => x.ts === (g.timestamp || null) && x.rv === rival.nombre)) continue; // ya contado en este partido
                const mvp = !!g.mvp && (g.mvp.jugadorId ? g.mvp.jugadorId === id : norm(g.mvp.nombre) === norm(j.nombre) && norm(g.mvp.equipo) === norm(lado.nombre));
                e.eq ??= lado.nombre;
                e.p.push({ ts: g.timestamp || null, eq: lado.nombre, rv: rival.nombre, pro: golesDe(lado), con: golesDe(rival), r: resultadoPara(g, lado.nombre), g: j.goles || 0, f: j.faltas || 0, mvp });
            }
        }
    });
    Object.keys(equipoDe).forEach(entrada); // inscritos que no jugaron también cuentan el torneo
    Object.entries(res).forEach(([id, e]) => {
        e.camp = !!e.eq && norm(e.eq) === norm(campeon);
        e.gol = goleadores.has(id);
    });
    return res;
}

// ---------- Lectura en la web pública ----------

/** Entradas del resumen que no están entre los torneos activos (esos se calculan al momento). */
const archivadas = (resumen, activos) => Object.entries(resumen?.torneos || {}).filter(([id]) => !activos.some(t => t.id === id));

/** Partido de un récord en el formato de salon.js. */
const partidoLargo = (id, e, p) => p && { torneoId: id, torneo: e.n, clave: claveResultado({ timestamp: p.ts }), timestamp: p.ts, local: p.ln, visitor: p.vn, marcador: [p.l, p.v] };

/** Salón de la fama con resumen/salon y los torneos activos (que la web ya tiene). Igual que salonDeLaFama. */
export function salonDesdeResumen(resumen, activos = []) {
    const viejas = archivadas(resumen, activos);
    const lista = [
        ...campeones(activos),
        ...viejas.map(([id, e]) => ({
            torneoId: id, torneo: e.n, cancha: e.c, status: 'inactivo', campeon: e.camp, subcampeon: e.sub, fecha: e.f,
            goleadores: (e.gol || []).map(g => ({ nombre: g.n, jugadorId: g.id, goles: g.g })),
        })),
    ].sort((a, b) => (b.fecha || '').localeCompare(a.fecha || '') || a.torneo.localeCompare(b.torneo));

    const r = recordsHistoricos(activos);
    const tripletes = {};
    // Hat-tricks de los activos (sin el corte de 5) + los del resumen
    activos.forEach(t => (entradaSalonSinCampeon(t).ht || []).forEach(h => sumarHt(tripletes, h)));
    for (const [id, e] of viejas) {
        (e.ht || []).forEach(h => sumarHt(tripletes, h));
        const mg = partidoLargo(id, e, e.mg);
        if (mg) {
            const dif = Math.abs(mg.marcador[0] - mg.marcador[1]), alto = Math.max(...mg.marcador);
            if (!r.mayorGoleada || dif > r.mayorGoleada.dif || (dif === r.mayorGoleada.dif && alto > r.mayorGoleada.alto)) r.mayorGoleada = { ...mg, dif, alto };
        }
        const mt = partidoLargo(id, e, e.mt);
        if (mt) {
            const total = mt.marcador[0] + mt.marcador[1];
            if (!r.masGoles || total > r.masGoles.total) r.masGoles = { ...mt, total };
        }
        if (e.mj && (!r.masGolesJugador || e.mj.g > r.masGolesJugador.goles)) {
            r.masGolesJugador = { ...partidoLargo(id, e, e.mj), nombre: e.mj.n, jugadorId: e.mj.id, equipo: e.mj.eq, rival: e.mj.rv, goles: e.mj.g };
        }
    }
    r.hatTricks = Object.values(tripletes)
        .map(h => ({ key: h.k, jugadorId: h.id, nombre: h.n, veces: h.x }))
        .sort((a, b) => b.veces - a.veces || a.nombre.localeCompare(b.nombre)).slice(0, 5);
    return { campeones: lista, equipos: equiposMasGanadores(lista), records: r };
}

function sumarHt(tripletes, h) {
    tripletes[h.k] ??= { ...h, x: 0 };
    tripletes[h.k].x += h.x;
}

/** Hat-tricks de un torneo activo (aunque no tenga campeón todavía). */
function entradaSalonSinCampeon(t) {
    return entradaSalon({ ...t, configLiguilla: { ...(t.configLiguilla || {}), campeon: t.configLiguilla?.campeon || '-' } }) || { ht: [] };
}

/** Torneos archivados para el buscador: { id, nombre, cancha, status, equipos: [{ nombre }] }. */
export function torneosDelResumen(resumen, activos = []) {
    return archivadas(resumen, activos).map(([id, e]) => ({ id, nombre: e.n, cancha: e.c, status: 'inactivo', equipos: (e.eqs || []).map(nombre => ({ nombre })) }));
}

/**
 * Historial de un jugador con su documento historial_jugadores/{id} y los torneos activos.
 * Mismo formato que historialJugador (stats-engine.js): { porTorneo, partidos }.
 */
export function historialDesdeResumen(doc, activos, historialActivos) {
    const porTorneo = [...historialActivos.porTorneo], partidos = [...historialActivos.partidos];
    archivadas(doc, activos).forEach(([torneoId, e]) => {
        const pj = e.p || [];
        porTorneo.push({
            torneoId, torneo: e.n, status: 'inactivo', equipo: e.eq, pj: pj.length,
            goles: pj.reduce((s, p) => s + (p.g || 0), 0), mvp: pj.filter(p => p.mvp).length,
            campeon: !!e.camp, goleador: !!e.gol,
            ultimo: pj.reduce((m, p) => (p.ts && (!m || p.ts > m) ? p.ts : m), null),
        });
        pj.forEach(p => partidos.push({
            torneoId, torneo: e.n, timestamp: p.ts, equipo: p.eq, rival: p.rv, pro: p.pro, contra: p.con,
            resultado: p.r, goles: p.g || 0, faltas: p.f || 0, mvp: !!p.mvp,
        }));
    });
    const activo = (r) => (r.status === 'inactivo' ? 0 : 1);
    porTorneo.sort((a, b) => activo(b) - activo(a) || (b.ultimo || '').localeCompare(a.ultimo || '') || (a.torneo || '').localeCompare(b.torneo || ''));
    partidos.sort((a, b) => (b.timestamp || '').localeCompare(a.timestamp || ''));
    return { porTorneo, partidos };
}

/**
 * Partidos frente a frente de dos jugadores en torneos archivados, desde sus dos historiales
 * (mismo partido: mismo torneo, misma fecha y equipos contrarios). Formato de frenteAFrente.
 */
export function frenteDesdeHistoriales(docA, docB, activos = []) {
    const partidos = [];
    const deB = Object.fromEntries(archivadas(docB, activos));
    archivadas(docA, activos).forEach(([torneoId, ea]) => {
        const eb = deB[torneoId];
        if (!eb) return;
        (ea.p || []).forEach(pa => {
            const pb = (eb.p || []).find(x => x.ts === pa.ts && norm(x.eq) === norm(pa.rv) && norm(x.rv) === norm(pa.eq));
            if (!pb) return;
            const gana = (r) => r === 'G' || r === 'GS';
            partidos.push({
                torneoId, torneo: ea.n, timestamp: pa.ts, equipoA: pa.eq, equipoB: pb.eq,
                golesEquipoA: pa.pro, golesEquipoB: pb.pro, golesA: pa.g || 0, golesB: pb.g || 0,
                ganador: gana(pa.r) ? 'a' : gana(pb.r) ? 'b' : null,
            });
        });
    });
    return partidos;
}
