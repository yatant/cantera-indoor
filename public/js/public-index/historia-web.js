// Historia, actividad y afición de la web pública: temporadas, récords, página de un torneo, centro de
// actividad, tarjetas para compartir, quiniela por temporada e insignias, y comparar equipos.
// Todo sale de lo que la web ya tiene (torneos activos, resumen/salon y resumen/lideres): 0 lecturas
// nuevas. La única excepción es la página de un torneo archivado, que lee ese torneo suelto (1 lectura,
// la misma que ya usa la página de un equipo). Solo web pública: no tiene espejo en la app (es para el
// público). Pruebas: scripts/historia-web.test.mjs.
import { normalizar } from './utils.js';
import { procesarEstadisticas, golesDe, ganadorDe } from './stats-engine.js';
import { campeones } from './salon.js';
import { salonDesdeResumen } from './resumenes-torneo.js';
import { claveResultado } from './resultados-torneo.js';
import { movimientoTabla } from './portada.js';
import { resumenEquipo } from './equipo.js';
import { resumenCaraACara, puntajeQuiniela } from './aficion.js';

const DIA_MS = 86400000;
/** Novedades de rachas en el centro de actividad (una por torneo, las más largas). */
const MAX_RACHAS = 5;
const anioDe = (fecha) => { const a = fecha ? new Date(fecha).getFullYear() : NaN; return Number.isFinite(a) ? a : null; };
const ultimaFecha = (t) => (t?.games || []).reduce((m, g) => (g?.timestamp && g.timestamp > m ? g.timestamp : m), '');
const jugados = (t) => (t?.games || []).filter(g => g?.local?.nombre && g?.visitor?.nombre);

// ---------- Temporadas ----------

/**
 * Salón de la fama de una temporada (año) o de todas ([anio] null): mismos campeones, récords,
 * hat-tricks y equipos con títulos que salonDesdeResumen, pero solo con los torneos de ese año
 * (por la fecha de su último partido). Con año, agrega { temporada: { anio, torneos, equipos } }.
 */
export function salonDeTemporada(resumen, activos = [], anio = null) {
    if (anio == null) return salonDesdeResumen(resumen, activos);
    const idsActivos = new Set(activos.map(t => t.id));
    const entradas = Object.entries(resumen?.torneos || {}).filter(([id, e]) => !idsActivos.has(id) && anioDe(e.f) === anio);
    const delAnio = activos.filter(t => anioDe(ultimaFecha(t)) === anio);
    const salon = salonDesdeResumen({ torneos: Object.fromEntries(entradas) }, delAnio);
    const equipos = new Set();
    entradas.forEach(([, e]) => (e.eqs || []).forEach(n => equipos.add(normalizar(n))));
    delAnio.forEach(t => (t.equipos || []).forEach(e => e?.nombre && equipos.add(normalizar(e.nombre))));
    return { ...salon, temporada: { anio, torneos: entradas.length + delAnio.length, equipos: equipos.size } };
}

// ---------- Récords ----------

/** Récords de jugadores de todos los tiempos, en el orden en que se muestran. */
export const RECORDS_JUGADORES = [
    { campo: 'goles', titulo: 'Máximo goleador histórico', icono: 'fa-futbol', unidad: ['gol', 'goles'] },
    { campo: 'partidos', titulo: 'Más partidos jugados', icono: 'fa-person-running', unidad: ['partido', 'partidos'] },
    { campo: 'campeonatos', titulo: 'Más campeonatos', icono: 'fa-trophy', unidad: ['título', 'títulos'] },
    { campo: 'campeonGoleador', titulo: 'Más títulos de goleo', icono: 'fa-medal', unidad: ['vez', 'veces'] },
    { campo: 'mvp', titulo: 'Más veces jugador del partido', icono: 'fa-star', unidad: ['vez', 'veces'] },
];

/**
 * El primero de cada categoría de resumen/lideres ([listas]: de listasLideres): ya viene ordenado.
 * [{ campo, titulo, icono, jugador: { id, nombre }, valor, texto, empatados }] (solo los que tienen algo).
 * empatados: cuántos más tienen el mismo número entre los guardados.
 */
