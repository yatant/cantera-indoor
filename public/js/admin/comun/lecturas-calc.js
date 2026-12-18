// Cuántas lecturas cobra Firestore (aprox.) por cada respuesta. Lógica pura, sin Firebase.
// Espejo de domain/Lecturas.kt de la app Android (mismos casos en scripts/lecturas.test.mjs y LecturasTest.kt).
//
// Reglas:
// - Lo que sale de la copia local no cuesta.
// - Un documento suelto cuesta 1 cada vez que llega del servidor.
// - Una consulta cuesta todos sus documentos (mínimo 1 aunque venga vacía) la primera vez que llega del
//   servidor, o la primera después de verse de la copia local (al reabrir); luego, solo los que cambiaron.
//   Si se reabre antes de 30 min Firestore cobra solo lo que cambió: la cuenta es una cota superior.

/**
 * @param {object} r
 * @param {boolean} r.desdeCache          la respuesta viene de la copia local
 * @param {boolean} r.esConsulta          consulta (varios documentos) o documento suelto
 * @param {boolean|null} r.anteriorDesdeCache  la respuesta anterior de esta escucha venía de la copia local (null = es la primera)
 * @param {number} r.tamano               documentos de la consulta
 * @param {number} r.cambios              documentos que cambiaron desde la respuesta anterior
 */
export function lecturasDe({ desdeCache, esConsulta, anteriorDesdeCache = null, tamano = 0, cambios = 0 }) {
    if (desdeCache) return 0;
    if (!esConsulta) return 1;
    if (anteriorDesdeCache === null || anteriorDesdeCache) return Math.max(1, tamano);
    return cambios;
}

/** Suma por módulo: { tienda: 40, cobros: 3, total: 43 }. */
export function crearMedidor(inicial = {}) {
    const cuenta = { ...inicial };
    return {
        sumar(modulo, n) { if (n > 0) cuenta[modulo] = (cuenta[modulo] || 0) + n; },
        resumen() { return { ...cuenta, total: Object.values(cuenta).reduce((a, b) => a + b, 0) }; },
        datos: () => ({ ...cuenta }),
    };
}

/** Módulo del panel por la dirección: /admin/tienda/caja → «tienda»; /admin/ → «inicio». */
export function moduloDeRuta(ruta) {
    const m = /^\/admin\/([a-z]+)/.exec(ruta || '');
    return m ? m[1] : 'inicio';
}
