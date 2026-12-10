// Juego gacha, fase 5: lo que se juega con o contra otros usuarios (pestañas Mecanicas «Modos», Formatos,
// Tiendas y Guardado y sync 17-19). Reglas puras: las usan el juego y el Worker.
//   - Resumen diario: el Worker junta los perfiles públicos que cambiaron y el teléfono baja hasta 3 días.
//   - Arena (nivel 15, formato de 4, escalera semanal de 100 puestos) y ranking del gacha, con los perfiles descargados.
//   - Ayuda de amigos (nivel 9): 1 jugador prestado al día.
//   - Clubes (20), jefe de club (24) y guerra de clubes (32), con datos en el Worker.
//   - Partido doble de 12 (28) y duelo 1 vs 1 (3).
import { desbloqueado } from './progreso.js';
import { TOPE_PUNTOS_COMPETENCIAS } from './competencias.js';

const DIA = 24 * 60 * 60 * 1000;
/** Día UTC AAAA-MM-DD (el resumen se arma en hora UTC). */
export const diaUtc = (ms) => new Date(ms).toISOString().slice(0, 10);
const entero = (v) => (Number.isFinite(v) ? Math.floor(v) : 0);

// ---------------------------------------------------------------- Resumen diario (regla 18 y 19)

/** Perfiles por página del resumen (D1 guarda hasta 2 MB por fila). */
export const RESUMEN_POR_PAGINA = 600;
/** Si no abrió en días, baja como máximo los resúmenes de los últimos 3. */
export const DIAS_RESUMEN = 3;
/** Perfiles que guarda el teléfono (los más recientes). */
export const PERFILES_MAXIMOS = 3000;

/** Parte una lista de { uid, perfil } en páginas. */
export function paginar(perfiles, porPagina = RESUMEN_POR_PAGINA) {
    const paginas = [];
    for (let i = 0; i < perfiles.length; i += porPagina) paginas.push(perfiles.slice(i, i + porPagina));
    return paginas.length ? paginas : [[]];
}

/** Fechas (UTC) que faltan por bajar: las siguientes a la última descarga, máximo 3, hasta hoy. */
export function fechasParaBajar(ultimaDescarga, ahora) {
    const hoy = Date.parse(`${diaUtc(ahora)}T00:00:00Z`);
    const fechas = [];
    for (let k = DIAS_RESUMEN - 1; k >= 0; k--) {
        const f = diaUtc(hoy - k * DIA);
        if (!ultimaDescarga || f > ultimaDescarga) fechas.push(f);
    }
    return fechas;
}

/** Junta páginas bajadas al mapa { uid: perfil } del teléfono (sin el propio y con tope). */
export function mezclarPerfiles(mapa, perfiles, miUid) {
    const n = { ...mapa };
    for (const { uid, perfil } of perfiles) if (uid && uid !== miUid && perfil) n[uid] = { ...perfil, uid };
    const uids = Object.keys(n);
    if (uids.length <= PERFILES_MAXIMOS) return n;
    const orden = uids.sort((a, b) => (n[b].ultimaSync || 0) - (n[a].ultimaSync || 0)).slice(0, PERFILES_MAXIMOS);
    return Object.fromEntries(orden.map(u => [u, n[u]]));
}

// ---------------------------------------------------------------- Arena (nivel 15) y ranking

/**
 * Arena semanal en escalera: 100 puestos ocupados por equipos de otros usuarios (o rivales de práctica) y
 * tú empiezas en el 101. Solo puedes retar a los que están hasta 10 lugares arriba de ti; el partido se
 * simula solo (no se juega a mano). Si ganas, cambias de puesto con el rival. Se reinicia cada lunes.
 */
export const ARENA = { puestos: 100, inicio: 101, alcance: 10, combatesDia: 5, formato: 4, puntosGana: 60, puntosPierde: 20 };

