// Torneos cortos (a lo mucho una semana): eliminación directa (4 a 8 equipos) y Mundial (4 a 12, grupos y luego
// eliminatorias). Tienen sus propios horarios («2027-01-15 10:00», cualquier día y hora) y su propio calendario: el
// autogenerador de Jornada no los crea ni los mueve, solo los respeta. Funciones puras, espejo de domain/TorneoCorto.kt
// (mismos casos en scripts/torneo-corto.test.mjs y TorneoCortoTest.kt).
//
// En Firestore (torneos/{id}): `tipo` ('directa' | 'mundial'; sin campo = liga) y
//   corto: { sorteo: [equipos], tercerLugar, horarios: ['2027-01-15 10:00'], publicado, semanas: ['2027-W3'],
//            partidos: [{ id, ronda, dia, grupo?, local, visitante, deLocal?, deVisitante?, fecha, hora }] }
// Un lado sin equipo todavía lleva `local: null` y de dónde sale en `deLocal`: '1A' (1º del grupo A), 'G:C1' (ganador de
// C1), 'P:S1' (perdedor), 'T1'/'T2' (mejores terceros) o 'M1'…'M4' (semifinales con 3 grupos de 3).
// Cada partido jugado guarda su id en games[].corto. La llave no se guarda: se calcula de los resultados (conLlave).
import { golesDe, ganadorDe } from './stats-engine.js';
import { normalizar, obtenerIdSemana } from './utils.js';

export const TIPOS = { liga: 'Liga', directa: 'Eliminación directa', mundial: 'Mundial' };
export const LIMITES = { directa: [4, 8], mundial: [4, 12] };
export const DURACION_MIN = 50;
/** Horas y minutos que se pueden elegir para un horario propio: de 10 en 10 minutos. */
export const HORAS_ELEGIR = Array.from({ length: 24 }, (_, h) => String(h).padStart(2, '0'));
export const MINUTOS_ELEGIR = ['00', '10', '20', '30', '40', '50'];
const DIAS_SEMANA = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
const LETRAS = 'ABC';
const FINAL = 'Final', SEMIS = 'Semifinales', CUARTOS = 'Cuartos de Final', TERCERO = 'Tercer lugar';

export const tipoDe = (t) => (t?.tipo === 'directa' || t?.tipo === 'mundial' ? t.tipo : 'liga');
export const esCorto = (t) => tipoDe(t) !== 'liga';
const clave = (n) => normalizar(n);
const mismo = (a, b) => !!a && !!b && clave(a) === clave(b);
const minutos = (h) => { const [a, b] = h.split(':').map(Number); return a * 60 + b; };
const fechaDe = (iso) => { const [a, m, d] = iso.split('-').map(Number); return new Date(a, m - 1, d); };

/** "2027-01-15" → "Viernes". */
export const diaDeFecha = (iso) => DIAS_SEMANA[fechaDe(iso).getDay()];
/** Clave del horario en la jornada: "Viernes-10:00". */
export const claveJornada = (fecha, hora) => `${diaDeFecha(fecha)}-${hora}`;
export const semanaDeFecha = (iso) => obtenerIdSemana(fechaDe(iso));
/** Dos partidos chocan si empiezan con menos de 50 minutos de diferencia. */
export const chocanHoras = (a, b) => Math.abs(minutos(a) - minutos(b)) < DURACION_MIN;

// ---------- Formato ----------

/** Mensaje si [n] equipos no caben en ese tipo; null si sí. */
export function errorEquipos(tipo, n) {
    const l = LIMITES[tipo];
    return !l || (n >= l[0] && n <= l[1]) ? null : `${TIPOS[tipo]} es para ${l[0]} a ${l[1]} equipos (hay ${n}).`;
}

