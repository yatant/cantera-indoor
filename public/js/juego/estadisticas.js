// Copa Cantera (juego de la web pública): estadísticas de juego a partir de los registros reales
// de cada jugador (resumen/jugadores) y armado de los rivales del torneo. Lógica pura, sin DOM ni
// Firebase: se prueba en scripts/juego.test.mjs. Solo existe en la web pública (sin espejo en la app).
import { poderDe, poderDefensaDe } from './poderes.js';
import { superDe } from './superpoderes.js';

/** Jugadores por equipo: 1 portero y 5 de campo (minifútbol 6 vs 6). */
export const POR_EQUIPO = 6;

/** Partidos del torneo; el último es contra las Leyendas. */
export const NIVELES = 5;

const num = (v) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0);
const limitar = (v, min, max) => Math.max(min, Math.min(max, v));
const redondear = (v) => Math.round(limitar(v, 1, 99));

/**
 * Percentil (0..1) de cada valor dentro de la lista: el menor queda en 0 y el mayor en 1; los empates
 * comparten el promedio de sus lugares. Con un solo valor, o todos iguales, regresa 0.5.
 */
export function percentiles(valores) {
    const n = valores.length;
    if (n <= 1) return valores.map(() => 0.5);
    const orden = valores.map((v, i) => [v, i]).sort((a, b) => a[0] - b[0]);
    const res = new Array(n);
    for (let i = 0; i < n;) {
        let j = i;
        while (j + 1 < n && orden[j + 1][0] === orden[i][0]) j++;
        const p = (i + j) / 2 / (n - 1);
        for (let k = i; k <= j; k++) res[orden[k][1]] = p;
        i = j + 1;
    }
    if (orden[0][0] === orden[n - 1][0]) return valores.map(() => 0.5);
    return res;
}

/** Bonus de velocidad por edad (año de nacimiento): mejor entre 18 y 28 años. Sin año, neutro. */
export function factorEdad(anioNacimiento, anioActual) {
    if (!anioNacimiento || !anioActual) return 0.5;
    const edad = anioActual - anioNacimiento;
    if (edad < 10 || edad > 80) return 0.5;
    if (edad < 18) return 0.55 + (edad - 10) * 0.05;   // 10 años: 0.55 · 17: 0.9
    if (edad <= 28) return 1;
    return limitar(1 - (edad - 28) * 0.03, 0.2, 1);      // 38 años: 0.7 · 55: 0.2
}

const SUAVE = 4;
/** Registros de un jugador convertidos en lo que se compara contra los demás. */
function crudoCopa(j) {
    const p = num(j.partidos);
    return {
        golesPartido: num(j.goles) / (p + SUAVE),
        mvpPartido: num(j.mvp) / (p + SUAVE),
        experiencia: p + 4 * num(j.torneos),
        limpieza: -num(j.faltas) / (p + SUAVE),
        titulos: num(j.campeonatos) * 2 + num(j.campeonGoleador) * 3 + num(j.mvp),
        partidos: p,
    };
}

/** Lo que se compara entre jugadores para la carta. */
export const METRICAS_COPA = ['golesPartido', 'mvpPartido', 'experiencia', 'limpieza', 'titulos'];
const redondearRef = (v) => Math.round(v * 10000) / 10000;

/**
 * Referencia para medir a un jugador contra todos sin tenerlos: por métrica, los valores ordenados
 * (todos si son pocos; si no, [puntos] repartidos parejo). La guarda el panel en resumen/lideres.
 */
export function referenciaCopa(jugadores, puntos = 101) {
    const crudo = (jugadores || []).filter(j => j && j.id && j.nombre).map(crudoCopa);
    const ref = {};
    for (const m of METRICAS_COPA) {
        const vals = crudo.map(c => redondearRef(c[m])).sort((a, b) => a - b);
        ref[m] = vals.length <= puntos ? vals
            : Array.from({ length: puntos }, (_, k) => vals[Math.round(k * (vals.length - 1) / (puntos - 1))]);
    }
    return ref;
}

