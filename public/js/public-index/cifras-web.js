// Cifras de la web pública que salen de lo que ya se descarga (torneos activos, jornada de la semana y
// resumen/jugadores): 0 lecturas nuevas. Directorio de jugadores, cifras y disciplina del torneo, previa
// de un partido, figuras de la semana y récord contra cada rival. Funciones puras, sin Firestore ni DOM.
// Solo existen en la web pública (son para el público, no para administrar): no tienen espejo en la app.
// Pruebas: scripts/cifras-web.test.mjs.
import { normalizar, nombreDe, idDe } from './utils.js';
import { golesDe, resultadoPara } from './stats-engine.js';

// ---------- Directorio de jugadores ----------

/** Jugadores por página en el directorio. */
export const JUGADORES_POR_PAGINA = 12;
/** Partidos mínimos para entrar al orden y a los líderes de goles por partido. */
export const MIN_PARTIDOS_PROMEDIO = 5;

/** Órdenes del directorio: [id, texto]. */
export const ORDENES_JUGADORES = [
    ['goles', 'Goles'],
    ['partidos', 'Partidos'],
    ['promedio', 'Goles por partido'],
    ['mvp', 'MVP'],
    ['nombre', 'Nombre'],
];

/** Goles por partido de un jugador (0 sin partidos). */
export const golesPorPartido = (j) => (j?.partidos > 0 ? (j.goles || 0) / j.partidos : 0);

const anioDe = (j) => (Number.isInteger(j?.anioNacimiento) && j.anioNacimiento > 1900 ? j.anioNacimiento : null);
const porNombre = (a, b) => (a.nombre || '').localeCompare(b.nombre || '');

/**
 * Categorías (año de nacimiento) que hay entre los jugadores, de la más joven a la más grande:
 * [{ anio, n }]. Los que no tienen año no forman categoría.
 */
export function categoriasDe(jugadores) {
    const cuenta = {};
    (jugadores || []).forEach(j => { const a = anioDe(j); if (a) cuenta[a] = (cuenta[a] || 0) + 1; });
    return Object.entries(cuenta).map(([anio, n]) => ({ anio: Number(anio), n })).sort((a, b) => b.anio - a.anio);
}

/**
 * Todos los jugadores con el orden y la categoría elegidos.
 * - categoria: año de nacimiento, 'sin' (sin año registrado) o null (todos).
 * - orden 'promedio': primero los que tienen al menos [minPartidos] partidos (por goles por partido);
 *   los de menos partidos van al final, para que 1 partido con 2 goles no encabece la lista.
 * Empates: más goles y luego el nombre.
 */
export function directorioJugadores(jugadores, { orden = 'goles', categoria = null, minPartidos = MIN_PARTIDOS_PROMEDIO } = {}) {
    let lista = [...(jugadores || [])];
    if (categoria === 'sin') lista = lista.filter(j => !anioDe(j));
    else if (categoria != null && categoria !== '') lista = lista.filter(j => anioDe(j) === Number(categoria));
    const num = (j, campo) => j[campo] || 0;
    const cmp = {
        goles: (a, b) => num(b, 'goles') - num(a, 'goles') || num(a, 'partidos') - num(b, 'partidos') || porNombre(a, b),
        partidos: (a, b) => num(b, 'partidos') - num(a, 'partidos') || num(b, 'goles') - num(a, 'goles') || porNombre(a, b),
        mvp: (a, b) => num(b, 'mvp') - num(a, 'mvp') || num(b, 'goles') - num(a, 'goles') || porNombre(a, b),
        nombre: porNombre,
        promedio: (a, b) => {
            const ca = num(a, 'partidos') >= minPartidos, cb = num(b, 'partidos') >= minPartidos;
            if (ca !== cb) return ca ? -1 : 1;
            return golesPorPartido(b) - golesPorPartido(a) || num(b, 'goles') - num(a, 'goles') || porNombre(a, b);
        },
    }[orden] || porNombre;
    return lista.sort(cmp);
}

/** Líderes de goles por partido: con al menos [minPartidos] partidos y algún gol. */
export function lideresPromedio(jugadores, { minPartidos = MIN_PARTIDOS_PROMEDIO, n = 5 } = {}) {
    return (jugadores || [])
        .filter(j => (j.partidos || 0) >= minPartidos && (j.goles || 0) > 0)
        .sort((a, b) => golesPorPartido(b) - golesPorPartido(a) || (b.goles || 0) - (a.goles || 0) || porNombre(a, b))
        .slice(0, n);
}

