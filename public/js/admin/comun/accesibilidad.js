// Panel web: accesibilidad que aplica a todas las páginas sin tocar cada plantilla. La instala marco.js.
// En la app lo hace Compose solo (AlertDialog atrapa el foco y regresa con «Atrás»; los chips y segmentos
// dicen si están elegidos con su `Role`). Las reglas puras están en comun/interaccion.js (focoCiclico).
//
//  - Diálogos `.modal-bg > .modal`: role="dialog", aria-modal, aria-labelledby (su <h3>), Esc cierra (como un clic
//    en el fondo, así respeta los que no se cierran mientras guardan), Tab no se escapa al fondo y, al cerrar, el
//    foco regresa al botón que lo abrió.
//  - Avisos de error `.error` dentro de la página: role="alert" para que el lector de pantalla los lea al salir.
//  - Chips y segmentos (`.chips button`, `.seg button`): aria-pressed según su clase `on` (no solo el color).
//  - Botones de solo icono con `title`: el mismo texto en aria-label.
import { focoCiclico } from './interaccion.js';

const ENFOCABLES = 'a[href], button:not([disabled]), input:not([disabled]):not([type=hidden]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
const visible = (el) => el.offsetParent !== null || el.getClientRects().length > 0;
const enfocables = (caja) => [...caja.querySelectorAll(ENFOCABLES)].filter(visible);

let cuenta = 0;
const abiertos = new Map();   // .modal-bg → elemento que tenía el foco antes de abrir

function prepararDialogo(fondo) {
    if (abiertos.has(fondo)) return;
    abiertos.set(fondo, document.activeElement);
    const caja = fondo.querySelector(':scope > .modal') || fondo.firstElementChild;
    if (!caja) return;
    caja.setAttribute('role', 'dialog');
    caja.setAttribute('aria-modal', 'true');
    const titulo = caja.querySelector('h3, h2');
    if (titulo) {
        titulo.id ||= `dialogo-${++cuenta}`;
        caja.setAttribute('aria-labelledby', titulo.id);
    }
    if (!caja.hasAttribute('tabindex')) caja.setAttribute('tabindex', '-1');
    // Si la plantilla no puso el foco en un campo (v-foco), se pone en el diálogo para que Tab empiece ahí
    requestAnimationFrame(() => { if (!caja.contains(document.activeElement)) caja.focus({ preventScroll: true }); });
}

function cerrado(fondo) {
    const antes = abiertos.get(fondo);
    abiertos.delete(fondo);
    // Solo si el foco se quedó en la nada (el diálogo ya no está); si el usuario ya se movió, no se le jala
    if (antes?.isConnected && (document.activeElement === document.body || !document.activeElement)) antes.focus({ preventScroll: true });
}

/** El diálogo de hasta arriba (el último abierto). */
const ultimo = () => [...document.querySelectorAll('.modal-bg')].pop();

function marcarPresionado(b) {
    if (b.getAttribute('type') === 'submit' || b.closest('nav')) return;
    const on = b.classList.contains('on');
    if (b.getAttribute('aria-pressed') !== String(on)) b.setAttribute('aria-pressed', String(on));
}

function revisar(raiz) {
    if (!(raiz instanceof Element)) return;
    const todos = (sel) => (raiz.matches(sel) ? [raiz] : []).concat([...raiz.querySelectorAll(sel)]);
    todos('.modal-bg').forEach(prepararDialogo);
    todos('.error').forEach((e) => { if (!e.hasAttribute('role')) e.setAttribute('role', 'alert'); });
    todos('.chips button, .seg button').forEach(marcarPresionado);
    todos('button[title]:not([aria-label])').forEach((b) => { if (!b.textContent.trim()) b.setAttribute('aria-label', b.title); });
}

export function instalarAccesibilidad() {
    revisar(document.body);
    new MutationObserver((cambios) => {
        for (const c of cambios) {
            if (c.type === 'attributes') {
                if (c.target.matches?.('.chips button, .seg button')) marcarPresionado(c.target);
                continue;
            }
            c.addedNodes.forEach(revisar);
            c.removedNodes.forEach((n) => {
                if (!(n instanceof Element)) return;
                (n.matches('.modal-bg') ? [n] : [...n.querySelectorAll('.modal-bg')]).forEach(cerrado);
            });
        }
    }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });

    document.addEventListener('keydown', (e) => {
        const fondo = ultimo();
        if (!fondo || e.defaultPrevented) return;
        if (e.key === 'Escape') {
            // Igual que tocar el fondo: cada diálogo decide si se puede cerrar (@click.self)
            e.preventDefault();
            fondo.dispatchEvent(new MouseEvent('click', { bubbles: true }));
        } else if (e.key === 'Tab') {
            const lista = enfocables(fondo);
            if (!lista.length) { e.preventDefault(); return; }
            const i = lista.indexOf(document.activeElement);
            const j = focoCiclico(i, lista.length, e.shiftKey);
            // Dentro del diálogo y sin llegar a la orilla, el navegador lo hace solo
            if (i !== -1 && j === i + (e.shiftKey ? -1 : 1)) return;
            e.preventDefault();
            lista[j].focus();
        }
    });
}
