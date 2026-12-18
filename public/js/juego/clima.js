// Copa Cantera: clima de cada partido. Sale de la semilla del partido (el mismo partido siempre
// tiene el mismo clima, también en el reto del día y contra un amigo en otro teléfono) y cambia
// un poco la física: con lluvia el balón resbala y rueda más; con nieve se frena y todos van un
// poco más lento. La pantalla (dibujo.js) pinta gotas, charcos, copos o el cielo del atardecer.
// Lógica pura (pruebas en scripts/juego.test.mjs).

/**
 * - rodar: multiplica el frenado del balón cuando va por el piso (< 1 rueda más).
 * - bote: cuánto rebota el balón al caer (0.4 normal).
 * - velocidad: multiplica la velocidad de los jugadores.
 * - peso: qué tan seguido sale (de cada 100 partidos).
 */
export const CLIMAS = {
    despejado: { nombre: 'Noche despejada', icono: 'fa-moon', detalle: 'Cancha perfecta', rodar: 1, bote: 0.4, velocidad: 1, peso: 50 },
    lluvia: { nombre: 'Lluvia', icono: 'fa-cloud-showers-heavy', detalle: 'El balón resbala y rueda más', rodar: 0.75, bote: 0.3, velocidad: 1, peso: 20 },
    nieve: { nombre: 'Nieve', icono: 'fa-snowflake', detalle: 'El balón se frena y todos van un poco más lento', rodar: 1.35, bote: 0.25, velocidad: 0.95, peso: 15 },
    atardecer: { nombre: 'Atardecer', icono: 'fa-cloud-sun', detalle: 'Sombras largas y cielo naranja', rodar: 1, bote: 0.4, velocidad: 1, peso: 15 },
};
export const LISTA_CLIMAS = Object.keys(CLIMAS);

/** Clima de un partido según su semilla (número): siempre el mismo para la misma semilla. */
export function climaDe(semilla) {
    let h = (Number(semilla) >>> 0) ^ 0x5bd1e995;
    h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) >>> 0;
    h = Math.imul(h ^ (h >>> 12), 0x297a2d39) >>> 0;
    h = (h ^ (h >>> 15)) >>> 0;
    const total = LISTA_CLIMAS.reduce((t, k) => t + CLIMAS[k].peso, 0);
    let r = h % total;
    for (const k of LISTA_CLIMAS) {
        if (r < CLIMAS[k].peso) return k;
        r -= CLIMAS[k].peso;
    }
    return 'despejado';
}

/** Datos del clima (si no existe, el despejado). */
export const datosClima = (clima) => CLIMAS[clima] || CLIMAS.despejado;
