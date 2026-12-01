// Copa Cantera: súper poderes que se cargan. Cada equipo tiene una barra (0..100) que se llena sola
// con el tiempo y más rápido con buenas jugadas (pases, robos, tiros, atajadas) y cuando te meten
// gol. Llena, el botón «Súper» brilla y se activa el súper del jugador que controlas (cada jugador
// tiene el suyo, siempre el mismo: sale de su id). La máquina también los usa.
// Lógica pura: el motor (motor.js) aplica los efectos. Pruebas en scripts/juego.test.mjs.

/**
 * - duracion: segundos que dura (0 = instantáneo).
 * - cuando: en qué situaciones conviene (la máquina lo usa solo ahí): 'ataque' = trae el balón su
 *   equipo; 'defensa' = el rival trae el balón cerca de su portería.
 * Efectos (motor.js → activarSuper / tickSuper):
 * - barrida: barrida enorme que tumba a todos los rivales del camino y se queda con el balón (sin falta).
 * - turbo: corre muchísimo más rápido sin cansarse.
 * - tornado: gira como remolino: avienta a los rivales cercanos y nadie le quita el balón.
 * - teletransporte: con balón aparece más cerca de la portería rival; sin balón, junto al que lo trae, y se lo quita.
 * - muralla: levanta un muro frente a tu portería que rechaza los tiros rasos.
 * - terremoto: tiembla la cancha: los rivales se caen y sueltan el balón.
 * - meteoro: con balón, tiro que cae del cielo y casi nadie para; sin balón, le cae un meteoro al que lo trae.
 * - humo: bomba de humo; los rivales que quedan adentro van lentos, no ven el balón ni pueden meter entrada.
 * - escudo: nadie le puede quitar el balón ni le hacen nada los poderes.
 * - coloso: crece el doble: llega más lejos al balón, tira más fuerte y sus entradas casi siempre salen.
 */
export const SUPER = {
    barrida: { nombre: 'Barrida gigante', color: '#22c55e', icono: 'fa-person-skating', duracion: 0.9, radio: 2.4, cuando: ['defensa'] },
    turbo: { nombre: 'Turbo', color: '#38bdf8', icono: 'fa-gauge-high', duracion: 4, cuando: ['ataque', 'defensa'] },
    tornado: { nombre: 'Tornado', color: '#a3e635', icono: 'fa-tornado', duracion: 2.6, radio: 2.8, cuando: ['ataque', 'defensa'] },
    teletransporte: { nombre: 'Teletransporte', color: '#e879f9', icono: 'fa-wand-magic-sparkles', duracion: 0, distancia: 8, cuando: ['ataque', 'defensa'] },
    muralla: { nombre: 'Muralla', color: '#a8a29e', icono: 'fa-dungeon', duracion: 6, cuando: ['defensa'] },
    terremoto: { nombre: 'Terremoto', color: '#d97706', icono: 'fa-house-crack', duracion: 1.2, cuando: ['defensa'] },
    meteoro: { nombre: 'Meteoro', color: '#f43f5e', icono: 'fa-meteor', duracion: 0, cuando: ['ataque', 'defensa'] },
    humo: { nombre: 'Bomba de humo', color: '#94a3b8', icono: 'fa-smog', duracion: 5, radio: 4.2, cuando: ['defensa'] },
    escudo: { nombre: 'Escudo', color: '#facc15', icono: 'fa-shield', duracion: 6, cuando: ['ataque'] },
    coloso: { nombre: 'Coloso', color: '#fb923c', icono: 'fa-dumbbell', duracion: 6, cuando: ['ataque', 'defensa'] },
};
export const LISTA_SUPER = Object.keys(SUPER);

/** Cuánto llena la barra cada cosa (la barra va de 0 a 100). `tiempo` es por segundo de juego. */
export const CARGA_SUPER = {
    tiempo: 1.4, pase: 4, paseHueco: 6, robo: 9, intercepcion: 7, tiro: 5, atajada: 10, golRecibido: 22, poste: 4, racha: 12,
};
export const SUPER_LLENO = 100;
/** Qué tanto frena la Bomba de humo y cuánto acelera el Turbo. */
export const HUMO_FRENO = 0.55;
export const TURBO = 1.6;
/** Tamaño del Coloso y de la Barrida gigante. */
export const ESCALA_COLOSO = 1.8;
export const ESCALA_BARRIDA = 1.6;
/** Distancia de la muralla a la línea de gol (m) y su altura. */
export const MURALLA = { distancia: 2.6, alto: 1.3, margen: 0.8 };

/** Súper fijo de un jugador según su id (otro cálculo que el de tiro y el defensivo). */
export function superDe(id) {
    let h = 0x9e3779b9;
    for (const c of String(id)) h = Math.imul(h ^ c.charCodeAt(0), 0x85ebca6b) >>> 0;
    h ^= h >>> 13;
    return LISTA_SUPER[(h >>> 0) % LISTA_SUPER.length];
}

/** Estado del súper de un equipo al empezar el partido. */
export function nuevoSuper() {
    return { carga: 0, poder: null, t: 0, autor: null, x: 0, y: 0, usados: 0 };
}

/** Suma a la barra por una acción (o por `cantidad` segundos si es 'tiempo'). Regresa si se acaba de llenar. */
export function cargarSuper(s, accion, cantidad = 1) {
    if (!s || !CARGA_SUPER[accion]) return false;
    const antes = s.carga;
    s.carga = Math.min(SUPER_LLENO, s.carga + CARGA_SUPER[accion] * cantidad);
    return antes < SUPER_LLENO && s.carga >= SUPER_LLENO;
}

export const superListo = (s) => !!s && s.carga >= SUPER_LLENO && !(s.t > 0);
/** ¿Está activo el súper `poder` (o cualquiera) en este equipo? */
export const superActivo = (s, poder) => !!s && s.t > 0 && (!poder || s.poder === poder);
/** ¿El jugador `i` es el que activó el súper `poder` del equipo y sigue activo? */
export const conSuper = (s, i, poder) => superActivo(s, poder) && s.autor === i;

/** ¿Conviene usar `poder` en esta situación ('ataque' o 'defensa')? (para la máquina) */
export const convieneSuper = (poder, situacion) => !!SUPER[poder] && SUPER[poder].cuando.includes(situacion);

/** Punto dentro de la cancha a `distancia` m de `p` en dirección `d` (para el teletransporte). */
export function destinoTeletransporte(p, d, distancia, ancho, largo, margen = 1) {
    const m = Math.hypot(d.x, d.y) || 1;
    return {
        x: Math.max(margen, Math.min(ancho - margen, p.x + d.x / m * distancia)),
        y: Math.max(margen, Math.min(largo - margen, p.y + d.y / m * distancia)),
    };
}
