// Contraseña del administrador del juego: nunca se guarda en texto. En Cloudflare vive solo su huella
// PBKDF2-SHA256 con sal (secreto ADMIN_HASH), con el formato `pbkdf2-sha256$<iteraciones>$<sal>$<huella>`
// (sal y huella en base64url). La huella se genera con `node gacha-worker/huella-admin.mjs`.

// 20,000 cabe en los 10 ms de CPU por petición del plan gratis de Workers (100,000 tarda ~50 ms); con el
// tope de 5 intentos por hora del login y la huella guardada como secreto es suficiente.
const ITERACIONES = 20000;
const MAXIMO = 100000;        // el máximo que acepta PBKDF2 en Workers
const codificador = new TextEncoder();
const aB64 = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const deB64 = (t) => Uint8Array.from(atob(t.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));

async function derivar(password, sal, iteraciones) {
    const base = await crypto.subtle.importKey('raw', codificador.encode(password), 'PBKDF2', false, ['deriveBits']);
    return new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: sal, iterations: iteraciones }, base, 256));
}

/** Huella nueva (con sal al azar) para guardarla como secreto. */
export async function huellaClave(password, iteraciones = ITERACIONES) {
    const sal = crypto.getRandomValues(new Uint8Array(16));
    return `pbkdf2-sha256$${iteraciones}$${aB64(sal)}$${aB64(await derivar(password, sal, iteraciones))}`;
}

/** ¿La contraseña corresponde a la huella? Compara en tiempo constante. */
export async function claveCorrecta(password, huella) {
    if (typeof password !== 'string' || !password || password.length > 200 || typeof huella !== 'string') return false;
    const [tipo, it, salB64, esperadaB64, ...resto] = huella.split('$');
    const iteraciones = Number(it);
    if (tipo !== 'pbkdf2-sha256' || resto.length || !Number.isInteger(iteraciones) || iteraciones < 1000 || iteraciones > MAXIMO) return false;
    try {
        const esperada = deB64(esperadaB64);
        const real = await derivar(password, deB64(salB64), iteraciones);
        if (real.length !== esperada.length) return false;
        let dif = 0;
        for (let i = 0; i < real.length; i++) dif |= real[i] ^ esperada[i];
        return dif === 0;
    } catch {
        return false;
    }
}
