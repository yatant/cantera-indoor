// Escuchas de Firestore de la web pública (solo web pública y TV, sin espejo en la app).
//
// - Una sola escucha por conjunto de datos: abrir otra con la misma clave cierra la anterior,
//   así nunca quedan dos pidiendo lo mismo.
// - Con la pestaña oculta más de PAUSA_OCULTA_MS se cierran todas y al volver se reabren: un
//   teléfono con la web olvidada en una pestaña deja de recibir (y pagar) cada cambio de torneo.
//   Si vuelve antes de 30 min, Firestore solo cobra lo que cambió; los datos en pantalla no se borran.
// - Cuenta cuántos documentos llegan del servidor por sección, para medir lecturas con ?medir.
//
// Pruebas en scripts/escuchas.test.mjs.

/** Tiempo con la pestaña oculta antes de cerrar las escuchas. */
export const PAUSA_OCULTA_MS = 2 * 60 * 1000;

/**
 * Lecturas que cobra Firestore (aprox.) por una instantánea. Lo que sale de la copia local no cuesta.
 * - Documento suelto: 1 la primera vez que llega del servidor y cada vez que cambia (un aviso del
 *   servidor sin cambios, con includeMetadataChanges, no cuesta).
 * - Consulta: la primera vez del servidor, todos sus documentos (mínimo 1 aunque venga vacía);
 *   después, solo los que cambiaron.
 */
export function lecturasDe(snap, primeraDelServidor, cambioElDocumento = true) {
    if (!snap || snap.metadata?.fromCache) return 0;
    if (typeof snap.docChanges !== 'function') return primeraDelServidor || cambioElDocumento ? 1 : 0; // documento suelto
    if (primeraDelServidor) return Math.max(1, snap.size || 0);
    return snap.docChanges().length;
}

/** Suma lecturas por sección: { torneos: 4, jornada: 1, … } más el total. */
export function crearMedidor(inicial = {}) {
    const cuenta = { ...inicial };
    return {
        sumar(seccion, n) { if (n > 0) cuenta[seccion] = (cuenta[seccion] || 0) + n; },
        resumen() {
            const total = Object.values(cuenta).reduce((a, b) => a + b, 0);
            return { ...cuenta, total };
        },
        datos: () => ({ ...cuenta }),
    };
}

/**
 * Administra las escuchas abiertas.
 * `abrir()` crea la escucha y devuelve la función que la cierra (como onSnapshot u onValue).
 * `temporizador` se inyecta en las pruebas ({ poner, quitar }).
 */
export function crearEscuchas({ pausaMs = PAUSA_OCULTA_MS, temporizador } = {}) {
    const t = temporizador || { poner: (f, ms) => setTimeout(f, ms), quitar: (id) => clearTimeout(id) };
    const abiertas = new Map();   // clave → { abrir, cerrar }
    let pausadas = false;
    let pendiente = null;

    const cerrarUna = (e) => { try { e.cerrar?.(); } catch { /* ya cerrada */ } e.cerrar = null; };

    return {
        /** Abre (o reemplaza) la escucha de `clave`. Con la pestaña pausada solo la deja lista. */
        escuchar(clave, abrir) {
            const vieja = abiertas.get(clave);
            if (vieja) cerrarUna(vieja);
            const e = { abrir, cerrar: null };
            abiertas.set(clave, e);
            if (!pausadas) e.cerrar = abrir();
        },
        /** Cierra y olvida la escucha de `clave` (al salir de la sección que la usa). */
        cerrar(clave) {
            const e = abiertas.get(clave);
            if (e) { cerrarUna(e); abiertas.delete(clave); }
        },
        pausar() {
            if (pausadas) return;
            pausadas = true;
            abiertas.forEach(cerrarUna);
        },
        reanudar() {
            if (pendiente !== null) { t.quitar(pendiente); pendiente = null; }
            if (!pausadas) return;
            pausadas = false;
            abiertas.forEach(e => { if (!e.cerrar) e.cerrar = e.abrir(); });
        },
        /** Llamar en cada `visibilitychange`: oculta → pausa tras `pausaMs`; visible → reanuda ya. */
        visibilidad(oculta) {
            if (!oculta) { this.reanudar(); return; }
            if (pendiente !== null || pausadas) return;
            pendiente = t.poner(() => { pendiente = null; this.pausar(); }, pausaMs);
        },
        get pausadas() { return pausadas; },
        get claves() { return [...abiertas.keys()]; },
    };
}

/** «Actualizado hace un momento / hace 5 min / hace 2 h / el 3 dic» (null si no hay hora). */
export function textoActualizado(cuando, ahora) {
    if (!cuando) return null;
    const min = Math.floor((ahora - cuando) / 60000);
    if (min < 1) return 'Actualizado hace un momento';
    if (min < 60) return `Actualizado hace ${min} min`;
    const h = Math.floor(min / 60);
    if (h < 24) return `Actualizado hace ${h} h`;
    const f = new Date(cuando);
    return `Actualizado el ${f.getDate()} ${f.toLocaleDateString('es-MX', { month: 'short' }).replace('.', '')}`;
}