/** Lugar (0..1) de [v] dentro de la referencia ordenada [ref]; igual que percentiles() si [ref] trae a todos. */
export function percentilEn(ref, v) {
    const n = ref.length;
    if (n <= 1 || ref[0] === ref[n - 1]) return 0.5;
    let menos = 0;
    while (menos < n && ref[menos] < v) menos++;
    let iguales = 0;
    while (menos + iguales < n && ref[menos + iguales] === v) iguales++;
    if (iguales) return (menos + menos + iguales - 1) / 2 / (n - 1);
    if (menos === 0) return 0;
    if (menos === n) return 1;
    const a = ref[menos - 1], b = ref[menos];
    return (menos - 1 + (v - a) / (b - a)) / (n - 1);
}

/**
 * Convierte los registros de los jugadores en estadísticas de juego (1..99):
 * - tiro: goles por partido y títulos de goleador.
 * - velocidad: goles por partido, MVP y edad.
 * - pase: partidos, torneos y MVP (experiencia).
 * - defensa: partidos y disciplina (pocas faltas por partido).
 * - control: experiencia y disciplina (pierde menos el balón).
 * - porteria: experiencia y campeonatos (solo cuenta si juega de portero).
 * Los promedios por partido se "suavizan" (se suman partidos ficticios) para que un jugador con
 * 1 partido y 1 gol no supere a uno con 40 partidos y 30 goles.
 */
export function calcularEstadisticas(jugadores, anioActual = new Date().getFullYear(), referencia = null) {
    const lista = jugadores.filter(j => j && j.id && j.nombre);
    const crudo = lista.map(crudoCopa);
    // Con [referencia] (resumen/lideres → copa, ver referenciaCopa) el lugar de cada uno se mide contra
    // todos los jugadores sin bajarlos: así la web pública arma la carta de una ficha suelta.
    const pc = referencia
        ? (campo) => crudo.map(c => percentilEn(referencia[campo] || [], redondearRef(c[campo])))
        : (campo) => percentiles(crudo.map(c => c[campo]));
    const pGol = pc('golesPartido'), pMvp = pc('mvpPartido'), pExp = pc('experiencia');
    const pLimp = pc('limpieza'), pTit = pc('titulos');

    return lista.map((j, i) => {
        const nuevo = crudo[i].partidos === 0;
        const edad = factorEdad(j.anioNacimiento, anioActual);
        const s = {
            tiro: 35 + 52 * pGol[i] + 6 * pTit[i] + Math.min(6, num(j.campeonGoleador) * 3),
            velocidad: 42 + 26 * pGol[i] + 12 * pMvp[i] + 16 * edad,
            pase: 40 + 34 * pExp[i] + 18 * pMvp[i],
            defensa: 40 + 30 * pExp[i] + 22 * pLimp[i],
            control: 40 + 26 * pExp[i] + 14 * pLimp[i] + 12 * pMvp[i],
            porteria: 38 + 34 * pExp[i] + 18 * pTit[i],
        };
        // Sin partidos registrados: estadísticas base parejas (ni 0 ni regaladas).
        if (nuevo) Object.keys(s).forEach(k => { s[k] = Math.min(s[k], 48); });
        Object.keys(s).forEach(k => { s[k] = redondear(s[k]); });
        return {
            id: j.id, nombre: j.nombre, ...s,
            media: mediaDe(s),
            poder: poderDe(j.id),
            poderDef: poderDefensaDe(j.id),
            super: superDe(j.id),
            registros: {
                partidos: num(j.partidos), goles: num(j.goles), faltas: num(j.faltas), torneos: num(j.torneos),
                campeonatos: num(j.campeonatos), campeonGoleador: num(j.campeonGoleador), mvp: num(j.mvp),
            },
        };
    });
}

/** Media general de un jugador de campo (la portería no entra). */
export function mediaDe(s) {
    return Math.round(s.tiro * 0.24 + s.velocidad * 0.2 + s.pase * 0.2 + s.defensa * 0.18 + s.control * 0.18);
}

