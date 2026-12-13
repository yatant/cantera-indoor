// Juego gacha: llamadas al Worker de Cloudflare (rutas en gacha-worker/src/manejador.js). Cada llamada
// regresa { ok, status, datos }; sin conexión, status 0. Nunca lanza.
const LIMITE_MS = 12000;

export function crearServidor(base) {
    async function pedir(metodo, ruta, cuerpo, token) {
        const control = new AbortController();
        const tiempo = setTimeout(() => control.abort(), LIMITE_MS);
        try {
            const res = await fetch(base.replace(/\/+$/, '') + ruta, {
                method: metodo,
                headers: { ...(cuerpo ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
                body: cuerpo ? JSON.stringify(cuerpo) : undefined,
                signal: control.signal,
            });
            let datos = null;
            try { datos = await res.json(); } catch { /* sin cuerpo */ }
            return { ok: res.ok, status: res.status, datos };
        } catch {
            return { ok: false, status: 0, datos: null };
        } finally {
            clearTimeout(tiempo);
        }
    }
    return {
        crear: () => pedir('POST', '/cuenta/crear', {}),
        entrar: (llave, dispositivo) => pedir('POST', '/cuenta/entrar', { llave, dispositivo }),
        usuario: (token) => pedir('GET', '/usuario', null, token),
        sync: (token, version, datos) => pedir('POST', '/sync', { version, datos }, token),
        cambiarLlave: (token) => pedir('POST', '/cuenta/cambiar-llave', {}, token),
        estadoSobres: (token) => pedir('GET', '/sobre/estado', null, token),
        abrirSobre: (token, tipo, diamantes) => pedir('POST', '/sobre/abrir', { tipo, diamantes }, token),
        // Subasta del evento MVP (subasta.js)
        abrirSobreEvento: (token, tipo, diamantes) => pedir('POST', '/sobre/evento', { tipo, diamantes }, token),
        subasta: (token) => pedir('GET', '/subasta', null, token),
        // Catálogo de jugadores (lo sube el administrador; el gacha ya no lo saca de Firebase)
        versionCatalogo: () => pedir('GET', '/catalogo/version'),
        // Buzón: regalos del administrador
        buzon: (token) => pedir('GET', '/buzon', null, token),
        cobrarRegalo: (token, id) => pedir('POST', '/buzon/cobrar', { id }, token),
        catalogo: (version) => pedir('GET', `/catalogo?v=${encodeURIComponent(version)}`),
        // Fase 5
        resumen: (fecha, n) => pedir('GET', `/resumen/${fecha}/${n}`),
        club: (token) => pedir('GET', '/club', null, token),
        crearClub: (token, nombre) => pedir('POST', '/club/crear', { nombre }, token),
        unirseClub: (token, codigo) => pedir('POST', '/club/unirse', { codigo }, token),
        salirClub: (token) => pedir('POST', '/club/salir', {}, token),
        golpeJefe: (token, gano, goles) => pedir('POST', '/club/jefe', { gano, goles }, token),
        cobrarJefe: (token) => pedir('POST', '/club/jefe/cobrar', {}, token),
        guerra: (token) => pedir('GET', '/club/guerra', null, token),
        combateGuerra: (token, gano) => pedir('POST', '/club/guerra', { gano }, token),
        // Guerra de recursos (guerraRecursos.js): todos los clubes contra todos en un mapa de 100 posiciones
        guerraRecursos: (token) => pedir('GET', '/guerra-recursos', null, token),
        atacarPosicion: (token, posicion, cual) => pedir('POST', '/guerra-recursos/atacar', { posicion, cual }, token),
        cobrarGuerraRecursos: (token) => pedir('POST', '/guerra-recursos/cobrar', {}, token),
        mejorarStatGuerra: (token, stat) => pedir('POST', '/guerra-recursos/mejorar', { stat }, token),
        reforzarPosicion: (token, posicion, cual) => pedir('POST', '/guerra-recursos/reforzar', { posicion, cual }, token),
        comprarGuerra: (token, articulo, posicion) => pedir('POST', '/guerra-recursos/comprar', { articulo, posicion }, token),
    };
}

/** Mensaje en español para un error del servidor. */
export function mensajeError(r) {
    if (!r || r.status === 0) return 'Sin conexión. Revisa tu internet e inténtalo otra vez.';
    if (r.status === 404 && r.datos?.error === 'Llave no válida') return 'Llave no válida.';
    if (r.status === 429) return r.datos?.error || 'Demasiados intentos; espera un rato.';
    if (r.status >= 500) return 'El servidor no responde ahorita. Inténtalo más tarde.';
    return r.datos?.error || 'Algo salió mal. Inténtalo otra vez.';
}
