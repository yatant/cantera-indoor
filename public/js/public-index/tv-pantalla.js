// Lógica pura de la pantalla de TV (/tv): carrusel de espera, marquesina, línea de tiempo y final.
// Sin Firebase ni DOM para poder probarla en Node (scripts/tv-pantalla.test.mjs).
import { esCorto } from './torneo-corto.js';
import { procesarEstadisticas, golesDe, ganadorDe } from './stats-engine.js';

const norm = (s) => (s || '').trim().toUpperCase();

/** Cuánto dura cada lámina del carrusel de espera. */
export const DURACION_LAMINA_MS = 12 * 1000;
/** El patrocinador a pantalla completa y las promos duran menos que las tablas. */
export const DURACION_CORTA_MS = 8 * 1000;
/** La previa del siguiente partido dura más: tiene más que leer. */
export const DURACION_PREVIA_MS = 15 * 1000;
/** Filas de la tabla de posiciones que caben en una lámina. */
export const FILAS_TABLA = 10;
/** Cada cuánto se mueve el contenido unos píxeles para que la TV no se queme. */
export const ANTI_QUEMADO_MS = 2 * 60 * 1000;
/** Eventos que caben en la línea de tiempo del partido en vivo. */
export const MAX_EVENTOS = 12;
/** Faltas de equipo con las que se avisa en pantalla (mismo tope que pinta el marcador). */
export const FALTAS_AVISO = 6;

/** Promos propias de la cancha: rotan una por vuelta del carrusel. */
export const PROMOS = [
    { icono: 'fa-solid fa-graduation-cap', titulo: 'Escuela de fútbol', texto: 'Inscripciones abiertas para niñas y niños. Pregunta en recepción.' },
    { icono: 'fa-solid fa-people-group', titulo: 'Arma tu equipo', texto: 'Inscribe a tu equipo en el próximo torneo. Pregunta en recepción.' },
    { icono: 'fa-solid fa-calendar-check', titulo: 'Renta la cancha', texto: 'Aparta tu horario para cascaritas, cumpleaños y eventos.' },
    { icono: 'fa-solid fa-bottle-water', titulo: 'Tienda', texto: 'Bebidas, snacks y más en la tienda de la cancha.' },
    { icono: 'fa-solid fa-mobile-screen', titulo: 'Resultados en tu celular', texto: 'Tabla, goleadores y marcador en vivo en nuestra página.', web: true },
];

// ---------- Cuenta regresiva ----------

/** Minutos que faltan para la hora "HH:MM" de hoy (negativo si ya pasó). */
export function minutosPara(hora, ahora) {
    const [h, m] = String(hora || '').split(':').map(Number);
    if (!Number.isFinite(h) || !Number.isFinite(m)) return null;
    const a = new Date(ahora);
    return h * 60 + m - (a.getHours() * 60 + a.getMinutes());
}

/** "En 12 min", "En 1 h 05 min", "A punto de empezar" o null si no hay hora. */
export function textoCuentaRegresiva(minutos) {
    if (minutos == null) return null;
    if (minutos <= 0) return 'A punto de empezar';
    if (minutos < 60) return `En ${minutos} min`;
    const h = Math.floor(minutos / 60), m = minutos % 60;
    return m ? `En ${h} h ${String(m).padStart(2, '0')} min` : `En ${h} h`;
}

// ---------- Tabla, goleadores y MVP ----------

const mismoDia = (a, b) => new Date(a).toDateString() === new Date(b).toDateString();

/** Partido guardado más reciente del torneo (por timestamp), o null. */
export function ultimoPartido(torneo) {
    return (torneo?.games || [])
        .filter(g => g?.timestamp && g.local?.nombre && g.visitor?.nombre)
        .reduce((m, g) => (!m || new Date(g.timestamp) > new Date(m.timestamp) ? g : m), null);
}

/**
 * Tabla del torneo (misma regla que la web, procesarEstadisticas) con el movimiento que dejó el
 * último partido si se jugó hoy: `cambio` > 0 = subió esos lugares, < 0 = bajó. Los dos equipos de
 * ese partido llevan `jugoUltimo`.
 */