/** Media de un equipo: portero con su portería y los de campo con su media. */
export function mediaEquipo(equipo) {
    if (!equipo.length) return 0;
    const [portero, ...campo] = equipo;
    const suma = portero.porteria + campo.reduce((t, j) => t + j.media, 0);
    return Math.round(suma / equipo.length);
}

/** Pone primero al mejor portero de la lista (el que tenga más portería). */
export function ordenarConPortero(jugadores, porteroId = null) {
    if (!jugadores.length) return [];
    const porId = porteroId && jugadores.find(j => j.id === porteroId);
    const portero = porId || jugadores.reduce((a, b) => (b.porteria > a.porteria ? b : a));
    return [portero, ...jugadores.filter(j => j !== portero).sort((a, b) => b.media - a.media)];
}

/** Los 6 con mejor media que no estén en el equipo del participante: las Leyendas. */
export function leyendas(todos, excluir = []) {
    const fuera = new Set(excluir);
    return todos.filter(j => !fuera.has(j.id)).sort((a, b) => b.media - a.media || a.nombre.localeCompare(b.nombre))
        .slice(0, POR_EQUIPO);
}

/** Nombre y nivel de inteligencia de cada rival (el 5 son las Leyendas). */
export const RIVALES = [
    { nombre: 'Novatos', lema: 'Ganas no les faltan', desde: 0.0, hasta: 0.35 },
    { nombre: 'Barrio FC', lema: 'Juegan cada semana', desde: 0.25, hasta: 0.55 },
    { nombre: 'Contendientes', lema: 'Ya huelen la liguilla', desde: 0.45, hasta: 0.75 },
    { nombre: 'Élite', lema: 'Los que siempre llegan a la final', desde: 0.65, hasta: 1.0 },
    { nombre: 'Leyendas', lema: 'Las mejores estadísticas de la cancha', desde: 1, hasta: 1 },
];