/** Grupos según el orden del sorteo: { A: [...], B: [...] }. 4 o 5 → uno solo; 6 → 2 de 3; 7 → 4 y 3; 8 → 2 de 4; 9 → 3 de 3; 10 → 4, 3 y 3; 11 → 4, 4 y 3; 12 → 3 de 4. */
export function gruposDe(sorteo) {
    const n = sorteo.length <= 5 ? 1 : sorteo.length <= 8 ? 2 : 3;
    return Object.fromEntries(Array.from({ length: n }, (_, g) => [LETRAS[g], sorteo.filter((_, i) => i % n === g)]));
}
const VUELTA = {
    5: [[[1, 4], [2, 3]], [[2, 0], [3, 4]], [[3, 1], [4, 0]], [[4, 2], [0, 1]], [[0, 3], [1, 2]]],
    4: [[[0, 3], [1, 2]], [[0, 2], [3, 1]], [[0, 1], [2, 3]]], 3: [[[0, 1]], [[1, 2]], [[2, 0]]],
};

/** Todos los partidos del torneo, sin fecha. `dia` es el orden de la ronda (en eliminación directa, cada una en un día distinto). */
export function armarPartidos(tipo, sorteo, tercerLugar = false) {
    if (errorEquipos(tipo, sorteo.length)) return [];
    const r = [], de = (x) => ({ de: x }), eq = (x) => ({ eq: x });
    const poner = (id, ronda, dia, l, v, grupo) => r.push({
        id, ronda, dia, ...(grupo ? { grupo } : {}), local: l.eq ?? null, visitante: v.eq ?? null,
        ...(l.de ? { deLocal: l.de } : {}), ...(v.de ? { deVisitante: v.de } : {}),
    });
    let dia = 0, semis;
    if (tipo === 'mundial') {
        const grupos = gruposDe(sorteo);
        for (; dia < (sorteo.length === 5 ? 5 : 3); dia++) for (const [g, l] of Object.entries(grupos)) {
            VUELTA[l.length][dia].forEach(([a, b]) => poner(`G${g}${r.filter(p => p.grupo === g).length + 1}`, `Grupo ${g}`, dia, eq(l[a]), eq(l[b]), g));
        }
        if (sorteo.length <= 5) {
            // Un solo grupo: 1º y 2º van directo a la final; 3º y 4º, por el tercer lugar
            if (tercerLugar) poner('T', TERCERO, dia, de('3A'), de('4A'));
            poner('F', FINAL, dia, de('1A'), de('2A'));
            return r;
        }
        if (sorteo.length <= 8) semis = [[de('1A'), de('2B')], [de('1B'), de('2A')]];
        else if (sorteo.length === 9) semis = [[de('M1'), de('M2')], [de('M3'), de('M4')]];
        else {
            [['1A', 'T1'], ['2B', '2C'], ['1C', 'T2'], ['1B', '2A']].forEach(([a, b], i) => poner(`C${i + 1}`, CUARTOS, dia, de(a), de(b)));
            dia++;
            semis = [[de('G:C1'), de('G:C2')], [de('G:C3'), de('G:C4')]];
        }
    } else {
        // Cuadro fijo: 1º-8º, 4º-5º, 2º-7º, 3º-6º del sorteo; si falta el rival, pasa directo a semifinales
        let c = 0;
        const lados = [[0, 7], [3, 4], [1, 6], [2, 5]].map(([a, b]) => {
            if (sorteo.length === 4) return null;
            if (!sorteo[b]) return eq(sorteo[a]);
            poner(`C${++c}`, CUARTOS, 0, eq(sorteo[a]), eq(sorteo[b]));
            return de(`G:C${c}`);
        });
        if (sorteo.length === 4) semis = [[eq(sorteo[0]), eq(sorteo[3])], [eq(sorteo[1]), eq(sorteo[2])]];
        else { semis = [[lados[0], lados[1]], [lados[2], lados[3]]]; dia++; }
    }
    semis.forEach(([a, b], i) => poner(`S${i + 1}`, SEMIS, dia, a, b));
    dia++;
    if (tercerLugar) poner('T', TERCERO, dia, de('P:S1'), de('P:S2'));
    poner('F', FINAL, dia, de('G:S1'), de('G:S2'));
    return r;
}