export function tablaConMovimiento(torneo, ahora) {
    const games = torneo?.games || [];
    const equipos = torneo?.equipos || [];
    const tabla = procesarEstadisticas(games, equipos).tabla;
    const ultimo = ultimoPartido(torneo);
    const deHoy = ultimo && mismoDia(ultimo.timestamp, ahora);
    const antes = {};
    if (deHoy) {
        procesarEstadisticas(games.filter(g => g !== ultimo), equipos).tabla
            .forEach((f, i) => { antes[norm(f.nombre)] = i + 1; });
    }
    const jugaron = deHoy ? [norm(ultimo.local.nombre), norm(ultimo.visitor.nombre)] : [];
    return {
        ultimo: deHoy ? ultimo : null,
        filas: tabla.map((f, i) => {
            const pos = i + 1;
            const previa = antes[norm(f.nombre)];
            return { ...f, pos, cambio: previa ? previa - pos : 0, jugoUltimo: jugaron.includes(norm(f.nombre)) };
        }),
    };
}

/** Goleadores (los 6 primeros) y jugadores con más MVP (los 5 primeros) del torneo. */
export function figurasDeTorneo(torneo) {
    const goleadores = procesarEstadisticas(torneo?.games || [], torneo?.equipos || []).topGoleadores.slice(0, 6);
    const mvps = {};
    (torneo?.games || []).forEach(g => {
        const n = g?.mvp?.nombre;
        if (!n) return;
        const k = g.mvp.jugadorId || 'n:' + norm(n);
        mvps[k] ??= { key: k, nombre: n.trim(), equipo: g.mvp.equipo || '', veces: 0 };
        mvps[k].veces++;
        if (g.mvp.equipo) mvps[k].equipo = g.mvp.equipo;
    });
    const topMvp = Object.values(mvps).sort((a, b) => b.veces - a.veces || a.nombre.localeCompare(b.nombre)).slice(0, 5);
    return { goleadores, mvps: topMvp };
}

// ---------- Carrusel de espera ----------

/**
 * Láminas del carrusel en orden, sin las que no tienen nada que mostrar:
 * previa (si el siguiente partido está cerca) → próximos → tabla y figuras de cada torneo → resultados → Copa Cantera → patrocinador → promo.
 * `torneos`: [{ id, nombre, games, equipos }] de esta cancha.
 */
export function laminasDeEspera({ proximos = [], ultimos = [], torneos = [], patrocinadores = 0, promos = PROMOS.length, previa = false, copa = false } = {}) {
    const l = [];
    if (previa) l.push({ id: 'previa', tipo: 'previa', dur: DURACION_PREVIA_MS });
    if (proximos.length) l.push({ id: 'proximos', tipo: 'proximos', dur: DURACION_LAMINA_MS });
    torneos.filter(t => (t.games || []).length || (esCorto(t) && t.configLiguilla)).forEach(t => {
        // Torneos cortos: la llave o, mientras se juegan los grupos del Mundial, sus tablas
        if (esCorto(t)) l.push({ id: 'tabla:' + t.id, tipo: t.configLiguilla ? 'llave' : 'grupos', torneoId: t.id, dur: DURACION_LAMINA_MS });
        if (!esCorto(t)) l.push({ id: 'tabla:' + t.id, tipo: 'tabla', torneoId: t.id, dur: DURACION_LAMINA_MS });
        const f = figurasDeTorneo(t);
        if (f.goleadores.length || f.mvps.length) l.push({ id: 'figuras:' + t.id, tipo: 'figuras', torneoId: t.id, dur: DURACION_LAMINA_MS });
    });
    if (ultimos.length) l.push({ id: 'resultados', tipo: 'resultados', dur: DURACION_LAMINA_MS });
    if (copa) l.push({ id: 'copa', tipo: 'copa', dur: DURACION_LAMINA_MS });
    if (patrocinadores) l.push({ id: 'patrocinador', tipo: 'patrocinador', dur: DURACION_CORTA_MS });
    if (promos) l.push({ id: 'promo', tipo: 'promo', dur: DURACION_CORTA_MS });
    // Sin nada (cancha nueva, sin partidos): al menos la bienvenida
    if (!l.length) l.push({ id: 'bienvenida', tipo: 'bienvenida', dur: DURACION_LAMINA_MS });
    return l;
}