/** Generador pseudoaleatorio con semilla (mulberry32): mismas semillas, mismos rivales y jugadas. */
export function azar(semilla) {
    let a = semilla >>> 0;
    return () => {
        a = (a + 0x6D2B79F5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/**
 * Arma los 5 rivales del torneo: los niveles 1–4 salen de franjas cada vez más altas de la media
 * (sin usar a los del participante); el 5 son las Leyendas. Si no alcanzan los jugadores reales ni
 * repitiéndolos, se completa con "refuerzos" genéricos para que siempre sean 6.
 */
export function armarRivales(todos, miEquipoIds, semilla = 1) {
    const rnd = azar(semilla);
    const mios = new Set(miEquipoIds);
    const ley = leyendas(todos, miEquipoIds);
    const leyIds = new Set(ley.map(j => j.id));
    const sinMios = todos.filter(j => !mios.has(j.id)).sort((a, b) => a.media - b.media);
    const sinLeyendas = sinMios.filter(j => !leyIds.has(j.id));
    // Con jugadores de sobra cada rival tiene los suyos; si no alcanzan, se repiten entre rivales
    // (nunca dentro del mismo equipo) y, si ni así, se usan también los de las Leyendas.
    const distintos = sinLeyendas.length >= POR_EQUIPO * (NIVELES - 1);
    const base = sinLeyendas.length >= POR_EQUIPO ? sinLeyendas : sinMios;
    const usados = new Set();

    const rivales = RIVALES.slice(0, NIVELES - 1).map((r, i) => {
        const disponibles = distintos ? base.filter(j => !usados.has(j.id)) : base;
        const n = disponibles.length;
        let franja = disponibles.slice(Math.floor(r.desde * n), Math.max(Math.ceil(r.hasta * n), Math.floor(r.desde * n) + POR_EQUIPO));
        if (franja.length < POR_EQUIPO) franja = disponibles.slice(-POR_EQUIPO);
        const elegidos = barajar(franja, rnd).slice(0, POR_EQUIPO);
        if (distintos) elegidos.forEach(j => usados.add(j.id));
        return completar({ nivel: i + 1, ...r, jugadores: ordenarConPortero(elegidos) }, i + 1);
    });
    rivales.push(completar({ nivel: NIVELES, ...RIVALES[NIVELES - 1], jugadores: ordenarConPortero(ley) }, NIVELES));
    return rivales.map(r => ({ ...r, media: mediaEquipo(r.jugadores) }));
}

function barajar(lista, rnd) {
    const a = lista.slice();
    for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(rnd() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
}

/** Completa con refuerzos genéricos (más fuertes en cada nivel) si faltan jugadores reales. */
function completar(rival, nivel) {
    const faltan = POR_EQUIPO - rival.jugadores.length;
    if (faltan <= 0) return rival;
    const base = 38 + nivel * 9;
    const refuerzos = Array.from({ length: faltan }, (_, k) => {
        const s = { tiro: base, velocidad: base, pase: base, defensa: base, control: base, porteria: base };
        const id = `refuerzo-${nivel}-${k}`;
        return { id, nombre: `Refuerzo ${k + 1}`, ...s, media: mediaDe(s), poder: poderDe(id), poderDef: poderDefensaDe(id), super: superDe(id), registros: {} };
    });
    return { ...rival, jugadores: ordenarConPortero([...rival.jugadores, ...refuerzos]) };
}

/**
 * Inteligencia de la máquina por nivel (0 = compañeros del participante):
 * - reaccion: segundos entre decisiones (menos = más rápido).
 * - velocidad: multiplica la velocidad de carrera.
 * - precision: qué tan exactos son sus pases y tiros (0..1).
 * - presion: cuántos jugadores van por el balón al defender.
 * - entrada: probabilidad por segundo de intentar quitar el balón estando cerca.
 * - reflejos: qué tanto alcanza a reaccionar su portero (0..1).
 * - lectura: qué tan bien elige el pase o el tiro (0..1; poco = decisiones al azar).
 */
export const DIFICULTAD = [
    { reaccion: 0.28, velocidad: 1.0, precision: 0.76, presion: 2, entrada: 0.9, reflejos: 0.7, lectura: 0.65 },
    { reaccion: 0.46, velocidad: 0.89, precision: 0.63, presion: 1, entrada: 0.65, reflejos: 0.53, lectura: 0.4 },
    { reaccion: 0.35, velocidad: 0.95, precision: 0.72, presion: 2, entrada: 0.9, reflejos: 0.63, lectura: 0.55 },
    { reaccion: 0.26, velocidad: 1.0, precision: 0.8, presion: 2, entrada: 1.15, reflejos: 0.72, lectura: 0.69 },
    { reaccion: 0.18, velocidad: 1.05, precision: 0.87, presion: 3, entrada: 1.4, reflejos: 0.81, lectura: 0.82 },
    { reaccion: 0.11, velocidad: 1.1, precision: 0.94, presion: 3, entrada: 1.7, reflejos: 0.9, lectura: 0.95 },
];

export const dificultadDe = (nivel) => DIFICULTAD[limitar(nivel, 0, NIVELES)];

/**
 * Dificultad dinámica: si el rival pierde por 3 o más goles, cada gol que recibe lo pone más difícil.
 * `pasos` = cuántos goles ha recibido así; regresa una copia de `dif` más rápida, precisa y agresiva.
 */
export function endurecer(dif, pasos) {
    if (pasos <= 0) return { ...dif };
    const f = (base, por, tope) => Math.min(tope, base + por * pasos);
    return {
        reaccion: Math.max(0.08, dif.reaccion * 0.85 ** pasos),
        velocidad: f(dif.velocidad, 0.04, 1.22),
        precision: f(dif.precision, 0.03, 0.97),
        presion: Math.min(3, dif.presion + (pasos >= 2 ? 1 : 0)),
        entrada: f(dif.entrada, 0.15, 2.1),
        reflejos: f(dif.reflejos, 0.05, 0.95),
        lectura: f(dif.lectura, 0.05, 0.98),
    };
}

/** ¿Este gol endurece al rival? Solo cuenta si, ya con el gol, el participante gana por 3 o más. */
export const golEndurece = (golesMios, golesRival) => golesMios - golesRival >= 3;