/** Texto de un lado que todavía no tiene equipo: 'G:C1' → «Ganador C1». */
export function etiquetaOrigen(o) {
    if (!o) return 'Por definir';
    if (o.startsWith('G:')) return `Ganador ${o.slice(2)}`;
    if (o.startsWith('P:')) return `Perdedor ${o.slice(2)}`;
    if (o[0] === 'T') return 'Mejor 3º';
    if (o[0] === 'M') return o === 'M2' ? 'Mejor 2º' : '1º de grupo';
    return `${o[0]}º ${o[1]}`;
}

// ---------- Horarios propios ----------

/** Horarios de liga de esa cancha que no se podrían usar si el torneo juega a esa [hora]. */
export const bloqueaLiga = (fecha, hora, esquema) => (esquema[diaDeFecha(fecha)] || []).filter(h => chocanHoras(h, hora));

/**
 * Motivo por el que no se puede agregar ese horario, o null. [ocupado]: lo que ya hay ese día en la cancha
 * [{ ini, fin, texto }] en minutos (partidos publicados y rentas). [ahora]: "2027-01-15 09:30".
 */
export function errorHorario(horarios, fecha, hora, ocupado = [], ahora = '') {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha || '')) return 'Elige el día.';
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(hora || '')) return 'Escribe una hora.';
    if (`${fecha} ${hora}` <= ahora) return 'Ese horario ya pasó.';
    if (minutos(hora) + DURACION_MIN > 1440) return 'El partido terminaría después de medianoche.';
    if (horarios.some(h => Math.abs(fechaDe(h.slice(0, 10)) - fechaDe(fecha)) > 6.5 * 86400000)) return 'Estos torneos duran una semana cuando mucho.';
    const propio = horarios.find(h => h.startsWith(fecha) && chocanHoras(h.slice(11), hora));
    if (propio) return `Choca con tu horario de las ${propio.slice(11)}: cada juego dura ${DURACION_MIN} minutos.`;
    const o = ocupado.find(x => minutos(hora) < x.fin && x.ini < minutos(hora) + DURACION_MIN);
    return o ? `Choca con ${o.texto}.` : null;
}

/** Equipos que podrían jugar ese partido (para no empalmar a sus jugadores mientras no se define). */
export function posibles(partidos, id) {
    const p = partidos.find(x => x.id === id); if (!p) return [];
    const lado = (equipo, o) => {
        if (equipo) return [equipo];
        if (!o) return [];
        if (o[1] === ':') return posibles(partidos, o.slice(2));
        const g = /^[1-4]([ABC])$/.exec(o)?.[1];
        return partidos.filter(x => x.grupo && (!g || x.grupo === g)).flatMap(x => [x.local, x.visitante]);
    };
    return [...new Set([...lado(p.local, p.deLocal), ...lado(p.visitante, p.deVisitante)])].filter(Boolean);
}

const porRonda = (partidos) => { const r = []; for (const p of partidos) (r[p.dia] ??= []).push(p); return r; };
/** El Mundial puede jugar varias rondas el mismo día; en eliminación directa va una ronda por día. */
const esMundial = (partidos) => partidos.some(p => p.grupo);
/** Lo que hace falta de horarios: "3 días con 4, 2 y 2 partidos, en ese orden" o "16 horarios en 2 días o más". */
export function textoNecesita(partidos) {
    if (esMundial(partidos)) return `${partidos.length} horarios en 2 días o más`;
    const c = porRonda(partidos).map(x => x.length);
    return `${c.length} días con ${c.slice(0, -1).join(', ')} y ${c.at(-1)} partidos, en ese orden`;
}

/**
 * Pone fecha y hora a todos los partidos, cada ronda después de la anterior. Lo mejor es una ronda por día (un partido por
 * equipo al día). Si en el Mundial no hay tantos días, junta las menos rondas posibles por día, y si ni así, parte una
 * ronda entre dos días; mientras se pueda, cada equipo descansa al menos un partido entre sus juegos del mismo día.
 * [ocupados]: { '2027-01-15 10:00': [equipos] } con jugadores que a esa hora juegan en otra cancha.
 * Regresa { partidos, seguidos } ([seguidos]: a algún equipo le pueden tocar dos partidos sin descanso) o { error }.
 */
