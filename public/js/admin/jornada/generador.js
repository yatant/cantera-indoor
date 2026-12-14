// Autogenerador de la jornada semanal. Mismo algoritmo que JornadaGenerator.kt de la app (ver sus reglas):
// no toca lo puesto a mano, solo cruza equipos del mismo torneo en sus horarios permitidos, prioriza a
// quien menos ha jugado y los cruces menos repetidos (calendario todos contra todos), y da un partido
// extra al equipo impar si sobra horario. Nadie juega más de 2 veces por semana. Regla 8: un equipo
// nunca juega a la hora en que alguno de sus jugadores juega en otra cancha (ver empalmes.js). Función pura.
import { DIAS, ESQUEMA, slotKey } from '../comun/horarios.js';
import { crucesPendientes } from '../torneos/dominio.js';
import { normalizarNombre } from '../comun/nombres.js';

const MAX_POR_SEMANA = 2;
const clave = (n) => String(n || '').trim().toLowerCase();
const nombres = (t) => (t.equipos || []).map(e => e.nombre);
const esLiguilla = (t) => t.status === 'liguilla' && t.configLiguilla;

/**
 * Regla 3 también para los partidos puestos a mano: un torneo solo va en sus horarios permitidos. Un
 * partido que ya estaba fuera de horario se puede dejar donde está, pero no moverlo a otro no permitido.
 */
export const horarioPermitido = (torneo, slot, actual = null, origen = null) =>
    (torneo?.horariosPermitidos || []).includes(slot) || (!!actual && actual.torneoId === torneo?.id && slot === origen);

/**
 * Desde la lista de Equipos: los horarios libres donde se le puede asignar partido a un equipo de [torneo].
 * [claves] son todos los horarios de la semana en orden; [ocupados] los que ya tienen partido.
 * Primero los permitidos del torneo y luego los demás (a mano se puede cualquiera; se avisa).
 * Igual que JornadaGenerator.horariosParaEquipo de la app.
 */
export const horariosParaEquipo = (torneo, claves, ocupados) => {
    const libres = claves.filter(k => !ocupados.has(k));
    const si = k => horarioPermitido(torneo, k);
    return [...libres.filter(si).map(k => ({ k, permitido: true })), ...libres.filter(k => !si(k)).map(k => ({ k, permitido: false }))];
};

/**
 * A mano sí se puede poner un partido de cualquier torneo en cualquier horario libre (el autogenerador no:
 * él solo usa los horarios permitidos). Para el editor: todos los torneos, primero los que tienen [slot].
 * Igual que JornadaGenerator.torneosParaHorarioManual de la app.
 */
export const torneosParaHorarioManual = (torneos, slot, actual = null, origen = null) => {
    const si = (t) => horarioPermitido(t, slot, actual, origen);
    return [...torneos.filter(si), ...torneos.filter(t => !si(t))];
};

/**
 * [actuales]: { slot: { local, visitor, torneoId, nombreTorneo, status? } }. [ocupadosEquipo]: { slot: Set(nombres
 * normalizados) } de equipos que no pueden jugar ahí (regla 8). Regresa { partidos, agregados, sinPartido }.
 */
export function generarJornada(torneos, actuales, bloqueados = new Set(), ocupadosEquipo = {}) {
    // Primero: los horarios con un solo equipo se completan con un rival ahí mismo (el equipo no se mueve)
    const { partidos: completos, completados } = completarSinRival(torneos, actuales, ocupadosEquipo);
    actuales = completos;
    let r = generarUnaVez(torneos, actuales, bloqueados, ocupadosEquipo);
    // Regla 8: si algún cruce no cupo, los equipos que quedaron libres se vuelven a cruzar entre sí
    for (let intentos = 0; Object.keys(ocupadosEquipo).length && r.agregados > 0 && r.sinPartido.length && intentos < 3; intentos++) {
        const otra = generarUnaVez(torneos, r.partidos, bloqueados, ocupadosEquipo);
        if (otra.agregados === 0) break;
        r = otra;
    }
    return { partidos: r.partidos, agregados: Object.keys(r.partidos).length - Object.keys(actuales).length, completados, sinPartido: r.sinPartido };
}

/**
 * Horarios con un solo equipo (falta rival, sin jugar): se les busca rival de su torneo entre los que aún no tienen
 * partido esta semana (si no queda ninguno, uno que solo tenga 1), sin mover al equipo. En liguilla, su rival del cruce pendiente. Se prefiere el rival con el que
 * menos ha jugado y luego el que menos partidos lleva; no se usa uno con jugadores en otra cancha a esa hora.
 * Regresa { partidos, completados: [claves] }. Igual que JornadaGenerator.completarSinRival de la app.
 */
