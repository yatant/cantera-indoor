// Panel web: ayudas de interacción que usan el navegador (vibrar, pantalla encendida, atajos, Enter entre campos).
// Espejo de la app: ui/components/Gestos.kt (vibración con LocalHapticFeedback y pantalla encendida con
// FLAG_KEEP_SCREEN_ON). Las reglas puras están en comun/interaccion.js.

/**
 * Vibración corta en teléfonos que la permiten (en la app, LocalHapticFeedback).
 * 'ok': confirmación; 'error': algo salió mal; 'toque': un toque (gol, +1).
 * Con «reducir movimiento» no vibra.
 */
export function vibrar(tipo = 'toque') {
    try {
        if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        navigator.vibrate?.(tipo === 'error' ? [40, 60, 40] : tipo === 'ok' ? 20 : 10);
    } catch { /* sin vibración */ }
}

/**
 * Mantiene la pantalla encendida mientras la página está abierta (marcador en vivo). Regresa la función que la
 * suelta. Si el navegador la suelta al ocultar la pestaña, la vuelve a pedir al regresar.
 */
export function mantenerPantalla() {
    let bloqueo = null, activo = true;
    const pedir = async () => {
        if (!activo || document.visibilityState !== 'visible' || !navigator.wakeLock) return;
        try { bloqueo = await navigator.wakeLock.request('screen'); } catch { /* el navegador no quiso */ }
    };
    const alVolver = () => { if (document.visibilityState === 'visible') pedir(); };
    document.addEventListener('visibilitychange', alVolver);
    pedir();
    return () => { activo = false; document.removeEventListener('visibilitychange', alVolver); bloqueo?.release?.().catch(() => {}); bloqueo = null; };
}

/** ¿El foco está en un campo donde se escribe? (ahí los atajos de una letra no aplican). */
export const escribiendo = (el) => !!el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));

const ATAJOS = [
    ['/', 'Buscar en esta página'],
    ['N', 'Nuevo (el botón principal de la página)'],
    ['Esc', 'Cerrar el diálogo o menú abierto'],
    ['Enter', 'En un formulario: pasar al siguiente campo; en el último, guardar'],
    ['?', 'Ver estos atajos'],
];

/** Diálogo con la lista de atajos (tecla ?). */
export function mostrarAtajos() {
    if (document.querySelector('dialog.atajos')) return;
    const d = document.createElement('dialog');
    d.className = 'card modal dialogo atajos';
    d.setAttribute('aria-label', 'Atajos de teclado');
    d.innerHTML = `<h3>Atajos de teclado</h3><dl class="lista-atajos">${ATAJOS.map(([k, t]) => `<dt><kbd>${k}</kbd></dt><dd>${t}</dd>`).join('')}</dl>
        <div class="acciones"><button type="button" class="btn primary" value="ok">Listo</button></div>`;
    d.addEventListener('click', (e) => { if (e.target.closest('button') || e.target === d) d.close(); });
    d.addEventListener('close', () => d.remove());
    document.body.appendChild(d);
    d.showModal();
    d.querySelector('button').focus();
}

/** Elemento visible (no oculto ni deshabilitado). */
const visible = (el) => !!el && !el.disabled && el.offsetParent !== null;

/**
 * Atajos del panel: «/» busca, «N» toca el botón marcado con data-atajo="n" (o el principal de la página), «?»
 * muestra la ayuda. Esc ya lo manejan los diálogos nativos y los menús del marco.
 */
export function instalarAtajos() {
    document.addEventListener('keydown', (e) => {
        if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || escribiendo(document.activeElement)) return;
        if (document.querySelector('dialog[open], .modal-bg')) return;  // con un diálogo abierto, solo Esc
        const main = document.querySelector('main') || document;
        if (e.key === '/') {
            const campo = [...main.querySelectorAll('input[type="search"], input[data-buscar], .buscador input')].find(visible);
            if (campo) { e.preventDefault(); campo.focus(); campo.select?.(); }
        } else if (e.key === 'n' || e.key === 'N') {
            const b = [...main.querySelectorAll('[data-atajo="n"]')].find(visible);
            if (b) { e.preventDefault(); b.click(); }
        } else if (e.key === '?') {
            e.preventDefault(); mostrarAtajos();
        }
    });
}

/**
 * Enter en un campo de un formulario o diálogo pasa al siguiente campo; en el último, toca el botón principal
 * (en la app: ImeAction.Next / ImeAction.Done). No aplica en áreas de texto, en botones ni si el campo pide
 * otra cosa con data-enter="no".
 */
export function instalarEnterSiguiente() {
    document.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter' || e.defaultPrevented || e.shiftKey || e.isComposing) return;
        const el = e.target;
        if (!(el instanceof HTMLInputElement) || el.dataset.enter === 'no' || ['checkbox', 'radio', 'submit', 'button', 'search'].includes(el.type)) return;
        const caja = el.closest('form, .modal, dialog, .formulario');
        if (!caja) return;
        const campos = [...caja.querySelectorAll('input:not([type=hidden]):not([type=checkbox]):not([type=radio]), select, textarea')].filter(visible).filter(x => !x.readOnly);
        const i = campos.indexOf(el);
        if (i === -1) return;
        if (i < campos.length - 1) {
            e.preventDefault();
            campos[i + 1].focus();
            campos[i + 1].select?.();
        } else if (caja.tagName !== 'FORM') {
            // En un formulario el navegador ya envía; en un diálogo se toca su botón principal
            const b = [...caja.querySelectorAll('.btn.primary, .btn.peligro, [data-principal]')].find(visible);
            if (b) { e.preventDefault(); b.click(); }
        }
    });
}

// ---------- Posición del scroll al volver ----------

const CLAVE_SCROLL = 'scroll:';
/** Guarda cuánto se bajó en la página [url] (para regresar ahí con el botón atrás). */
export function guardarScroll(url) {
    try { sessionStorage.setItem(CLAVE_SCROLL + url, String(Math.round(scrollY))); } catch { /* sin almacenamiento */ }
}
/** Cuánto se había bajado en [url] (0 si nunca). */
export function scrollGuardado(url) {
    try { return Number(sessionStorage.getItem(CLAVE_SCROLL + url)) || 0; } catch { return 0; }
}
/**
 * Regresa a [y] cuando la página ya tiene altura (las listas llegan después de Firestore): reintenta unos
 * segundos o hasta que el usuario toque algo.
 */
export function restaurarScroll(y) {
    if (!y) return;
    let intentos = 0, cancelado = false;
    const cancelar = () => { cancelado = true; };
    addEventListener('wheel', cancelar, { once: true, passive: true });
    addEventListener('touchstart', cancelar, { once: true, passive: true });
    const probar = () => {
        if (cancelado) return;
        if (document.documentElement.scrollHeight - innerHeight >= y) { scrollTo(0, y); return; }
        if (++intentos < 40) setTimeout(probar, 100);
    };
    probar();
}

// ----- Última forma de pago (Cobros y Escuela) -----
// Se recuerda en este dispositivo; la app guarda lo mismo en sus preferencias (Gestos.kt · ultimoMetodo).
const METODOS = ['efectivo', 'tarjeta', 'transferencia'];
export function ultimoMetodo() {
    try { const m = localStorage.getItem('ultimo-metodo'); return METODOS.includes(m) ? m : 'efectivo'; } catch { return 'efectivo'; }
}
export function guardarMetodo(m) {
    try { if (METODOS.includes(m)) localStorage.setItem('ultimo-metodo', m); } catch { /* sin almacenamiento */ }
}
