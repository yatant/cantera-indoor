// Versión de los datos de la liga en Realtime Database (versiones/{clave}), para no volver a pagar en Firestore
// lo que no cambió. Pruebas en scripts/versiones.test.mjs. El panel y la app suben la versión al guardar
// (subirVersiones aquí ↔ Versiones.kt).
//
// - Cada vez que el panel o la app guardan un torneo o una jornada, ponen versiones/{clave} = hora del servidor.
// - La web pública y la TV escuchan esa versión (Realtime Database no cobra por lectura: unos bytes). Si es la
//   misma que tenían cuando descargaron los datos, los toman de la copia local de Firestore: 0 lecturas, sin
//   importar cuántas veces se recargue la página ni cuánto tiempo pase.
// - Si cambió (o no hay copia, o la copia es más vieja que MAX_COPIA_MS), abren la escucha de Firestore; y si
//   cambia con la escucha abierta, la vuelven a abrir: así el primer dato del servidor es posterior al cambio y
//   la versión que se guarda nunca es más nueva que los datos de la copia.

/** Claves de versiones/{clave}. */
export const VERSION_TORNEOS = 'torneos';
export const VERSION_JORNADAS = 'jornadas';
export const CLAVES_VERSION = [VERSION_TORNEOS, VERSION_JORNADAS];

/** Por si algún guardado no subió la versión (p. ej. una app vieja): pasado este tiempo se pide al servidor. */
export const MAX_COPIA_MS = 24 * 60 * 60 * 1000;
/** Si la versión no contesta en este tiempo, se abre Firestore como siempre. */
export const ESPERA_VERSION_MS = 3000;

/**
 * 'copia' si la copia local sigue al día con la versión [remota]; si no, 'servidor'.
 * [guardada]: { v, t } de la última vez que llegaron datos del servidor con esa versión.
 */
export function decidir({ remota, guardada, ahora, maxMs = MAX_COPIA_MS }) {
    if (remota === null || remota === undefined) return 'servidor';   // nadie ha subido versión todavía
    if (!guardada || guardada.v !== remota) return 'servidor';
    if (!(typeof guardada.t === 'number' && ahora - guardada.t >= 0 && ahora - guardada.t < maxMs)) return 'servidor';
    return 'copia';
}

/** Lee y escribe { v, t } por clave en localStorage (o en el almacén que se pase, para las pruebas). */
export function almacenVersiones(prefijo, almacen = globalThis.localStorage) {
    const k = (clave) => `${prefijo}:${clave}`;
    return {
        leer(clave) { try { return JSON.parse(almacen?.getItem(k(clave)) || 'null'); } catch { return null; } },
        escribir(clave, valor) { try { almacen?.setItem(k(clave), JSON.stringify(valor)); } catch { /* sin almacenamiento */ } },
    };
}

/**
 * Escucha unos datos de Firestore pagando solo cuando cambian. Regresa la función que lo cierra todo.
 * - suscribirVersion(cb, alFallar): escucha versiones/{clave} en Realtime Database; regresa cómo dejar de escuchar.
 * - clave: dónde se guarda la versión de ESTOS datos (p. ej. 'torneos' o 'jornada:2026-W51_f7').
 * - abrir(alServidor): abre la escucha de Firestore; debe llamar alServidor() con la primera instantánea que
 *   no venga de la copia local. Regresa cómo cerrarla.
 * - desdeCopia(): pinta desde la copia local; resuelve true si había datos (si no, se pide al servidor).
 */
export function escucharConVersion({
    suscribirVersion, clave, guardado, abrir, desdeCopia, maxMs = MAX_COPIA_MS, ahora = () => Date.now(),
    esperaMs = ESPERA_VERSION_MS, temporizador = { poner: (f, ms) => setTimeout(f, ms), quitar: (id) => clearTimeout(id) },
}) {
    let version, versionAbierta, cerrarFs = null, abierta = false, copiaPedida = false, cerrado = false;
    // Si la versión no llega (sin Realtime Database o con error), se trabaja como antes: escucha de Firestore
    let espera = temporizador.poner(() => { espera = null; if (!abierta && !copiaPedida) abrirServidor(); }, esperaMs);
    const sinEspera = () => { if (espera !== null) { temporizador.quitar(espera); espera = null; } };
    const abrirServidor = () => {
        if (cerrado) return;
        const v = version;
        versionAbierta = v;
        try { cerrarFs?.(); } catch { /* ya cerrada */ }
        let primera = true;
        cerrarFs = abrir(() => {
            if (!primera || cerrado) return;
            primera = false;
            if (v !== null && v !== undefined) guardado.escribir(clave, { v, t: ahora() });
        });
        abierta = true;
    };
    const quitarVersion = suscribirVersion((v) => {
        if (cerrado) return;
        sinEspera();
        version = v ?? null;
        if (abierta) {
            // Cambió con la escucha abierta: se reabre (Firestore solo cobra lo que cambió) para guardar
            // la versión nueva hasta que lleguen los datos posteriores al cambio
            if (version !== versionAbierta) abrirServidor();
            return;
        }
        if (decidir({ remota: version, guardada: guardado.leer(clave), ahora: ahora(), maxMs }) === 'servidor') { abrirServidor(); return; }
        if (copiaPedida) return;
        copiaPedida = true;
        Promise.resolve().then(desdeCopia).then(
            (hay) => { if (!hay && !abierta) abrirServidor(); },
            () => { if (!abierta) abrirServidor(); },
        );
    }, () => { sinEspera(); if (!abierta) abrirServidor(); });
    return () => {
        cerrado = true;
        sinEspera();
        try { quitarVersion?.(); } catch { /* ya cerrada */ }
        try { cerrarFs?.(); } catch { /* ya cerrada */ }
    };
}

/**
 * Sube versiones/{clave} = hora del servidor (después de guardar en Firestore). No espera ni falla: sin
 * conexión Realtime Database la manda al volver, y lo peor es que la web tarde hasta MAX_COPIA_MS en ver el
 * cambio. [poner](clave) escribe una y regresa una promesa.
 */
export function subirVersiones(poner, ...claves) {
    for (const c of new Set(claves)) {
        Promise.resolve().then(() => poner(c)).catch(e => console.warn(`Versión ${c}:`, e));
    }
}
