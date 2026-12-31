// Torneos: reglas puras (sin Firebase). Cada función es la misma que su par de la app Android
// (domain/*.kt); si cambias una regla aquí, cámbiala allá también.
import { normalizarNombre } from '../comun/nombres.js';

const nombreDe = (j) => (typeof j === 'string' ? j : j?.nombre) || '';
export const golesDe = (lado) => (lado?.jugadores || []).reduce((t, j) => t + ((typeof j === 'object' && j?.goles) || 0), 0);

/** Ganador por goles o, si hubo empate, por el desempate (shootouts o penales). */
export function ganadorDe(g) {
    const gl = golesDe(g.local), gv = golesDe(g.visitor);
    return gl > gv ? g.local.nombre : gv > gl ? g.visitor.nombre : g.ganadorShootouts || null;
}
const involucra = (g, a, b) => (g.local?.nombre === a && g.visitor?.nombre === b) || (g.local?.nombre === b && g.visitor?.nombre === a);

// ---------- Tabla de posiciones (TablaPosiciones.kt / stats-engine.js) ----------

const clave = (n) => String(n || '').trim().toUpperCase();
const colador = new Intl.Collator('es');

/** 3 victoria, 2 victoria en desempate, 2 a cada uno si siguen empatados (empateDesempate), 1 derrota en desempate, 0 derrota. Orden: pts, dg, gf, nombre. */
export function tablaPosiciones(torneo, games = torneo.games || []) {
    const filas = new Map();
    for (const e of torneo.equipos || []) filas.set(clave(e.nombre), { nombre: e.nombre, pj: 0, pts: 0, gf: 0, gc: 0 });
    for (const g of games) {
        const gl = golesDe(g.local), gv = golesDe(g.visitor), des = clave(g.ganadorShootouts);
        const reg = (nombre, pro, contra) => {
            const f = filas.get(clave(nombre)); if (!f) return;
            f.pj++; f.gf += pro; f.gc += contra;
            f.pts += pro > contra ? 3 : pro < contra ? 0 : des === clave(nombre) ? 2 : g.empateDesempate ? 2 : 1;
        };
        reg(g.local?.nombre, gl, gv); reg(g.visitor?.nombre, gv, gl);
    }
    return [...filas.values()].map(f => ({ ...f, dg: f.gf - f.gc }))
        .sort((a, b) => (b.pts - a.pts) || (b.dg - a.dg) || (b.gf - a.gf) || colador.compare(a.nombre, b.nombre));
}

// ---------- Liguilla (Liguilla.kt) ----------

export const SECUENCIA = ['Dieciseisavos', 'Octavos de Final', 'Cuartos de Final', 'Semifinales', 'Final'];
export const MIN_EQUIPOS = 2, MAX_EQUIPOS = 32;
const cupo = (n) => { let c = 2; while (c < n) c *= 2; return c; };
const nombreRonda = (c) => ({ 2: 'Final', 4: 'Semifinales', 8: 'Cuartos de Final', 16: 'Octavos de Final' }[c] || 'Dieciseisavos');

export function descripcionLiguilla(n) {
    const c = cupo(n), byes = c - n, ronda = nombreRonda(c);
    if (!byes) return `Arranca en ${ronda}`;
    return `Arranca en ${ronda} · ${byes === 1 ? 'el 1º pasa' : `del 1º al ${byes}º pasan`} directo a ${nombreRonda(c / 2)}`;
}
const crearCruces = (eq) => { const r = []; for (let i = 0, j = eq.length - 1; i < j; i++, j--) r.push({ local: eq[i], visitante: eq[j], ganador: null }); return r; };
function armarRonda(equipos) {
    const c = cupo(equipos.length), byes = c - equipos.length, ronda = nombreRonda(c), juegan = equipos.slice(byes);
    const rondas = { [ronda]: crearCruces(juegan) };
    if (byes > 0) rondas[nombreRonda(c / 2)] = { partidos: [], equiposEsperando: equipos.slice(0, byes) };
    return { ronda, juegan, rondas };
}
/** Ronda como la guarda Firestore: lista de cruces o { partidos, equiposEsperando }. */
export const partidosDe = (r) => (Array.isArray(r) ? r : r?.partidos || []);
const esperandoDe = (r) => (Array.isArray(r) ? [] : r?.equiposEsperando || []);