// ---------- Torneo: cifras, disciplina y MVP ----------

const validos = (games) => (games || []).filter(g => g?.local?.nombre && g?.visitor?.nombre);

/** Para ligar partidos viejos (solo nombre) con la ficha del jugador. */
function idsPorNombre(equipos) {
    const r = {};
    (equipos || []).forEach(eq => (eq.jugadores || []).forEach(j => { if (idDe(j)) r[normalizar(nombreDe(j))] = idDe(j); }));
    return r;
}

/**
 * Cifras de un torneo: partidos jugados, goles, promedio de goles por partido, mejor ataque (más goles
 * a favor por partido) y mejor defensa (menos goles en contra por partido), de la tabla de
 * procesarEstadisticas. Si empatan, gana el que va más arriba en la tabla. Sin partidos: null en ambos.
 */
export function cifrasTorneo(games, tabla) {
    const lista = validos(games);
    const goles = lista.reduce((s, g) => s + golesDe(g.local) + golesDe(g.visitor), 0);
    const jugaron = (tabla || []).filter(f => f.pj > 0);
    // Comparación sin decimales: a.x/a.pj contra b.x/b.pj
    const mejor = (campo, signo) => jugaron.reduce((m, f) => (!m || signo * (f[campo] * m.pj - m[campo] * f.pj) > 0 ? f : m), null);
    const fila = (f, campo) => f && { nombre: f.nombre, pj: f.pj, [campo]: f[campo], porPartido: f[campo] / f.pj };
    return {
        partidos: lista.length,
        goles,
        promedio: lista.length ? goles / lista.length : 0,
        mejorAtaque: fila(mejor('gf', 1), 'gf'),
        mejorDefensa: fila(mejor('gc', -1), 'gc'),
    };
}

/**
 * Disciplina por jugador en un torneo, con lo que se guarda de cada partido (faltas y rojas). Por
 * partido, la regla del marcador: 6 o más faltas o roja guardada = roja (3 puntos); 3 a 5 faltas =
 * amarilla (1 punto). Solo los que tienen alguna falta o roja; primero los de más puntos y faltas.
 * [{ key, jugadorId, nombre, equipo, partidos, faltas, amarillas, rojas, puntos }]
 */
export function disciplinaTorneo(games, equipos) {
    const ids = idsPorNombre(equipos);
    const r = {};
    validos(games).forEach(g => [g.local, g.visitor].forEach(lado => (lado.jugadores || []).forEach(j => {
        const faltas = j.faltas || 0;
        const roja = (j.rojas || 0) > 0 || faltas >= 6;
        if (!faltas && !roja) return;
        const id = j.jugadorId || ids[normalizar(j.nombre)] || null;
        const k = id || 'n:' + normalizar(j.nombre);
        r[k] ??= { key: k, jugadorId: id, nombre: j.nombre, equipo: lado.nombre, partidos: 0, faltas: 0, amarillas: 0, rojas: 0, puntos: 0 };
        const e = r[k];
        e.partidos++;
        e.faltas += faltas;
        e.equipo = lado.nombre;
        if (roja) { e.rojas++; e.puntos += 3; } else if (faltas >= 3) { e.amarillas++; e.puntos += 1; }
    })));
    return Object.values(r).sort((a, b) => b.puntos - a.puntos || b.faltas - a.faltas || porNombre(a, b));
}

/** Jugadores del partido (MVP) de un torneo, del que más veces lo fue al que menos. */
export function mvpDelTorneo(games, equipos) {
    const ids = idsPorNombre(equipos);
    const r = {};
    validos(games).forEach(g => {
        if (!g.mvp?.nombre) return;
        const id = g.mvp.jugadorId || ids[normalizar(g.mvp.nombre)] || null;
        const k = id || 'n:' + normalizar(g.mvp.nombre);
        r[k] ??= { key: k, jugadorId: id, nombre: g.mvp.nombre, equipo: g.mvp.equipo || '', veces: 0 };
        r[k].veces++;
        if (g.mvp.equipo) r[k].equipo = g.mvp.equipo;
    });
    return Object.values(r).sort((a, b) => b.veces - a.veces || porNombre(a, b));
}

// ---------- Previa de un partido ----------

/**
 * Enfrentamientos entre [a] y [b] en los partidos dados (del más reciente al más viejo), con cuántos
 * ganó cada uno (también en desempate) y cuántos quedaron empatados tras el desempate.
 */
