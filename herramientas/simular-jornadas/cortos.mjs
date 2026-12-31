// Torneos cortos (eliminación directa y Mundial) conviviendo con las ligas: usa la lógica REAL del panel para el calendario
// y el autogenerador, juega todos los partidos y revisa por su cuenta que nadie se empalme. Lo usa correr.mjs.
import { crear, SLOTS, azar } from './simulador.mjs';

const R = new URL('../../public/js/', import.meta.url).href;
const C = await import(R + 'public-index/torneo-corto.js');
const E = await import(R + 'admin/jornada/empalmes.js');
const { generarJornada } = await import(R + 'admin/jornada/generador.js');
const CAN = ['rapido', 'mini6', 'f7'];
const min = (h) => { const [a, b] = h.split(':').map(Number); return a * 60 + b; };
const partir = (k) => { const i = k.indexOf('-'); return [k.slice(0, i), min(k.slice(i + 1))]; };
const encima = (a, b) => { const [d, x] = partir(a), [e, y] = partir(b); return d === e && Math.abs(x - y) < 50; };

/** Un torneo corto con [n] equipos hechos con jugadores que también están en las ligas. */
function crearCorto(tipo, n, cancha, ligas, r) {
    const gente = [...new Map(ligas.flatMap(t => t.equipos.flatMap(e => e.jugadores)).map(j => [j.jugadorId, j])).values()];
    const equipos = Array.from({ length: n }, (_, i) => ({ nombre: `C${i + 1}`, jugadores: Array.from({ length: 10 }, () => gente.splice(Math.floor(r() * gente.length), 1)[0]) }));
    return { id: 'corto', nombre: 'Copa', tipo, cancha, status: 'activo', games: [], equipos, horariosPermitidos: [], corto: { sorteo: equipos.map(e => e.nombre), tercerLugar: r() < .5, partidos: [], horarios: [], publicado: true, semanas: [] } };
}

/** Horarios propios desde el miércoles, [cuantos] días (7 tocan dos semanas): por la mañana, que la liga no usa, y por la noche, que sí. */
function horariosPropios(r, cuantos = 7) {
    const dias = [13, 14, 15, 16, 17, 18, 19].slice(0, cuantos).map(d => `2027-01-${d}`);
    // Con pocos días se juega de corrido, de la mañana a la noche
    if (cuantos < 7) return dias.flatMap(f => Array.from({ length: 17 }, (_, i) => 480 + 50 * i).map(m => `${f} ${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`));
    return dias.flatMap(f => (r() < .5 ? ['08:00', '08:50', '09:40', '10:30', '11:20', '12:10'] : ['16:00', '16:50', '17:40', '18:30', '19:20', '20:10']).map(h => `${f} ${h}`));
}

function ligasDeSemana(ligas, corto, propios, jor) {
    for (const c of CAN) {
        const base = c === corto.cancha ? propios : {}, otras = Object.fromEntries(CAN.filter(x => x !== c).map(x => [x, jor[x] || (x === corto.cancha ? propios : {})]));
        const o = E.bloqueos(E.ocupados(c, [...ligas, corto], otras, SLOTS));
        jor[c] = generarJornada([...ligas, corto].filter(t => t.cancha === c), base, new Set(), o, { llenar: true }).partidos;
    }
    return jor;
}