/** Lunes (AAAA-MM-DD) de la semana del día dado: la clave de la semana de la arena. */
export function semanaArena(dia) {
    const d = new Date(`${dia}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
    return d.toISOString().slice(0, 10);
}
/** Días que faltan para que se reinicie la arena (el lunes siguiente): de 1 a 7. */
export function diasParaReinicio(dia) {
    const d = new Date(`${dia}T12:00:00Z`);
    return 7 - ((d.getUTCDay() + 6) % 7);
}

/** Id del rival de práctica que empieza la semana en el puesto `k` (su fuerza depende de ese puesto). */
export const idBotArena = (k) => `bot:${k}`;
export const esBotArena = (uid) => /^bot:\d+$/.test(String(uid));
const PREFIJOS = ['Club', 'Atlético', 'Real', 'Deportivo', 'Unión', 'Sporting', 'Racing', 'Inter'];
const SUFIJOS = ['Sombra', 'Eco', 'Fantasma', 'Espejo', 'Trueno', 'Halcones', 'Lobos', 'Cóndores', 'Titanes', 'Relámpago', 'Volcán', 'Tormenta', 'Jaguares'];
/** Nombre del rival de práctica `k` (los 100 son distintos). */
export function nombreBotArena(k) {
    const n = ((Number(k) - 1) * 37) % (PREFIJOS.length * SUFIJOS.length);
    return `${PREFIJOS[n % PREFIJOS.length]} ${SUFIJOS[Math.floor(n / PREFIJOS.length)]}`;
}
/** Fuerza del rival de práctica `k` contra tu equipo: ×1.25 en el puesto 1 y ×0.75 en el 100. */
export const fuerzaBotArena = (k) => 0.75 + (0.5 * (ARENA.puestos - Math.max(1, Math.min(ARENA.puestos, k)))) / (ARENA.puestos - 1);

/**
 * Escalera nueva de la semana: 101 uids, del puesto 1 al 101, con el tuyo al final. Los usuarios con
 * equipo de 4 o más se reparten por la tabla según su poder (los más fuertes arriba) y los huecos los
 * llenan rivales de práctica (`bot:k`).
 */
export function escaleraArena(perfiles, miUid) {
    const reales = Object.values(perfiles || {})
        .filter(p => p.uid && p.uid !== miUid && !esBotArena(p.uid) && (p.alineacion || []).length >= ARENA.formato)
        .sort((a, b) => (b.poderTotal || 0) - (a.poderTotal || 0) || String(a.uid).localeCompare(String(b.uid)))
        .slice(0, ARENA.puestos);
    const orden = Array(ARENA.puestos).fill(null);
    const n = reales.length;
    reales.forEach((p, i) => {
        let k = Math.min(ARENA.puestos - 1, Math.floor(((i + 0.5) * ARENA.puestos) / n));
        while (orden[k]) k = (k + 1) % ARENA.puestos;
        orden[k] = p.uid;
    });
    return [...orden.map((uid, k) => uid || idBotArena(k + 1)), miUid];
}

/** Escalera válida: 101 uids distintos, con el tuyo. */
export function escaleraValida(orden, miUid) {
    return Array.isArray(orden) && orden.length === ARENA.inicio && orden.every(x => typeof x === 'string' && x && x.length <= 64)
        && new Set(orden).size === orden.length && orden.includes(miUid);
}

/**
 * Estado de la arena de la cuenta en el día dado: con la semana y los combates del día renovados.
 * Si la semana cambió (o no hay escalera), arma una nueva con los perfiles y empiezas en el 101.
 */
export function arenaDe(u, dia, perfiles = {}) {
    const a = u.progreso?.arena || {};
    const semana = semanaArena(dia);
    const orden = a.semana === semana && escaleraValida(a.orden, u.uid) ? a.orden : escaleraArena(perfiles, u.uid);
    const puesto = orden.indexOf(u.uid) + 1;
    return { semana, orden, puesto, combates: a.dia === dia ? a.combates || 0 : 0, mejor: a.semana === semana ? Math.min(a.mejor || ARENA.inicio, puesto) : puesto };
}

/** Puestos que puedes retar: hasta `ARENA.alcance` lugares arriba del tuyo. */
export function retablesArena(puesto) {
    const r = [];
    for (let k = Math.max(1, puesto - ARENA.alcance); k < puesto; k++) r.push(k);
    return r;
}

/**
 * Resultado de retar al puesto `objetivo`: si ganas, cambias de lugar con él. Regresa la arena nueva
 * para guardar en `progreso.arena` y lo ganado, o null si el reto no se vale (fuera de alcance o sin combates).
 */
export function resultadoArena(a, objetivo, gano, dia) {
    if (a.combates >= ARENA.combatesDia || !retablesArena(a.puesto).includes(objetivo)) return null;
    const orden = [...a.orden];
    if (gano) [orden[a.puesto - 1], orden[objetivo - 1]] = [orden[objetivo - 1], orden[a.puesto - 1]];
    const puesto = gano ? objetivo : a.puesto;
    return {
        arena: { semana: a.semana, orden, puesto, dia, combates: a.combates + 1, mejor: Math.min(a.mejor, puesto) },
        antes: a.puesto, puesto, rival: a.orden[objetivo - 1], puntosArena: gano ? ARENA.puntosGana : ARENA.puntosPierde,
    };
}

/** Puesto de arena de un perfil público en la semana dada (101 si no ha jugado esta semana). */
export const puestoPerfil = (p, semana) => (p?.arenaSemana === semana && Number.isInteger(p.arena) && p.arena >= 1 && p.arena <= ARENA.inicio ? p.arena : ARENA.inicio);

/**
 * Ranking del gacha con los perfiles descargados (más el tuyo): por 'poder' o por 'arena' (mejor puesto
 * de la semana `semana`, de menor a mayor). Regresa { lista: los primeros `n` con su lugar, mio: tu lugar }.
 */
export function ranking(perfiles, mio, campo = 'poder', n = 50, semana = null) {
    const valor = (p) => (campo === 'arena' ? puestoPerfil(p, semana) : p.poderTotal || 0);
    const signo = campo === 'arena' ? -1 : 1;
    const todos = [...Object.values(perfiles || {}).filter(p => p.uid !== mio.uid), mio]
        .sort((a, b) => signo * (valor(b) - valor(a)) || (b.nivelCuenta || 0) - (a.nivelCuenta || 0) || String(a.uid).localeCompare(String(b.uid)))
        .map((p, i) => ({ lugar: i + 1, uid: p.uid, nombre: p.nombre || 'Sin nombre', nivelCuenta: p.nivelCuenta || 1, valor: valor(p), club: p.club || null }));
    return { lista: todos.slice(0, n), mio: todos.find(x => x.uid === mio.uid), total: todos.length };
}

/**
 * Ranking de los jugadores más poderosos: cada jugador titular (alineación A y B) de cada usuario cuenta
 * por separado, así el mismo jugador real puede salir varias veces, una por cada usuario que lo tiene.
 * `poderDe(id, jugador)` da su poder como en su carta (null si no está en el catálogo).
 * Regresa { lista: los primeros `n` con lugar, dueño y valor, mio: tu mejor jugador, total }.
 */
export function rankingJugadores(perfiles, mio, poderDe, n = 50) {
    const todos = [];
    for (const p of [...Object.values(perfiles || {}).filter(x => x.uid !== mio.uid), mio]) {
        const vistos = new Set();
        for (const j of [...(p.alineacion || []), ...(p.alineacionB || [])]) {
            if (!j?.id || vistos.has(j.id)) continue;
            vistos.add(j.id);
            const valor = poderDe(j.id, j);
            if (valor == null) continue;
            todos.push({ uid: p.uid, dueno: p.nombre || 'Sin nombre', id: j.id, categoria: j.categoria, nivel: j.nivel || 1, estrellas: j.estrellas || 1, valor });
        }
    }
    todos.sort((a, b) => b.valor - a.valor || b.nivel - a.nivel || String(a.uid).localeCompare(String(b.uid)) || String(a.id).localeCompare(String(b.id)));
    todos.forEach((x, i) => { x.lugar = i + 1; });
    return { lista: todos.slice(0, n), mio: todos.find(x => x.uid === mio.uid) || null, total: todos.length };
}

/** Cuánto te falta para pasar al de arriba en un ranking ya armado: { lugar, nombre, falta } o null si vas primero.
 *  Si empatan en valor, falta 1 para pasarlo. */
export function faltaParaSubir(r) {
    if (!r.mio) return null;
    const arriba = r.lista[r.mio.lugar - 2] || null;
    if (!arriba || r.mio.lugar === 1) return null;
    return { lugar: arriba.lugar, nombre: arriba.nombre, falta: Math.max(1, Math.abs(arriba.valor - r.mio.valor) + (arriba.valor === r.mio.valor ? 1 : 0)) };
}

// ---------------------------------------------------------------- Ayuda de amigos (nivel 9)

/** ¿Ya pidió ayuda hoy? */
export const ayudaDisponible = (u, dia) => desbloqueado(u.nivelCuenta, 'ayuda') && u.progreso?.ayuda?.dia !== dia;
/** Pide prestado un jugador de un perfil: queda listo para el siguiente partido. */
export function pedirAyuda(u, perfil, k, dia) {
    const j = perfil.alineacion?.[k];
    if (!j || !ayudaDisponible(u, dia)) return null;
    return { ...u, progreso: { ...u.progreso, ayuda: { dia, usado: false, de: String(perfil.nombre || 'Amigo').slice(0, 20), jugador: { id: j.id, categoria: j.categoria, nivel: j.nivel, estrellas: j.estrellas, habilidades: j.habilidades } } } };
}
/** El prestado que todavía no se usa (o null). */
export const ayudaPendiente = (u, dia) => (u.progreso?.ayuda?.dia === dia && !u.progreso.ayuda.usado ? u.progreso.ayuda : null);
export const usarAyuda = (u) => ({ ...u, progreso: { ...u.progreso, ayuda: { ...u.progreso.ayuda, usado: true } } });

// ---------------------------------------------------------------- Clubes (nivel 20), jefe (24) y guerra (32)

export const CLUB = { maxMiembros: 20, nombreMax: 20, letras: 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', largoCodigo: 6 };
/** Nombre de club limpio (sin < > & " ' `), 3 a 20 caracteres; '' si no sirve. */
export function limpiarNombreClub(t) {
    const n = String(t || '').replace(/[<>&"'`]/g, '').replace(/\s+/g, ' ').trim().slice(0, CLUB.nombreMax);
    return n.length >= 3 ? n : '';
}
/** Código para unirse (6 letras/números sin I, O, 0 ni 1). `aleatorio(n)` da 0..n-1. */
export function generarCodigoClub(aleatorio) {
    let c = '';
    for (let i = 0; i < CLUB.largoCodigo; i++) c += CLUB.letras[aleatorio(CLUB.letras.length)];
    return c;
}
export const codigoValido = (c) => new RegExp(`^[${CLUB.letras}]{${CLUB.largoCodigo}}$`).test(String(c || ''));

/** Semana (lunes UTC) para el jefe y la guerra. */
const LUNES_BASE = Date.UTC(2026, 0, 5);
export const semanaDe = (ms) => Math.floor((ms - LUNES_BASE) / (7 * DIA));

/** Jefe de club: vida por semana; cada miembro le pega 1 vez al día jugando un partido. */
export const JEFE = { vida: 200000, golpesDia: 1 };
export function danoJefe({ gano, goles }) {
    return Math.min(30000, 2000 + 4000 * Math.max(0, entero(goles)) + (gano ? 10000 : 0));
}
/** Monedas de club por pegarle al jefe; si el club lo derrota, cada miembro cobra un bono 1 vez. */
export const premioJefe = ({ goles }) => ({ monedasClub: 40 + 10 * Math.min(15, Math.max(0, entero(goles))) });
export const PREMIO_JEFE_DERROTADO = { monedasClub: 300 };

/** Estado del jefe de la semana a partir de lo guardado en el club. */
export function jefeDe(club, ahora) {
    const j = club?.jefe;
    const semana = semanaDe(ahora);
    if (!j || j.semana !== semana) return { semana, vida: JEFE.vida, danos: {}, dias: {}, cobrados: {} };
    return { danos: {}, dias: {}, cobrados: {}, ...j };
}

/** Guerra de clubes: emparejados por semana (ordenados por id y rotados con la semana). */
export const GUERRA = { combatesDia: 3, puntosGana: 3, puntosPierde: 1, tokensGana: 40, tokensPierde: 15 };
export function rivalGuerra(idsClubes, miClub, semana) {
    const ids = [...new Set(idsClubes)].sort();
    if (ids.length < 2 || !ids.includes(miClub)) return null;
    const k = ((semana % ids.length) + ids.length) % ids.length;
    const rot = [...ids.slice(k), ...ids.slice(0, k)];
    const i = rot.indexOf(miClub);
    // Parejas (0,1), (2,3)…; si son impares, el último pelea contra el primero
    const pareja = i % 2 === 0 ? (i + 1 < rot.length ? i + 1 : 0) : i - 1;
    return rot[pareja] === miClub ? null : rot[pareja];
}
export function guerraDe(club, ahora) {
    const g = club?.guerra;
    const semana = semanaDe(ahora);
    if (!g || g.semana !== semana) return { semana, puntos: 0, combates: {} };
    return { combates: {}, ...g };
}
export const premioGuerra = (gano) => ({ tokensGuerra: gano ? GUERRA.tokensGana : GUERRA.tokensPierde });

// ---------------------------------------------------------------- Partido doble (28) y duelo (3)

/** Partido doble: gana quien gane los dos, o el de más goles en total si quedan 1 y 1. */
export function resultadoDoble(a, b) {
    const ganados = (a.gano ? 1 : 0) + (b.gano ? 1 : 0);
    if (ganados !== 1) return ganados === 2;
    return (a.golesFavor + b.golesFavor) > (a.golesContra + b.golesContra);
}
/** Duelos 1 vs 1 (tanda de penales mano a mano) por día. */
export const DUELO = { porDia: 3 };
export const duelosHoy = (u, dia) => (u.progreso?.duelo?.dia === dia ? u.progreso.duelo.n || 0 : 0);

// ---------------------------------------------------------------- Topes por día (los revisa el Worker)

/** Lo más que se puede ganar por día de cada moneda de fase 5. */
export const TOPES_SOCIALES = {
    // Arena más las competencias simuladas (liga, copa de gamers y rey de la cancha: competencias.js)
    puntosArena: ARENA.combatesDia * ARENA.puntosGana + TOPE_PUNTOS_COMPETENCIAS,
    monedasClub: 40 + 10 * 15 + PREMIO_JEFE_DERROTADO.monedasClub,
    tokensGuerra: GUERRA.combatesDia * GUERRA.tokensGana,
};

/** Azar con semilla de texto (los mismos rivales de práctica todo el día). */
export function azarTexto(texto) {
    let h = 2166136261;
    for (const ch of String(texto)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
    let x = h || 1;
    return () => { x = (x + 0x6d2b79f5) >>> 0; let t = Math.imul(x ^ (x >>> 15), 1 | x); t ^= t + Math.imul(t ^ (t >>> 7), 61 | t); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
