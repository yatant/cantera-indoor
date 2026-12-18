// Token de sesión del juego gacha: `base64url(JSON) . base64url(HMAC-SHA256)`, firmado con el secreto
// SECRETO_TOKEN (wrangler secret). Usa WebCrypto, que existe en Workers y en Node ≥ 20 (pruebas).

const DURACION_MS = 90 * 24 * 60 * 60 * 1000;   // 90 días; al vencer, el juego vuelve a entrar con la llave
const codificador = new TextEncoder();

const aB64 = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const deB64 = (t) => Uint8Array.from(atob(t.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));

async function llaveHmac(secreto) {
    return crypto.subtle.importKey('raw', codificador.encode(secreto), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
}

/** Token firmado para `uid` (90 días; el del administrador dura menos, ver firmarTokenAdmin). */
export async function firmarToken(uid, secreto, ahora, duracion = DURACION_MS) {
    const cuerpo = aB64(codificador.encode(JSON.stringify({ uid, iat: ahora, exp: ahora + duracion })));
    const firma = await crypto.subtle.sign('HMAC', await llaveHmac(secreto), codificador.encode(cuerpo));
    return `${cuerpo}.${aB64(firma)}`;
}

/** uid del token si la firma es buena y no ha vencido; si no, null. */
export async function verificarToken(token, secreto, ahora) {
    if (typeof token !== 'string' || token.length > 600) return null;
    const [cuerpo, firma, ...resto] = token.split('.');
    if (!cuerpo || !firma || resto.length) return null;
    try {
        const ok = await crypto.subtle.verify('HMAC', await llaveHmac(secreto), deB64(firma), codificador.encode(cuerpo));
        if (!ok) return null;
        const datos = JSON.parse(new TextDecoder().decode(deB64(cuerpo)));
        if (typeof datos.uid !== 'string' || !(datos.exp > ahora)) return null;
        return datos.uid;
    } catch {
        return null;
    }
}

// ---------------------------------------------------------------- Administrador del juego

/** El token del administrador lleva uid «admin:<usuario>» y dura 12 horas. */
export const DURACION_ADMIN_MS = 12 * 60 * 60 * 1000;
export const PREFIJO_ADMIN = 'admin:';
export const firmarTokenAdmin = (usuario, secreto, ahora) => firmarToken(`${PREFIJO_ADMIN}${usuario}`, secreto, ahora, DURACION_ADMIN_MS);
export const esAdmin = (uid) => typeof uid === 'string' && uid.startsWith(PREFIJO_ADMIN);
