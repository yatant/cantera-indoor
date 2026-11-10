// Autogenerador de la jornada semanal. Mismo algoritmo que JornadaGenerator.kt de la app (ver sus reglas):
// no toca lo puesto a mano, solo cruza equipos del mismo torneo en sus horarios permitidos, prioriza a
// quien menos ha jugado y los cruces menos repetidos (calendario todos contra todos), y da un partido
// extra al equipo impar si sobra horario. Nadie juega más de 2 veces por semana. Función pura.
import { DIAS, ESQUEMA, slotKey } from '../comun/horarios.js';
import { crucesPendientes } from '../torneos/dominio.js';

const MAX_POR_SEMANA = 2;
const clave = (n) => String(n || '').trim().toLowerCase();
const nombres = (t) => (t.equipos || []).map(e => e.nombre);
const esLiguilla = (t) => t.status === 'liguilla' && t.configLiguilla;

/** [actuales]: { slot: { local, visitor, torneoId, nombreTorneo, status? } }. Regresa { partidos, agregados, sinPartido }. */
export function generarJornada(torneos, actuales, bloqueados = new Set()) {
    const orden = Object.fromEntries(DIAS.flatMap(d => ESQUEMA[d].map(h => slotKey(d, h))).map((k, i) => [k, i]));
    const activos = torneos.filter(t => t.status !== 'inactivo');

    const veces = new Map(); // `${torneoId}|${clave}` → n
    for (const p of Object.values(actuales)) {
        const ns = [p.local, p.visitor].filter(Boolean).map(clave);
        let del = activos.filter(t => t.id === p.torneoId);
        if (!del.length) del = activos.filter(t => ns.every(n => nombres(t).map(clave).includes(n)));
        for (const t of del) for (const n of ns) veces.set(`${t.id}|${n}`, (veces.get(`${t.id}|${n}`) || 0) + 1);
    }
    const enTablero = (t, n) => veces.get(`${t.id}|${clave(n)}`) || 0;
    const libres = Object.fromEntries(activos.map(t => [t.id, nombres(t).filter(n => !enTablero(t, n))]));

    const hLig = [], hReg = {}, hExtra = [];
    for (const t of activos) {
        if (esLiguilla(t)) {
            const l = new Set(libres[t.id]);
            crucesPendientes(t).filter(c => l.has(c.local) && l.has(c.visitante)).forEach(c => hLig.push({ torneo: t, cruce: [c.local, c.visitante] }));
        } else {
            const l = libres[t.id];
            hReg[t.id] = Array.from({ length: Math.floor(l.length / 2) }, () => ({ torneo: t, cruce: null }));
            if (l.length % 2 === 1 && (t.equipos || []).length >= 2) hExtra.push({ torneo: t, cruce: null, extra: true });
        }
    }
    const huecos = [...hLig];
    for (let r = 0; Object.values(hReg).some(l => l.length > r); r++) for (const t of activos) if (hReg[t.id]?.[r]) huecos.push(hReg[t.id][r]);
    huecos.push(...hExtra);

    const opciones = huecos.map(h => [...new Set((h.torneo.horariosPermitidos || []).filter(k => k in orden && !(k in actuales) && !bloqueados.has(k)))].sort((a, b) => orden[a] - orden[b]));
    const dueno = {};
    const intentar = (i, vis) => {
        for (const k of opciones[i]) {
            if (vis.has(k)) continue; vis.add(k);
            if (dueno[k] == null || intentar(dueno[k], vis)) { dueno[k] = i; return true; }
        }
        return false;
    };
    huecos.forEach((_, i) => intentar(i, new Set()));
    const slotsPorTorneo = {};
    for (const [k, i] of Object.entries(dueno)) (slotsPorTorneo[huecos[i].torneo.id] ??= []).push([k, huecos[i]]);
    Object.values(slotsPorTorneo).forEach(l => l.sort((a, b) => orden[a[0]] - orden[b[0]]));

    const res = { ...actuales }, juegan = new Set();
    for (const t of activos) {
        const asig = slotsPorTorneo[t.id] || []; if (!asig.length) continue;
        const lig = esLiguilla(t);
        const nombreTorneo = lig ? `${t.nombre} - ${t.configLiguilla.rondaActual}` : t.nombre;
        const cruces = lig ? asig.map(a => a[1].cruce).filter(Boolean)
            : crucesRegulares(t, libres[t.id], asig.length, Object.fromEntries(nombres(t).map(n => [n, enTablero(t, n)])));
        const semana = Object.fromEntries(nombres(t).map(n => [n, enTablero(t, n)]));
        asig.forEach(([k], i) => {
            const c = cruces[i]; if (!c) return;
            const v = [semana[c[0]] || 0, semana[c[1]] || 0];
            if (v.some(x => x >= MAX_POR_SEMANA)) return;
            semana[c[0]] = v[0] + 1; semana[c[1]] = v[1] + 1;
            res[k] = { local: c[0], visitor: c[1], torneoId: t.id, nombreTorneo };
            juegan.add(`${t.id}|${c[0]}`); juegan.add(`${t.id}|${c[1]}`);
        });
    }
    const sinPartido = activos.flatMap(t => {
        const enLig = esLiguilla(t) ? new Set(crucesPendientes(t).flatMap(c => [c.local, c.visitante])) : null;
        return libres[t.id].filter(n => (!enLig || enLig.has(n)) && !juegan.has(`${t.id}|${n}`));
    });
    return { partidos: res, agregados: Object.keys(res).length - Object.keys(actuales).length, sinPartido };
}