/** Torneo de esta cancha con ese nombre (el marcador en vivo solo trae el nombre del torneo). */
export function torneoPorNombre(torneos, nombre) {
    // En liguilla y torneos cortos llega con su ronda: «COPA - Semifinales»
    const de = (n) => (torneos || []).find(t => norm(t.nombre) === norm(n));
    return de(nombre) || de(String(nombre || '').split(' - ')[0]) || null;
}

// ---------- Eventos del partido en vivo ----------

const idJugador = (j) => j.jugadorId || j.nombre;

/** Clave estable de un partido en vivo, para guardar su línea de tiempo. */
export const claveDePartido = (p) => p?.partidoKey || `${p?.local?.nombre || ''}|${p?.visitor?.nombre || ''}`;

/**
 * Lo que pasó entre dos lecturas del marcador en vivo, en orden:
 * { tipo: 'gol' | 'amarilla' | 'roja' | 'faltas', lado, jugador, equipo }.
 * Un gol que sube el marcador sin jugador identificado sale con jugador null.
 * 'faltas' = el equipo acaba de llegar a FALTAS_AVISO faltas.
 */
export function eventosNuevos(nuevo, viejo) {
    const ev = [];
    ['local', 'visitor'].forEach(lado => {
        const equipo = nuevo?.[lado]?.nombre || '';
        const antes = Object.fromEntries((viejo?.[lado]?.jugadores || []).map(j => [idJugador(j), j]));
        let golesDeJugadores = 0;
        (nuevo?.[lado]?.jugadores || []).forEach(j => {
            const prev = antes[idJugador(j)] || {};
            const g = (j.goles || 0) - (prev.goles || 0);
            for (let i = 0; i < g; i++) ev.push({ tipo: 'gol', lado, jugador: j.nombre, equipo });
            if (g > 0) golesDeJugadores += g;
            if ((j.rojas || 0) > (prev.rojas || 0)) ev.push({ tipo: 'roja', lado, jugador: j.nombre, equipo });
            else if ((j.amarillas || 0) > (prev.amarillas || 0)) ev.push({ tipo: 'amarilla', lado, jugador: j.nombre, equipo });
        });
        const extra = (nuevo?.[lado]?.goles || 0) - (viejo?.[lado]?.goles || 0) - golesDeJugadores;
        for (let i = 0; i < extra; i++) ev.push({ tipo: 'gol', lado, jugador: null, equipo });
        if (faltasDe(nuevo, lado) >= FALTAS_AVISO && faltasDe(viejo, lado) < FALTAS_AVISO) {
            ev.push({ tipo: 'faltas', lado, jugador: null, equipo });
        }
    });
    return ev;
}

/** Faltas acumuladas de un equipo en el marcador en vivo. */
export const faltasDe = (p, lado) => (p?.[lado]?.jugadores || []).reduce((s, j) => s + (j.faltas || 0), 0);

/**
 * Eventos de un partido que ya iba empezado cuando se abrió la TV (sin orden real: goles, luego
 * tarjetas, luego faltas). Es lo mismo que eventosNuevos contra un marcador vacío.
 */
export function eventosIniciales(partido) {
    const ev = eventosNuevos(partido, null);
    const peso = { gol: 0, amarilla: 1, roja: 1, faltas: 2 };
    return ev.sort((a, b) => peso[a.tipo] - peso[b.tipo]);
}

/** Texto corto de un evento para la línea de tiempo y los avisos. */
export function textoEvento(e) {
    if (e.tipo === 'gol') return e.jugador ? `Gol · ${e.jugador}` : `Gol · ${e.equipo}`;
    if (e.tipo === 'amarilla') return `Amarilla · ${e.jugador}`;
    if (e.tipo === 'roja') return `Roja · ${e.jugador}`;
    if (e.tipo === 'faltas') return `${FALTAS_AVISO} faltas · ${e.equipo}`;
    return '';
}

/** Une la línea de tiempo guardada con los eventos nuevos y deja solo los últimos MAX_EVENTOS. */
export const agregarEventos = (linea, nuevos) => [...(linea || []), ...nuevos].slice(-MAX_EVENTOS);

// ---------- Resultado final ----------

