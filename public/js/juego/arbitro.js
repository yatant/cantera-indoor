// Copa Cantera: árbitro que se ve en la cancha. No juega (el balón y los jugadores lo atraviesan):
// sigue la jugada de lejos para no estorbar la vista y levanta la tarjeta cuando la saca. Solo lo
// mueve la pantalla (dibujo.js), así que también sale en la repetición y contra un amigo.
// Lógica pura (pruebas en scripts/juego.test.mjs).
import { ANCHO, LARGO, limitar } from './cancha.js';

export const VELOCIDAD_ARBITRO = 7;      // m/s
const DISTANCIA_LADO = 6;               // metros hacia un lado del balón
const DISTANCIA_ATRAS = 4;              // metros hacia el centro de la cancha

/**
 * A dónde quiere ir: a unos metros del balón, del lado de la pared lejana (si el balón está pegado
 * a esa pared, del lado cercano) y un poco hacia el centro, siempre dentro de la cancha.
 */
export function metaArbitro(balon) {
    const x = balon.x > DISTANCIA_LADO + 1.5 ? balon.x - DISTANCIA_LADO : balon.x + DISTANCIA_LADO;
    const y = balon.y + (balon.y < LARGO / 2 ? DISTANCIA_ATRAS : -DISTANCIA_ATRAS);
    return { x: limitar(x, 1.2, ANCHO - 1.2), y: limitar(y, 3, LARGO - 3) };
}

/** Árbitro al empezar: en el centro, del lado lejano. */
export const nuevoArbitro = () => ({ x: 6, y: LARGO / 2, vx: 0, vy: 0, carrera: 0, dir: -1 });

/** Mueve al árbitro `dt` segundos hacia su meta (sin pasarse); regresa el mismo objeto. */
export function moverArbitro(a, balon, dt) {
    const m = metaArbitro(balon);
    const dx = m.x - a.x, dy = m.y - a.y, d = Math.hypot(dx, dy);
    // Trota si está cerca de su lugar y corre si se le fue la jugada
    const v = d < 0.4 ? 0 : Math.min(VELOCIDAD_ARBITRO, 1.5 + d * 1.2);
    const paso = Math.min(d, v * dt);
    a.vx = d > 1e-6 ? dx / d * v : 0;
    a.vy = d > 1e-6 ? dy / d * v : 0;
    if (d > 1e-6) { a.x += dx / d * paso; a.y += dy / d * paso; }
    a.carrera += v * dt;
    if (Math.abs(a.vy) > 0.3) a.dir = Math.sign(-a.vy);
    return a;
}
