// Juego gacha: repinta una sección sin crear todo de nuevo. Compara el DOM que ya está con el HTML nuevo y
// solo cambia textos, atributos y nodos distintos, así las animaciones de entrada y las que se repiten
// (aura, respiración del avatar, estrellas que se llenan) no vuelven a empezar y la pantalla no parpadea.
// Un elemento con `data-clave` distinta se cambia entero (p. ej. al elegir otro jugador u otra mejora,
// para que sí se vea su animación de entrada).

/** Copia los atributos de `nuevo` a `viejo` (quita los que ya no están). */
function igualarAtributos(viejo, nuevo) {
    for (const { name } of [...viejo.attributes]) if (!nuevo.hasAttribute(name)) viejo.removeAttribute(name);
    for (const { name, value } of [...nuevo.attributes]) if (viejo.getAttribute(name) !== value) viejo.setAttribute(name, value);
}

const mismoTipo = (a, b) => a.nodeType === b.nodeType && a.nodeName === b.nodeName
    && (a.nodeType !== 1 || (a.getAttribute('data-clave') ?? '') === (b.getAttribute('data-clave') ?? ''));

/** Deja los hijos de `viejo` iguales a los de `nuevo`, reusando los nodos que se puedan. */
function igualarHijos(viejo, nuevo) {
    const a = [...viejo.childNodes], b = [...nuevo.childNodes];
    for (let i = 0; i < b.length; i++) {
        const v = a[i], n = b[i];
        if (!v) { viejo.appendChild(n); continue; }
        if (!mismoTipo(v, n)) { viejo.replaceChild(n, v); continue; }
        if (v.nodeType === 3 || v.nodeType === 8) { if (v.nodeValue !== n.nodeValue) v.nodeValue = n.nodeValue; continue; }
        if (v.nodeType === 1) {
            igualarAtributos(v, n);
            // Un botón deshabilitado o un campo: el atributo no cambia la propiedad si ya se tocó
            if ('disabled' in v) v.disabled = n.hasAttribute('disabled');
            igualarHijos(v, n);
        }
    }
    for (let i = a.length - 1; i >= b.length; i--) a[i].remove();
}

/** Pone `html` dentro de `el` cambiando solo lo que cambió. */
export function morfar(el, html) {
    const plantilla = document.createElement('template');
    plantilla.innerHTML = html;
    igualarHijos(el, plantilla.content);
}
