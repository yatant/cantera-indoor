// Copa Cantera: Fútbol Loco (Cancha Roja). Cajas sorpresa que regalan un súper al azar y eventos que cambian las
// reglas unos segundos. Lógica pura: motor.js la usa solo si el partido trae `loco` (pruebas en scripts/loco.test.mjs).
import { LISTA_SUPER, SUPER } from './superpoderes.js';

/** Efectos: gravedad, rodar (menos = resbala), bote, velocidad de todos y cuánto vale un gol. */
export const NORMAL = Object.freeze({ gravedad: 1, rodar: 1, bote: 1, velocidad: 1, gol: 1 });
export const EVENTOS_LOCOS = Object.freeze({
    luna: { nombre: 'Gravedad lunar', texto: 'Todo flota', icono: 'fa-moon', color: '#8fd6ff', efectos: { gravedad: 0.28, bote: 1.35 } },
    doble: { nombre: 'Gol doble', texto: 'Cada gol vale 2', icono: 'fa-star', color: '#ffd92e', efectos: { gol: 2 } },
    turbo: { nombre: 'Hora turbo', texto: 'Todos corren más', icono: 'fa-bolt', color: '#ff5a3f', efectos: { velocidad: 1.4 } },
    hielo: { nombre: 'Piso de hielo', texto: 'El balón no se frena', icono: 'fa-snowflake', color: '#38d6ff', efectos: { rodar: 0.12, velocidad: 1.08 } },
    brinca: { nombre: 'Balón brincolín', texto: 'Suelto, brinca solo', icono: 'fa-futbol', color: '#2fd65b', efectos: { bote: 1.5 } },
});
export const LISTA_EVENTOS = Object.keys(EVENTOS_LOCOS);
export const LOCO = Object.freeze({ cada: 18, dura: 12, primero: 8, caja: 5, primeraCaja: 3, maxCajas: 3, alcance: 1.15 });

export const nuevoLoco = () => ({ evento: null, t: LOCO.primero, ultimo: null, cajas: [], tCaja: LOCO.primeraCaja, brinco: 0, abiertas: [0, 0], efectos: NORMAL });

/**
 * Un cuadro del Fútbol Loco. `medidas` = { ancho, largo } de la cancha. Regresa los avisos para emitir:
 * { tipo: 'loco', evento } al empezar, { tipo: 'locoFin' }, { tipo: 'cajaNueva' } y { tipo: 'caja', eq, super, x, y }.
 */
export function pasoLoco(partido, dt, { ancho, largo }) {
    const L = partido.loco, rnd = partido.rnd, salen = [];
    L.t -= dt;
    if (L.t <= 0) {
        if (L.evento) { L.evento = null; L.efectos = NORMAL; L.t = LOCO.cada - LOCO.dura; salen.push({ tipo: 'locoFin' }); } else {
            const otros = LISTA_EVENTOS.filter(e => e !== L.ultimo);
            L.evento = L.ultimo = otros[Math.floor(rnd() * otros.length)]; L.efectos = { ...NORMAL, ...EVENTOS_LOCOS[L.evento].efectos }; L.t = LOCO.dura;
            salen.push({ tipo: 'loco', evento: L.evento });
        }
    }
    // Balón brincolín: suelto y en el piso, brinca para donde quiere
    const b = partido.balon;
    L.brinco -= dt;
    if (L.evento === 'brinca' && b.dueno === null && L.brinco <= 0 && (b.z || 0) < 0.2) { b.vz = 7 + rnd() * 4; b.vx += (rnd() - 0.5) * 9; b.vy += (rnd() - 0.5) * 9; L.brinco = 0.9; }
    // Cajas sorpresa
    L.tCaja -= dt;
    if (L.tCaja <= 0) {
        L.tCaja = LOCO.caja;
        if (L.cajas.length < LOCO.maxCajas) { L.cajas.push({ x: ancho * (0.15 + rnd() * 0.7), y: largo * (0.2 + rnd() * 0.6), t: 0 }); salen.push({ tipo: 'cajaNueva' }); }
    }
    for (const c of L.cajas) c.t += dt;
    L.cajas = L.cajas.filter(c => {
        const j = c.t > 0.5 && partido.jugadores.find(q => q.rol !== 'portero' && !(q.fuera > 0) && !(q.aturdido > 0) && Math.hypot(q.x - c.x, q.y - c.y) < LOCO.alcance);
        if (!j) return true;
        const poder = LISTA_SUPER[Math.floor(rnd() * LISTA_SUPER.length)];
        // El súper queda listo para todo el equipo: lo usa quien traigas controlado
        for (const q of partido.jugadores) if (q.eq === j.eq) q.super = poder;
        partido.super[j.eq].carga = 100; L.abiertas[j.eq]++;
        salen.push({ tipo: 'caja', eq: j.eq, super: poder, nombre: SUPER[poder].nombre, x: c.x, y: c.y });
        return false;
    });
    return salen;
}
