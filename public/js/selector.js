// Selector con diseño propio en lugar del <select> nativo, en todas las páginas (panel, juego y admin del juego).
// Cada <select> se queda en la página, oculto, como fuente de verdad: v-model de Vue, formularios (required),
// y los filtros que escuchan 'change' siguen igual. Encima se pone un botón que abre un menú con las opciones:
// palomita en la elegida, buscador si hay muchas, teclado (flechas, Enter, Esc, letras) y se voltea hacia arriba
// si no cabe abajo. Los estilos van aquí mismo para no tocar el <head> de cada página.
// Para dejar un <select> nativo: ponle data-nativo.

const MIN_BUSCADOR = 9;
const mejorados = new WeakMap();
let abierto = null;

const ESTILOS = `
select.sel-oculto { position: absolute !important; width: 1px !important; height: 1px !important; min-width: 0 !important; padding: 0 !important; margin: 0 !important; border: 0 !important;
  opacity: 0 !important; pointer-events: none !important; clip-path: inset(50%) !important; }
/* Tamaños con poca prioridad: si el select traía clases o estilo propios (.input, .cc-filtro, style="…"), mandan esos */
button:where(.sel-boton) { box-sizing: border-box; display: inline-flex; align-items: center; gap: 8px; min-width: 0; max-width: 100%; height: 40px; padding: 0 12px;
  border-radius: 12px; font-size: 15px; font-weight: 600; text-align: left; }
.field > button:where(.sel-boton), button:where(.sel-boton.ancho) { display: flex; width: 100%; height: 44px; }
.sel-boton { border: 1px solid var(--border, var(--cc-borde-fuerte, var(--borde, #d4d4d4))); background: var(--surface, var(--cc-sup-2, var(--caja, #fff)));
  color: var(--text, var(--cc-texto-1, var(--texto, #111))); cursor: pointer; transition: border-color .2s, box-shadow .2s, background .2s; }
.sel-boton .sel-texto { flex: 1; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; text-align: left; }
.sel-boton .sel-texto.vacio { color: var(--text-3, var(--cc-texto-2, var(--suave, #888))); font-weight: 500; }
.sel-boton .sel-flecha { flex: none; width: 18px; height: 18px; opacity: .6; transition: transform .2s; }
.sel-boton[aria-expanded="true"] .sel-flecha { transform: rotate(180deg); }
.sel-boton:hover { border-color: color-mix(in srgb, var(--text, #888) 30%, var(--border, transparent)); }
.sel-boton:focus-visible, .sel-boton[aria-expanded="true"] { border-color: var(--acento, var(--primary, #22d3ee)); box-shadow: 0 0 0 4px color-mix(in srgb, var(--acento, var(--primary, #22d3ee)) 20%, transparent); }
.sel-boton[aria-disabled="true"] { opacity: .5; cursor: not-allowed; }
select.sel-oculto:user-invalid + .sel-boton { border-color: var(--live, #ef4444); }
.sel-menu { position: fixed; z-index: 2000; display: flex; flex-direction: column; min-width: 180px; max-width: min(420px, calc(100vw - 16px)); padding: 6px;
  border-radius: 16px; border: 1px solid var(--border, var(--cc-borde-fuerte, var(--borde, #ddd))); background: var(--surface, var(--cc-sup-1, var(--caja, #fff)));
  color: var(--text, var(--cc-texto-1, var(--texto, #111))); box-shadow: var(--shadow-lg, 0 18px 40px rgba(0, 0, 0, .28));
  transform-origin: top center; animation: sel-entra .24s cubic-bezier(.2, .9, .25, 1.15); }
.sel-menu.arriba { transform-origin: bottom center; animation-name: sel-entra-arriba; }
/* Al cerrar se desvanece hacia el botón en lugar de desaparecer de golpe */
.sel-menu.cerrando { pointer-events: none; animation: sel-sale .16s ease-in forwards; }
.sel-menu.arriba.cerrando { animation-name: sel-sale-arriba; }
@keyframes sel-sale { to { opacity: 0; transform: translateY(-6px) scaleY(.92); } }
@keyframes sel-sale-arriba { to { opacity: 0; transform: translateY(6px) scaleY(.92); } }
/* Las opciones entran una tras otra */
.sel-menu .sel-opcion { animation: sel-opcion .26s backwards cubic-bezier(.2, .8, .2, 1); animation-delay: calc(min(var(--n, 0), 10) * 18ms); }
@keyframes sel-opcion { from { opacity: 0; transform: translateY(-4px); } }
.sel-boton .sel-texto.cambio { animation: sel-cambio .3s cubic-bezier(.2, .8, .2, 1); }
@keyframes sel-cambio { from { opacity: 0; transform: translateY(4px); } }
.sel-menu:focus { outline: none; }
@keyframes sel-entra { from { opacity: 0; transform: translateY(-8px) scaleY(.85); } }
@keyframes sel-entra-arriba { from { opacity: 0; transform: translateY(8px) scaleY(.85); } }
@media (prefers-reduced-motion: reduce) { .sel-menu, .sel-menu .sel-opcion, .sel-boton .sel-texto.cambio { animation: none !important; } }
.sel-buscar { all: unset; box-sizing: border-box; flex: none; height: 38px; margin: 0 0 6px; padding: 0 12px; border-radius: 10px; font: inherit; font-size: 14px;
  background: var(--surface-2, var(--cc-sup-2, rgba(127, 127, 127, .12))); color: inherit; }
.sel-lista { overflow: auto; overscroll-behavior: contain; display: grid; gap: 2px; }
.sel-opcion { display: flex; align-items: center; gap: 10px; min-height: 40px; padding: 8px 10px; border-radius: 10px; font-size: 14px; font-weight: 600; cursor: pointer; user-select: none; }
.sel-opcion .sel-check { flex: none; width: 16px; height: 16px; color: var(--acento, var(--primary, #22d3ee)); visibility: hidden; }
.sel-opcion[aria-selected="true"] { background: color-mix(in srgb, var(--acento, var(--primary, #22d3ee)) 14%, transparent); }
.sel-opcion[aria-selected="true"] .sel-check { visibility: visible; }
.sel-opcion.activa { background: var(--surface-2, rgba(127, 127, 127, .14)); }
.sel-opcion[aria-selected="true"].activa { background: color-mix(in srgb, var(--acento, var(--primary, #22d3ee)) 22%, transparent); }
.sel-opcion[aria-disabled="true"] { opacity: .45; cursor: default; }
.sel-vacio { padding: 12px; font-size: 13px; opacity: .65; }
`;