/** Quién anotó en el partido de un lado: [{ nombre, goles }] de más a menos goles. */
export function goleadoresDelPartido(partido, lado) {
    return (partido?.[lado]?.jugadores || [])
        .filter(j => (j.goles || 0) > 0)
        .map(j => ({ nombre: j.nombre, goles: j.goles }))
        .sort((a, b) => b.goles - a.goles || a.nombre.localeCompare(b.nombre));
}

// ---------- Marquesina ----------

/**
 * Lo que corre en la franja inferior: partidos en vivo de otras canchas, el próximo partido,
 * rachas y récords (recordsDeTorneos), los últimos resultados y los patrocinadores. [{ tipo, icono, texto }]
 * `otras`: [{ cancha: { corto }, partido }] con el marcador en vivo de las demás canchas.
 */
export function itemsMarquesina({ otras = [], proximos = [], ultimos = [], patrocinadores = [], records = [] } = {}) {
    const items = [];
    otras.filter(o => o.partido?.status === 'live').forEach(({ cancha, partido: p }) => {
        items.push({
            tipo: 'vivo', icono: 'fa-solid fa-circle',
            texto: `En vivo ${cancha.corto}: ${p.local?.nombre} ${p.local?.goles || 0}–${p.visitor?.goles || 0} ${p.visitor?.nombre}`,
        });
    });
    const sig = proximos[0];
    if (sig) items.push({ tipo: 'proximo', icono: 'fa-regular fa-clock', texto: `Siguiente ${sig.hora}: ${sig.local} vs ${sig.visitor}` });
    items.push(...records);
    ultimos.slice(0, 3).forEach(r => {
        items.push({ tipo: 'resultado', icono: 'fa-solid fa-flag-checkered', texto: `${r.local} ${r.golesLocal}–${r.golesVisitor} ${r.visitor}` });
    });
    patrocinadores.forEach(p => items.push({ tipo: 'patrocinador', icono: 'fa-solid fa-handshake', texto: p.nombre, imagenUrl: p.imagenUrl, id: p.id }));
    return items;
}


// ---------- Previa del siguiente partido ----------

/** Minutos antes del partido en que aparece la lámina «Previa». */
export const PREVIA_MIN = 45;

/** Resultado de un partido desde el punto de vista de un equipo: 'G', 'P' o 'E' (empate sin ganador). */
function resultadoDe(g, equipo) {
    const ganador = norm(ganadorDe(g));
    if (!ganador) return 'E';
    return ganador === norm(equipo) ? 'G' : 'P';
}

/**
 * Datos para la previa de [local] vs [visitor] en su torneo: lugar, puntos, racha y goleador de cada
 * equipo, y su historial entre ellos (contando el desempate). null si el torneo no tiene partidos.
 */
export function previaDePartido(torneo, local, visitor) {
    const games = (torneo?.games || []).filter(g => g?.local?.nombre && g?.visitor?.nombre);
    if (!games.length || !local || !visitor) return null;
    const { tabla, topGoleadores } = procesarEstadisticas(games, torneo.equipos || []);
    const equipo = (nombre) => {
        const i = tabla.findIndex(f => norm(f.nombre) === norm(nombre));
        const f = i < 0 ? null : tabla[i];
        const gol = topGoleadores.find(g => norm(g.equipo) === norm(nombre));
        return {
            nombre, pos: i < 0 ? null : i + 1, total: tabla.length,
            pts: f?.pts ?? 0, pj: f?.pj ?? 0, racha: f?.racha || [],
            goleador: gol ? { nombre: gol.nombre, goles: gol.goles } : null,
        };
    };
    const entre = games
        .filter(g => {
            const a = norm(g.local.nombre), b = norm(g.visitor.nombre);
            return (a === norm(local) && b === norm(visitor)) || (a === norm(visitor) && b === norm(local));
        })
        .sort((a, b) => new Date(b.timestamp || 0) - new Date(a.timestamp || 0));
    const h2h = { jugados: entre.length, ganaLocal: 0, ganaVisitor: 0, empates: 0 };
    entre.forEach(g => {
        const r = resultadoDe(g, local);
        if (r === 'G') h2h.ganaLocal++; else if (r === 'P') h2h.ganaVisitor++; else h2h.empates++;
    });
    const u = entre[0];
    const ultimo = u ? {
        local: u.local.nombre, visitor: u.visitor.nombre,
        golesLocal: golesDe(u.local), golesVisitor: golesDe(u.visitor),
        ganador: ganadorDe(u), timestamp: u.timestamp || null,
    } : null;
    return { torneo: torneo.nombre, local: equipo(local), visitor: equipo(visitor), h2h, ultimo };
}