export function frenteEquipos(games, a, b) {
    const na = normalizar(a), nb = normalizar(b);
    const partidos = validos(games)
        .filter(g => {
            const l = normalizar(g.local.nombre), v = normalizar(g.visitor.nombre);
            return (l === na && v === nb) || (l === nb && v === na);
        })
        .sort((x, y) => new Date(y.timestamp || 0) - new Date(x.timestamp || 0));
    let ganaA = 0, ganaB = 0, empates = 0, golesA = 0, golesB = 0;
    partidos.forEach(g => {
        const aLocal = normalizar(g.local.nombre) === na;
        golesA += golesDe(aLocal ? g.local : g.visitor);
        golesB += golesDe(aLocal ? g.visitor : g.local);
        const res = resultadoPara(g, aLocal ? g.local.nombre : g.visitor.nombre);
        if (res === 'G' || res === 'GS') ganaA++;
        else if (res === 'P' || res === 'PS') ganaB++;
        else empates++;
    });
    return { partidos, ganaA, ganaB, empates, golesA, golesB };
}

/**
 * Previa de un partido que no se ha jugado: lugar, puntos, racha y goles de cada equipo en la tabla
 * del torneo, y sus enfrentamientos previos en [games]. Un equipo fuera de la tabla queda en null.
 */
export function previaPartido({ tabla, games, local, visitor }) {
    const fila = (nombre) => {
        const i = (tabla || []).findIndex(f => normalizar(f.nombre) === normalizar(nombre));
        if (i < 0) return null;
        const f = tabla[i];
        return { posicion: i + 1, total: tabla.length, pts: f.pts, pj: f.pj, gf: f.gf, gc: f.gc, dg: f.dg, racha: f.racha || [] };
    };
    return { local: fila(local), visitor: fila(visitor), frente: frenteEquipos(games, local, visitor) };
}

// ---------- Portada: figuras de la semana ----------

/**
 * De los partidos de la jornada cargada que ya tienen resultado ([{ resultado: game, ... }]):
 * - goleador: el que más goles metió en la semana (empate: menos partidos y luego el nombre).
 * - masGoles: el partido con más goles ({ partido, total }).
 * null en cada uno si todavía no hay goles.
 */
export function figurasSemana(partidos) {
    const goles = {};
    let masGoles = null;
    (partidos || []).forEach(p => {
        const g = p?.resultado;
        if (!g?.local || !g?.visitor) return;
        const total = golesDe(g.local) + golesDe(g.visitor);
        if (total > 0 && (!masGoles || total > masGoles.total)) masGoles = { partido: p, total };
        [g.local, g.visitor].forEach(lado => (lado.jugadores || []).forEach(j => {
            if (!(j.goles > 0)) return;
            const k = j.jugadorId || 'n:' + normalizar(j.nombre) + '|' + normalizar(lado.nombre);
            goles[k] ??= { key: k, jugadorId: j.jugadorId || null, nombre: j.nombre, equipo: lado.nombre, goles: 0, partidos: 0 };
            goles[k].goles += j.goles;
            goles[k].partidos++;
        }));
    });
    const goleador = Object.values(goles).sort((a, b) => b.goles - a.goles || a.partidos - b.partidos || porNombre(a, b))[0] || null;
    return { goleador, masGoles };
}

// ---------- Página de equipo: récord contra cada rival ----------

/**
 * Récord del equipo contra cada rival, de los partidos de resumenEquipo (rival, pro, contra, resultado):
 * [{ rival, pj, g, e, p, gf, gc }], primero contra quien más ha jugado.
 * Ganados: G y GS; perdidos: P y PS; empates: ES (empate también tras el desempate).
 */
export function recordContraRivales(partidos) {
    const r = {};
    (partidos || []).forEach(m => {
        if (!m?.rival) return;
        const k = normalizar(m.rival);
        r[k] ??= { rival: m.rival, pj: 0, g: 0, e: 0, p: 0, gf: 0, gc: 0 };
        const e = r[k];
        e.pj++;
        e.gf += m.pro || 0;
        e.gc += m.contra || 0;
        if (m.resultado === 'G' || m.resultado === 'GS') e.g++;
        else if (m.resultado === 'P' || m.resultado === 'PS') e.p++;
        else e.e++;
    });
    return Object.values(r).sort((a, b) => b.pj - a.pj || (b.g - b.p) - (a.g - a.p) || a.rival.localeCompare(b.rival));
}
