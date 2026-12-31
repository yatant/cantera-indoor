// Inicio del panel (admin/): cálculos puros sobre datos que ya existen (jornada de la semana, torneos activos,
// resúmenes de la tienda, turnos, compras).
// Espejo de domain/Inicio.kt en la app; mismos casos en scripts/inicio.test.mjs e InicioTest.kt.
// No lee Firestore: inicio.js le pasa lo que ya escucha.
import { diaDeSlot, horaDeSlot } from './comun/horarios.js';
import { dinero } from './tienda/resumen.js';
import { suspendidosPendientes, fueExpulsado } from './partidos/suspensiones.js';
import { normalizarNombre } from './comun/nombres.js';
import { tablaPosiciones, crucesPendientes } from './torneos/dominio.js';
import { esCorto } from '../public-index/torneo-corto.js';
import { mesAnterior } from './tienda/pedido-calc.js';
import { diasDelMes, variacionPct } from './tienda/tablero-calc.js';

/** Minutos después de su hora de inicio en que un partido sin resultado se avisa como pendiente. */
export const ATRASO_MIN = 60;
/** Accesos directos que caben en la tarjeta. */
export const MAX_ACCESOS = 8;

const nombreDe = (x) => (typeof x === 'string' ? x : x?.nombre) || null;
/** "17:30" → 1050. */
export const minutosDe = (hhmm) => { const [h, m] = String(hhmm).split(':').map(Number); return (h || 0) * 60 + (m || 0); };

