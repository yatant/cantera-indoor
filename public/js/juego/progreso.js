// Copa Cantera: los jugadores más elegidos suben de nivel y mejoran sus estadísticas. El nivel sale de
// cuántas veces lo ha elegido la gente (juego/elecciones, que el juego ya lee al abrir: no gasta
// lecturas ni escrituras nuevas). Lógica pura (pruebas en scripts/juego.test.mjs).
import { mediaDe } from './estadisticas.js';

/** Veces elegido desde las que se llega a cada nivel (nivel 1 = nadie lo ha elegido). */
export const UMBRALES = [0, 3, 8, 15, 30, 50, 80, 120, 180, 250];
export const NIVEL_MAXIMO = UMBRALES.length;
const STATS = ['tiro', 'velocidad', 'pase', 'defensa', 'control', 'porteria'];

/** Nivel (1..10) según las veces que lo han elegido. */
export function nivelPorElecciones(veces) {
    const v = Number.isFinite(veces) && veces > 0 ? veces : 0;
    let nivel = 1;
    UMBRALES.forEach((u, i) => { if (v >= u) nivel = i + 1; });
    return nivel;
}

/** Puntos que se suman a cada estadística en ese nivel (+0 en el 1, +9 en el 10). */
export const bonusDe = (nivel) => Math.max(0, Math.min(NIVEL_MAXIMO, nivel) - 1);

/** Cuánto le falta para el siguiente nivel: { nivel, siguiente, faltan, avance (0..1) } (siguiente null en el máximo). */
export function siguienteNivel(veces) {
    const v = Number.isFinite(veces) && veces > 0 ? veces : 0;
    const nivel = nivelPorElecciones(v);
    if (nivel >= NIVEL_MAXIMO) return { nivel, siguiente: null, faltan: 0, avance: 1 };
    const desde = UMBRALES[nivel - 1], hasta = UMBRALES[nivel];
    return { nivel, siguiente: nivel + 1, faltan: hasta - v, avance: (v - desde) / (hasta - desde) };
}

/**
 * Copia de los jugadores con su nivel y sus estadísticas subidas (+bonus, sin pasar de 99) y la media
 * recalculada. `elecciones` = { id: veces }.
 */
export function aplicarProgreso(jugadores, elecciones = {}) {
    return jugadores.map(j => {
        const nivel = nivelPorElecciones(elecciones[j.id] || 0);
        const bonus = bonusDe(nivel);
        if (!bonus) return { ...j, nivel, bonus: 0 };
        const s = Object.fromEntries(STATS.map(k => [k, Math.min(99, (j[k] || 0) + bonus)]));
        return { ...j, ...s, media: mediaDe(s), nivel, bonus };
    });
}
