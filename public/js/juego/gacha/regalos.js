// Juego gacha: regalos del administrador (buzón). El administrador deja un regalo en el Worker desde
// /juego/admin/ → Jugadores; el teléfono lo ve al abrir el gacha y lo cobra; al subir el progreso, el Worker
// deja pasar exactamente lo cobrado (no cuenta contra los topes por día). Lógica pura, la usan el juego,
// el panel y el Worker (pruebas en scripts/gacha.test.mjs).
import { RECURSOS, REGALO_DIARIO, RACHA_INGRESO, diaDe } from './reglas.js';
import { darFragmentos } from './economia.js';

/** Clave de los fragmentos de un jugador en un regalo ({ id: cantidad }); solo la usa el premio de la subasta MVP. */
export const FRAGMENTOS_REGALO = 'fragmentosJugador';

/** Lo máximo de cada recurso en un solo regalo. */
export const TOPE_REGALO = {
    monedas: 10000000, diamantes: 1000000, materialAscenso: 10000, materialPotencial: 10000, libroHabilidad: 10000,
    medallasTorre: 100000, fichasEvento: 100000, puntosArena: 100000, monedasClub: 100000, tokensGuerra: 100000,
    fragmentosGlobales: 10000, diamantesArtefacto: 100000,
};

/** Nombre en español de cada recurso (para el panel y el aviso del regalo). */
export const NOMBRE_REGALO = {
    monedas: 'Monedas', diamantes: 'Diamantes', materialAscenso: 'Material de ascenso', materialPotencial: 'Esencia de potencial',
    libroHabilidad: 'Libros de habilidad', medallasTorre: 'Medallas de torre', fichasEvento: 'Fichas de evento',
    puntosArena: 'Puntos de arena', monedasClub: 'Monedas de club', tokensGuerra: 'Tokens de guerra',
    fragmentosGlobales: 'Fragmentos globales', diamantesArtefacto: 'Diamantes de artefacto',
};

/** Revisa lo que manda el administrador: { recursos: { monedas: 5000, … }, mensaje }. */
export function limpiarRegalo({ recursos, mensaje } = {}) {
    if (!recursos || typeof recursos !== 'object' || Array.isArray(recursos)) return { ok: false, motivo: 'Regalo inválido' };
    const limpio = {};
    for (const [k, v] of Object.entries(recursos)) {
        if (!RECURSOS.includes(k)) return { ok: false, motivo: `Recurso desconocido: ${k}` };
        if (v === 0 || v === null || v === '') continue;
        if (!Number.isInteger(v) || v < 0) return { ok: false, motivo: `Cantidad inválida: ${NOMBRE_REGALO[k] || k}` };
        if (v > TOPE_REGALO[k]) return { ok: false, motivo: `${NOMBRE_REGALO[k]}: máximo ${TOPE_REGALO[k].toLocaleString('es-MX')} por regalo` };
        limpio[k] = v;
    }
    if (!Object.keys(limpio).length) return { ok: false, motivo: 'Pon al menos un recurso' };
    return { ok: true, recursos: limpio, mensaje: String(mensaje || '').trim().slice(0, 140) };
}

/** Suma los recursos de varios regalos. */
export function sumarRegalos(lista = []) {
    const t = {};
    // Solo recursos (números): los fragmentos de jugador del premio de la subasta no cuentan para los topes
    for (const r of lista) for (const [k, v] of Object.entries(r.recursos || {})) if (typeof v === 'number') t[k] = (t[k] || 0) + v;
    return t;
}

/** Suma un regalo a la cuenta (sin topes por día: es del administrador). */
export function aplicarRegalo(u, recursos) {
    const rec = { ...u.recursos };
    for (const [k, v] of Object.entries(recursos || {})) if (RECURSOS.includes(k) && typeof v === 'number') rec[k] = (rec[k] || 0) + v;
    let n = { ...u, recursos: rec };
    // Premio de la subasta MVP: fragmentos de un jugador (al jugador si ya es tuyo; si no, a los sueltos)
    for (const [id, c] of Object.entries(recursos?.[FRAGMENTOS_REGALO] || {})) if (Number.isInteger(c) && c > 0) n = darFragmentos(n, id, c);
    return n;
}

/** «5,000 monedas · 100 diamantes». */
export const textoRegalo = (recursos) => Object.entries(recursos || {}).map(([k, v]) => (k === FRAGMENTOS_REGALO
    ? Object.values(v || {}).map(c => `${Number(c).toLocaleString('es-MX')} fragmentos del MVP`).join(' · ')
    : `${v.toLocaleString('es-MX')} ${(NOMBRE_REGALO[k] || k).toLowerCase()}`)).join(' · ');

// ---------------------------------------------------------------- Regalo diario

/** ¿Ya le toca el regalo de hoy? (el día cambia a las 12:00 a. m. del teléfono). */
export const regaloDiarioPendiente = (u, ahora) => !!u?.jugadoresIniciales?.length && u.progreso?.regaloDiario !== diaDe(ahora);

/** Cobra el regalo del día: 10,000 monedas y 3,000 diamantes (el Worker los deja pasar con progreso.regalosDiarios). */
export function cobrarRegaloDiario(u, ahora) {
    if (!regaloDiarioPendiente(u, ahora)) return u;
    const r = rachaIngreso(u, ahora);
    let n = aplicarRegalo(u, REGALO_DIARIO);
    if (r.premio) n = aplicarRegalo(n, RACHA_INGRESO.premio);
    return { ...n, progreso: { ...n.progreso, regaloDiario: diaDe(ahora), regalosDiarios: (u.progreso?.regalosDiarios || 0) + 1,
        rachaIngreso: { dia: diaDe(ahora), n: r.premio ? 0 : r.dia }, rachasIngreso: (u.progreso?.rachasIngreso || 0) + (r.premio ? 1 : 0) } };
}

/**
 * Racha de ingreso al cobrar hoy: { dia: 1..7 (el que cobra hoy), premio: ¿es el 7.º? }. La racha sigue si
 * el último regalo fue ayer; si faltó un día, vuelve a empezar.
 */
export function rachaIngreso(u, ahora) {
    const r = u.progreso?.rachaIngreso;
    const ayer = diaDe(ahora - 86400000), hoy = diaDe(ahora);
    if (r?.dia === hoy) return { dia: r.n || RACHA_INGRESO.dias, premio: false, cobrado: true };
    const dia = (r?.dia === ayer ? (r.n || 0) : 0) + 1;
    return { dia, premio: dia >= RACHA_INGRESO.dias, cobrado: false };
}
export { REGALO_DIARIO, RACHA_INGRESO };