/** Partidos programados de [dia] (los que ya tienen local), en el orden del horario. Igual que Partidos. */
export function partidosDelDia(partidos, dia) {
    return Object.entries(partidos || {})
        .filter(([k, p]) => diaDeSlot(k) === dia && nombreDe(p?.local))
        .map(([k, p]) => ({
            key: k, hora: horaDeSlot(k), local: nombreDe(p.local), visitor: nombreDe(p.visitor),
            torneo: p.nombreTorneo || '', torneoId: p.torneoId || '', finalizado: p.status === 'finalizado', porDefinir: !!p.porDefinir,
        }))
        .sort((a, b) => a.hora.localeCompare(b.hora));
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
    const atrasado = (p) => ahoraMin != null && !!p.visitor && !p.porDefinir && !p.enVivo && ahoraMin - minutosDe(p.hora) > ATRASO_MIN;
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
        siguiente: proximos.find(p => p.visitor && !p.porDefinir && !p.enVivo) || null,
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
        const t = por.get(id) || { id, // Los de torneos cortos traen también la ronda: «Copa - Final»
            nombre: (p.corto ? String(p.nombreTorneo || '').replace(/ - [^-]*$/, '') : p.nombreTorneo) || 'Sin torneo', programados: 0, jugados: 0 };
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
 * - admin: ventas canceladas y cortesías de hoy ([tienda]: tiendaInicio);
 * - cajero: si no tiene turno abierto.
 * [cuentas]: resultado de cuentasPorPagar (tienda/compras-calc.js) o null. [miTurno]: undefined si no se sabe aún.
 * Cada aviso: { tono: 'alerta' | 'info', icono, texto, url }. Primero las alertas.
 */
export function avisosInicio({ rol, dia = null, turnosAbiertos = [], cuentas = null, miTurno, suspendidos = [], tienda = null } = {}) {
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
        if (tienda?.cancelaciones.tickets > 0) {
            const c = tienda.cancelaciones;
            a.push({ tono: 'info', icono: 'fa-receipt', url: '/admin/tienda/ventas', texto: `${plural(c.tickets, 'venta cancelada', 'ventas canceladas')} hoy por ${dinero(c.cent)}` });
        }
        if (tienda?.cortesias.tickets > 0) {
            const c = tienda.cortesias;
            a.push({ tono: 'info', icono: 'fa-gift', url: '/admin/tienda/estadisticas', texto: `${plural(c.tickets, 'cortesía', 'cortesías')} hoy (costo ${dinero(c.costoCent)})` });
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

// ---------- Tienda: lo de hoy y del mes con los resúmenes que ya se leen ----------

/** Productos que salen en «Lo más vendido hoy». */
export const MAX_MAS_VENDIDOS = 3;
const METODOS = { efectivo: 'Efectivo', tarjeta: 'Tarjeta', transferencia: 'Transferencia' };
const num = (x) => (typeof x === 'number' && Number.isFinite(x) ? x : 0);
const margenDe = (ventas, ganancia) => (ventas > 0 ? Math.round(ganancia * 100 / ventas) : null);
const hastaDia = (r, dia) => Object.entries(r?.dias || {}).filter(([k]) => Number(k) <= dia).reduce((t, [, v]) => t + num(v?.cent), 0);

/**
 * Tienda en el Inicio, solo con resúmenes (pos_resumen_diario de hoy y pos_resumen_mensual de este mes y del
 * anterior; null si no existen). [hoy]: "2026-12-21". Igual que Inicio.tienda en la app.
 * - ganancia = ventas − costo de lo vendido (sin gastos ni cortesías); margen en % entero o null sin ventas;
 * - variacionPct: ventas del mes hasta hoy contra el mes anterior hasta el mismo día (null si el anterior no vendió);
 * - masVendidos: de hoy, por piezas (empate: más dinero, luego nombre);
 * - metodos: de hoy, de más a menos dinero, con su % del total; horaPico: la hora con más tickets (empate: más
 *   dinero, luego la más temprana); porHora: de la primera a la última hora con ventas;
 * - porDia: ventas de cada día del mes hasta hoy (para la gráfica);
 * - cancelaciones y cortesías de hoy.
 */
export function tiendaInicio({ diario = null, mensual = null, anterior = null, hoy }) {
    const d = diario || {}, m = mensual || {};
    const dia = Number(hoy.slice(8, 10));
    const corteAnterior = Math.min(dia, diasDelMes(mesAnterior(hoy.slice(0, 7))));
    const hoyCent = num(d.ventasCent), mesCent = num(m.ventasCent);
    const hoyGananciaCent = hoyCent - num(d.costoCent), mesGananciaCent = mesCent - num(m.costoCent);
    const mismoDiaCent = hastaDia(m, dia), anteriorMismoDiaCent = hastaDia(anterior, corteAnterior);
    const v = variacionPct(mismoDiaCent, anteriorMismoDiaCent);
    const masVendidos = Object.entries(d.productos || {})
        .map(([id, p]) => ({ id, nombre: p?.nombre || id, unidades: num(p?.unidades), cent: num(p?.cent) }))
        .filter(p => p.unidades > 0)
        .sort((a, b) => b.unidades - a.unidades || b.cent - a.cent || a.nombre.localeCompare(b.nombre, 'es'))
        .slice(0, MAX_MAS_VENDIDOS);
    const metodos = Object.entries(d.metodos || {})
        .map(([id, x]) => ({ id, nombre: METODOS[id] || (id ? id[0].toUpperCase() + id.slice(1) : 'Otro'), cent: num(x?.cent), tickets: num(x?.tickets) }))
        .filter(x => x.tickets > 0)
        .sort((a, b) => b.cent - a.cent || a.nombre.localeCompare(b.nombre, 'es'))
        .map(x => ({ ...x, pct: hoyCent > 0 ? Math.round(x.cent * 100 / hoyCent) : 0 }));
    const horas = Object.entries(d.horas || {})
        .map(([h, x]) => ({ hora: Number(h), cent: num(x?.cent), tickets: num(x?.tickets) }))
        .filter(x => Number.isInteger(x.hora) && x.tickets > 0);
    const horaPico = [...horas].sort((a, b) => b.tickets - a.tickets || b.cent - a.cent || a.hora - b.hora)[0] || null;
    const porHora = [];
    if (horas.length) {
        const ini = Math.min(...horas.map(x => x.hora)), fin = Math.max(...horas.map(x => x.hora));
        for (let h = ini; h <= fin; h++) { const x = horas.find(y => y.hora === h); porHora.push({ hora: h, cent: x?.cent || 0, tickets: x?.tickets || 0 }); }
    }
    const dias = m.dias || {};
    const porDia = Array.from({ length: dia }, (_, i) => ({ dia: i + 1, cent: num(dias[String(i + 1).padStart(2, '0')]?.cent) }));
    return {
        hoyCent, hoyTickets: num(d.numTickets), hoyGananciaCent, hoyMargenPct: margenDe(hoyCent, hoyGananciaCent),
        mesCent, mesGananciaCent, mesMargenPct: margenDe(mesCent, mesGananciaCent),
        mismoDiaCent, anteriorMismoDiaCent, variacionPct: v == null ? null : Math.round(v),
        masVendidos, metodos, horaPico, porHora, porDia,
        cancelaciones: { tickets: num(d.cancelaciones?.tickets), cent: num(d.cancelaciones?.cent) },
        cortesias: { tickets: num(d.cortesias?.tickets), costoCent: num(d.cortesias?.costoCent) },
    };
}

/** "17" → "17:00"; para la hora pico. */
export const textoHora = (h) => `${String(h).padStart(2, '0')}:00`;

// ---------- Liga: estado de los torneos y figuras de la semana (con los torneos activos que ya llegan) ----------

/** % de la primera vuelta desde el que un torneo en fase regular se marca «Vuelta por cerrar». */
export const VUELTA_CERCA_PCT = 80;

/**
 * Cómo va cada torneo activo. El sistema no guarda cuántas jornadas tiene la fase regular: se toma como
 * referencia una vuelta (todos contra todos una vez: n·(n−1)/2 partidos).
 * → [{ id, nombre, fase: 'regular' | 'liguilla' | 'campeon', lider, liderPts, jugados, vuelta, pct, aviso,
 *      ronda, pendientes, campeon }]. Primero los de liguilla; luego los más avanzados. Igual que Inicio.estadoTorneos.
 */
export function estadoTorneos(torneos) {
    const r = (torneos || []).map(t => {
        const c = t.configLiguilla;
        const base = { id: t.id, nombre: t.nombre || 'Torneo', corto: esCorto(t), lider: null, liderPts: 0, jugados: 0, vuelta: 0, pct: 0, aviso: null, ronda: null, pendientes: 0, campeon: null };
        if (t.status === 'liguilla' && c) {
            if (c.campeon) return { ...base, fase: 'campeon', campeon: c.campeon };
            return { ...base, fase: 'liguilla', ronda: c.rondaActual || null, pendientes: crucesPendientes(t).length };
        }
        const n = (t.equipos || []).length;
        // En un torneo corto la fase regular es la de grupos (y no hay un solo líder)
        const corto = esCorto(t);
        const vuelta = corto ? (t.corto?.partidos || []).filter(p => p.grupo).length : n * (n - 1) / 2;
        const jugados = (t.games || []).length;
        const pct = vuelta > 0 ? Math.min(100, Math.round(jugados * 100 / vuelta)) : 0;
        const tabla = jugados && !corto ? tablaPosiciones(t) : [];
        return {
            ...base, fase: 'regular', jugados, vuelta, pct,
            lider: tabla[0]?.nombre || null, liderPts: tabla[0]?.pts || 0,
            aviso: corto ? null : vuelta > 0 && jugados >= vuelta ? 'Vuelta completa' : pct >= VUELTA_CERCA_PCT ? 'Vuelta por cerrar' : null,
        };
    });
    const orden = { liguilla: 0, campeon: 1, regular: 2 };
    return r.sort((a, b) => orden[a.fase] - orden[b.fase] || b.pct - a.pct || a.nombre.localeCompare(b.nombre, 'es'));
}

/** Goleadores que salen en la tarjeta de la semana. */
export const MAX_GOLEADORES = 3;

/**
 * Figuras de la semana en los torneos activos: partidos con `timestamp` desde [desdeMs] (lunes 00:00).
 * → { partidos, goles, goleadores: [{ nombre, equipo, torneo, goles }] (top MAX_GOLEADORES; empate por nombre),
 *     expulsados: [{ nombre, equipo, torneo, rival }] } (roja, o FALTAS_ROJA faltas en partidos viejos).
 * Igual que Inicio.figurasSemana en la app.
 */
export function figurasSemana(torneos, desdeMs) {
    const goleadores = new Map(), expulsados = [];
    let partidos = 0, goles = 0;
    for (const t of torneos || []) {
        for (const g of t.games || []) {
            const ms = Date.parse(g?.timestamp || '');
            if (Number.isNaN(ms) || ms < desdeMs) continue;
            partidos++;
            for (const [lado, otro] of [[g.local, g.visitor], [g.visitor, g.local]]) {
                for (const j of lado?.jugadores || []) {
                    if (!j || typeof j !== 'object') continue;
                    const n = num(j.goles);
                    goles += n;
                    if (n > 0) {
                        const k = `${t.id}|${j.jugadorId || normalizarNombre(j.nombre)}|${normalizarNombre(lado.nombre)}`;
                        const x = goleadores.get(k) || { nombre: j.nombre, equipo: lado.nombre, torneo: t.nombre || '', goles: 0 };
                        x.goles += n;
                        goleadores.set(k, x);
                    }
                    if (fueExpulsado(j)) expulsados.push({ nombre: j.nombre, equipo: lado.nombre, torneo: t.nombre || '', rival: otro?.nombre || '' });
                }
            }
        }
    }
    return {
        partidos, goles,
        goleadores: [...goleadores.values()].sort((a, b) => b.goles - a.goles || a.nombre.localeCompare(b.nombre, 'es')).slice(0, MAX_GOLEADORES),
        expulsados,
    };
}

/** Lunes 00:00 (hora local) de la semana de [fecha]; el domingo cuenta en la semana que termina. */
export function lunesDe(fecha) {
    const d = new Date(fecha);
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
    return d;
}
