// Inicio del panel (admin/): cálculos puros sobre datos que ya existen (jornada de la semana, turnos, compras).
// Espejo de domain/Inicio.kt en la app; mismos casos en scripts/inicio.test.mjs e InicioTest.kt.
// No lee Firestore: inicio.js le pasa lo que ya escucha.
import { ESQUEMA, diaDeSlot, horaDeSlot } from './comun/horarios.js';
import { dinero } from './tienda/resumen.js';
import { suspendidosPendientes } from './partidos/suspensiones.js';

/** Minutos después de su hora de inicio en que un partido sin resultado se avisa como pendiente. */
export const ATRASO_MIN = 60;
/** Accesos directos que caben en la tarjeta. */
export const MAX_ACCESOS = 8;

const nombreDe = (x) => (typeof x === 'string' ? x : x?.nombre) || null;
/** "17:30" → 1050. */
export const minutosDe = (hhmm) => { const [h, m] = String(hhmm).split(':').map(Number); return (h || 0) * 60 + (m || 0); };

/** Partidos programados de [dia] (los que ya tienen local), en el orden del horario. Igual que Partidos. */
export function partidosDelDia(partidos, dia) {
    const orden = ESQUEMA[dia] || [];
    return Object.entries(partidos || {})
        .filter(([k, p]) => diaDeSlot(k) === dia && nombreDe(p?.local))
        .map(([k, p]) => ({
            key: k, hora: horaDeSlot(k), local: nombreDe(p.local), visitor: nombreDe(p.visitor),
            torneo: p.nombreTorneo || '', torneoId: p.torneoId || '', finalizado: p.status === 'finalizado',
        }))
        .sort((a, b) => orden.indexOf(a.hora) - orden.indexOf(b.hora) || a.hora.localeCompare(b.hora));
}

/**
 * Resumen del día. [ahoraMin]: minutos desde la medianoche si [dia] es hoy; null si es otro día (nada se atrasa).
 * [enVivoKey]: clave del partido que se transmite en esa cancha (en_vivo/{cancha}.partidoKey), si hay uno.
 * - atrasados: con rival, sin resultado, no se está jugando y empezaron hace más de ATRASO_MIN minutos.
 * - proximos: los demás sin resultado (incluye los que no tienen rival y el que está en vivo, marcado `enVivo`).
 * - siguiente: el primero de los próximos que ya tiene rival y no está en vivo (el que se destaca).
 */
export function resumenDelDia(partidos, dia, ahoraMin = null, enVivoKey = null) {
    const lista = partidosDelDia(partidos, dia).map(p => ({ ...p, enVivo: !p.finalizado && p.key === enVivoKey }));
    const jugados = lista.filter(p => p.finalizado);
    const pendientes = lista.filter(p => !p.finalizado);
    const atrasado = (p) => ahoraMin != null && !!p.visitor && !p.enVivo && ahoraMin - minutosDe(p.hora) > ATRASO_MIN;
    const atrasados = pendientes.filter(atrasado);
    const proximos = pendientes.filter(p => !atrasado(p));
    return {
        total: lista.length,
        jugados: jugados.length,
        pendientes: pendientes.length,
        sinRival: pendientes.filter(p => !p.visitor).length,
        atrasados,
        proximos,
        enJuego: proximos.find(p => p.enVivo) || null,
        siguiente: proximos.find(p => p.visitor && !p.enVivo) || null,
    };
}

/**
 * Partidos de la semana por torneo: cuántos hay programados y cuántos ya se jugaron.
 * De más a menos partidos; empates por nombre.
 */
export function actividadTorneos(partidos) {
    const por = new Map();
    for (const p of Object.values(partidos || {})) {
        if (!nombreDe(p?.local)) continue;
        const id = p.torneoId || p.nombreTorneo || '';
        const t = por.get(id) || { id, nombre: p.nombreTorneo || 'Sin torneo', programados: 0, jugados: 0 };
        t.programados++;
        if (p.status === 'finalizado') t.jugados++;
        por.set(id, t);
    }
    return [...por.values()].sort((a, b) => b.programados - a.programados || a.nombre.localeCompare(b.nombre, 'es'));
}

/** Porcentaje entero de [parte] sobre [total] (0 si no hay total). */
export const porcentaje = (parte, total) => (total > 0 ? Math.round(parte * 100 / total) : 0);

/**
 * Jugadores suspendidos por roja que tienen partido hoy (de los que faltan por jugar, con rival). Sale de los
 * torneos activos que Inicio ya escucha: 0 lecturas. [dia]: lo que regresa resumenDelDia. [torneos]: con `games`.
 * → [{ hora, torneo, equipo, nombre, rival }] en el orden del horario. Igual que Inicio.suspendidosHoy en la app.
 */
export function suspendidosHoy(dia, torneos) {
    if (!dia) return [];
    const r = [];
    const pendientes = [...dia.atrasados, ...dia.proximos].filter(p => p.visitor)
        .sort((a, b) => minutosDe(a.hora) - minutosDe(b.hora));
    for (const p of pendientes) {
        const t = (torneos || []).find(x => x.id === p.torneoId);
        if (!t) continue;
        for (const equipo of [p.local, p.visitor]) {
            suspendidosPendientes(t.games, equipo).forEach(e => r.push({ hora: p.hora, torneo: t.nombre || p.torneo, equipo, nombre: e.nombre, rival: e.rival }));
        }
    }
    return r;
}

