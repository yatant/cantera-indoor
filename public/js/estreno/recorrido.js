/**
 * Cuentas del recorrido de /estreno: funciones puras (pruebas: scripts/estreno.test.mjs).
 * Cada parada tiene un tramo { ini, fin } de desplazamiento en el que el texto está fijo; entre el `fin` de
 * una y el `ini` de la siguiente, el balón vuela de una cancha a otra.
 */

export const limitar = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export const mezclar = (a, b, t) => a + (b - a) * t;
export const suave = (t) => t * t * (3 - 2 * t);

/** Avance del recorrido: entero = en la parada; con decimales = volando a la siguiente. */
export function avance(y, tramos) {
    for (let i = 0; i < tramos.length; i++) {
        if (y > tramos[i].fin) continue;
        if (y >= tramos[i].ini || i === 0) return i;
        const sale = tramos[i - 1].fin;
        return i - 1 + (y - sale) / Math.max(1, tramos[i].ini - sale);
    }
    return Math.max(0, tramos.length - 1);
}

/** Cuánto lleva recorrido de su tramo fijo (0 a 1): con eso la cámara gira despacio mientras se lee. */
export const enTramo = (y, { ini, fin }) => limitar((y - ini) / Math.max(1, fin - ini));

/** Altura del balón en el vuelo [t] de 0 a 1, con un tiro de [alto]. */
export const parabola = (t, alto) => 4 * alto * t * (1 - t);

/**
 * Distancia para que una caja de [medio] = [x, alto, z] (medias medidas; el alto completo) quepa en la parte
 * de pantalla que dejan [fx] y [fy], mirando desde el giro [az] y la elevación [el].
 */
export function distanciaPara([mx, alto, mz], { az, el, fov, aspecto, fx, fy }) {
    const tv = Math.tan(fov * Math.PI / 360), th = tv * aspecto;
    const ca = Math.cos(az), sa = Math.sin(az), ce = Math.cos(el), se = Math.sin(el);
    let d = 0;
    for (const x of [-mx, mx]) for (const y of [0, alto]) for (const z of [-mz, mz]) {
        const lado = x * ca - z * sa, fondo = x * sa + z * ca;
        const arriba = y * ce - fondo * se, cerca = y * se + fondo * ce;
        d = Math.max(d, cerca + Math.abs(lado) / (th * fx), cerca + Math.abs(arriba) / (tv * fy));
    }
    return d;
}

/** Brillo de una lámpara [t] segundos después de prenderla: parpadea como las de un estadio y se queda fija. */
export function parpadeo(t) {
    if (t <= 0) return 0;
    if (t < 0.07) return 0.8;
    if (t < 0.15) return 0.08;
    if (t < 0.22) return 0.6;
    if (t < 0.32) return 0.2;
    return limitar(0.55 + (t - 0.32) * 1.1);
}