export function programar(partidos, horarios, ocupados = {}) {
    const rondas = porRonda(partidos), orden = [...horarios].sort(), dias = new Set(orden.map(h => h.slice(0, 10))).size;
    const nopueden = Object.fromEntries(Object.entries(ocupados).map(([h, l]) => [h, new Set([...l].map(clave))]));
    const quienes = Object.fromEntries(partidos.map(p => [p.id, posibles(partidos, p.id).map(clave)]));
    const libre = (p, h) => !quienes[p.id].some(n => nopueden[h]?.has(n));
    const mundial = esMundial(partidos);
    const listo = (r, seguidos = false) => ({ partidos: r, seguidos });
    let r = repartir(rondas, orden, 1, libre);
    if (r) return listo(r);
    if (mundial && dias >= 2) for (const descanso of [true, false]) {
        const cabe = (p, h, puestos) => libre(p, h) && (!descanso || !puestos.some(x => x.fecha === h.slice(0, 10)
            && Math.abs(minutos(x.hora) - minutos(h.slice(11))) < 2 * DURACION_MIN && quienes[x.id].some(n => quienes[p.id].includes(n))));
        for (let porDia = 2; porDia < rondas.length; porDia++) if ((r = repartir(rondas, orden, porDia, cabe))) return listo(r, !descanso);
        if ((r = repartir(rondas, orden, 0, cabe))) return listo(r, !descanso);
    }
    const alcanzan = mundial ? dias >= 2 && orden.length >= partidos.length : !!repartir(rondas, orden, 1, () => true);
    return {
        error: `Faltan horarios: se necesitan ${textoNecesita(partidos)}.`
            + (alcanzan ? ' Algunos horarios no se pueden usar porque hay jugadores que juegan en otra cancha a esa hora.' : ''),
    };
}
/** Cada ronda lo más pronto posible: completa en un día con [porDia] rondas cuando mucho, o partida entre días si es 0. */
function repartir(rondas, horarios, porDia, cabe) {
    const puestos = [], fechas = [...new Set(horarios.map(h => h.slice(0, 10)))];
    let ultimo = '', enDia = {};
    for (const ronda of rondas) {
        const quedan = horarios.filter(h => h > ultimo);
        const tramos = porDia ? fechas.filter(f => (enDia[f] || 0) < porDia).map(f => quedan.filter(h => h.startsWith(f))) : [quedan];
        let va = null;
        for (const libres of tramos) {
            for (let n = ronda.length; n <= libres.length && !va; n++) va = acomodar(ronda, libres.slice(0, n), (p, h) => cabe(p, h, puestos));
            if (va) break;
        }
        if (!va) return null;
        puestos.push(...va);
        ultimo = va.map(p => `${p.fecha} ${p.hora}`).sort().at(-1);
        enDia[ultimo.slice(0, 10)] = (enDia[ultimo.slice(0, 10)] || 0) + 1;
    }
    return puestos;
}
function acomodar(ronda, libres, cabe) {
    const dueno = {};
    const intentar = (i, vis) => {
        for (const h of libres) {
            if (vis.has(h) || !cabe(ronda[i], h)) continue;
            vis.add(h);
            if (dueno[h] == null || intentar(dueno[h], vis)) { dueno[h] = i; return true; }
        }
        return false;
    };
    // De atrás para adelante: cada uno empuja a los siguientes, así el primero queda a la primera hora y la final al último
    for (let i = ronda.length - 1; i >= 0; i--) if (!intentar(i, new Set())) return null;
    const horas = Object.fromEntries(Object.entries(dueno).map(([h, i]) => [i, h]));
    return ronda.map((p, i) => ({ ...p, fecha: horas[i].slice(0, 10), hora: horas[i].slice(11) }));
}

/**
 * Motivo por el que [id] no se puede mover a ese horario, o null. Cada ronda va después de la anterior (en eliminación
 * directa, en otro día). Si el
 * horario lo tiene otro partido de la misma ronda sin jugar, se intercambian. [jugados]: ids ya jugados.
 */