export function iniciarLiguilla(torneo, cantidad) {
    if (cantidad < MIN_EQUIPOS || cantidad > MAX_EQUIPOS) throw new Error(`La liguilla admite de ${MIN_EQUIPOS} a ${MAX_EQUIPOS} equipos.`);
    if ((torneo.equipos || []).length < cantidad) throw new Error(`El torneo solo tiene ${torneo.equipos.length} equipos.`);
    const clasificados = tablaPosiciones(torneo).map(f => f.nombre).slice(0, cantidad);
    const { ronda, juegan, rondas } = armarRonda(clasificados);
    return { rondaActual: ronda, equiposEnJuego: juegan, equiposClasificados: clasificados, rondas, fechaInicio: new Date().toISOString(), campeon: null };
}

const esDeLiguilla = (config, g) => {
    const ini = Date.parse(config.fechaInicio || ''); if (isNaN(ini)) return true;
    const t = Date.parse(g.timestamp || ''); return !isNaN(t) && t >= ini;
};
export function partidoDelCruce(torneo, cruce) {
    const config = torneo.configLiguilla; if (!config) return null;
    return [...(torneo.games || [])].reverse().find(g => involucra(g, cruce.local, cruce.visitante) && esDeLiguilla(config, g)) || null;
}
export const ganadorDelCruce = (torneo, cruce) => cruce.ganador || (partidoDelCruce(torneo, cruce) ? ganadorDe(partidoDelCruce(torneo, cruce)) : null);

/**
 * Estados que se pueden elegir al editar un torneo. «Liguilla» no se pone a mano: solo aparece si ya se inició con su
 * botón, para poder pausar el torneo y regresarlo. [actual]: el del borrador. Igual que Liguilla.estadosDisponibles.
 */
export function estadosDisponibles(torneo, actual = null) {
    const iniciada = actual === 'liguilla' || torneo?.status === 'liguilla' || (!!torneo?.configLiguilla && !torneo.configLiguilla.campeon);
    return iniciada ? ['activo', 'liguilla', 'inactivo'] : ['activo', 'inactivo'];
}

/** Cruces de la ronda actual que todavía no se juegan. */
export function crucesPendientes(torneo) {
    const c = torneo.configLiguilla; if (!c || c.campeon) return [];
    return partidosDe(c.rondas?.[c.rondaActual]).filter(x => !x.ganador && !partidoDelCruce(torneo, x));
}
export function equiposEsperando(config) {
    const actual = SECUENCIA.indexOf(config.rondaActual);
    return Object.entries(config.rondas || {}).filter(([n, r]) => SECUENCIA.indexOf(n) > actual && !partidosDe(r).length).flatMap(([, r]) => esperandoDe(r));
}

/** { error } | { siguiente, config } | { campeon, config }. */
export function avanzarLiguilla(torneo) {
    const config = torneo.configLiguilla;
    if (!config) return { error: 'El torneo no tiene liguilla configurada.' };
    if (config.campeon) return { error: `La liguilla ya terminó. Campeón: ${config.campeon}` };
    const ronda = config.rondaActual, cruces = partidosDe(config.rondas?.[ronda]);
    if (!cruces.length) return { error: `La ronda ${ronda} no tiene partidos.` };
    const conGanador = [];
    for (const c of cruces) {
        const g = ganadorDelCruce(torneo, c);
        if (!g) return { error: partidoDelCruce(torneo, c) ? `El partido ${c.local} vs ${c.visitante} no tiene ganador definido.` : `Falta jugar ${c.local} vs ${c.visitante}` };
        conGanador.push({ ...c, ganador: g });
    }
    const esperando = equiposEsperando(config);
    const cerradas = Object.fromEntries(Object.entries(config.rondas).filter(([, r]) => partidosDe(r).length));
    cerradas[ronda] = conGanador;
    const pos = (n) => { const i = config.equiposClasificados.indexOf(n); return i < 0 ? Infinity : i; };
    const proximos = [...new Set([...esperando, ...conGanador.map(c => c.ganador)])].sort((a, b) => pos(a) - pos(b));
    if (proximos.length === 1) return { campeon: proximos[0], config: { ...config, equiposEnJuego: proximos, rondas: cerradas, campeon: proximos[0] } };
    const { ronda: sig, juegan, rondas } = armarRonda(proximos);
    return { siguiente: sig, config: { ...config, rondaActual: sig, equiposEnJuego: juegan, rondas: { ...cerradas, ...rondas } } };
}

