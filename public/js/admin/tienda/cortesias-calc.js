// Cortesías: producto que sale de la tienda sin cobrarse (p. ej. lo que toma el jefe) con el PIN de un admin.
// Funciones puras, sin Firebase. Espejo de data/Cortesias.kt en la app (mismos casos de prueba en
// scripts/cortesias.test.mjs y CortesiasTest.kt): si cambias uno, cambia el otro. Ver POS.md → «Cortesías».

/** PBKDF2-HMAC-SHA256: lo mismo calcula la app con PBKDF2WithHmacSHA256. */
export const ITERACIONES_PIN = 100_000;
/** Intentos fallidos seguidos antes de bloquear el PIN un rato en ese dispositivo. */
export const INTENTOS_MAX = 5;
export const BLOQUEO_MS = 60_000;

/** El PIN son de 4 a 6 dígitos. */
export const pinValido = (pin) => /^[0-9]{4,6}$/.test(String(pin ?? ''));

/** Error al crear o cambiar el PIN; '' si está bien. */
export function errorPinNuevo(pin, confirmacion) {
    if (!pinValido(pin)) return 'El PIN debe tener de 4 a 6 números.';
    if (pin !== confirmacion) return 'Los PIN no coinciden.';
    if (/^(\d)\1+$/.test(pin) || '0123456789'.includes(pin) || '9876543210'.includes(pin)) return 'Elige un PIN menos obvio (no 1234 ni 0000).';
    return '';
}

const aHex = (bytes) => [...new Uint8Array(bytes)].map(b => b.toString(16).padStart(2, '0')).join('');
const deHex = (hex) => new Uint8Array((hex.match(/../g) || []).map(h => parseInt(h, 16)));

/** Sal nueva: 16 bytes al azar en hexadecimal (32 caracteres). */
export function nuevaSal() {
    const b = new Uint8Array(16);
    crypto.getRandomValues(b);
    return aHex(b);
}

/** Hash del PIN (64 caracteres hexadecimales). [sal] en hexadecimal. */
export async function hashPin(pin, sal, iteraciones = ITERACIONES_PIN) {
    const clave = await crypto.subtle.importKey('raw', new TextEncoder().encode(String(pin)), 'PBKDF2', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: deHex(sal), iterations: iteraciones }, clave, 256);
    return aHex(bits);
}

/** Documento `pos_pines/{uid}` de un admin con su PIN nuevo (sin `actualizado`, que pone el servidor). */
export async function datosPin(pin, nombre) {
    const sal = nuevaSal();
    return { nombre, sal, hash: await hashPin(pin, sal), iteraciones: ITERACIONES_PIN };
}

/** true si [pin] es el del admin [guardado] ({ sal, hash, iteraciones }). */
export async function verificarPin(pin, guardado) {
    if (!pinValido(pin) || !guardado?.sal || !guardado?.hash) return false;
    return (await hashPin(pin, guardado.sal, guardado.iteraciones || ITERACIONES_PIN)) === guardado.hash;
}

/**
 * Intentos fallidos del PIN en este dispositivo: tras [INTENTOS_MAX] seguidos se bloquea [BLOQUEO_MS].
 * Estado: { fallos, bloqueadoHasta } (ms). Un acierto lo reinicia.
 */
export const intentosIniciales = () => ({ fallos: 0, bloqueadoHasta: 0 });
export const segundosBloqueo = (e, ahora) => Math.max(0, Math.ceil((e.bloqueadoHasta - ahora) / 1000));
export function registrarFallo(e, ahora) {
    const fallos = e.fallos + 1;
    return fallos >= INTENTOS_MAX ? { fallos: 0, bloqueadoHasta: ahora + BLOQUEO_MS } : { fallos, bloqueadoHasta: e.bloqueadoHasta };
}

/** Admins que pueden autorizar: los que tienen PIN, por nombre. [pines]: documentos de `pos_pines` con su id. */
export const autorizadores = (pines) => (pines || []).filter(p => p.hash && p.sal)
    .sort((a, b) => (a.nombre || '').localeCompare(b.nombre || '', 'es'));

/** Texto para la bitácora: "2 Coca 600, 1 Papas · costo $36.00 · autorizó Antonio · Motivo: …". */
export function detalleCortesia(items, costoCent, autorizoNombre, motivo, dinero) {
    const lista = items.map(i => `${i.cantidad} ${i.nombre}`).join(', ');
    const m = (motivo || '').trim();
    return `${lista} · costo ${dinero(costoCent)} · autorizó ${autorizoNombre}${m ? ' · Motivo: ' + m : ''}`;
}

/**
 * Cortesías de un turno para el corte (las canceladas no cuentan). No tocan el efectivo: solo se informan.
 * Igual que CorteCaja.calcular en la app (campos `cortesias`, `cortesiasUnidades`, `cortesiasCostoCent`).
 */
export function cortesiasDelTurno(ventas) {
    const l = (ventas || []).filter(v => v.metodo === 'cortesia' && v.estado === 'ok');
    return {
        cortesias: l.length,
        cortesiasUnidades: l.reduce((t, v) => t + (v.unidades || 0), 0),
        cortesiasCostoCent: l.reduce((t, v) => t + (v.costoCent || 0), 0),
    };
}