// ---------- Rachas y récords (marquesina) ----------

const HAT_TRICK_DIAS = 7;
const MAX_RECORDS = 8;

/**
 * Datos curiosos de los torneos para la marquesina: rachas de victorias (3+) o sin perder (4+),
 * líder de goleo, equipo más goleador, mayor goleada y hat-tricks de la última semana.
 * [{ tipo: 'record', icono, texto }], como máximo MAX_RECORDS.
 */
export function recordsDeTorneos(torneos, ahora) {
    const conPartidos = (torneos || []).filter(t => (t.games || []).length);
    const sufijo = (t) => (conPartidos.length > 1 ? ` · ${t.nombre}` : '');
    const items = [];
    const add = (icono, texto) => { if (!items.some(i => i.texto === texto)) items.push({ tipo: 'record', icono, texto }); };

    conPartidos.forEach(t => {
        const games = t.games.filter(g => g?.local?.nombre && g?.visitor?.nombre)
            .sort((a, b) => new Date(a.timestamp || 0) - new Date(b.timestamp || 0));
        const { tabla, topGoleadores } = procesarEstadisticas(games, t.equipos || []);

        // Rachas: se cuentan desde el partido más reciente hacia atrás
        tabla.forEach(f => {
            const suyos = games.filter(g => norm(g.local.nombre) === norm(f.nombre) || norm(g.visitor.nombre) === norm(f.nombre));
            const res = suyos.map(g => resultadoDe(g, f.nombre)).reverse();
            const ganadas = res.findIndex(r => r !== 'G');
            const nGanadas = ganadas < 0 ? res.length : ganadas;
            const sinPerder = res.findIndex(r => r === 'P');
            const nSinPerder = sinPerder < 0 ? res.length : sinPerder;
            if (nGanadas >= 3) add('fa-solid fa-fire', `${f.nombre} lleva ${nGanadas} victorias seguidas${sufijo(t)}`);
            else if (nSinPerder >= 4) add('fa-solid fa-shield-halved', `${f.nombre} lleva ${nSinPerder} partidos sin perder${sufijo(t)}`);
        });

        const lider = topGoleadores[0];
        if (lider && lider.goles >= 3) add('fa-solid fa-futbol', `${lider.nombre} (${lider.equipo}) lidera el goleo con ${lider.goles} goles${sufijo(t)}`);

        const masGoleador = [...tabla].sort((a, b) => b.gf - a.gf)[0];
        if (masGoleador && masGoleador.gf >= 10) add('fa-solid fa-bullseye', `${masGoleador.nombre}, el equipo más goleador: ${masGoleador.gf} goles${sufijo(t)}`);

        const goleada = games.reduce((m, g) => {
            const d = Math.abs(golesDe(g.local) - golesDe(g.visitor));
            return d > (m?.d ?? 0) ? { g, d } : m;
        }, null);
        if (goleada && goleada.d >= 4) {
            const g = goleada.g;
            add('fa-solid fa-trophy', `Mayor goleada: ${g.local.nombre} ${golesDe(g.local)}–${golesDe(g.visitor)} ${g.visitor.nombre}${sufijo(t)}`);
        }

        games.filter(g => g.timestamp && (ahora - new Date(g.timestamp)) / 86400000 <= HAT_TRICK_DIAS).forEach(g => {
            [[g.local, g.visitor], [g.visitor, g.local]].forEach(([eq, rival]) => {
                (eq.jugadores || []).filter(j => (j.goles || 0) >= 3).forEach(j => {
                    add('fa-solid fa-hat-wizard', `${j.goles >= 4 ? `${j.goles} goles` : 'Hat-trick'} de ${j.nombre} contra ${rival.nombre}`);
                });
            });
        });
    });
    return items.slice(0, MAX_RECORDS);
}

// ---------- Modo nocturno ----------

/** Minutos antes del primer partido del día en que la TV despierta. */
export const DESPIERTA_ANTES_MIN = 60;
/** Minutos después de la hora del último partido en que la TV se duerme (partido + margen). */
export const DUERME_DESPUES_MIN = 120;