// ---------- Estadísticas al cerrar la final (EstadisticasTorneo.kt) ----------

export function estadisticasAlCerrar(torneo, campeon) {
    const stats = {};
    const sumar = (id, campo) => { (stats[id] ??= {}); stats[id][campo] = (stats[id][campo] || 0) + 1; };
    const vinc = (torneo.equipos || []).flatMap(e => (e.jugadores || []).filter(j => j.jugadorId).map(j => ({ e, j })));
    [...new Set(vinc.map(v => v.j.jugadorId))].forEach(id => sumar(id, 'torneos'));
    [...new Set(vinc.filter(v => normalizarNombre(v.e.nombre) === normalizarNombre(campeon)).map(v => v.j.jugadorId))].forEach(id => sumar(id, 'campeonatos'));
    const idPorNombre = Object.fromEntries(vinc.map(v => [normalizarNombre(v.j.nombre), v.j.jugadorId]));
    const nombrePorId = Object.fromEntries(vinc.map(v => [v.j.jugadorId, v.j.nombre]));
    const goles = {};
    for (const g of torneo.games || []) for (const p of [...(g.local?.jugadores || []), ...(g.visitor?.jugadores || [])]) {
        if (typeof p !== 'object' || !(p.goles > 0)) continue;
        const id = p.jugadorId || idPorNombre[normalizarNombre(p.nombre)]; if (!id) continue;
        goles[id] = (goles[id] || 0) + p.goles;
    }
    const max = Math.max(0, ...Object.values(goles));
    const goleadores = max > 0 ? Object.keys(goles).filter(id => goles[id] === max) : [];
    goleadores.forEach(id => sumar(id, 'campeonGoleador'));
    return { stats, goleadores: goleadores.map(id => nombrePorId[id]).filter(Boolean), golesGoleador: max };
}

// ---------- Elegibilidad (Elegibilidad.kt) ----------

/** Motivos (textos) por los que el jugador no puede entrar a [destino]. Vacío = puede. */
export function elegibilidad(equipos, destino, jugadorId, nombre, limiteRefuerzos, hoy) {
    const m = [], k = normalizarNombre(nombre);
    const otro = equipos.find(e => normalizarNombre(e.nombre) !== normalizarNombre(destino)
        && (e.jugadores || []).some(j => (jugadorId && j.jugadorId === jugadorId) || (!j.jugadorId && normalizarNombre(j.nombre) === k)));
    if (otro) m.push(`ya está en ${otro.nombre}`);
    if (limiteRefuerzos && hoy > limiteRefuerzos) m.push(`pasó la fecha límite de refuerzos (${limiteRefuerzos})`);
    return m;
}

// ---------- Mezclar equipos al guardar (MezclarEquipos.kt) ----------

const claveJ = (j) => j.jugadorId || 'nombre:' + normalizarNombre(j.nombre);
export function mezclarEquipos(base, editados, remotos, renombrar) {
    const basePorNombre = Object.fromEntries(base.map(e => [normalizarNombre(e.nombre), e]));
    const res = editados.map(e => ({ ...e, jugadores: [...(e.jugadores || [])] }));
    const presentes = new Set(res.flatMap(e => e.jugadores.map(claveJ)));
    for (const r of remotos) {
        const ant = basePorNombre[normalizarNombre(r.nombre)];
        const clavesBase = new Set((ant?.jugadores || []).map(claveJ));
        const destino = normalizarNombre(ant ? renombrar.nombre(r.nombre) : r.nombre);
        const i = res.findIndex(e => normalizarNombre(e.nombre) === destino);
        if (i < 0) {
            if (!ant) res.push({ ...r, jugadores: (r.jugadores || []).filter(j => { const c = claveJ(j); if (presentes.has(c)) return false; presentes.add(c); return true; }) });
            continue;
        }
        const nuevos = (r.jugadores || []).filter(j => { const c = claveJ(j); if (clavesBase.has(c) || presentes.has(c)) return false; presentes.add(c); return true; });
        if (nuevos.length) res[i].jugadores.push(...nuevos);
    }
    return res;
}

