/**
 * Contacto del negocio: el WhatsApp que sale en el botón flotante, el pie y «Renta tu cancha» de la web
 * pública. Lo cambia el admin en Cuenta → WhatsApp del negocio (app y panel web). Funciones puras, espejo
 * de data/Contacto.kt (pruebas: scripts/contacto.test.mjs ↔ ContactoTest.kt).
 *
 * Un solo documento, `publico/contacto` (`whatsapp`, `actualizado`, `actualizadoPor`): la web pública lo
 * lee a lo más una vez cada VIGENCIA_CONTACTO_MS por visitante (lo guarda en el navegador).
 */

export const RUTA_CONTACTO = ['publico', 'contacto'];
/** Cada cuánto la web pública vuelve a pedir el contacto al servidor. */
export const VIGENCIA_CONTACTO_MS = 6 * 60 * 60 * 1000;
/** Lada de México para wa.me. */
export const LADA = '52';

/**
 * Los 10 dígitos de un teléfono de México escrito como sea ("627 123 4567", "+52 1 627…", "(627) 123-45-67"),
 * o '' si no son 10 dígitos.
 */
export function limpiarTelefono(texto) {
    let d = String(texto || '').replace(/\D/g, '');
    if (d.length === 13 && d.startsWith('521')) d = d.slice(3);
    else if (d.length === 12 && d.startsWith('52')) d = d.slice(2);
    return /^\d{10}$/.test(d) ? d : '';
}

/** Error al guardar [texto] como WhatsApp, o null si está bien. Vacío se vale: quita el WhatsApp de la web. */
export function errorTelefono(texto) {
    if (!String(texto || '').trim()) return null;
    return limpiarTelefono(texto) ? null : 'Escribe el número a 10 dígitos, por ejemplo 627 123 4567.';
}

/** Contacto limpio desde Firestore: `{ whatsapp }` con 10 dígitos o ''. */
export function contactoDe(datos) {
    const w = typeof datos?.whatsapp === 'string' ? datos.whatsapp : '';
    return { whatsapp: /^\d{10}$/.test(w) ? w : '' };
}

/** "627 123 4567" (o '' sin número). */
export function telefonoBonito(tel) {
    const d = limpiarTelefono(tel);
    return d ? `${d.slice(0, 3)} ${d.slice(3, 6)} ${d.slice(6)}` : '';
}

/** Enlace a WhatsApp con un mensaje ya escrito; '' si no hay número. */
export function enlaceWhatsApp(tel, texto = '') {
    const d = limpiarTelefono(tel);
    if (!d) return '';
    return `https://wa.me/${LADA}${d}` + (texto ? `?text=${encodeURIComponent(texto)}` : '');
}

/** true si lo guardado en el navegador a las [guardadoMs] ya hay que pedirlo de nuevo. */
export const contactoVencido = (guardadoMs, ahoraMs) =>
    !Number.isFinite(guardadoMs) || ahoraMs - guardadoMs > VIGENCIA_CONTACTO_MS || ahoraMs < guardadoMs;