export function completarSinRival(torneos, actuales, ocupadosEquipo = {}) {
    const orden = Object.fromEntries(DIAS.flatMap(d => ESQUEMA[d].map(h => slotKey(d, h))).map((k, i) => [k, i]));
    const activos = torneos.filter(t => t.status !== 'inactivo');
    const res = { ...actuales }, completados = [];
    const veces = new Map(); // `${torneoId}|${clave}` → partidos en el tablero
    for (const p of Object.values(actuales)) for (const n of [p.local, p.visitor]) if (n) veces.set(`${p.torneoId}|${clave(n)}`, (veces.get(`${p.torneoId}|${clave(n)}`) || 0) + 1);
    const pendientes = Object.keys(actuales).filter(k => !actuales[k].visitor && actuales[k].status !== 'finalizado')
        .sort((a, b) => (orden[a] ?? 1e9) - (orden[b] ?? 1e9));
    for (const k of pendientes) {
        const p = actuales[k], t = activos.find(x => x.id === p.torneoId);
        if (!t) continue;
        const o = ocupadosEquipo[k];
        const cabe = n => !o || !o.has(normalizarNombre(n));
        const vez = n => veces.get(`${t.id}|${clave(n)}`) || 0;
        // Primero los que no tienen partido; si no queda ninguno, uno con 1 (para que el horario no se quede sin rival)
        const libre = n => clave(n) !== clave(p.local) && vez(n) < MAX_POR_SEMANA && cabe(n);
        let rival = null;
        if (esLiguilla(t)) {
            const c = crucesPendientes(t).find(c => clave(c.local) === clave(p.local) || clave(c.visitante) === clave(p.local));
            const otro = c && (clave(c.local) === clave(p.local) ? c.visitante : c.local);
            if (otro && libre(otro)) rival = otro;
        } else {
            const jugados = {}, enf = {};
            for (const g of t.games || []) {
                const a = g.local?.nombre, b = g.visitor?.nombre;
                jugados[a] = (jugados[a] || 0) + 1; jugados[b] = (jugados[b] || 0) + 1;
                if (clave(a) === clave(p.local)) enf[b] = (enf[b] || 0) + 1;
                if (clave(b) === clave(p.local)) enf[a] = (enf[a] || 0) + 1;
            }
            const candidatos = nombres(t).filter(libre).map((n, i) => [n, i])
                .sort((x, y) => (vez(x[0]) - vez(y[0])) || ((enf[x[0]] || 0) - (enf[y[0]] || 0)) || ((jugados[x[0]] || 0) - (jugados[y[0]] || 0)) || (x[1] - y[1]));
            rival = candidatos[0]?.[0] || null;
        }
        if (!rival) continue;
        res[k] = { ...p, visitor: rival };
        veces.set(`${t.id}|${clave(rival)}`, vez(rival) + 1);
        completados.push(k);
    }
    return { partidos: res, completados };
}

/**
 * Pone cada cruce en uno de los [slots] (primero los del torneo, luego libres) sin que un equipo juegue donde
 * alguno de sus jugadores ya juega en otra cancha. Los cruces van en orden de prioridad y toman el primer horario posible
 * de la lista; sin empalmes queda igual que emparejarlos en orden. Regresa [[slot, cruce]].
 */
function acomodar(slots, cruces, ocupadosEquipo) {
    const cabe = (k, c) => { const o = ocupadosEquipo[k]; return !o || (!o.has(normalizarNombre(c[0])) && !o.has(normalizarNombre(c[1]))); };
    const dueno = {};
    const intentar = (i, vis) => {
        for (const k of slots) {
            if (!cabe(k, cruces[i]) || vis.has(k)) continue; vis.add(k);
            if (dueno[k] == null || intentar(dueno[k], vis)) { dueno[k] = i; return true; }
        }
        return false;
    };
    cruces.forEach((_, i) => intentar(i, new Set()));
    return slots.filter(k => dueno[k] != null).map(k => [k, cruces[dueno[k]]]);
}

function generarUnaVez(torneos, actuales, bloqueados, ocupadosEquipo) {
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

    // Regla 8: horarios que nadie tomó, por si un cruce no cabe en los suyos por un empalme
    const libresSlots = new Set(Object.keys(orden).filter(k => !(k in actuales) && !bloqueados.has(k) && dueno[k] == null));
    const res = { ...actuales }, juegan = new Set();
    for (const t of activos) {
        const asig = slotsPorTorneo[t.id] || []; if (!asig.length) continue;
        const lig = esLiguilla(t);
        const nombreTorneo = lig ? `${t.nombre} - ${t.configLiguilla.rondaActual}` : t.nombre;
        const cruces = lig ? asig.map(a => a[1].cruce).filter(Boolean)
            : crucesRegulares(t, libres[t.id], asig.length, Object.fromEntries(nombres(t).map(n => [n, enTablero(t, n)])));
        const semana = Object.fromEntries(nombres(t).map(n => [n, enTablero(t, n)]));
        // Primero sus horarios; los libres permitidos solo se usan si hay empalme (sin empalmes, todo cabe en los suyos)
        const extra = Object.keys(ocupadosEquipo).length
            ? [...new Set(t.horariosPermitidos || [])].filter(k => libresSlots.has(k)).sort((a, b) => orden[a] - orden[b]) : [];
        const puestos = acomodar([...asig.map(a => a[0]), ...extra], cruces, ocupadosEquipo).sort((a, b) => orden[a[0]] - orden[b[0]]);
        const usados = new Set(puestos.map(([k]) => k));
        extra.forEach(k => { if (usados.has(k)) libresSlots.delete(k); });
        asig.forEach(([k]) => { if (!usados.has(k)) libresSlots.add(k); }); // los que no usó quedan para otro torneo
        puestos.forEach(([k, c]) => {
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