export function recordsDeJugadores(listas) {
    return RECORDS_JUGADORES.flatMap(r => {
        const lista = listas?.[r.campo] || [];
        const primero = lista[0];
        const valor = primero?.[r.campo] || 0;
        if (!primero || valor <= 0) return [];
        return [{
            campo: r.campo, titulo: r.titulo, icono: r.icono,
            jugador: { id: primero.id || null, nombre: primero.nombre || '' },
            valor, texto: `${valor} ${r.unidad[valor === 1 ? 0 : 1]}`,
            empatados: lista.slice(1).filter(j => (j?.[r.campo] || 0) === valor).length,
        }];
    });
}

/** Equipo con más finales jugadas (de equiposMasGanadores); null si nadie llegó a 2. */
export function masFinales(equipos) {
    const top = [...(equipos || [])].sort((a, b) => b.finales - a.finales || b.titulos - a.titulos || a.equipo.localeCompare(b.equipo))[0];
    return top && top.finales >= 2 ? top : null;
}

/**
 * Rachas de victorias de cada equipo en un torneo (gana el partido o el desempate):
 * [{ torneoId, torneo, equipo, actual, mejor, hasta }] — actual: la que lleva hoy; mejor: la más larga;
 * hasta: fecha del último partido de la mejor.
 */
export function rachasDeTorneo(t) {
    const porEquipo = {};
    (t?.equipos || []).forEach(e => { if (e?.nombre) porEquipo[normalizar(e.nombre)] = { equipo: e.nombre, actual: 0, mejor: 0, hasta: null }; });
    [...jugados(t)].sort((a, b) => (a.timestamp || '').localeCompare(b.timestamp || '')).forEach(g => {
        const ganador = normalizar(ganadorDe(g));
        [g.local.nombre, g.visitor.nombre].forEach(nombre => {
            const r = porEquipo[normalizar(nombre)] ??= { equipo: nombre, actual: 0, mejor: 0, hasta: null };
            r.actual = ganador && ganador === normalizar(nombre) ? r.actual + 1 : 0;
            if (r.actual > r.mejor || (r.actual === r.mejor && r.actual > 0)) { r.mejor = r.actual; r.hasta = g.timestamp || null; }
        });
    });
    return Object.values(porEquipo).map(r => ({ torneoId: t.id, torneo: t.nombre || '', ...r }));
}

/** La racha de victorias más larga de los torneos [torneos] (2 o más); si empatan, la que sigue viva y la más reciente. */
export function mayorRacha(torneos) {
    const todas = (torneos || []).flatMap(rachasDeTorneo).filter(r => r.mejor >= 2);
    todas.sort((a, b) => b.mejor - a.mejor || (b.actual === b.mejor) - (a.actual === a.mejor) || (b.hasta || '').localeCompare(a.hasta || ''));
    const r = todas[0];
    return r ? { ...r, viva: r.actual === r.mejor } : null;
}

// ---------- Página de un torneo (/torneo/{id}) ----------

/** /torneo/{id}: tabla final, goleadores y campeón de un torneo (también de temporadas pasadas). */
export const RUTA_TORNEO = /^\/torneo\/([^/]+)\/?$/;
export const rutaTorneo = (id) => `/torneo/${encodeURIComponent(id)}`;
export function leerRutaTorneo(pathname) {
    const m = RUTA_TORNEO.exec(pathname || '');
    if (!m) return null;
    try { return decodeURIComponent(m[1]); } catch { return null; }
}

/**
 * Todo lo de un torneo para su página: { torneoId, nombre, cancha, status, campeon, subcampeon,
 * tabla, goleadores (10), jugados, goles, promedio, fecha }. null sin torneo.
 */