/** Una prueba completa. [primero]: 'corto' (se publica y luego se autogeneran las ligas) o 'liga'. */
function probar(seed, tipo, n, primero, err) {
    const { ts: ligas, r } = crear({ modo: 'B', m: 2, holgura: null, seed });
    const corto = crearCorto(tipo, n, CAN[seed % 3], ligas, r), semanas = ['2027-01-13', '2027-01-19'].map(C.semanaDeFecha);
    corto.corto.horarios = horariosPropios(r, tipo === 'mundial' ? [7, 3, 2][Math.floor(seed / 2) % 3] : 7);
    const jornadas = {};
    if (primero === 'liga') {
        for (const w of semanas) jornadas[w] = ligasDeSemana(ligas, corto, {}, {});
        // En su cancha solo se dejan agregar horarios que no choquen con lo publicado
        corto.corto.horarios = corto.corto.horarios.filter(h => !Object.keys(jornadas[C.semanaDeFecha(h.slice(0, 10))][corto.cancha]).some(k => encima(k, C.claveJornada(h.slice(0, 10), h.slice(11)))));
    }
    // Las otras canchas, tal como están guardadas en Firestore
    const guardada = (j) => Object.fromEntries(Object.entries(j).map(([k, p]) => [k, { ...p, local: { nombre: p.local }, visitor: p.visitor ? { nombre: p.visitor } : null }]));
    const otras = Object.fromEntries(Object.entries(jornadas).map(([w, j]) => [w, Object.fromEntries(CAN.filter(c => c !== corto.cancha).map(c => [c, guardada(j[c])]))]));
    const ocup = Object.fromEntries(Object.entries(E.ocupadosCorto(corto, ligas, otras)).map(([h, l]) => [h, l.map(e => e.equipo)]));
    const prog = C.programar(C.armarPartidos(tipo, corto.corto.sorteo, corto.corto.tercerLugar), corto.corto.horarios, ocup);
    if (prog.error) return { sinLugar: true };
    corto.corto.partidos = prog.partidos;
    const suyas = C.porSemana(corto);
    for (const w of semanas) {
        if (primero === 'liga') jornadas[w][corto.cancha] = C.ponerEnJornada(jornadas[w][corto.cancha], suyas[w] || {}, corto.id);
        else jornadas[w] = ligasDeSemana(ligas, corto, suyas[w] || {}, {});
        const quedan = Object.entries(jornadas[w][corto.cancha]).filter(([, p]) => p.corto);
        if (JSON.stringify(Object.fromEntries(quedan)) !== JSON.stringify(suyas[w] || {})) err('la jornada cambió partidos del torneo');
        const claves = Object.keys(jornadas[w][corto.cancha]);
        for (const [k] of quedan) if (claves.some(x => x !== k && encima(x, k))) err('dos partidos encimados en la misma cancha');
        // A mano: publicar un tablero vacío no borra los del torneo
        if (Object.keys(C.conservarCortos({}, jornadas[w][corto.cancha])).length !== quedan.length) err('limpiar borra el torneo');
    }
    // Se juega completo
    const fuera = new Set(), porDia = {}, ultimo = {};
    for (let p; (p = C.resolver(corto).filter(x => !x.jugado && x.definido).sort((a, b) => (a.fecha + a.hora).localeCompare(b.fecha + b.hora))[0]);) {
        for (const e of [p.local, p.visitante]) {
            if (fuera.has(e) && p.id !== 'T') err('juega un eliminado');
            if ((porDia[p.fecha] ??= new Set()).has(e) && tipo === 'directa') err('un equipo juega dos veces el mismo día');
            const [f, m] = ultimo[e] || [];
            if (f === p.fecha && min(p.hora) - m < (prog.seguidos ? 50 : 100)) err('un equipo juega sin descanso');
            ultimo[e] = [p.fecha, min(p.hora)];
            porDia[p.fecha].add(e);
        }
        const lado = (nombre, goles) => ({ nombre, jugadores: [{ nombre: 'x', goles }] }), a = Math.floor(r() * 4), b = Math.floor(r() * 4);
        const g = { local: lado(p.local, a), visitor: lado(p.visitante, b), corto: p.id, timestamp: `${p.fecha}T${p.hora}:00.000Z`, ...(a === b ? { ganadorShootouts: r() < .5 ? p.local : p.visitante } : {}) };
        corto.games.push(g);
        const gana = a > b ? p.local : b > a ? p.visitante : g.ganadorShootouts;
        if (!p.grupo) fuera.add(gana === p.local ? p.visitante : p.local);
        for (const w of semanas) Object.assign(jornadas[w][corto.cancha], Object.fromEntries(C.porActualizar(jornadas[w][corto.cancha], corto)));
    }
    const cierre = C.cerrarCorto(corto);
    if (cierre.error || corto.games.length !== prog.partidos.length) err('sin campeón');
    else if (fuera.has(cierre.campeon)) err('campeón que ya había perdido');
    // Con los equipos ya definidos: nadie en dos canchas a la vez
    const T = Object.fromEntries([...ligas, corto].map(t => [t.id, Object.fromEntries(t.equipos.map(e => [e.nombre, e.jugadores.map(j => j.jugadorId)]))]));
    let empalmes = 0, deLiga = 0;
    for (const w of semanas) {
        const suyos = Object.entries(jornadas[w][corto.cancha]).filter(([, p]) => p.corto);
        const gente = (p) => [p.local, p.visitor].flatMap(x => T[p.torneoId][typeof x === 'string' ? x : x?.nombre] || []);
        for (const [, p] of suyos) if (p.porDefinir || !gente(p).length) err('partido que no se llenó con los resultados');
        for (const c of CAN) for (const [k, p] of Object.entries(jornadas[w][c])) {
            if (p.corto) continue;
            deLiga++;
            if (c === corto.cancha) continue;
            const otros = new Set(gente(p));
            for (const [q, x] of suyos) if (encima(k, q)) empalmes += gente(x).filter(j => otros.has(j)).length;
        }
    }
    return { empalmes, partidos: corto.games.length, deLiga };
}

export function cortos(vueltas = 6, semilla = 1) {
    const errs = {}, err = (e) => (errs[e] = (errs[e] || 0) + 1), X = { errs, torneos: 0, partidos: 0, deLiga: 0, empalmes: 0, sinLugar: 0 };
    let seed = semilla * 1000;
    for (let v = 0; v < vueltas; v++) for (const [tipo, a, b] of [['directa', 4, 8], ['mundial', 4, 12]]) for (let n = a; n <= b; n++) for (const primero of ['corto', 'liga']) {
        const x = probar(++seed, tipo, n, primero, err);
        X.torneos++;
        if (x.sinLugar) X.sinLugar++;
        else for (const k of ['partidos', 'deLiga', 'empalmes']) X[k] += x[k];
    }
    return X;
}
