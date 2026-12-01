// Copa Cantera: festejo de cada jugador al anotar (siempre el mismo para el mismo jugador: sale de
// su id). La pantalla (dibujo.js) lo anima mientras dura el festejo del gol.
// Lógica pura (pruebas en scripts/juego.test.mjs).

export const FESTEJOS = {
    avion: 'El avión',            // brazos abiertos, se inclina de un lado a otro
    rodillas: 'De rodillas',      // se desliza de rodillas con los brazos arriba
    voltereta: 'Voltereta',       // mortal hacia atrás
    baile: 'El bailecito',        // brinca de un lado a otro
};
export const LISTA_FESTEJOS = Object.keys(FESTEJOS);

/** Festejo fijo de un jugador según su id (o su nombre si no trae id). */
export function festejoDe(id) {
    let h = 0x811c9dc5;
    for (const c of String(id ?? '')) h = Math.imul(h ^ c.charCodeAt(0), 0x01000193) >>> 0;
    h ^= h >>> 11;
    return LISTA_FESTEJOS[(h >>> 0) % LISTA_FESTEJOS.length];
}

/**
 * Pose del festejo `tipo` a los `t` segundos (y si todavía corre): giro (rad), alzado (m), lado
 * (1 o -1 si cambia de lado), escala vertical, si lleva los brazos arriba y si los pies van quietos
 * aunque se mueva (de rodillas se desliza; en los demás, al correr mueve los pies).
 */
export function poseFestejo(tipo, t, corriendo) {
    return { piesQuietos: tipo === 'rodillas', ...poseSinPies(tipo, t, corriendo) };
}

function poseSinPies(tipo, t, corriendo) {
    if (tipo === 'avion') return { giro: Math.sin(t * 5) * 0.35, alzado: 0, cambiaLado: false, escalaY: 1, brazos: true };
    if (tipo === 'rodillas') {
        return corriendo
            ? { giro: -0.45, alzado: 0, cambiaLado: false, escalaY: 0.78, brazos: true }
            : { giro: 0, alzado: 0, cambiaLado: false, escalaY: 0.8, brazos: true };
    }
    if (tipo === 'voltereta') {
        // Cada 1.3 s una vuelta completa en el aire que dura medio segundo
        const f = (t % 1.3) / 0.5;
        if (f >= 1) return { giro: 0, alzado: 0, cambiaLado: false, escalaY: 1, brazos: true };
        return { giro: -f * Math.PI * 2, alzado: Math.sin(f * Math.PI) * 0.9, cambiaLado: false, escalaY: 1, brazos: false };
    }
    // Bailecito: brinca y cambia de lado cada cuarto de segundo
    return { giro: Math.sin(t * 12.6) * 0.12, alzado: Math.abs(Math.sin(t * 12.6)) * 0.22, cambiaLado: Math.floor(t * 4) % 2 === 1, escalaY: 1, brazos: Math.floor(t * 4) % 2 === 0 };
}
