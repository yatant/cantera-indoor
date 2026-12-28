// Copa Cantera: la pantalla de inicio y único menú del juego. El complejo en 3D (complejo3d.js) sin letreros:
// se toca la cancha o el lugar (solo un punto rojo avisa si hay algo pendiente), la cámara se acerca y salen sus secciones, modos y minijuegos, con candados y avisos.
// La cabecera (nivel, energía, monedas) y «Hoy te falta» los llena gacha/pantallas.js. Si el teléfono no puede con el 3D, los letreros se ven como tarjetas.
import { LUGARES, MODOS, ATAJOS, lugarDe, lugarDeModo, modosDe } from './lugares.js';
import { JUEGOS, misionesDe, PREMIO_MISION, sorpresa } from '../arcade/reglas.js';
import { morfar } from '../reactivo.js';
import { icono3d, iconoObjeto } from '../objetos3d.js';

const ICONO_JUEGO = { tiro: 'fa-solid fa-crosshairs', guantes: 'fa-solid fa-hands', corcholatas: 'fa-solid fa-circle-dot', padel: 'fa-solid fa-table-tennis-paddle-ball', muro: 'fa-solid fa-cubes', tochito: 'fa-solid fa-football', bateo: 'fa-solid fa-baseball-bat-ball' };
const PIN = { verde: 'fa-solid fa-futbol', roja: 'fa-solid fa-bolt', azul: 'fa-solid fa-circle-dot', padelAzul: 'fa-solid fa-table-tennis-paddle-ball', padelNegra: 'fa-solid fa-cubes', bateo: 'fa-solid fa-baseball-bat-ball', infantil: 'fa-solid fa-shapes', comidas: 'fa-solid fa-burger', vestidores: 'fa-solid fa-shirt', autobus: 'fa-solid fa-bus', oficinas: 'fa-solid fa-building' };
export const estrellasHtml = (n, de = 3) => `<span class="ar-estrellas" role="img" aria-label="${n} de ${de} estrellas">${Array.from({ length: de }, (_, i) => `<i class="fa-solid fa-star${i < n ? ' on' : ''}"></i>`).join('')}</span>`;

