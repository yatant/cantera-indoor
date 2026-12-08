// Pantallas reactivas del juego sin framework ni build (lo usan el gacha y el torneo de siempre).
//
//   morfar(el, html)        pone `html` en `el` cambiando solo lo distinto (textos, atributos, nodos): las
//                           animaciones no vuelven a empezar y la pantalla no parpadea. Úsalo en vez de
//                           `el.innerHTML = …` cuando el elemento ya está en pantalla y se repinta.
//   crearReactivo(inicial)  { estado, vista, efecto, repintar }: cambiar `estado.x = …` repinta en el siguiente
//                           cuadro (una sola vez aunque cambien muchas cosas) las vistas registradas con
//                           `vista(el, (estado) => html)`. Una vista cuyo HTML no cambió no toca el DOM.
//                           `efecto((estado) => …)` corre después de cada repintado para lo que no es HTML
//                           (habilitar un botón, un textContent fuera de la vista).
//
// Un elemento con `data-clave` distinta se cambia entero (p. ej. la ficha al elegir otro jugador, para que
// sí se vea su animación de entrada). El estado es superficial: para listas y objetos asigna uno nuevo
// (`estado.ids = [...estado.ids, id]`), no los mutes (`push`/`splice` no avisan).
// Pruebas en scripts/reactivo.test.mjs. Guía para agentes: .claude/skills/pantallas-reactivas/SKILL.md.

/** Copia los atributos de `nuevo` a `viejo` (quita los que ya no están). */
function igualarAtributos(viejo, nuevo) {
    for (const { name } of [...viejo.attributes]) if (!nuevo.hasAttribute(name)) viejo.removeAttribute(name);
    for (const { name, value } of [...nuevo.attributes]) if (viejo.getAttribute(name) !== value) viejo.setAttribute(name, value);
}

const mismoTipo = (a, b) => a.nodeType === b.nodeType && a.nodeName === b.nodeName
    && (a.nodeType !== 1 || (a.getAttribute('data-clave') ?? '') === (b.getAttribute('data-clave') ?? ''));

/** Deja los hijos de `viejo` iguales a los de `nuevo`, reusando los nodos que se puedan. */
export function igualarHijos(viejo, nuevo) {
    const a = [...viejo.childNodes], b = [...nuevo.childNodes];
    for (let i = 0; i < b.length; i++) {
        const v = a[i], n = b[i];
        if (!v) { viejo.appendChild(n); continue; }
        if (!mismoTipo(v, n)) { viejo.replaceChild(n, v); continue; }
        if (v.nodeType === 3 || v.nodeType === 8) { if (v.nodeValue !== n.nodeValue) v.nodeValue = n.nodeValue; continue; }
        if (v.nodeType === 1) {
            igualarAtributos(v, n);
            // Botones y campos: el atributo no cambia la propiedad si ya se tocó
            if ('disabled' in v) v.disabled = n.hasAttribute('disabled');
            if (v.type === 'checkbox' || v.type === 'radio') v.checked = n.hasAttribute('checked');
            igualarHijos(v, n);
        }
    }
    for (let i = a.length - 1; i >= b.length; i--) a[i].remove();
}

/** Pone `html` dentro de `el` cambiando solo lo que cambió. */
export function morfar(el, html) {
    if (!el) return;
    const plantilla = document.createElement('template');
    plantilla.innerHTML = html;
    igualarHijos(el, plantilla.content);
}

const cuadro = (fn) => (typeof requestAnimationFrame === 'function' ? requestAnimationFrame(fn) : setTimeout(fn, 0));

/**
 * Estado reactivo. `opciones.programar(fn)` decide cuándo repintar (por defecto el siguiente cuadro) y
 * `opciones.pintar(el, html)` cómo (por defecto `morfar`); las pruebas los cambian.
 */
export function crearReactivo(inicial = {}, { programar = cuadro, pintar = morfar } = {}) {
    const vistas = [], efectos = [];
    let pendiente = false;
    const repintar = () => {
        pendiente = false;
        for (const v of vistas) {
            const html = v.render(estado);
            if (html === v.ultimo) continue;
            v.ultimo = html;
            pintar(v.el, html);
        }
        for (const fn of efectos) fn(estado);
    };
    const avisar = () => { if (!pendiente) { pendiente = true; programar(repintar); } };
    const estado = new Proxy({ ...inicial }, {
        set(obj, k, valor) { if (obj[k] !== valor) { obj[k] = valor; avisar(); } return true; },
        deleteProperty(obj, k) { if (k in obj) { delete obj[k]; avisar(); } return true; },
    });
    return {
        estado,
        /** Registra una vista y la pinta ya. Regresa una función para quitarla. */
        vista(el, render) {
            const v = { el, render, ultimo: null };
            vistas.push(v);
            v.ultimo = render(estado);
            pintar(el, v.ultimo);
            return () => { const i = vistas.indexOf(v); if (i >= 0) vistas.splice(i, 1); };
        },
        /** Corre `fn(estado)` ya y después de cada repintado. Regresa una función para quitarlo. */
        efecto(fn) {
            efectos.push(fn);
            fn(estado);
            return () => { const i = efectos.indexOf(fn); if (i >= 0) efectos.splice(i, 1); };
        },
        /** Repinta ahora (sin esperar al siguiente cuadro); `forzar` vuelve a pintar aunque el HTML no cambie. */
        repintar(forzar = false) { if (forzar) for (const v of vistas) v.ultimo = null; repintar(); },
    };
}
