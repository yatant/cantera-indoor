// Juego gacha: subasta del evento MVP. Mientras corre un evento MVP hay sobres del evento (×1 a 100 y ×10 a
// 1,000 diamantes): dan cartas normales y, además, fragmentos del MVP, de modo que con 150 a 180 cartas
// (el Worker sortea el número de cada cuenta al abrir el primero) se juntan los que pide para reclutarlo.
// Al mismo tiempo es una subasta: quien abra más cartas queda más arriba y, al terminar el evento, cada lugar
// recibe su premio en el buzón… si abrió el mínimo de cartas de ese lugar; si no, recibe el premio del mejor
// lugar cuyo mínimo sí cumple. Lógica pura: la usan el juego y el Worker (pruebas en scripts/gacha.test.mjs).

/** Sobres del evento: mismas cartas que los normales (comparten la garantía), mucho más caros. */
export const SOBRE_EVENTO = { uno: { cartas: 1, diamantes: 100 }, diez: { cartas: 10, diamantes: 1000 } };

/** Cartas del evento con las que se juntan los fragmentos para reclutar al MVP (el Worker sortea uno por cuenta). */
export const OBJETIVO_CARTAS = { min: 150, max: 180 };

/**
 * Premios por lugar: `parte` de los fragmentos que pide el MVP para reclutarlo (1 = el MVP completo) y diamantes.
 * `minimo` son las cartas del evento que hay que haber abierto para cobrar ese lugar.
 */
export const PREMIOS_SUBASTA = [
    { desde: 1, hasta: 1, minimo: 180, parte: 1, diamantes: 5000 },
    { desde: 2, hasta: 3, minimo: 150, parte: 0.75, diamantes: 0 },
    { desde: 4, hasta: 10, minimo: 100, parte: 0.5, diamantes: 0 },
    { desde: 11, hasta: 50, minimo: 50, parte: 0.25, diamantes: 0 },
    { desde: 51, hasta: Infinity, minimo: 10, parte: 0.1, diamantes: 0 },
];

/** Cuántos de la subasta se muestran en la tabla. */
export const TOP_SUBASTA = 50;

/** El objetivo de cartas de una cuenta (150 a 180), con `azar()` entre 0 y 1. */
export const sortearObjetivo = (azar) => OBJETIVO_CARTAS.min + Math.floor(azar() * (OBJETIVO_CARTAS.max - OBJETIVO_CARTAS.min + 1));

/** Fragmentos del MVP que llevan dadas `cartas` cartas del evento (al llegar al objetivo, los de reclutarlo). */
export const fragmentosMvpPorCartas = (cartas, reclutar, objetivo) => (objetivo > 0 ? Math.floor((reclutar * cartas) / objetivo) : 0);

/** Texto del rango de un premio: «1.º», «2.º–3.º», «51.º en adelante». */
export const textoLugares = (p) => (p.hasta === Infinity ? `${p.desde}.º en adelante` : p.desde === p.hasta ? `${p.desde}.º` : `${p.desde}.º–${p.hasta}.º`);

/** Fragmentos de un premio para un MVP que pide `reclutar` para reclutarlo. */
export const fragmentosPremio = (p, reclutar) => Math.ceil(p.parte * reclutar);

/**
 * Premio de quien quedó en `lugar` con `cartas` abiertas: el de su lugar si cumple el mínimo; si no, el del
 * mejor lugar (más abajo) cuyo mínimo sí cumple. `{ fila, fragmentos, diamantes, bajo }` o null si no llegó a ninguno.
 * `bajo` dice si recibió el premio de un lugar peor que el suyo por no cumplir el mínimo.
 */
export function premioSubasta(lugar, cartas, reclutar) {
    if (!(lugar >= 1) || !(cartas > 0)) return null;
    const suyo = PREMIOS_SUBASTA.findIndex(p => lugar >= p.desde && lugar <= p.hasta);
    for (let i = suyo; i >= 0 && i < PREMIOS_SUBASTA.length; i++) {
        const p = PREMIOS_SUBASTA[i];
        if (cartas >= p.minimo) return { fila: p, fragmentos: fragmentosPremio(p, reclutar), diamantes: p.diamantes, bajo: i !== suyo };
    }
    return null;
}

/** Orden de la subasta: más cartas primero; con las mismas, quien llegó antes. Pone `lugar` (1, 2, 3…). */
export function ordenarSubasta(filas = []) {
    return [...filas].sort((a, b) => b.cartas - a.cartas || a.actualizado - b.actualizado || String(a.uid).localeCompare(String(b.uid)))
        .map((f, i) => ({ ...f, lugar: i + 1 }));
}

/**
 * Lo que falta para un premio mejor estando en `lugar` con `cartas`: el siguiente mínimo que no cumple dentro
 * de lo que su lugar permite (`{ minimo, faltan }`), o null si ya cobra el premio de su lugar.
 */
export function siguienteMinimo(lugar, cartas) {
    const suyo = PREMIOS_SUBASTA.find(p => lugar >= p.desde && lugar <= p.hasta);
    if (!suyo || cartas >= suyo.minimo) return null;
    return { minimo: suyo.minimo, faltan: suyo.minimo - cartas };
}