const FLECHA = '<svg class="sel-flecha" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
const CHECK = '<svg class="sel-check" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>';

/** Texto sin acentos y en minúsculas, para buscar. */
export const plano = (t) => String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

/** Opciones de un <select> como datos: { i, texto, valor, deshabilitada, elegida }. */
export const opcionesDe = (sel) => [...sel.options].map((o, i) => ({ i, texto: o.textContent.trim(), valor: o.value, deshabilitada: o.disabled, elegida: i === sel.selectedIndex }));

/** Índices de [opciones] que coinciden con [busqueda] (sin acentos); sin búsqueda, todas. */
export const filtrarOpciones = (opciones, busqueda) => {
    const q = plano(busqueda);
    return opciones.filter(o => !q || plano(o.texto).includes(q)).map(o => o.i);
};

/** Siguiente opción habilitada desde [desde] en dirección [paso] (1 o -1) dentro de [visibles]; se queda si no hay. */
export const siguienteHabilitada = (opciones, visibles, desde, paso) => {
    const pos = visibles.indexOf(desde);
    for (let k = pos + paso; k >= 0 && k < visibles.length; k += paso) if (!opciones[visibles[k]].deshabilitada) return visibles[k];
    return desde;
};

function estilos() {
    if (document.getElementById('sel-estilos')) return;
    const s = document.createElement('style');
    s.id = 'sel-estilos';
    s.textContent = ESTILOS;
    document.head.appendChild(s);
}

