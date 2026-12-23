// Panel web: trabajo sin conexión. Firestore guarda las escrituras en la copia local del navegador y las
// sube solas al volver internet; aquí está lo que comparten la caja, los cobros y el marcador para no
// quedarse esperando al servidor. Igual que data/Conexion.kt en la app. Ver README → «Sin conexión».

// En las pruebas de Node no hay Vue: el estado queda como objeto normal
const reactive = globalThis.Vue?.reactive ?? ((o) => o);

/** Cuánto se espera al servidor antes de dar una escritura por «guardada sin conexión» (igual que la app). */
export const CONFIRMACION_MS = 4000;

/** Aviso fijo arriba de la página mientras no hay internet. Mismo texto que la app. */
export const TEXTO_SIN_CONEXION = 'Sin conexión. La caja y los cobros siguen funcionando y se suben solos al volver internet.';

/**
 * Espera la confirmación del servidor hasta [ms]. Regresa true si se confirmó y false si se quedó guardada
 * en el navegador (sin conexión: se subirá sola). Si el servidor la rechaza antes de [ms] lanza el error;
 * si la rechaza después (ya sin nadie esperando) llama a [alRechazar](error).
 */
export async function conConfirmacion(promesa, { ms = CONFIRMACION_MS, alRechazar = () => {} } = {}) {
    let tarde = false;
    const espera = new Promise((resolver) => setTimeout(() => { tarde = true; resolver(false); }, ms));
    const confirmada = promesa.then(() => true, (e) => { if (tarde) { alRechazar(e); return false; } throw e; });
    return Promise.race([confirmada, espera]);
}

/** ¿El error es de falta de conexión (se puede reintentar al volver internet)? */
export const esSinConexion = (e) => ['unavailable', 'deadline-exceeded'].includes(e?.code)
    || /offline|network|sin conexi/i.test(e?.message || '');

/** Estado de la conexión del navegador, compartido por el marco y las páginas. */
export const conexion = reactive({ enLinea: typeof navigator === 'undefined' ? true : navigator.onLine !== false });

const alVolver = new Set();
if (typeof window !== 'undefined') {
    window.addEventListener('online', () => { conexion.enLinea = true; [...alVolver].forEach(fn => { try { fn(); } catch { /* sigue */ } }); });
    window.addEventListener('offline', () => { conexion.enLinea = false; });
}

/** Llama a [fn] cada vez que regresa internet. Regresa la función para dejar de escuchar. */
export function alVolverConexion(fn) {
    alVolver.add(fn);
    return () => alVolver.delete(fn);
}
