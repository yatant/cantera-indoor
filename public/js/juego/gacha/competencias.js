// Juego gacha: competencias simuladas entre gamers, como la arena (partidos que se juegan solos con los
// equipos de otros usuarios del resumen diario, o rivales de práctica si todavía no hay). Reglas puras con
// pruebas en scripts/gacha-competencias.test.mjs; las pantallas están en competenciasPantallas.js.
//   - Liga de gamers (nivel 16): liga semanal de 8, todos contra todos, una jornada por día. En cada jornada
//     se simulan TODOS los partidos (también los de los demás entre sí) y se arma la tabla.
//   - Copa de gamers (17): eliminatoria diaria de 16 (octavos, cuartos, semis y final), todo simulado.
//   - Rey de la cancha (19): racha de victorias contra rivales cada vez más fuertes; una derrota y se acaba.

const DIA = 24 * 60 * 60 * 1000;
const entero = (v) => (Number.isFinite(v) ? Math.floor(v) : 0);

/** Azar con semilla de texto (mismo resultado para la misma semilla). */
export function azarDe(texto) {
    let h = 2166136261;
    for (const ch of String(texto)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
    let x = h || 1;
    return () => { x = (x + 0x6d2b79f5) >>> 0; let t = Math.imul(x ^ (x >>> 15), 1 | x); t ^= t + Math.imul(t ^ (t >>> 7), 61 | t); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** Lunes (AAAA-MM-DD) de la semana del día dado y día de la semana (0 = lunes … 6 = domingo). */
export function lunesDe(dia) {
    const d = new Date(`${dia}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
    return d.toISOString().slice(0, 10);
}
export const diaSemana = (dia) => (new Date(`${dia}T12:00:00Z`).getUTCDay() + 6) % 7;

// ---------------------------------------------------------------- Partido rápido entre dos poderes

/** Goles con distribución de Poisson (media `l`). */
function poisson(l, rnd) {
    const L = Math.exp(-l);
    let k = 0, p = 1;
    do { k++; p *= rnd(); } while (p > L && k < 12);
    return k - 1;
}

/**
 * Partido simulado entre dos equipos que solo conocemos por su poder (los de otros gamers entre sí).
 * El poder es un cuadrado (reglas.js → poderJugador), así que se compara su raíz: con el doble de fuerza
 * se gana casi siempre, con la misma es una moneda al aire. Regresa { ga, gb, penales: 'a'|'b'|null }.
 */
export function partidoRapido(poderA, poderB, rnd, { empateValido = true } = {}) {
    const fa = Math.sqrt(Math.max(1, poderA)), fb = Math.sqrt(Math.max(1, poderB));
    const r = fa / (fa + fb);
    const ga = poisson(0.3 + 4 * r ** 3, rnd), gb = poisson(0.3 + 4 * (1 - r) ** 3, rnd);
    if (ga !== gb || empateValido) return { ga, gb, penales: null };
    return { ga, gb, penales: rnd() < 0.5 + (r - 0.5) * 0.6 ? 'a' : 'b' };
}
/** ¿Ganó a? (con penales si los hubo). */
export const ganoA = (p) => p.ga > p.gb || (p.ga === p.gb && p.penales === 'a');

/**
 * Pronóstico (porcentajes enteros que suman 100) de un partido entre dos poderes: se simulan `n` partidos
 * rápidos con semilla fija, así el mismo duelo siempre da el mismo pronóstico. Sin empate si hay penales.
 */
export function pronostico(poderA, poderB, { penales = false, n = 400 } = {}) {
    const rnd = azarDe(`pron-${Math.round(poderA)}-${Math.round(poderB)}`);
    let g = 0, e = 0;
    for (let i = 0; i < n; i++) {
        const p = partidoRapido(poderA, poderB, rnd, { empateValido: !penales });
        if (ganoA(p)) g++; else if (p.ga === p.gb && !p.penales) e++;
    }
    const gana = Math.round((g / n) * 100), empata = Math.round((e / n) * 100);
    return { gana, empata, pierde: Math.max(0, 100 - gana - empata) };
}

// ---------------------------------------------------------------- Rivales

/**
 * Elige `n` gamers de los perfiles bajados con poder parecido al tuyo (los más cercanos), con su poder.
 * Si no alcanzan, completa con rivales de práctica (`bot:<semilla>:<k>`) de poder parecido al tuyo.
 * Regresa [{ uid, nombre, poder, bot }].
 */
export function elegirRivales(perfiles, miUid, miPoder, n, semilla) {
    const rnd = azarDe(semilla);
    const reales = Object.values(perfiles || {})
        .filter(p => p?.uid && p.uid !== miUid && (p.alineacion || []).length >= 4 && p.poderTotal > 0)
        .map(p => ({ uid: p.uid, nombre: String(p.nombre || 'Gamer').slice(0, 20), poder: p.poderTotal, bot: false, d: Math.abs(Math.log(p.poderTotal / Math.max(1, miPoder))) + rnd() * 0.15 }))
        .sort((a, b) => a.d - b.d || a.uid.localeCompare(b.uid))
        .slice(0, n)
        .map(({ d, ...x }) => x);
    const bots = [];
    for (let k = 0; reales.length + bots.length < n; k++) {
        const f = 0.75 + rnd() * 0.5;
        bots.push({ uid: `bot:${semilla}:${k}`, nombre: nombreBot(semilla, k), poder: Math.max(1000, Math.round(miPoder * f * f)), bot: true, fuerza: f });
    }
    return [...reales, ...bots];
}
const PRE = ['Los', 'Club', 'Atlético', 'Real', 'Unión', 'Dínamo', 'Racing', 'Juventud'];
const SUF = ['Rayos', 'Pumas', 'Cometas', 'Toros', 'Búhos', 'Linces', 'Piratas', 'Centellas', 'Gigantes', 'Ciclones', 'Dragones', 'Zorros'];
export function nombreBot(semilla, k) {
    const r = azarDe(`${semilla}-${k}`);
    return `${PRE[Math.floor(r() * PRE.length)]} ${SUF[Math.floor(r() * SUF.length)]}`;
}

// ---------------------------------------------------------------- Liga de gamers (nivel 16)

export const LIGA = {
    equipos: 8, jornadas: 7, puntos: { gana: 3, empata: 1, pierde: 0 },
    /** Puntos de arena por tu partido de cada jornada. */
    premioJornada: { gana: 30, empata: 15, pierde: 10 },
    /** Monedas al cerrar la liga según tu lugar (1.º a 8.º). */
    premioFinal: [60000, 40000, 30000, 20000, 15000, 10000, 8000, 5000],
    /** Ganarle al rival de la semana (el más fuerte de tu liga) da puntos de arena dobles. */
    multiplicadorRival: 2,
};

/** Índice del rival de la semana: el más fuerte de la liga (sin contarte). */
export function rivalSemanaLiga(liga) {
    let mejor = 1;
    liga.equipos.forEach((e, i) => { if (i > 0 && e.poder > liga.equipos[mejor].poder) mejor = i; });
    return mejor;
}
/** Puntos de arena de tu partido de la jornada j (dobles si le ganas al rival de la semana). */
export function premioJornadaLiga(liga, j, gf, gc) {
    const base = premioJornada(gf, gc);
    return gf > gc && rivalJornada(j) === rivalSemanaLiga(liga) ? base * LIGA.multiplicadorRival : base;
}

/** Calendario todos contra todos (método del círculo): jornadas de parejas [i, j] con índices 0..n-1. */
export function calendarioLiga(n = LIGA.equipos) {
    const idx = Array.from({ length: n }, (_, i) => i);
    const jornadas = [];
    for (let r = 0; r < n - 1; r++) {
        const parejas = [];
        for (let i = 0; i < n / 2; i++) {
            const a = idx[i], b = idx[n - 1 - i];
            parejas.push(r % 2 ? [b, a] : [a, b]);
        }
        jornadas.push(parejas);
        idx.splice(1, 0, idx.pop());
    }
    return jornadas;
}

/** Liga de la semana: la guardada si es de esta semana, si no una nueva con 7 rivales. El equipo 0 eres tú. */
export function ligaDe(u, dia, perfiles, miPoder) {
    const semana = lunesDe(dia);
    const l = u.progreso?.liga;
    if (l?.semana === semana && Array.isArray(l.equipos) && l.equipos.length === LIGA.equipos) return l;
    const rivales = elegirRivales(perfiles, u.uid, miPoder, LIGA.equipos - 1, `liga-${semana}-${u.uid}`);
    return { semana, equipos: [{ uid: u.uid, nombre: String(u.nombre || 'Tú').slice(0, 20), poder: miPoder, yo: true }, ...rivales], resultados: [], cobrado: false };
}

/** Jornadas que ya se pueden jugar (una por día desde el lunes; las de días pasados se pueden ponerse al corriente). */
export const jornadasAbiertas = (dia) => Math.min(LIGA.jornadas, diaSemana(dia) + 1);

/** Tu rival en la jornada `j` (índice del equipo). */
export function rivalJornada(j) {
    const par = calendarioLiga()[j].find(p => p.includes(0));
    return par[0] === 0 ? par[1] : par[0];
}

/**
 * Juega la jornada siguiente: tu partido llega ya jugado (`mio` = { gf, gc }) y los otros 3 se simulan con
 * partidoRapido. Regresa la liga nueva o null si no toca (ya terminó o la jornada no se abre todavía).
 */
export function jugarJornada(liga, dia, mio) {
    const j = liga.resultados.length;
    if (j >= LIGA.jornadas || j >= jornadasAbiertas(dia)) return null;
    const rnd = azarDe(`${liga.semana}-${j}-${liga.equipos.map(e => e.uid).join(',')}`);
    const partidos = calendarioLiga()[j].map(([a, b]) => {
        if (a === 0) return { a, b, ga: mio.gf, gb: mio.gc };
        if (b === 0) return { a, b, ga: mio.gc, gb: mio.gf };
        const p = partidoRapido(liga.equipos[a].poder, liga.equipos[b].poder, rnd);
        return { a, b, ga: p.ga, gb: p.gb };
    });
    return { ...liga, resultados: [...liga.resultados, partidos] };
}

/** Tabla: [{ i, nombre, pj, g, e, p, gf, gc, dg, pts, yo }] ordenada por puntos, diferencia y goles. */
export function tablaLiga(liga) {
    const t = liga.equipos.map((e, i) => ({ i, uid: e.uid, nombre: e.nombre, yo: !!e.yo, bot: !!e.bot, pj: 0, g: 0, e: 0, p: 0, gf: 0, gc: 0, dg: 0, pts: 0 }));
    for (const jornada of liga.resultados) {
        for (const { a, b, ga, gb } of jornada) {
            for (const [x, f, c] of [[t[a], ga, gb], [t[b], gb, ga]]) {
                x.pj++; x.gf += f; x.gc += c; x.dg = x.gf - x.gc;
                if (f > c) { x.g++; x.pts += LIGA.puntos.gana; } else if (f === c) { x.e++; x.pts += LIGA.puntos.empata; } else x.p++;
            }
        }
    }
    return t.sort((x, y) => y.pts - x.pts || y.dg - x.dg || y.gf - x.gf || x.i - y.i);
}

/** Tu lugar en la tabla (1..8). */
export const lugarLiga = (liga) => tablaLiga(liga).findIndex(x => x.yo) + 1;
/** ¿Se puede cobrar el premio final? (las 7 jornadas jugadas y sin cobrar). */
export const premioLigaListo = (liga) => liga.resultados.length >= LIGA.jornadas && !liga.cobrado;
export const premioJornada = (gf, gc) => LIGA.premioJornada[gf > gc ? 'gana' : gf === gc ? 'empata' : 'pierde'];

// ---------------------------------------------------------------- Copa de gamers (nivel 17)

export const COPA_GAMERS = {
    equipos: 16, rondas: ['Octavos', 'Cuartos', 'Semifinal', 'Final'],
    /** Puntos de arena por cada partido que ganas (octavos → final). */
    premioGana: [10, 15, 20, 35],
    /** Monedas por llegar a cada ronda (0 = perdiste en octavos) y por ser campeón. */
    monedasRonda: [3000, 6000, 10000, 16000, 30000],
};

/** Copa del día: la guardada si es de hoy, si no una nueva con 15 rivales sorteados en la llave. */
export function copaGamersDe(u, dia, perfiles, miPoder) {
    const c = u.progreso?.copaGamers;
    if (c?.dia === dia && Array.isArray(c.equipos) && c.equipos.length === COPA_GAMERS.equipos) return c;
    const semilla = `copa-${dia}-${u.uid}`;
    const rivales = elegirRivales(perfiles, u.uid, miPoder, COPA_GAMERS.equipos - 1, semilla);
    const rnd = azarDe(semilla + '-llave');
    const equipos = [{ uid: u.uid, nombre: String(u.nombre || 'Tú').slice(0, 20), poder: miPoder, yo: true }, ...rivales];
    // Barajar la llave (Fisher-Yates con semilla)
    for (let i = equipos.length - 1; i > 0; i--) { const k = Math.floor(rnd() * (i + 1)); [equipos[i], equipos[k]] = [equipos[k], equipos[i]]; }
    return { dia, equipos, rondas: [], fuera: false, cobrado: false };
}

/** Índices que siguen vivos al empezar la ronda r (0 = los 16). */
export function vivosCopa(copa, r = copa.rondas.length) {
    let vivos = copa.equipos.map((_, i) => i);
    for (let k = 0; k < Math.min(r, copa.rondas.length); k++) vivos = copa.rondas[k].map(p => (ganoA(p) ? p.a : p.b));
    return vivos;
}
/** Tu índice en la llave. */
export const miIndiceCopa = (copa) => copa.equipos.findIndex(e => e.yo);
/** ¿Terminó la copa para ti? (eliminado o campeón). */
export const copaTerminada = (copa) => copa.fuera || copa.rondas.length >= COPA_GAMERS.rondas.length;
/** Rival de tu siguiente partido (índice) o -1. */
export function rivalCopa(copa) {
    if (copaTerminada(copa)) return -1;
    const vivos = vivosCopa(copa), yo = miIndiceCopa(copa), k = vivos.indexOf(yo);
    return k < 0 ? -1 : vivos[k % 2 ? k - 1 : k + 1];
}

/**
 * Juega la ronda siguiente: tu partido llega jugado (`mio` = { gf, gc, penales: 'yo'|'rival'|null }) y los
 * demás se simulan. Si pierdes, el resto de la copa se simula hasta la final (para ver al campeón).
 */
export function jugarRondaCopa(copa, mio) {
    if (copaTerminada(copa)) return null;
    let c = { ...copa, rondas: [...copa.rondas] };
    const yo = miIndiceCopa(copa);
    const rnd = azarDe(`${copa.dia}-${copa.rondas.length}-${copa.equipos.map(e => e.uid).join(',')}`);
    const ronda = (conmigo) => {
        const vivos = vivosCopa(c);
        const partidos = [];
        for (let k = 0; k < vivos.length; k += 2) {
            const a = vivos[k], b = vivos[k + 1];
            if (conmigo && (a === yo || b === yo)) {
                const soyA = a === yo;
                const pen = mio.gf === mio.gc ? ((mio.penales === 'yo') === soyA ? 'a' : 'b') : null;
                partidos.push({ a, b, ga: soyA ? mio.gf : mio.gc, gb: soyA ? mio.gc : mio.gf, penales: pen });
            } else {
                const p = partidoRapido(c.equipos[a].poder, c.equipos[b].poder, rnd, { empateValido: false });
                partidos.push({ a, b, ...p });
            }
        }
        c.rondas.push(partidos);
    };
    ronda(true);
    if (!vivosCopa(c).includes(yo)) {
        c.fuera = true;
        while (c.rondas.length < COPA_GAMERS.rondas.length) ronda(false);
    }
    return c;
}

/** Ronda a la que llegaste (0 = octavos … 3 = final, 4 = campeón). */
export function rondaAlcanzada(copa) {
    const yo = miIndiceCopa(copa);
    let r = 0;
    for (let k = 0; k < copa.rondas.length; k++) if (vivosCopa(copa, k + 1).includes(yo)) r = k + 1;
    return r;
}
export const campeonCopa = (copa) => (copa.rondas.length >= COPA_GAMERS.rondas.length ? vivosCopa(copa)[0] : -1);

// ---------------------------------------------------------------- Rey de la cancha (nivel 19)

export const REY = {
    intentosDia: 3,
    /** Fuerza del rival n (n = 0 el primero): ×0.7 de la tuya y +0.07 por cada victoria. */
    fuerza: (n) => 0.7 + 0.07 * n,
    /** Puntos de arena por victoria (cuentan las primeras 10 de cada intento). */
    puntosVictoria: 4, victoriasConPremio: 10,
    /** Monedas por cada victoria de la racha. */
    monedasVictoria: 1500,
};

/** Estado del rey de la cancha: intentos del día, racha en curso y mejor racha de la semana. */
export function reyDe(u, dia) {
    const r = u.progreso?.rey || {};
    const semana = lunesDe(dia);
    return {
        dia, semana,
        intentos: r.dia === dia ? entero(r.intentos) : 0,
        racha: r.dia === dia ? entero(r.racha) : 0,
        enCurso: r.dia === dia && !!r.enCurso,
        mejor: r.semana === semana ? entero(r.mejor) : 0,
        /** ¿Ya usó el comodín en este intento? */
        comodin: r.dia === dia && !!r.enCurso && !!r.comodin,
        historial: r.semana === semana && Array.isArray(r.historial) ? r.historial.slice(0, 10) : [],
    };
}
/** ¿Puede empezar un intento nuevo? */
export const reyPuedeEmpezar = (r) => !r.enCurso && r.intentos < REY.intentosDia;

/**
 * Resultado de un partido del rey: si gana, la racha sigue; si pierde, el intento se acaba.
 * Regresa { rey: lo que se guarda en progreso.rey, puntos, monedas }.
 */
export function resultadoRey(r, gano, rival) {
    const empieza = !r.enCurso;
    const intentos = r.intentos + (empieza ? 1 : 0);
    // Comodín: la primera derrota de cada intento no lo acaba (la racha sigue igual, sin premio)
    const comodinUsado = empieza ? false : !!r.comodin;
    if (!gano && !comodinUsado) {
        const racha = empieza ? 0 : r.racha;
        return { rey: { dia: r.dia, semana: r.semana, intentos, racha, enCurso: true, comodin: true, mejor: r.mejor, historial: r.historial }, puntos: 0, monedas: 0, racha, salvado: true };
    }
    const racha = (empieza ? 0 : r.racha) + (gano ? 1 : 0);
    const mejor = Math.max(r.mejor, racha);
    const historial = gano ? r.historial : [{ racha, rival: String(rival || '').slice(0, 20) }, ...r.historial].slice(0, 10);
    const conPremio = gano && racha <= REY.victoriasConPremio;
    return {
        rey: { dia: r.dia, semana: r.semana, intentos, racha: gano ? racha : 0, enCurso: gano, comodin: gano && comodinUsado, mejor, historial },
        puntos: conPremio ? REY.puntosVictoria : 0,
        monedas: gano ? REY.monedasVictoria * racha : 0,
        racha,
    };
}

// ---------------------------------------------------------------- Topes

/** Lo más que dan por día en puntos de arena las tres competencias (se suma al tope de la arena). */
export const TOPE_PUNTOS_COMPETENCIAS = LIGA.premioJornada.gana * (LIGA.jornadas + LIGA.multiplicadorRival - 1)
    + COPA_GAMERS.premioGana.reduce((s, x) => s + x, 0)
    + REY.intentosDia * REY.victoriasConPremio * REY.puntosVictoria;
export { DIA };
