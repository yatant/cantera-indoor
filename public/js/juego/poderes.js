// Copa Cantera: poderes de tiro. Cada jugador tiene el suyo (siempre el mismo, sale de su id) y se
// activa al cargar el tiro al máximo. Lógica pura (pruebas en scripts/juego.test.mjs).

/**
 * - velocidad: multiplica la velocidad del tiro.
 * - atajada: se suma a la probabilidad de que el portero ataje (negativo = más difícil).
 * - reaccion: segundos extra que tarda el portero en reaccionar.
 */
export const PODERES = {
    fuego: { nombre: 'Tiro de fuego', color: '#f97316', icono: 'fa-fire', velocidad: 1.12, atajada: -0.15, reaccion: 0 },
    chanfle: { nombre: 'Chanfle', color: '#22d3ee', icono: 'fa-rotate-right', velocidad: 1.02, atajada: -0.12, reaccion: 0.08 },
    rayo: { nombre: 'Rayo', color: '#facc15', icono: 'fa-bolt', velocidad: 1.06, atajada: -0.12, reaccion: 0.06 },
    fantasma: { nombre: 'Fantasma', color: '#c4b5fd', icono: 'fa-ghost', velocidad: 1.0, atajada: -0.14, reaccion: 0.2 },
    canon: { nombre: 'Cañonazo', color: '#ef4444', icono: 'fa-bomb', velocidad: 1.28, atajada: -0.06, reaccion: 0 },
    hielo: { nombre: 'Congelador', color: '#93c5fd', icono: 'fa-snowflake', velocidad: 1.04, atajada: -0.08, reaccion: 0.12 },
    gigante: { nombre: 'Balón gigante', color: '#f472b6', icono: 'fa-circle', velocidad: 0.94, atajada: -0.16, reaccion: 0.06 },
};

export const LISTA_PODERES = Object.keys(PODERES);

/** Congelado o electrocutado: de 1 a 5 segundos, al azar (igual para todos, portero incluido). */
export const DURACION_EFECTO = [1, 5];
/** Qué tanto más grande se ve (y pega) el Balón gigante. */
export const ESCALA_GIGANTE = 3;

/** Segundos de congelado o electrocutado para un número al azar 0..1. */
export const segundosEfecto = (r) => DURACION_EFECTO[0] + r * (DURACION_EFECTO[1] - DURACION_EFECTO[0]);

/** Poder fijo de un jugador según su id (el mismo en cada partido y en cada teléfono). */
export function poderDe(id) {
    let h = 2166136261;
    for (const c of String(id)) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
    return LISTA_PODERES[h % LISTA_PODERES.length];
}

/** Ángulo total que dobla el chanfle y en cuánto tiempo. */
export const CHANFLE = { angulo: 0.55, duracion: 0.65 };
/** Quiebres del rayo: cuándo (s) y cuánto gira (rad); al final vuelve a su dirección. */
export const RAYO = [[0.1, 0.34], [0.22, -0.68], [0.34, 0.34]];

/** Estado inicial del efecto de un tiro con poder; `lado` (±1) indica hacia dónde dobla el chanfle. */
export function nuevoEfecto(poder, lado = 1) {
    return { poder, t: 0, lado, quiebre: 0 };
}

/** Ajuste de la dirección inicial: el chanfle sale abierto para cerrarse hacia la portería. */
export function desvioInicial(efecto) {
    return efecto.poder === 'chanfle' ? -efecto.lado * CHANFLE.angulo / 2 : 0;
}

function girar(v, a) {
    const c = Math.cos(a), s = Math.sin(a);
    return { x: v.x * c - v.y * s, y: v.x * s + v.y * c };
}

/** Aplica el efecto del poder al balón durante `dt` (cambia vx/vy). */
export function aplicarEfecto(b, dt) {
    const e = b.efecto;
    if (!e) return;
    const antes = e.t;
    e.t += dt;
    if (e.poder === 'chanfle' && antes < CHANFLE.duracion) {
        const paso = Math.min(dt, CHANFLE.duracion - antes);
        const v = girar({ x: b.vx, y: b.vy }, e.lado * CHANFLE.angulo / CHANFLE.duracion * paso);
        b.vx = v.x; b.vy = v.y;
    } else if (e.poder === 'rayo') {
        while (e.quiebre < RAYO.length && e.t >= RAYO[e.quiebre][0]) {
            const v = girar({ x: b.vx, y: b.vy }, RAYO[e.quiebre][1] * e.lado);
            b.vx = v.x; b.vy = v.y;
            e.quiebre++;
        }
    }
}