export function errorMover(partidos, id, horario, jugados = new Set()) {
    const p = partidos.find(x => x.id === id), fecha = horario.slice(0, 10);
    if (!p) return 'No se encontró el partido.';
    if (jugados.has(id)) return 'Ese partido ya se jugó.';
    if (partidos.some(x => x.id !== id && `${x.fecha} ${x.hora}` === horario && (x.dia !== p.dia || jugados.has(x.id)))) return 'Ese horario ya tiene partido.';
    const mundial = esMundial(partidos), va = mundial ? horario : fecha, de = (x) => (mundial ? `${x.fecha} ${x.hora}` : x.fecha);
    if (partidos.some(x => (x.dia < p.dia && de(x) >= va) || (x.dia > p.dia && de(x) <= va))) return 'Ahí no se puede: cada ronda va después de la anterior.';
    return null;
}
export function moverPartido(partidos, id, horario) {
    const actual = partidos.find(p => p.id === id);
    return partidos.map(p => (p.id === id ? { ...p, fecha: horario.slice(0, 10), hora: horario.slice(11) }
        : `${p.fecha} ${p.hora}` === horario ? { ...p, fecha: actual.fecha, hora: actual.hora } : p));
}

const mismoCruce = (a, b) => a.id === b.id && ['local', 'visitante'].every(l => clave(a[l]) === clave(b[l]));

/** El sorteo con los equipos que hay ahora: conserva el orden, quita los que salieron y agrega al final los nuevos. */
export function ajustarSorteo(sorteo, equipos) {
    const l = (sorteo || []).filter(n => equipos.some(e => mismo(e, n)));
    return [...l, ...equipos.filter(e => !l.some(n => mismo(e, n)))];
}

/**
 * Lo que se guarda en torneos/{id}.corto: [nuevo] es lo editado y [servidor] lo que hay (con los equipos ya renombrados).
 * Con partidos jugados el sorteo ya no cambia y los jugados conservan su horario. Sigue publicado solo si nada cambió.
 */
export function guardarCorto(servidor, nuevo, games = []) {
    const jugados = new Set(games.map(g => g?.corto).filter(Boolean)), antes = servidor?.partidos || [];
    if (jugados.size && (antes.length !== nuevo.partidos.length || antes.some((p, i) => !mismoCruce(p, nuevo.partidos[i])))) {
        throw new Error('Este torneo ya tiene partidos jugados: el sorteo y los equipos ya no se pueden cambiar.');
    }
    const partidos = nuevo.partidos.map((p, i) => (jugados.has(p.id) ? { ...p, fecha: antes[i].fecha, hora: antes[i].hora } : p));
    const igual = partidos.length === antes.length && partidos.every((p, i) => mismoCruce(p, antes[i]) && p.fecha === antes[i].fecha && p.hora === antes[i].hora);
    return { ...nuevo, partidos, publicado: !!servidor?.publicado && igual && partidos.length > 0, semanas: servidor?.semanas || [] };
}

/** El corto con los equipos renombrados. [nombre]: nombre viejo → nuevo. */
export const renombrarCorto = (corto, nombre) => (!corto ? corto : {
    ...corto, sorteo: (corto.sorteo || []).map(nombre),
    partidos: (corto.partidos || []).map(p => ({ ...p, local: p.local && nombre(p.local), visitante: p.visitante && nombre(p.visitante) })),
});

// ---------- Resultados: grupos, clasificados y llave ----------