const aMinutos = (hora) => {
    const [h, m] = String(hora).split(':').map(Number);
    return Number.isFinite(h) && Number.isFinite(m) ? h * 60 + m : null;
};

/**
 * true si a esta hora la cancha está cerrada: sin horarios hoy, antes de DESPIERTA_ANTES_MIN del
 * primero o después de DUERME_DESPUES_MIN del último. [horasHoy]: ["HH:MM"] del esquema y la jornada.
 */
export function esHorarioNocturno(ahora, horasHoy) {
    const mins = (horasHoy || []).map(aMinutos).filter(m => m != null);
    if (!mins.length) return true;
    const a = new Date(ahora);
    const ya = a.getHours() * 60 + a.getMinutes();
    return ya < Math.min(...mins) - DESPIERTA_ANTES_MIN || ya > Math.max(...mins) + DUERME_DESPUES_MIN;
}

/**
 * El esquema más las horas de los partidos de esta semana (los torneos cortos juegan fuera del horario normal). Solo de
 * hoy en adelante: [jornada] es de la semana en curso, de domingo a sábado. [dias]: nombres de domingo a sábado.
 */
export function esquemaConJornada(ahora, esquema, jornada, dias) {
    const hoy = new Date(ahora).getDay(), r = { ...esquema };
    for (const k of Object.keys(jornada || {})) {
        const i = k.indexOf('-'), dia = k.slice(0, i);
        if (dias.indexOf(dia) >= hoy) r[dia] = [...(r[dia] || []), k.slice(i + 1)];
    }
    return r;
}

/**
 * Siguiente apertura según el esquema de horarios ({ Lunes: ['15:00', …] }): hoy si todavía no
 * abre, si no el siguiente día con horarios. { dia, hora, hoy } o null.
 */
export function proximaApertura(ahora, esquema, dias) {
    const a = new Date(ahora);
    const ya = a.getHours() * 60 + a.getMinutes();
    // dias: nombres de domingo a sábado (como Date.getDay)
    for (let i = 0; i < 7; i++) {
        const dia = dias[(a.getDay() + i) % 7];
        const mins = (esquema[dia] || []).map(aMinutos).filter(m => m != null);
        if (!mins.length) continue;
        const primero = Math.min(...mins);
        if (i === 0 && primero - DESPIERTA_ANTES_MIN <= ya) continue;
        const hora = `${String(Math.floor(primero / 60)).padStart(2, '0')}:${String(primero % 60).padStart(2, '0')}`;
        return { dia, hora, hoy: i === 0 };
    }
    return null;
}

// ---------- Actualización automática ----------

/** Cada cuánto la TV revisa si hay una versión nueva publicada. */
export const REVISAR_VERSION_MS = 5 * 60 * 1000;

/** Firma corta de un texto (djb2) para saber si un archivo cambió. */
export function firmaDeTexto(texto) {
    let h = 5381;
    for (let i = 0; i < texto.length; i++) h = ((h << 5) + h + texto.charCodeAt(i)) | 0;
    return (h >>> 0).toString(36);
}

/** Cada cuánto la TV vuelve a pedir el top de la Copa Cantera (el juego): pocas lecturas. */
export const COPA_CADA_MS = 2 * 60 * 60 * 1000;

/**
 * Lámina de la Copa Cantera (el juego de la web): los 5 mejores puntajes y los 5 jugadores reales
 * con más goles en el juego. `goles` = { jugadorId: n }; `nombres` = { jugadorId: nombre }.
 * null si todavía no hay nada que mostrar.
 */
export function copaParaTV(top = [], goles = {}, nombres = {}) {
    const goleadores = Object.entries(goles).filter(([id, n]) => n > 0 && nombres[id])
        .sort((a, b) => b[1] - a[1] || nombres[a[0]].localeCompare(nombres[b[0]], 'es')).slice(0, 5)
        .map(([id, n]) => ({ key: id, nombre: nombres[id], goles: n }));
    const mejores = top.slice(0, 5).map((t, i) => ({ key: `${i}-${t.nombre}`, nombre: t.nombre, puntos: t.puntos, campeon: !!t.campeon }));
    return mejores.length || goleadores.length ? { top: mejores, goleadores } : null;
}