/** Pone el botón justo después de [sel] (el select no se mueve: Vue lo sigue manejando donde lo dejó). */
function mejorar(sel) {
    if (mejorados.has(sel)) { acomodar(sel); return; }
    if (sel.multiple || sel.size > 1 || 'nativo' in sel.dataset) return;
    // Plantilla de Vue sin montar (el HTML de la página antes de crearPagina): no se toca, o Vue compilaría el botón.
    // Los select de verdad llegan después, cuando Vue pinta, y ahí sí se mejoran.
    if (sel.closest('[v-cloak], template') || [...sel.attributes].some(a => /^(v-|:|@)/.test(a.name))) return;
    const ancho = !!sel.closest('.field') || sel.style.width === '100%';
    // El botón ocupa el lugar del select: mismas clases y estilo en línea (ancho, alto, bordes redondos…)
    const boton = document.createElement('button');
    boton.type = 'button';
    boton.className = ['sel-boton', ...(ancho ? ['ancho'] : []), ...sel.classList].join(' ');
    if (sel.getAttribute('style')) boton.setAttribute('style', sel.getAttribute('style'));
    boton.setAttribute('aria-haspopup', 'listbox');
    boton.setAttribute('aria-expanded', 'false');
    const etiqueta = sel.getAttribute('aria-label') || sel.title;
    if (etiqueta) boton.setAttribute('aria-label', etiqueta);
    if (sel.title) boton.title = sel.title;
    boton.innerHTML = `<span class="sel-texto"></span>${FLECHA}`;
    sel.after(boton);
    sel.classList.add('sel-oculto');
    sel.tabIndex = -1;
    sel.setAttribute('aria-hidden', 'true');
    mejorados.set(sel, { boton });
    boton.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); if (abierto?.sel === sel) cerrar(); else abrir(sel); });
    boton.addEventListener('keydown', (e) => {
        if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) { e.preventDefault(); abrir(sel); }
    });
    new MutationObserver(() => pintar(sel)).observe(sel, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['disabled', 'label'] });
    pintar(sel);
}

/** Si Vue movió el select (listas con :key), el botón vuelve a quedar junto a él. */
function acomodar(sel) {
    const { boton } = mejorados.get(sel);
    if (sel.isConnected && sel.nextSibling !== boton) sel.after(boton);
}

/** Refleja en el botón la opción elegida y si está deshabilitado. */
function pintar(sel) {
    const d = mejorados.get(sel);
    if (!d) return;
    const o = sel.options[sel.selectedIndex];
    const t = d.boton.querySelector('.sel-texto');
    t.textContent = o ? o.textContent.trim() : '';
    // Vacío o un «Elige…» de relleno: se ve más tenue
    t.classList.toggle('vacio', !o || o.value === '');
    d.boton.setAttribute('aria-disabled', sel.disabled ? 'true' : 'false');
    d.boton.disabled = sel.disabled;
    if (abierto?.sel === sel) pintarMenu();
}

function elegir(sel, i) {
    const o = sel.options[i];
    if (!o || o.disabled) return;
    const cambio = sel.selectedIndex !== i;
    sel.selectedIndex = i;
    if (cambio) {
        const t = mejorados.get(sel)?.boton.querySelector('.sel-texto');
        if (t) { t.classList.remove('cambio'); void t.offsetWidth; t.classList.add('cambio'); }
        sel.dispatchEvent(new Event('input', { bubbles: true }));
        sel.dispatchEvent(new Event('change', { bubbles: true }));
    }
    pintar(sel);
}

function abrir(sel) {
    cerrar();
    if (sel.disabled) return;
    const { boton } = mejorados.get(sel);
    const menu = document.createElement('div');
    menu.className = 'sel-menu';
    menu.setAttribute('role', 'listbox');
    const conBuscador = sel.options.length >= MIN_BUSCADOR;
    menu.innerHTML = `${conBuscador ? '<input class="sel-buscar" type="search" placeholder="Buscar…" aria-label="Buscar opción">' : ''}<div class="sel-lista"></div>`;
    // Dentro de un <dialog> abierto el menú va en el mismo diálogo (si no, quedaría detrás de su capa)
    (sel.closest('dialog[open]') || document.body).appendChild(menu);
    abierto = { sel, menu, busqueda: '', activa: sel.selectedIndex, tecleado: '', reloj: 0 };
    boton.setAttribute('aria-expanded', 'true');
    pintarMenu();
    colocar();
    const buscar = menu.querySelector('.sel-buscar');
    if (buscar) {
        buscar.addEventListener('input', () => { abierto.busqueda = buscar.value; const v = filtrarOpciones(opcionesDe(sel), buscar.value); abierto.activa = v.find(i => !sel.options[i].disabled) ?? -1; pintarMenu(); });
        buscar.addEventListener('keydown', teclas);
        buscar.focus();
    } else {
        menu.tabIndex = -1;
        menu.addEventListener('keydown', teclas);
        menu.focus({ preventScroll: true });
    }
    menu.addEventListener('click', (e) => {
        const op = e.target.closest('.sel-opcion');
        if (!op || op.getAttribute('aria-disabled') === 'true') return;
        elegir(sel, Number(op.dataset.i));
        cerrar(true);
    });
    menu.addEventListener('mousemove', (e) => {
        const op = e.target.closest('.sel-opcion');
        if (op && Number(op.dataset.i) !== abierto.activa) { abierto.activa = Number(op.dataset.i); marcarActiva(); }
    });
}