const colador = new Intl.Collator('es');
/** Tabla de un grupo con sus partidos jugados (mismos puntos y desempates que la tabla de la liga). */
export function tablaGrupo(t, grupo) {
    const partidos = (t.corto?.partidos || []).filter(p => p.grupo === grupo);
    const filas = [...new Set(partidos.flatMap(p => [p.local, p.visitante]))].map(nombre => ({ nombre, pj: 0, pts: 0, gf: 0, gc: 0 }));
    for (const g of t.games || []) {
        if (!partidos.some(p => p.id === g.corto)) continue;
        const gl = golesDe(g.local), gv = golesDe(g.visitor);
        for (const [lado, pro, contra] of [[g.local, gl, gv], [g.visitor, gv, gl]]) {
            const f = filas.find(x => mismo(x.nombre, lado.nombre)); if (!f) continue;
            f.pj++; f.gf += pro; f.gc += contra;
            f.pts += pro > contra ? 3 : pro < contra ? 0 : mismo(g.ganadorShootouts, lado.nombre) ? 2 : g.empateDesempate ? 2 : 1;
        }
    }
    return filas.map(f => ({ ...f, dg: f.gf - f.gc })).sort((a, b) => b.pts - a.pts || b.dg - a.dg || b.gf - a.gf || colador.compare(a.nombre, b.nombre));
}
const letrasDe = (partidos) => [...new Set(partidos.filter(p => p.grupo).map(p => p.grupo))].sort();
/** [{ grupo, tabla, terminado }] de un Mundial. */
export function tablasGrupos(t) {
    const partidos = t.corto?.partidos || [], jugados = new Set((t.games || []).map(g => g.corto));
    return letrasDe(partidos).map(grupo => ({ grupo, tabla: tablaGrupo(t, grupo), terminado: partidos.every(p => p.grupo !== grupo || jugados.has(p.id)) }));
}
/** Los de distintos grupos se comparan por partido jugado (los grupos pueden ser de 3 y de 4); si empatan, por orden de grupo. */
const porPartido = (a, b) => (b.pts * a.pj - a.pts * b.pj) || (b.dg * a.pj - a.dg * b.pj) || (b.gf * a.pj - a.gf * b.pj) || (a.grupo < b.grupo ? -1 : 1);

/** Equipo de cada lugar ya definido: { '1A': 'TIGRES', T1: … }. Los terceros y segundos, solo al terminar todos los grupos. */
function lugares(t) {
    const grupos = tablasGrupos(t), r = {};
    for (const g of grupos) if (g.terminado) g.tabla.slice(0, 4).forEach((f, i) => { r[`${i + 1}${g.grupo}`] = f.nombre; });
    if (grupos.length !== 3 || !grupos.every(g => g.terminado)) return r;
    const mejores = (lugar) => grupos.map(g => ({ ...g.tabla[lugar], grupo: g.grupo })).sort(porPartido);
    if (t.corto.sorteo.length === 9) {
        // El mejor 2º va contra el 1º de A (o el de B si salió del grupo A); los otros dos primeros, entre sí
        const s = mejores(1)[0], rival = s.grupo === 'A' ? 'B' : 'A', otros = [...LETRAS].filter(l => l !== rival);
        Object.assign(r, { M1: r[`1${rival}`], M2: s.nombre, M3: r[`1${otros[0]}`], M4: r[`1${otros[1]}`] });
    } else {
        // 1ºA y 1ºC reciben a los dos mejores terceros sin repetir rival de su grupo
        const [x, y] = mejores(2).slice(0, 2), paraA = [x, y].find(f => f.grupo === 'C') || [x, y].find(f => f.grupo === 'B');
        Object.assign(r, { T1: paraA.nombre, T2: (paraA === x ? y : x).nombre });
    }
    return r;
}

/**
 * Los partidos con sus equipos ya definidos y su resultado: cada uno con `local`/`visitante` (null si falta), `textoLocal`,
 * `textoVisitante`, `definido`, `jugado`, `ganador` y `marcador` [local, visitante].
 */
export function resolver(t) {
    const juegos = Object.fromEntries((t.games || []).filter(g => g?.corto).map(g => [g.corto, g]));
    const lug = lugares(t), hechos = {};
    return (t.corto?.partidos || []).map(p => {
        const lado = (equipo, o) => {
            if (equipo || !o) return equipo || null;
            if (o[1] !== ':') return lug[o] || null;
            const d = hechos[o.slice(2)];
            if (!d?.ganador) return null;
            return o[0] === 'G' ? d.ganador : mismo(d.ganador, d.local) ? d.visitante : d.local;
        };
        const local = lado(p.local, p.deLocal), visitante = lado(p.visitante, p.deVisitante), g = juegos[p.id];
        const r = {
            ...p, local, visitante, textoLocal: local || etiquetaOrigen(p.deLocal), textoVisitante: visitante || etiquetaOrigen(p.deVisitante),
            definido: !!(local && visitante), jugado: !!g, ganador: g ? ganadorDe(g) : null,
            marcador: g ? (mismo(g.local.nombre, local) ? [golesDe(g.local), golesDe(g.visitor)] : [golesDe(g.visitor), golesDe(g.local)]) : null,
        };
        hechos[p.id] = r;
        return r;
    });
}