/**
 * Avisos del inicio según el rol. Solo con lo que ese rol ya puede ver:
 * - admin y árbitro: partidos de hoy sin resultado y suspendidos por roja que juegan hoy ([suspendidos]: suspendidosHoy);
 * - admin: partidos de hoy sin rival, turnos de caja abiertos y compras vencidas o por vencer;
 * - cajero: si no tiene turno abierto.
 * [cuentas]: resultado de cuentasPorPagar (tienda/compras-calc.js) o null. [miTurno]: undefined si no se sabe aún.
 * Cada aviso: { tono: 'alerta' | 'info', icono, texto, url }. Primero las alertas.
 */
export function avisosInicio({ rol, dia = null, turnosAbiertos = [], cuentas = null, miTurno, suspendidos = [] } = {}) {
    const a = [];
    const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;
    if ((rol === 'admin' || rol === 'arbitro') && dia?.atrasados.length) {
        const n = dia.atrasados.length;
        a.push({ tono: 'alerta', icono: 'fa-stopwatch', url: '/admin/partidos', texto: `${plural(n, 'partido', 'partidos')} de hoy sin resultado` });
    }
    if (rol === 'admin' || rol === 'arbitro') {
        suspendidos.forEach(x => a.push({
            tono: 'alerta', icono: 'fa-ban', url: '/admin/partidos',
            texto: `${x.nombre} (${x.equipo}) no puede jugar a las ${x.hora}: roja contra ${x.rival}`,
        }));
    }
    if (rol === 'admin') {
        if (dia?.sinRival) a.push({ tono: 'alerta', icono: 'fa-calendar-plus', url: '/admin/jornada', texto: `${plural(dia.sinRival, 'partido', 'partidos')} de hoy sin rival` });
        if (cuentas?.vencidoCent > 0) a.push({ tono: 'alerta', icono: 'fa-truck-ramp-box', url: '/admin/tienda/compras', texto: `Compras vencidas por ${dinero(cuentas.vencidoCent)}` });
        else if (cuentas?.semanaCent > 0) a.push({ tono: 'info', icono: 'fa-truck-ramp-box', url: '/admin/tienda/compras', texto: `${dinero(cuentas.semanaCent)} por pagar esta semana` });
        if (turnosAbiertos.length) {
            const nombres = turnosAbiertos.map(t => t.cajeroNombre).filter(Boolean).join(', ');
            a.push({ tono: 'info', icono: 'fa-cash-register', url: '/admin/tienda/cortes', texto: `${plural(turnosAbiertos.length, 'turno', 'turnos')} de caja abierto${turnosAbiertos.length === 1 ? '' : 's'}${nombres ? ': ' + nombres : ''}` });
        }
    }
    if (rol === 'cajero' && miTurno === null) {
        a.push({ tono: 'info', icono: 'fa-lock-open', url: '/admin/tienda/caja', texto: 'No tienes turno abierto. Ábrelo en Caja para cobrar.' });
    }
    return a.sort((x, y) => (x.tono === y.tono ? 0 : x.tono === 'alerta' ? -1 : 1));
}

/**
 * Accesos directos, en orden de uso. Cada uno apunta a una sección y, si la tiene, a una pestaña.
 * Salen solo los que el usuario puede abrir.
 */
export const ACCESOS = [
    { sec: 'partidos', sub: 'index', nombre: 'Llevar marcador', icono: 'fa-stopwatch' },
    { sec: 'tienda', sub: 'caja', nombre: 'Caja', icono: 'fa-cash-register' },
    { sec: 'cobros', sub: 'equipos', nombre: 'Cuotas de equipos', icono: 'fa-people-group' },
    { sec: 'cobros', sub: 'rentas', nombre: 'Rentas', icono: 'fa-clock' },
    { sec: 'jornada', sub: null, nombre: 'Jornada', icono: 'fa-calendar-days' },
    { sec: 'torneos', sub: null, nombre: 'Torneos', icono: 'fa-trophy' },
    { sec: 'tienda', sub: 'tablero', nombre: 'Tablero del mes', icono: 'fa-gauge-high' },
    { sec: 'jugadores', sub: 'index', nombre: 'Jugadores', icono: 'fa-users' },
    { sec: 'cobros', sub: 'historial', nombre: 'Historial de cobros', icono: 'fa-clock-rotate-left' },
    { sec: 'cuenta', sub: 'index', nombre: 'Mi cuenta', icono: 'fa-circle-user' },
];

/**
 * Accesos que puede abrir quien tiene [secciones] (salida de marco.js · seccionesPara: { id, url, permitidas[{ id, url }] }).
 * Regresa { ...acceso, url }, hasta [max].
 */
export function accesosPara(secciones, max = MAX_ACCESOS) {
    const r = [];
    for (const x of ACCESOS) {
        const sec = (secciones || []).find(s => s.id === x.sec);
        if (!sec) continue;
        const url = x.sub ? sec.permitidas?.find(p => p.id === x.sub)?.url : (!sec.permitidas?.length ? sec.url : null);
        if (url) r.push({ ...x, url });
        if (r.length >= max) break;
    }
    return r;
}