export function resumenTorneo(t, n = 10) {
    if (!t) return null;
    const games = jugados(t);
    const { tabla, topGoleadores } = procesarEstadisticas(games, t.equipos || []);
    const goles = games.reduce((s, g) => s + golesDe(g.local) + golesDe(g.visitor), 0);
    const c = campeones([t])[0] || null;
    return {
        torneoId: t.id, nombre: t.nombre || '', cancha: t.cancha || null, status: t.status || null,
        campeon: c?.campeon || null, subcampeon: c?.subcampeon || null,
        tabla, goleadores: topGoleadores.slice(0, n),
        jugados: games.length, goles,
        promedio: games.length ? (goles / games.length).toFixed(1) : '0.0',
        fecha: ultimaFecha(t) || null,
    };
}

// ---------- Centro de actividad ----------

/** Partido de un torneo en el formato del centro de actividad. */
function partidoDe(t, g, canchaDe) {
    const l = golesDe(g.local), v = golesDe(g.visitor);
    return {
        torneoId: t.id, torneo: t.nombre || '', cancha: canchaDe ? canchaDe(t) : (t.cancha || null),
        clave: claveResultado(g), timestamp: g.timestamp || null,
        local: g.local.nombre, visitor: g.visitor.nombre, marcador: [l, v],
        ganador: ganadorDe(g), mvp: g.mvp?.nombre || null,
    };
}

/**
 * Centro de actividad con los torneos activos:
 * - recientes: los [n] últimos resultados de todas las canchas.
 * - destacados (de los últimos [dias] días o, si no hay, de los últimos 20 partidos): goleada (3+),
 *   partido con más goles y empate con más goles.
 * - hatTricks: jugadores con 3+ goles en un partido de esa misma ventana (5 a lo más).
 * - novedades: campeón nuevo, liguilla en juego, nuevo líder y rachas de 3+ victorias (la más larga de
 *   cada torneo, 5 a lo más), de lo más
 *   reciente a lo más viejo: [{ tipo, icono, texto, torneoId, equipo?, fecha }].
 * [canchaDe](t): cancha del torneo (por defecto t.cancha).
 */
export function actividadReciente(torneos, { ahora = Date.now(), dias = 14, n = 12, canchaDe = null } = {}) {
    const activos = (torneos || []).filter(t => t && t.status !== 'inactivo');
    const todos = activos.flatMap(t => jugados(t).filter(g => g.timestamp).map(g => ({ t, g, p: partidoDe(t, g, canchaDe) })))
        .sort((a, b) => b.p.timestamp.localeCompare(a.p.timestamp));
    const recientes = todos.slice(0, n).map(x => x.p);
    let ventana = todos.filter(x => ahora - new Date(x.p.timestamp).getTime() <= dias * DIA_MS);
    if (!ventana.length) ventana = todos.slice(0, 20);

    const total = (p) => p.marcador[0] + p.marcador[1];
    const dif = (p) => Math.abs(p.marcador[0] - p.marcador[1]);
    const ps = ventana.map(x => x.p);
    const goleada = ps.filter(p => dif(p) >= 3).sort((a, b) => dif(b) - dif(a) || total(b) - total(a))[0] || null;
    const masGoles = ps.filter(p => total(p) > 0 && p !== goleada).sort((a, b) => total(b) - total(a))[0] || null;
    const empate = ps.filter(p => p.marcador[0] === p.marcador[1] && total(p) > 0 && p !== masGoles).sort((a, b) => total(b) - total(a))[0] || null;

    const hatTricks = [];
    ventana.forEach(({ g, p }) => [[g.local, g.visitor], [g.visitor, g.local]].forEach(([lado, rival]) =>
        (lado.jugadores || []).forEach(j => {
            if ((j.goles || 0) >= 3) hatTricks.push({ nombre: j.nombre, jugadorId: j.jugadorId || null, equipo: lado.nombre, rival: rival.nombre, goles: j.goles, partido: p });
        })));
    hatTricks.sort((a, b) => b.goles - a.goles || b.partido.timestamp.localeCompare(a.partido.timestamp));

    const novedades = [], rachas = [];
    activos.forEach(t => {
        const fecha = ultimaFecha(t) || null;
        const campeon = t.configLiguilla?.campeon;
        if (campeon) novedades.push({ tipo: 'campeon', icono: 'fa-trophy', texto: `${campeon} es campeón de ${t.nombre}`, torneoId: t.id, equipo: campeon, fecha });
        else if (t.status === 'liguilla') novedades.push({ tipo: 'liguilla', icono: 'fa-sitemap', texto: `${t.nombre} ya está en liguilla`, torneoId: t.id, fecha });
        if (!campeon && t.status !== 'liguilla') {
            const lider = procesarEstadisticas(jugados(t), t.equipos || []).tabla[0];
            const mov = movimientoTabla(t.games, t.equipos)[normalizar(lider?.nombre)] || 0;
            if (lider && mov > 0) novedades.push({ tipo: 'lider', icono: 'fa-arrow-trend-up', texto: `${lider.nombre} es el nuevo líder de ${t.nombre}`, torneoId: t.id, equipo: lider.nombre, fecha });
        }
        // La racha más larga del torneo (3 o más victorias seguidas)
        const r = rachasDeTorneo(t).filter(x => x.actual >= 3).sort((a, b) => b.actual - a.actual)[0];
        if (r) rachas.push({ tipo: 'racha', icono: 'fa-fire', texto: `${r.equipo} suma ${r.actual} victorias seguidas en ${t.nombre}`, torneoId: t.id, equipo: r.equipo, fecha, n: r.actual });
    });
    // Solo las 5 rachas más largas de todos los torneos
    rachas.sort((a, b) => b.n - a.n || (b.fecha || '').localeCompare(a.fecha || '')).slice(0, MAX_RACHAS).forEach(({ n: _, ...r }) => novedades.push(r));
    const peso = { campeon: 0, lider: 1, liguilla: 2, racha: 3 };
    novedades.sort((a, b) => (b.fecha || '').localeCompare(a.fecha || '') || peso[a.tipo] - peso[b.tipo]);

    return { recientes, destacados: { goleada, masGoles, empate }, hatTricks: hatTricks.slice(0, 5), novedades };
}