/** Llave con el formato de configLiguilla (la leen la web, la TV, Inicio y el Salón), o null si aún no empieza. */
export function llaveDe(t) {
    const todos = resolver(t), llave = todos.filter(p => !p.grupo && p.id !== 'T');
    if (!llave.length || !(t.corto.publicado || todos.some(p => p.jugado)) || todos.some(p => p.grupo && !p.jugado)) return null;
    const cruce = (p) => ({ local: p.textoLocal, visitante: p.textoVisitante, ganador: p.ganador });
    const rondas = {};
    for (const p of llave) (rondas[p.ronda] ??= []).push(cruce(p));
    const actual = (llave.find(p => !p.ganador) || llave.at(-1)).ronda;
    const equipos = (l) => [...new Set(l.flatMap(p => [p.local, p.visitante]).filter(Boolean))];
    const primeras = llave.filter(p => (p.deLocal || '')[1] !== ':' || (p.deVisitante || '')[1] !== ':');
    const ultimo = (t.games || []).filter(g => String(g.corto || '').startsWith('G') && g.timestamp).map(g => g.timestamp).sort().at(-1);
    const tercero = todos.find(p => p.id === 'T');
    return {
        rondaActual: actual, equiposEnJuego: equipos(llave.filter(p => p.ronda === actual)), equiposClasificados: equipos(primeras), rondas,
        // Los partidos de grupos no cuentan en la llave aunque se repita el cruce
        fechaInicio: ultimo ? new Date(Date.parse(ultimo) + 1).toISOString() : null, campeon: null,
        ...(tercero ? { tercerLugar: cruce(tercero) } : {}),
    };
}

/** Equipos que ya pasaron a las eliminatorias de un Mundial (vacío mientras no terminen los grupos). */
export const clasificados = (t) => llaveDe(t)?.equiposClasificados || [];

/** El torneo con su llave calculada. Los de liga, los inactivos y los que ya tienen campeón se regresan tal cual. */
export function conLlave(t) {
    if (!esCorto(t) || t.status === 'inactivo' || t.configLiguilla?.campeon) return t;
    const llave = llaveDe(t);
    return { ...t, status: llave ? 'liguilla' : 'activo', configLiguilla: llave };
}

/** Para cerrar el torneo: { error } o { campeon, config, faltaTercero }. */
export function cerrarCorto(t) {
    if (t.configLiguilla?.campeon) return { error: `El torneo ya terminó. Campeón: ${t.configLiguilla.campeon}` };
    const llave = llaveDe(t), todos = resolver(t), final = todos.find(p => p.id === 'F');
    if (!llave || !final?.ganador) return { error: 'Falta jugar la final.' };
    return {
        campeon: final.ganador, config: { ...llave, equiposEnJuego: [final.ganador], campeon: final.ganador },
        faltaTercero: todos.some(p => p.id === 'T' && !p.jugado),
    };
}

/** true si en ese partido no se permite quedar empatados tras el desempate (todo menos la fase de grupos). */
export const exigeGanador = (corto) => !!corto && !String(corto).startsWith('G');

// ---------- Jornadas semanales ----------

const enJornada = (t, p) => ({
    local: { nombre: p.textoLocal }, visitor: { nombre: p.textoVisitante }, torneoId: t.id, nombreTorneo: `${t.nombre} - ${p.ronda}`, corto: p.id,
    ...(p.jugado ? { status: 'finalizado' } : {}), ...(p.definido ? {} : { porDefinir: true }),
});
/** Sus partidos por semana: { '2027-W3': { 'Viernes-10:00': {…} } }. */
export function porSemana(t) {
    const r = {};
    for (const p of resolver(t)) if (p.fecha) (r[semanaDeFecha(p.fecha)] ??= {})[claveJornada(p.fecha, p.hora)] = enJornada(t, p);
    return r;
}
const esSuyo = (p, torneoId) => !!p?.corto && p.torneoId === torneoId;