function pintarMenu() {
    const { sel, menu, busqueda } = abierto;
    const ops = opcionesDe(sel);
    const visibles = filtrarOpciones(ops, busqueda);
    const lista = menu.querySelector('.sel-lista');
    lista.innerHTML = visibles.length ? '' : '<div class="sel-vacio">Sin resultados</div>';
    for (const i of visibles) {
        const o = ops[i];
        const div = document.createElement('div');
        div.className = 'sel-opcion';
        div.setAttribute('role', 'option');
        div.dataset.i = i;
        if (!busqueda) div.style.setProperty('--n', visibles.indexOf(i));
        else div.style.animation = 'none';
        div.setAttribute('aria-selected', o.elegida ? 'true' : 'false');
        if (o.deshabilitada) div.setAttribute('aria-disabled', 'true');
        div.innerHTML = CHECK;
        const span = document.createElement('span');
        span.textContent = o.texto || '—';
        div.appendChild(span);
        lista.appendChild(div);
    }
    marcarActiva();
}

function marcarActiva() {
    const { menu, activa } = abierto;
    menu.querySelectorAll('.sel-opcion').forEach(el => el.classList.toggle('activa', Number(el.dataset.i) === activa));
    menu.querySelector('.sel-opcion.activa')?.scrollIntoView({ block: 'nearest' });
}

/** Pone el menú debajo del botón (o arriba si no cabe), del ancho del botón como mínimo. */
function colocar() {
    if (!abierto) return;
    const { sel, menu } = abierto;
    const r = mejorados.get(sel).boton.getBoundingClientRect();
    const margen = 8, abajo = innerHeight - r.bottom - margen, arriba = r.top - margen;
    const haciaArriba = abajo < 220 && arriba > abajo;
    const alto = Math.max(120, Math.min(360, haciaArriba ? arriba - 6 : abajo - 6));
    menu.style.minWidth = `${Math.max(180, r.width)}px`;
    menu.style.maxHeight = `${alto}px`;
    menu.classList.toggle('arriba', haciaArriba);
    const ancho = menu.offsetWidth;
    menu.style.left = `${Math.max(margen, Math.min(r.left, innerWidth - ancho - margen))}px`;
    if (haciaArriba) { menu.style.top = ''; menu.style.bottom = `${innerHeight - r.top + 6}px`; } else { menu.style.bottom = ''; menu.style.top = `${r.bottom + 6}px`; }
}

function teclas(e) {
    const { sel } = abierto;
    const ops = opcionesDe(sel);
    const visibles = filtrarOpciones(ops, abierto.busqueda);
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        const desde = visibles.includes(abierto.activa) ? abierto.activa : (e.key === 'ArrowDown' ? visibles[0] - 0.5 : visibles.at(-1) + 0.5);
        abierto.activa = visibles.includes(desde) ? siguienteHabilitada(ops, visibles, desde, e.key === 'ArrowDown' ? 1 : -1) : visibles.find(i => !ops[i].deshabilitada) ?? -1;
        marcarActiva();
    } else if (e.key === 'Home' || e.key === 'End') {
        if (e.target.classList.contains('sel-buscar')) return;
        e.preventDefault();
        const orden = e.key === 'Home' ? visibles : [...visibles].reverse();
        abierto.activa = orden.find(i => !ops[i].deshabilitada) ?? -1;
        marcarActiva();
    } else if (e.key === 'Enter') {
        e.preventDefault();
        if (abierto.activa >= 0) { elegir(sel, abierto.activa); cerrar(true); }
    } else if (e.key === 'Escape') {
        e.preventDefault(); e.stopPropagation();
        cerrar(true);
    } else if (e.key === 'Tab') {
        cerrar();
    } else if (!e.target.classList.contains('sel-buscar') && e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
        // Sin buscador: escribir salta a la primera opción que empieza así
        clearTimeout(abierto.reloj);
        abierto.tecleado += plano(e.key);
        abierto.reloj = setTimeout(() => { if (abierto) abierto.tecleado = ''; }, 700);
        const i = visibles.find(k => !ops[k].deshabilitada && plano(ops[k].texto).startsWith(abierto.tecleado));
        if (i != null) { abierto.activa = i; marcarActiva(); }
    }
}

