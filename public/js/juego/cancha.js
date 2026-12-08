// Copa Cantera: medidas de la cancha (en metros) y geometría compartida por el motor y la IA.
// La cancha es vertical: el equipo del participante (0) defiende abajo (y = LARGO) y ataca hacia
// arriba (y = 0); el rival (1) al revés. Es fútbol indoor: el balón rebota en las paredes.

// Medidas de la cancha. El torneo usa siempre la normal; los partidos del juego gacha, la de la mitad
// (la mitad del área, mismas proporciones). Son `let` para que usarCancha() las cambie en todos los
// módulos que las importan (los imports de ES son enlaces vivos); el motor las pone en cada paso.
export const CANCHA_NORMAL = Object.freeze({ id: 'normal', ancho: 30, largo: 48, arco: 7, area: 7 });
export const CANCHA_MITAD = Object.freeze({ id: 'mitad', ancho: 21, largo: 34, arco: 5.6, area: 5.2 });
export let ANCHO = 30;
export let LARGO = 48;
export let ARCO = 7;                         // ancho de la portería
export let POSTE_IZQ = (ANCHO - ARCO) / 2;
export let POSTE_DER = (ANCHO + ARCO) / 2;
export let RADIO_AREA = 7;                   // área del portero (semicírculo)
/** Cambia las medidas (CANCHA_NORMAL o CANCHA_MITAD). */
export function usarCancha(m = CANCHA_NORMAL) {
    if (ANCHO === m.ancho && LARGO === m.largo) return;
    ANCHO = m.ancho; LARGO = m.largo; ARCO = m.arco; RADIO_AREA = m.area;
    POSTE_IZQ = (ANCHO - ARCO) / 2; POSTE_DER = (ANCHO + ARCO) / 2;
}
export const RADIO_JUGADOR = 0.55;
export const RADIO_BALON = 0.22;
export const ALTO_ARCO = 2.1;                // altura del travesaño

/**
 * Formaciones en fracciones (x del ancho, y desde la portería propia hacia la rival). El orden de
 * los lugares no cambia: 0 portero, 1 y 2 defensas, 3 medio, 4 y 5 delanteros (la IA usa el lugar).
 */
export const FORMACIONES = {
    '2-1-2': [
        { x: 0.5, y: 0.03 },
        { x: 0.27, y: 0.2 }, { x: 0.73, y: 0.2 },
        { x: 0.5, y: 0.36 },
        { x: 0.3, y: 0.54 }, { x: 0.7, y: 0.54 },
    ],
    '3-1-1': [
        { x: 0.5, y: 0.03 },
        { x: 0.22, y: 0.18 }, { x: 0.78, y: 0.18 },
        { x: 0.5, y: 0.22 },
        { x: 0.5, y: 0.4 }, { x: 0.5, y: 0.58 },
    ],
    '1-3-1': [
        { x: 0.5, y: 0.03 },
        { x: 0.5, y: 0.17 }, { x: 0.18, y: 0.37 },
        { x: 0.5, y: 0.37 },
        { x: 0.82, y: 0.37 }, { x: 0.5, y: 0.57 },
    ],
    '1-2-2': [
        { x: 0.5, y: 0.03 },
        { x: 0.5, y: 0.2 }, { x: 0.25, y: 0.4 },
        { x: 0.75, y: 0.4 },
        { x: 0.32, y: 0.6 }, { x: 0.68, y: 0.6 },
    ],
};

/** Nombre y descripción de cada formación (para elegirla antes del partido). */
export const NOMBRES_FORMACION = {
    '2-1-2': 'Equilibrada', '3-1-1': 'Defensiva', '1-3-1': 'Rombo', '1-2-2': 'Ofensiva',
};

/** La de siempre (2-1-2). */
export const FORMACION = FORMACIONES['2-1-2'];

/**
 * Formaciones de 7 (cancha azul del juego gacha): 0 portero, 1 y 2 defensas, 3 medio, 4 y 5 delanteros
 * y 6 el séptimo (otro medio adelantado; la IA lo trata como delantero).
 */
export const FORMACIONES_7 = {
    '2-2-2': [
        { x: 0.5, y: 0.03 },
        { x: 0.27, y: 0.19 }, { x: 0.73, y: 0.19 },
        { x: 0.3, y: 0.36 },
        { x: 0.3, y: 0.56 }, { x: 0.7, y: 0.56 },
        { x: 0.7, y: 0.36 },
    ],
};
export const FORMACION_7 = '2-2-2';