/** La jornada publicada con los partidos del torneo cambiados por [nuevos]. Lanza un error si alguno cae encima de otro partido. */
export function ponerEnJornada(partidos, nuevos, torneoId) {
    const r = Object.fromEntries(Object.entries(partidos || {}).filter(([, p]) => !esSuyo(p, torneoId)));
    for (const k of Object.keys(nuevos)) {
        const otro = Object.keys(r).find(x => clavesChocan(x, k));
        if (otro) throw new Error(`${k.replace('-', ' ')} choca con otro partido ya publicado (${otro.replace('-', ' ')}).`);
    }
    return { ...r, ...nuevos };
}
/** Partidos del tablero de Jornada cuando llega lo publicado: los de torneos cortos siempre son los del servidor. */
export const conCortos = (tablero, servidor) => ({
    ...Object.fromEntries(Object.entries(tablero || {}).filter(([, p]) => !p.corto)),
    ...Object.fromEntries(Object.entries(servidor || {}).filter(([, p]) => p.corto)),
});

/** ¿«Viernes-17:00» y «Viernes-17:30» se enciman? */
export function clavesChocan(a, b) {
    const i = a.indexOf('-'), j = b.indexOf('-');
    return a.slice(0, i) === b.slice(0, j) && chocanHoras(a.slice(i + 1), b.slice(j + 1));
}

/**
 * Lo que publica Jornada: los partidos de liga del tablero y, tal como están en el servidor, los de torneos cortos (Jornada
 * nunca los cambia ni los borra). Lanza un error si uno de liga quedó encima de uno de ellos.
 */
export function conservarCortos(tablero, servidor) {
    const cortos = Object.fromEntries(Object.entries(servidor || {}).filter(([, p]) => p?.corto));
    const liga = Object.entries(tablero).filter(([, p]) => !p.corto);
    for (const [k, p] of liga) {
        const c = p.status !== 'finalizado' && Object.keys(cortos).find(x => clavesChocan(x, k));
        if (c) throw new Error(`${k.replace('-', ' ')} ya está apartado por ${cortos[c].nombreTorneo}. Quita ese partido y vuelve a publicar.`);
    }
    return { ...Object.fromEntries(liga), ...cortos };
}

/** Horarios de liga ([claves]) que no se pueden usar porque un torneo corto juega encima: { clave: 'Viernes-17:00' }. */
export function bloqueadosPorCortos(partidos, claves) {
    const cortos = Object.keys(partidos || {}).filter(k => partidos[k]?.corto);
    const r = {};
    for (const k of claves) { const c = cortos.find(x => clavesChocan(x, k)); if (c) r[k] = c; }
    return r;
}

/** Tras un resultado: partidos de una jornada cuyos equipos ya se definieron: [[clave, { local, visitor, porDefinir }]]. */
export function porActualizar(partidos, t) {
    const suyos = Object.fromEntries(resolver(t).map(p => [p.id, p]));
    return Object.entries(partidos || {}).filter(([, p]) => esSuyo(p, t.id) && p.status !== 'finalizado' && suyos[p.corto]).map(([k, p]) => {
        const s = suyos[p.corto], n = enJornada(t, s);
        return [k, { ...p, local: n.local, visitor: n.visitor, porDefinir: !s.definido }];
    }).filter(([k, n]) => JSON.stringify([n.local, n.visitor, !!n.porDefinir]) !== JSON.stringify([partidos[k].local, partidos[k].visitor, !!partidos[k].porDefinir]));
}

/** Días que se muestran de una semana: el domingo (primer día) solo si tiene partidos. */
export const diasConPartidos = (partidos, dias) => (Object.keys(partidos || {}).some(k => k.startsWith('Domingo-')) ? ['Domingo', ...dias] : dias);
/** Horas de un día: las del esquema y las que solo tienen los torneos cortos, en orden. */
export const horasDelDia = (partidos, dia, esquema) =>
    [...new Set([...(esquema[dia] || []), ...Object.keys(partidos || {}).filter(k => k.startsWith(`${dia}-`)).map(k => k.slice(dia.length + 1))])].sort();