const esc = (t) => String(t ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const fmt = (n) => Math.round(n).toLocaleString('es-MX');

/**
 * `hogar()` → { cuenta: 'cargando' | 'no' | 'si', secciones, titulares, teclado, logros } (gacha/pantallas.js); `arcade()`:
 * el avance de los minijuegos; `jugar(id)` abre uno; `seccion(id)` abre una sección de tu cuenta; `acciones`: { modo: función }.
 */
export function crearPantallaComplejo({ $, sonar, calidad, acciones, arcade, jugar, seccion, hogar, dia }) {
    const pantalla = $('p-inicio'), letreros = $('complejo-letreros'), ficha = $('complejo-ficha');
    let abierto = null, mundo = null, armando = false, ultimo = null;
    // La pista «Toca una cancha» sale hasta que se entra a un lugar por primera vez
    const pista = $('complejo-pista'), VISTO = 'copaComplejoVisto';
    try { pista.hidden = !!localStorage.getItem(VISTO); } catch { /* sin almacenamiento */ }
    const escribirVisto = () => { pista.hidden = true; try { localStorage.setItem(VISTO, '1'); } catch { /* sin almacenamiento */ } };

    const iconoDe = (id) => { const m = MODOS[id]; return m.arcade ? `<i class="${ICONO_JUEGO[id]}"></i>` : m.objeto ? iconoObjeto(m.objeto, m.fa) : icono3d(m.fa); };
    /** Algo pendiente en un modo: premio por cobrar, jornada lista, misiones del menú… */
    function pendiente(id, h) {
        if (h.cuenta !== 'si') return false;
        if (id === 'menu') { const a = arcade(); return a.dia !== dia() || misionesDe(dia()).some(m => !a.cobradas.includes(m.id)); }
        return !!h.secciones[id]?.punto;
    }
    function filaModo(id, h) {
        const m = MODOS[id], s = h.secciones?.[id], cerrado = !!m.seccion && s && !s.abierta;
        let lado = '';
        if (m.arcade && h.cuenta === 'si') { const a = arcade(); lado = `${estrellasHtml(a.estrellas[id] || 0)}<small>${a.records[id] ? `Récord ${fmt(a.records[id])}` : 'Sin jugar'}</small>`; }
        else if (m.energia) lado = `<small class="cj-energia"><i class="fa-solid fa-bolt"></i> ${m.energia}</small>`;
        else if (id === 'logros') lado = `<small>${h.logros}</small>`;
        const texto = s?.texto || m.texto;
        return `<button class="cj-modo ${cerrado ? 'cerrado' : ''}" data-modo="${id}" ${cerrado ? 'disabled' : ''}><span class="cj-modo-ico" style="--c:${m.arcade ? JUEGOS[id].color : 'var(--cc-anil)'}">${cerrado ? icono3d('fa-lock') : iconoDe(id)}${pendiente(id, h) ? '<i class="gh-punto" aria-label="Pendiente"></i>' : ''}</span><span class="cj-modo-txt"><b>${m.nombre}</b><span>${esc(texto)}</span></span><span class="cj-modo-lado">${lado || '<i class="fa-solid fa-chevron-right"></i>'}</span></button>`;
    }
    /** Tus 6 titulares en Vestidores: tocar uno abre su ficha. */
    const titularesHtml = (l) => `<div class="cj-titulares">${l.map(t => `<button data-gacha-ver="${esc(t.id)}" class="${t.herido ? 'herido' : ''}" aria-label="Ver a ${esc(t.nombre)}"><span>${t.figura}</span><b>${esc(t.nombre)}</b><small><span class="gacha-cat cat-${esc(t.categoria)}">${esc(t.categoria)}</span> Nv.${t.nivel}</small></button>`).join('')}</div>`;
    function misionesHtml() {
        const a = arcade();
        return `<ul class="cj-misiones">${misionesDe(dia()).map(m => { const hecho = a.cobradas.includes(m.id), v = Math.min(m.meta, a.avance[m.id] || 0); return `<li class="${hecho ? 'hecha' : ''}"><button data-modo="${m.juego}" ${hecho ? 'disabled' : ''}><i class="fa-solid ${hecho ? 'fa-circle-check' : 'fa-gift'}"></i><span><b>${m.texto}</b><span class="cc-progreso" style="--v:${Math.round(v / m.meta * 100)}%"></span></span><small>${hecho ? 'Lista' : `${v}/${m.meta}`}</small></button></li>`; }).join('')}</ul>`;
    }
    function pintarFicha() {
        const l = lugarDe(abierto); pantalla.classList.toggle('en-lugar', !!l); ficha.hidden = !l;
        if (!l) return;
        const h = hogar(), modos = modosDe(l, h).filter(m => m !== 'menu');
        morfar(ficha, `<header data-clave="${l.id}" style="--c:${l.color}"><button class="icono" data-cerrar aria-label="Ver todo el complejo"><i class="fa-solid fa-arrow-left"></i></button><div><h2>${l.nombre}</h2><p>${l.detalle}</p></div></header>
            <div class="cj-modos" data-clave="m-${l.id}">${l.id === 'vestidores' && h.cuenta === 'si' ? titularesHtml(h.titulares) : ''}${modos.map(m => filaModo(m, h)).join('')}${l.modos.includes('menu') && h.cuenta === 'si' ? `<h3>Menú del día</h3><p class="cj-nota">Misiones de minijuegos: cada una da ${PREMIO_MISION.xp} XP y ${fmt(PREMIO_MISION.monedas)} monedas.</p>${misionesHtml()}` : ''}</div>`);
    }
    function pintar() {
        const h = hogar();
        pantalla.classList.toggle('con-cuenta', h.cuenta === 'si'); pantalla.classList.toggle('sin-cuenta', h.cuenta === 'no');
        const globo = (l) => { const n = modosDe(l, h).filter(m => pendiente(m, h)).length; return n ? `<em class="cj-globo" aria-label="${n} pendientes">${n}</em>` : ''; };
        morfar(letreros, LUGARES.map(l => `<button class="cj-letrero" data-lugar="${l.id}" aria-label="${l.nombre}: ${l.detalle}" style="--c:${l.color}"><span class="cj-pin"><i class="${PIN[l.id]}"></i></span><span class="cj-nombre"><b>${l.nombre}</b><small>${l.detalle}</small></span>${globo(l)}</button>`).join(''));
        if (h.cuenta === 'si') morfar($('complejo-atajos'), ATAJOS.map(id => { const s = h.secciones[id]; return `<button class="cj-atajo" data-modo="${id}" ${s.abierta ? '' : 'disabled'} title="${esc(s.texto)}"><span>${s.abierta ? iconoDe(id) : icono3d('fa-lock')}${s.punto ? '<i class="gh-punto" aria-label="Pendiente"></i>' : ''}</span><b>${MODOS[id].nombre}</b></button>`; }).join('') + `<button class="cj-atajo" id="btn-sorpresa"><span>${icono3d('fa-gift')}</span><b>Minijuego</b></button>`);
        mundo?.titulares(h.titulares || []);
        pintarFicha(); mundo?.encuadrar();
    }
    /** Lleva cada punto rojo (y el nombre señalado) a su lugar, sin salirse de la pantalla. */
    function acomodar(lista) {
        const nodos = letreros.children, w = pantalla.clientWidth;
        lista.forEach((l, i) => { const n = nodos[i]; if (n) n.style.transform = `translate(${Math.max(80, Math.min(w - 80, l.x)).toFixed(1)}px, ${Math.max(100, l.y).toFixed(1)}px) translate(-50%, -100%)`; });
    }
    /** Lo que tapa la ficha: a un lado si está acostado, abajo si está parado. */
    function tapa() { const r = ficha.getBoundingClientRect(); return innerWidth > innerHeight ? { x: r.width, y: 0 } : { x: 0, y: r.height }; }
    function visitar(id) { abierto = id; pintarFicha(); mundo?.visitar(id, id ? tapa() : undefined); if (id) ficha.querySelector('[data-cerrar]')?.focus({ preventScroll: true }); else letreros.querySelector(`[data-lugar="${ultimo}"]`)?.focus({ preventScroll: true }); if (id) ultimo = id; senalar(null); }
    let senalado = null;
    /** Ilumina un lugar y muestra su nombre (al apoyar el dedo, pasar el ratón o llegar con el teclado). */
    function senalar(id) {
        if (id === senalado) return;
        senalado = id; mundo?.resaltar(id);
        for (const n of letreros.children) n.classList.toggle('ver', n.dataset.lugar === id);
    }
    async function armar() {
        if (mundo || armando) return;
        armando = true;
        try {
            const { crearComplejo3d } = await import('./complejo3d.js');
            mundo = await crearComplejo3d({ lienzo: $('complejo-lienzo'), pantalla, calidad, alMover: acomodar, alCaer: () => { mundo = null; pantalla.classList.add('sin3d'); } });
        } catch (e) { console.warn('Complejo sin 3D', e); }
        pantalla.classList.toggle('sin3d', !mundo); pantalla.classList.add('armado');
        if (!mundo) [...letreros.children].forEach(n => { n.style.transform = ''; });
        if (abierto) mundo?.visitar(abierto, tapa());
        mundo?.titulares(hogar().titulares || []);
        armando = false;
    }
    function modo(id) {
        sonar('boton');
        if (MODOS[id].arcade) jugar(id); else if (MODOS[id].seccion) seccion(id); else acciones[id]?.();
    }
    pantalla.addEventListener('click', (e) => {
        const l = e.target.closest('[data-lugar]'), m = e.target.closest('[data-modo]');
        const a = e.target.closest('[data-accion]');
        if (a) { sonar('boton'); acciones[a.dataset.accion]?.(); } else if (m) modo(m.dataset.modo);
        else if (l) { sonar('pase'); visitar(l.dataset.lugar); } else if (e.target.closest('[data-cerrar]') || (abierto && e.target === $('complejo-lienzo') && !arrastro)) { sonar('boton'); visitar(null); } else if (e.target.closest('#btn-sorpresa')) { sonar('superListo'); jugar(hogar().cuenta === 'si' ? sorpresa(arcade(), null) : 'tiro'); }
    });
    // Un toque (sin arrastrar) entra al lugar; el botón de cada lugar queda para teclado y lector de pantalla
    const lienzo = $('complejo-lienzo');
    lienzo.addEventListener('click', (e) => {
        if (abierto || arrastro) return;
        const id = mundo?.tocado(e.clientX, e.clientY);
        if (!id) return;
        e.stopPropagation(); sonar('pase'); visitar(id);
        escribirVisto();
    });
    lienzo.addEventListener('pointerleave', () => senalar(null));
    lienzo.addEventListener('pointercancel', () => senalar(null));
    lienzo.addEventListener('pointerup', (e) => { if (e.pointerType !== 'mouse') senalar(null); });
    letreros.addEventListener('focusin', (e) => { if (e.target.matches(':focus-visible')) senalar(e.target.dataset.lugar); });
    letreros.addEventListener('focusout', () => senalar(null));
    let arrastro = false, x0 = 0;
    $('complejo-lienzo').addEventListener('pointerdown', (e) => { arrastro = false; x0 = e.clientX; if (!abierto) senalar(mundo?.tocado(e.clientX, e.clientY) || null); });
    $('complejo-lienzo').addEventListener('pointermove', (e) => { if (e.buttons && Math.abs(e.clientX - x0) > 8) { arrastro = true; senalar(null); } else if (!e.buttons && !abierto) { const id = mundo?.tocado(e.clientX, e.clientY) || null; senalar(id); lienzo.style.cursor = id ? 'pointer' : ''; } });
    addEventListener('keydown', (e) => { if (e.key === 'Escape' && abierto && pantalla.classList.contains('activa')) visitar(null); });
    addEventListener('resize', () => { if (abierto) mundo?.visitar(abierto, tapa()); });
    return { alEntrar() { pintar(); armar(); }, pintar, visitar, visitarModo: (id) => visitar(lugarDeModo(id)?.id || null) };
}