/**
 * Canchas del juego gacha (se eligen antes del partido): azul de 7 jugadores, verde (la de siempre) y
 * roja, de 6 en la cancha chica. `pasto` = colores de las franjas (null = los del clima).
 */
export const CANCHAS = Object.freeze({
    azul: Object.freeze({ id: 'azul', nombre: 'Azul', jugadores: 7, medidas: CANCHA_NORMAL, pasto: ['#1d4f91', '#245ca8'], detalle: '7 vs 7' }),
    verde: Object.freeze({ id: 'verde', nombre: 'Verde', jugadores: 6, medidas: CANCHA_NORMAL, pasto: null, detalle: '6 vs 6, la de siempre' }),
    roja: Object.freeze({ id: 'roja', nombre: 'Roja', jugadores: 6, medidas: CANCHA_MITAD, pasto: ['#9b2c2c', '#b23535'], detalle: '6 vs 6 en cancha chica' }),
});
export const canchaDe = (id) => CANCHAS[id] || CANCHAS.verde;

/** Formación del rival según el nivel (fija para que cada rival tenga su estilo). */
export const formacionRival = (nivel) => ['2-1-2', '2-1-2', '3-1-1', '1-3-1', '1-2-2', '2-1-2'][Math.max(0, Math.min(5, nivel || 0))];

/** Lugar en la formación de un jugador dentro de un partido. */
export const formacionDe = (partido, j) => {
    const f = partido.formacion?.[j.eq];
    return (FORMACIONES[f] || FORMACIONES_7[f] || FORMACION)[j.slot] || (FORMACIONES_7[FORMACION_7][j.slot]) || FORMACION[Math.min(j.slot, 5)];
};

/** Hacia dónde ataca cada equipo en y (-1 = arriba). */
export const sentido = (eq) => (eq === 0 ? -1 : 1);
export const yArcoRival = (eq) => (eq === 0 ? 0 : LARGO);
export const yArcoPropio = (eq) => (eq === 0 ? LARGO : 0);
export const centroArcoRival = (eq) => ({ x: ANCHO / 2, y: yArcoRival(eq) });
export const centroArcoPropio = (eq) => ({ x: ANCHO / 2, y: yArcoPropio(eq) });

/** Avance (en metros) hacia la portería rival al ir de `a` a `b`. */
export const avance = (eq, a, b) => (b.y - a.y) * sentido(eq);

/** Convierte una posición de formación (fracciones) a metros para un equipo. */
export function aMetros(eq, fx, fy) {
    return eq === 0
        ? { x: fx * ANCHO, y: LARGO - fy * LARGO }
        : { x: (1 - fx) * ANCHO, y: fy * LARGO };
}

export const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
export const limitar = (v, min, max) => Math.max(min, Math.min(max, v));

export function normalizar(x, y) {
    const m = Math.hypot(x, y);
    return m > 1e-6 ? { x: x / m, y: y / m } : { x: 0, y: 0 };
}

/** Distancia del punto p al segmento a–b y qué tan avanzado está sobre él (0..1). */
export function distSegmento(p, a, b) {
    const dx = b.x - a.x, dy = b.y - a.y;
    const l2 = dx * dx + dy * dy;
    const t = l2 ? limitar(((p.x - a.x) * dx + (p.y - a.y) * dy) / l2, 0, 1) : 0;
    return { d: Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy)), t };
}

/** ¿El punto está dentro del área del portero del equipo `eq`? */
export const enArea = (eq, p) => dist(p, centroArcoPropio(eq)) <= RADIO_AREA;

/** Mantiene un punto dentro de la cancha (con margen). */
export const dentro = (p, m = RADIO_JUGADOR) => ({ x: limitar(p.x, m, ANCHO - m), y: limitar(p.y, m, LARGO - m) });

/**
 * x donde cruzaría la línea de gol `yLinea` un balón en `p` con velocidad `v`, ignorando rebotes.
 * null si no va hacia esa línea.
 */
export function cruceLinea(p, v, yLinea) {
    if (Math.abs(v.y) < 1e-6 || Math.sign(yLinea - p.y) !== Math.sign(v.y)) return null;
    return p.x + v.x * ((yLinea - p.y) / v.y);
}

/** ¿Una x de cruce entra entre los postes? */
export const entrePostes = (x) => x !== null && x > POSTE_IZQ + RADIO_BALON && x < POSTE_DER - RADIO_BALON;
