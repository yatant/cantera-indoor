// Panel web: qué secciones caben en la barra de arriba (escritorio); las demás van al menú «Más» (marco.js).
// Sin dependencias para poder probarlo en Node (scripts/barra-secciones.test.mjs).

const HUECO_TABS = 4, RELLENO_TABS = 8;  // gap y padding (4 px por lado) de .tabs en admin.css

/**
 * Cuántas secciones caben en [ancho] px, sabiendo el ancho de cada una ([anchos]) y el del botón «Más».
 * La sección abierta ([activa], índice o -1) siempre cuenta como visible. Infinity = caben todas.
 */
export function cuantasCaben(anchos, activa, ancho, anchoMas) {
    const total = (ws) => RELLENO_TABS + ws.reduce((a, w) => a + w, 0) + HUECO_TABS * Math.max(ws.length - 1, 0);
    if (total(anchos) <= ancho) return Infinity;
    let usado = RELLENO_TABS + anchoMas + (activa >= 0 ? anchos[activa] + HUECO_TABS : 0);
    let n = 0;
    for (let i = 0; i < anchos.length; i++) {
        if (i === activa) continue;
        if (usado + anchos[i] + HUECO_TABS > ancho) break;
        usado += anchos[i] + HUECO_TABS;
        n++;
    }
    return n + (activa >= 0 ? 1 : 0);
}

/** Las [n] secciones que se ven en la barra, en su orden; la abierta ([seccion]) siempre está. */
export function cabenSecciones(secciones, seccion, n) {
    if (n >= secciones.length) return secciones;
    const activa = secciones.find(x => x.id === seccion);
    const otras = secciones.filter(x => x !== activa).slice(0, activa ? n - 1 : n);
    return secciones.filter(x => x === activa || otras.includes(x));
}