// ---------- Tarjetas para compartir (lo que dibuja imagen-tarjeta.js) ----------
// Formato: { color, etiqueta, titulo, subtitulo, destacado?: { nombre, sub, icono }, cifras?: [{ valor, texto }],
//            filas?: { titulo, lista: [{ n, nombre, detalle, valor }] }, archivo }

const archivo = (texto) => `${texto} · Cantera Indoor.jpg`.replace(/[\\/:*?"<>|]/g, '-');

/** Campeón de un torneo (de resumenTorneo): campeón, final y sus goleadores. */
export function tarjetaCampeon(rt, color) {
    if (!rt?.campeon) return null;
    return {
        color, etiqueta: 'Campeón', titulo: rt.nombre, subtitulo: rt.fecha ? String(anioDe(rt.fecha)) : '',
        destacado: { nombre: rt.campeon, sub: rt.subcampeon ? `Final contra ${rt.subcampeon}` : '', icono: 'trofeo' },
        cifras: [{ valor: rt.jugados, texto: 'partidos' }, { valor: rt.goles, texto: 'goles' }, { valor: rt.promedio, texto: 'goles por partido' }],
        filas: rt.goleadores.length ? { titulo: 'Goleadores', lista: rt.goleadores.slice(0, 3).map((g, i) => ({ n: i + 1, nombre: g.nombre, detalle: g.equipo || '', valor: g.goles })) } : null,
        archivo: archivo(`${rt.campeon} campeón`),
    };
}

/** Tabla de posiciones (los primeros [n]). */
export function tarjetaTabla(nombre, tabla, color, n = 10) {
    if (!tabla?.length) return null;
    return {
        color, etiqueta: 'Tabla de posiciones', titulo: nombre, subtitulo: '',
        filas: { titulo: 'Equipo · PJ · DG · Pts', lista: tabla.slice(0, n).map((f, i) => ({ n: i + 1, nombre: f.nombre, detalle: `${f.pj} PJ · DG ${f.dg > 0 ? '+' + f.dg : f.dg}`, valor: f.pts })) },
        archivo: archivo(`Tabla ${nombre}`),
    };
}

/** Goleadores de un torneo (los primeros [n]). */
export function tarjetaGoleadores(nombre, goleadores, color, n = 10) {
    if (!goleadores?.length) return null;
    return {
        color, etiqueta: 'Goleadores', titulo: nombre, subtitulo: '',
        filas: { titulo: 'Jugador · goles', lista: goleadores.slice(0, n).map((g, i) => ({ n: i + 1, nombre: g.nombre, detalle: g.equipo || '', valor: g.goles })) },
        archivo: archivo(`Goleadores ${nombre}`),
    };
}

/** Lo mejor de la semana (de resumenDeSemana) en una cancha. */
export function tarjetaSemana(semana, { cancha, rango, color }) {
    if (!semana) return null;
    const lista = [];
    if (semana.masGoles) lista.push({ n: '', nombre: `${semana.masGoles.p.local} ${semana.masGoles.m[0]}–${semana.masGoles.m[1]} ${semana.masGoles.p.visitor}`, detalle: 'Partido con más goles', valor: semana.masGoles.goles });
    if (semana.goleada) lista.push({ n: '', nombre: `${semana.goleada.p.local} ${semana.goleada.m[0]}–${semana.goleada.m[1]} ${semana.goleada.p.visitor}`, detalle: 'La goleada', valor: `+${semana.goleada.diferencia}` });
    return {
        color, etiqueta: 'Lo mejor de la semana', titulo: cancha, subtitulo: rango || '',
        destacado: semana.figura ? { nombre: semana.figura.nombre, sub: `Figura de la semana · ${semana.figura.goles} goles${semana.figura.equipo ? ' · ' + semana.figura.equipo : ''}`, icono: 'estrella' } : null,
        cifras: [{ valor: semana.jugados, texto: 'partidos' }, { valor: semana.goles, texto: 'goles' }, { valor: semana.promedio, texto: 'goles por partido' }],
        filas: lista.length ? { titulo: 'Destacados', lista } : null,
        archivo: archivo(`Semana ${cancha}`),
    };
}

/** Mi quiniela: la semana actual ([actual]: { aciertos, calificados }) y el puntaje acumulado. */
export function tarjetaQuiniela({ semana, cancha, actual, puntaje, color }) {
    const n = (semana || '').split('-W')[1] || '';
    const cifras = [];
    if (actual?.calificados) cifras.push({ valor: `${actual.aciertos}/${actual.calificados}`, texto: 'esta semana' });
    if (puntaje) {
        cifras.push({ valor: `${puntaje.porcentaje}%`, texto: 'de acierto' });
        if (puntaje.racha > 1) cifras.push({ valor: puntaje.racha, texto: 'semanas en racha' });
        else cifras.push({ valor: puntaje.semanas, texto: puntaje.semanas === 1 ? 'semana jugada' : 'semanas jugadas' });
    }
    if (!cifras.length) return null;
    return {
        color, etiqueta: 'Mi quiniela', titulo: cancha, subtitulo: n ? `Semana ${n}` : '',
        destacado: { nombre: '¿Le atinas más?', sub: 'Haz tu quiniela en la web de Cantera Indoor', icono: 'estrella' },
        cifras, filas: null, archivo: archivo('Mi quiniela'),
    };
}

// ---------- Quiniela: por temporada e insignias (localStorage, 0 lecturas) ----------

/**
 * Aciertos por año con las semanas pasadas ([historial], de historialQuiniela) y la actual
 * ([actual]: { semana, aciertos, calificados }): [{ anio, semanas, aciertos, calificados, porcentaje }].
 */
export function quinielaPorTemporada(historial, actual = null) {
    const anios = {};
    const sumar = (semana, aciertos, calificados) => {
        const anio = Number((semana || '').split('-W')[0]);
        if (!Number.isFinite(anio) || !anio || !calificados) return;
        const a = anios[anio] ??= { anio, semanas: 0, aciertos: 0, calificados: 0 };
        a.semanas++; a.aciertos += aciertos; a.calificados += calificados;
    };
    (historial || []).forEach(h => sumar(h.semana, h.aciertos, h.calificados));
    if (actual) sumar(actual.semana, actual.aciertos, actual.calificados);
    return Object.values(anios).map(a => ({ ...a, porcentaje: Math.round((a.aciertos / a.calificados) * 100) })).sort((a, b) => b.anio - a.anio);
}

/** Insignias de la quiniela: [{ id, titulo, texto, icono, logrado }], las logradas primero. */
export function insigniasQuiniela(historial, actual = null) {
    const p = puntajeQuiniela(historial, actual);
    const semanas = [...(historial || []), ...(actual?.calificados ? [actual] : [])].filter(h => h.calificados > 0);
    const lista = [
        { id: 'debut', titulo: 'Primera quiniela', texto: 'Califica tu primera semana', icono: 'fa-flag-checkered', logrado: semanas.length >= 1 },
        { id: 'perfecta', titulo: 'Semana perfecta', texto: 'Atínale a todos en una semana de 3 o más partidos', icono: 'fa-crown', logrado: semanas.some(h => h.calificados >= 3 && h.aciertos === h.calificados) },
        { id: 'racha', titulo: 'En racha', texto: '3 semanas seguidas con la mitad o más', icono: 'fa-fire', logrado: (p?.racha || 0) >= 3 },
        { id: 'constante', titulo: 'Constante', texto: 'Juega 10 semanas', icono: 'fa-calendar-check', logrado: semanas.length >= 10 },
        { id: 'ojo', titulo: 'Ojo de halcón', texto: '60 % o más con 20 partidos calificados', icono: 'fa-eye', logrado: (p?.calificados || 0) >= 20 && (p?.porcentaje || 0) >= 60 },
    ];
    return [...lista.filter(i => i.logrado), ...lista.filter(i => !i.logrado)];
}

// ---------- Comparar equipos (mismo torneo) ----------

/**
 * Dos equipos del mismo torneo lado a lado: { a, b (de resumenEquipo), filas, caraACara, partidos }.
 * filas: [{ etiqueta, a, b, gana: 'a' | 'b' | null }] (en lugar y goles en contra gana el menor).
 * null si falta alguno.
 */
export function compararEquipos(torneo, nombreA, nombreB) {
    const a = resumenEquipo(torneo, nombreA), b = resumenEquipo(torneo, nombreB);
    if (!a || !b || normalizar(a.equipo) === normalizar(b.equipo)) return null;
    const fa = a.fila || {}, fb = b.fila || {};
    const gpp = (f) => (f.pj ? +(f.gf / f.pj).toFixed(2) : 0);
    const fila = (etiqueta, va, vb, menor = false, texto = (v) => v) => {
        const gana = va === vb || va == null || vb == null ? null : (menor ? va < vb : va > vb) ? 'a' : 'b';
        return { etiqueta, a: va == null ? '—' : texto(va), b: vb == null ? '—' : texto(vb), gana };
    };
    const filas = [
        fila('Lugar', a.posicion, b.posicion, true, (v) => `${v}º`),
        fila('Puntos', fa.pts || 0, fb.pts || 0),
        fila('Ganados', (fa.pg || 0) + (fa.pgs || 0), (fb.pg || 0) + (fb.pgs || 0)),
        fila('Goles a favor', fa.gf || 0, fb.gf || 0),
        fila('Goles en contra', fa.gc || 0, fb.gc || 0, true),
        fila('Dif. de goles', fa.dg || 0, fb.dg || 0, false, (v) => (v > 0 ? '+' + v : v)),
        fila('Goles por partido', gpp(fa), gpp(fb), false, (v) => v.toFixed(2)),
    ];
    const entre = jugados(torneo).filter(g => {
        const l = normalizar(g.local.nombre), v = normalizar(g.visitor.nombre);
        const x = normalizar(a.equipo), y = normalizar(b.equipo);
        return (l === x && v === y) || (l === y && v === x);
    });
    return {
        a, b, filas,
        caraACara: resumenCaraACara(entre, a.equipo),
        partidos: entre.map(g => partidoDe(torneo, g)).sort((p, q) => (q.timestamp || '').localeCompare(p.timestamp || '')),
    };
}