function cerrar(enfocar = false) {
    if (!abierto) return;
    const { sel, menu } = abierto;
    abierto = null;
    // Sale con animación y luego se quita (si no hay animaciones, de inmediato)
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) menu.remove();
    else { menu.classList.add('cerrando'); setTimeout(() => menu.remove(), 170); }
    const d = mejorados.get(sel);
    if (d) { d.boton.setAttribute('aria-expanded', 'false'); if (enfocar && d.boton.isConnected) d.boton.focus({ preventScroll: true }); }
}

/** El valor cambió por código (v-model de Vue, sel.value = …): el botón se actualiza. */
function vigilarCambiosPorCodigo() {
    const avisar = (sel) => { if (sel && mejorados.has(sel)) queueMicrotask(() => pintar(sel)); };
    const parchar = (proto, prop, deQuien) => {
        const d = Object.getOwnPropertyDescriptor(proto, prop);
        if (!d?.set || d.set.__sel) return;
        const set = function (v) { d.set.call(this, v); avisar(deQuien(this)); };
        set.__sel = true;
        Object.defineProperty(proto, prop, { ...d, set });
    };
    parchar(HTMLSelectElement.prototype, 'value', s => s);
    parchar(HTMLSelectElement.prototype, 'selectedIndex', s => s);
    parchar(HTMLOptionElement.prototype, 'selected', o => o.parentElement?.closest('select'));
    addEventListener('change', (e) => { if (e.target instanceof HTMLSelectElement) avisar(e.target); }, true);
    addEventListener('reset', (e) => e.target.querySelectorAll?.('select').forEach(s => setTimeout(() => pintar(s))), true);
}

let instalado = false;
/** Mejora los <select> que ya hay y los que se agreguen después (Vue, plantillas de texto del juego). */
export function instalarSelectores() {
    if (instalado || typeof document === 'undefined') return;
    instalado = true;
    estilos();
    vigilarCambiosPorCodigo();
    const revisar = (raiz) => {
        if (raiz.nodeType !== 1) return;
        if (raiz.tagName === 'SELECT') mejorar(raiz);
        else raiz.querySelectorAll?.('select').forEach(mejorar);
    };
    revisar(document.body || document.documentElement);
    new MutationObserver((cambios) => {
        for (const c of cambios) {
            c.addedNodes.forEach(revisar);
            // Si quitan el select, su botón se va con él
            c.removedNodes.forEach(n => {
                if (n.nodeType !== 1) return;
                (n.tagName === 'SELECT' ? [n] : []).forEach(x => { const d = mejorados.get(x); if (d && !x.isConnected) d.boton.remove(); });
            });
            // Si quitan el select (o su envoltura) con el menú abierto, el menú se cierra
            if (abierto && !abierto.sel.isConnected) cerrar();
        }
    }).observe(document.documentElement, { childList: true, subtree: true });
    // Tocar el texto de un <label> del select abre el botón (el label apunta al select oculto)
    document.addEventListener('click', (e) => {
        const label = e.target.closest?.('label');
        const sel = label?.control;
        if (!sel || !mejorados.has(sel) || e.target.closest('.sel-boton, input, textarea, button')) return;
        e.preventDefault();
        mejorados.get(sel).boton.click();
    }, true);
    document.addEventListener('pointerdown', (e) => {
        if (!abierto) return;
        if (abierto.menu.contains(e.target) || mejorados.get(abierto.sel)?.boton.contains(e.target)) return;
        cerrar();
    }, true);
    addEventListener('resize', () => cerrar());
    // Al desplazar la página el menú sigue al botón; si el botón sale de la vista, se cierra
    addEventListener('scroll', (e) => {
        if (!abierto || abierto.menu.contains(e.target)) return;
        const r = mejorados.get(abierto.sel).boton.getBoundingClientRect();
        if (r.bottom < 0 || r.top > innerHeight) cerrar(); else colocar();
    }, true);
}

if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', instalarSelectores, { once: true });
    else instalarSelectores();
}