// ---------- Renombrar equipos en cascada (RenombrarEquipos.kt) ----------

export function renombradorEquipos(renombres) {
    const por = Object.fromEntries(Object.entries(renombres).filter(([a, b]) => a !== b).map(([a, b]) => [normalizarNombre(a), b]));
    const vacio = !Object.keys(por).length;
    const nombre = (n) => por[normalizarNombre(n)] ?? n;
    const valor = (v) => (typeof v === 'string' ? nombre(v) : v);
    const lista = (v) => (Array.isArray(v) ? v.map(valor) : v);
    const equipo = (v) => (typeof v === 'string' ? nombre(v) : v && typeof v === 'object' ? ('nombre' in v ? { ...v, nombre: valor(v.nombre) } : v) : v);
    const con = (o, campo, f) => (o && typeof o === 'object' && campo in o ? { ...o, [campo]: f(o[campo]) } : o);
    const cruce = (c) => con(con(con(c, 'local', valor), 'visitante', valor), 'ganador', valor);
    const ronda = (r) => (Array.isArray(r) ? r.map(cruce) : con(con(r, 'partidos', p => (Array.isArray(p) ? p.map(cruce) : p)), 'equiposEsperando', lista));
    return {
        vacio, nombre,
        games: (gs) => (Array.isArray(gs) ? gs.map(g => con(con(con(g, 'local', equipo), 'visitor', equipo), 'ganadorShootouts', valor)) : gs),
        configLiguilla: (c) => (c && typeof c === 'object' ? con(con(con(con(con(c, 'equiposEnJuego', lista), 'equiposClasificados', lista), 'campeon', valor), 'tercerLugar', cruce), 'rondas',
            r => (r && typeof r === 'object' ? Object.fromEntries(Object.entries(r).map(([k, v]) => [k, ronda(v)])) : r)) : c),
        partidosJornada: (ps, torneoId) => (ps && typeof ps === 'object' ? Object.fromEntries(Object.entries(ps).map(([k, p]) =>
            [k, p?.torneoId !== torneoId ? p : con(con(p, 'local', equipo), 'visitor', equipo)])) : ps),
    };
}

/** Anota que el equipo [actual] del borrador pasa a llamarse [nuevo] (guardado → nuevo). */
export function registrarRenombre(renombres, guardados, actual, nuevo) {
    const guardado = Object.entries(renombres).find(([, v]) => v === actual)?.[0]
        ?? (guardados.has(actual) && !(actual in renombres) ? actual : null);
    if (guardado == null) return renombres;
    const { [guardado]: _, ...sin } = renombres;
    return guardado === nuevo ? sin : { ...sin, [guardado]: nuevo };
}

// ---------- Tamaño del documento (TamanoTorneo.kt) ----------

export const LIMITE_BYTES = 1048576, AVISO_BYTES = 700 * 1024;
const enc = new TextEncoder();
const txt = (s) => enc.encode(s).length + 1;
const val = (v) => (v == null || typeof v === 'boolean' ? 1 : typeof v === 'string' ? txt(v) : typeof v === 'number' ? 8
    : Array.isArray(v) ? v.reduce((t, x) => t + val(x), 0) : typeof v === 'object' ? campos(v) : 8);
const campos = (o) => Object.entries(o).reduce((t, [k, v]) => t + txt(k) + val(v), 0);
export const estimarTamano = (datos, id = '') => 32 + txt('torneos') + txt(id) + 16 + campos(datos);
export function avisoTamano(nombre, bytes) {
    if (bytes < AVISO_BYTES) return null;
    return `El torneo "${nombre}" ya usa el ${Math.floor(bytes * 100 / LIMITE_BYTES)}% de su espacio (${Math.floor(bytes / 1024)} de ${LIMITE_BYTES / 1024} KB). Conviene cerrarlo y empezar uno nuevo antes de que no se puedan guardar más partidos.`;
}
export { nombreDe };