function crucesRegulares(torneo, libres, cantidad, vecesEnTablero) {
    const jugados = {}, enf = {};
    const par = (a, b) => (a < b ? `${a}\u0000${b}` : `${b}\u0000${a}`);
    for (const g of torneo.games || []) {
        const a = g.local?.nombre, b = g.visitor?.nombre;
        jugados[a] = (jugados[a] || 0) + 1; jugados[b] = (jugados[b] || 0) + 1;
        enf[par(a, b)] = (enf[par(a, b)] || 0) + 1;
    }
    const pj = (e) => jugados[e] || 0, veces = (a, b) => enf[par(a, b)] || 0;
    const elegidos = [...libres].map((n, i) => [n, i]).sort((x, y) => (pj(x[0]) - pj(y[0])) || (x[1] - y[1])).map(x => x[0]).slice(0, cantidad * 2);

    let parejas = [];
    while (elegidos.length >= 2) {
        const a = elegidos.shift();
        let b = elegidos[0];
        for (const x of elegidos) if (veces(a, x) < veces(a, b) || (veces(a, x) === veces(a, b) && pj(x) < pj(b))) b = x;
        elegidos.splice(elegidos.indexOf(b), 1);
        parejas.push([a, b]);
    }
    let sobrante = elegidos.length === 1 ? elegidos[0] : null;
    const costo = (p) => veces(p[0], p[1]);
    for (let mejoro = true; mejoro;) {
        mejoro = false;
        for (let i = 0; i < parejas.length; i++) for (let j = i + 1; j < parejas.length; j++) {
            const [a, b] = parejas[i], [c, d] = parejas[j];
            const antes = costo([a, b]) + costo([c, d]), o1 = costo([a, c]) + costo([b, d]), o2 = costo([a, d]) + costo([b, c]);
            if (o1 < antes && o1 <= o2) { parejas[i] = [a, c]; parejas[j] = [b, d]; mejoro = true; }
            else if (o2 < antes) { parejas[i] = [a, d]; parejas[j] = [b, c]; mejoro = true; }
        }
    }
    const rr = jornadaRoundRobin(torneo, libres, cantidad, veces);
    if (rr && rr.parejas.reduce((t, p) => t + veces(p[0], p[1]), 0) <= parejas.reduce((t, p) => t + costo(p), 0)) { parejas = rr.parejas; sobrante = rr.descansa; }

    const ordenadas = parejas.map((p, i) => [p, i]).sort((x, y) => (Math.min(pj(x[0][0]), pj(x[0][1])) - Math.min(pj(y[0][0]), pj(y[0][1]))) || (x[1] - y[1])).map(x => x[0]);
    if (sobrante == null || ordenadas.length >= cantidad) return ordenadas;
    const semana = { ...vecesEnTablero };
    ordenadas.forEach(([a, b]) => { semana[a] = (semana[a] || 0) + 1; semana[b] = (semana[b] || 0) + 1; });
    const cand = nombres(torneo).filter(n => n !== sobrante && (semana[n] || 0) < MAX_POR_SEMANA);
    if (!cand.length) return ordenadas;
    const rival = cand.reduce((m, x) => {
        const k = (n) => [semana[n] || 0, veces(sobrante, n), pj(n)];
        const [a, b] = [k(x), k(m)];
        return a[0] < b[0] || (a[0] === b[0] && (a[1] < b[1] || (a[1] === b[1] && a[2] < b[2]))) ? x : m;
    });
    return [...ordenadas, [sobrante, rival]];
}

function jornadaRoundRobin(torneo, libres, cantidad, veces) {
    const equipos = [...new Set(nombres(torneo))];
    const setL = new Set(libres);
    if (equipos.length < 2 || setL.size !== equipos.length || !equipos.every(e => setL.has(e)) || cantidad < Math.floor(equipos.length / 2)) return null;
    const lista = equipos.length % 2 === 0 ? equipos : [...equipos, null], n = lista.length;
    let mejor = null;
    for (let r = 0; r < n - 1; r++) {
        const giro = [lista[0], ...Array.from({ length: n - 1 }, (_, k) => lista[1 + (k + r) % (n - 1)])];
        const cruces = Array.from({ length: n / 2 }, (_, i) => [giro[i], giro[n - 1 - i]]);
        const parejas = cruces.filter(([a, b]) => a != null && b != null);
        const d = cruces.find(([a, b]) => a == null || b == null);
        const costo = parejas.reduce((t, p) => t + veces(p[0], p[1]), 0);
        if (!mejor || costo < mejor.costo) mejor = { parejas, descansa: d ? (d[0] ?? d[1]) : null, costo };
    }
    return mejor;
}
