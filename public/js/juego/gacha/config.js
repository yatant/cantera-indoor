// Juego gacha: dirección del Worker de Cloudflare (gacha-worker/). Mientras esté vacía, el juego se ve
// exactamente como antes (sin pantalla de entrada ni botón del gacha).
export const API_GACHA = 'https://copa-gacha.copa-gacha-worker.workers.dev';

const LOCAL = typeof location !== 'undefined' && ['localhost', '127.0.0.1'].includes(location.hostname);

/**
 * Dirección que usa el juego. Solo en localhost se puede cambiar con `?gacha=http://localhost:8787`
 * (se recuerda en el teléfono) para probar con el servidor local; `?gacha=no` lo apaga (juego como antes)
 * y `?gacha=nube` vuelve a la dirección publicada.
 */
export function urlApi() {
    if (!LOCAL) return API_GACHA;
    try {
        const p = new URLSearchParams(location.search).get('gacha');
        if (p === 'nube') localStorage.removeItem('copaGachaApi');
        else if (p) localStorage.setItem('copaGachaApi', p);
        const guardada = localStorage.getItem('copaGachaApi');
        return guardada === 'no' ? '' : guardada || API_GACHA;
    } catch { return API_GACHA; }
}
