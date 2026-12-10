// Juego gacha: lo visual propio del gacha (iconos de recursos dibujados en SVG, números que suben,
// monedas y diamantes que vuelan a la barra, la apertura de sobres, el cofre de premios, la pantalla «VS»,
// partículas, brillo holográfico, pantalla de carga y vibración al tocar). Las reglas puras están en efectos.js.
// Arte original de Copa Cantera. Respeta «reducir movimiento» del sistema.

import {
    NOMBRE_RAREZA, ORDEN_RAREZA, mejorRareza, esEspecial, temblorDe, ordenarResumen, conteoRarezas, totalFragmentos,
    particulasDe, tipDe,
} from './efectos.js';
import { figuraPorDefecto } from './avatar.js';

const GRAD = {
    diamante: `<defs><linearGradient id="ccg-diam" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#cffafe"/><stop offset=".45" stop-color="#22d3ee"/><stop offset="1" stop-color="#7c3aed"/></linearGradient></defs>`,
    moneda: `<defs><radialGradient id="ccg-mon" cx=".35" cy=".3" r=".85"><stop offset="0" stop-color="#fffbe0"/><stop offset=".45" stop-color="#facc15"/><stop offset="1" stop-color="#b45309"/></radialGradient></defs>`,
    energia: `<defs><linearGradient id="ccg-ene" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f5d0fe"/><stop offset="1" stop-color="#9333ea"/></linearGradient></defs>`,
    rayo: `<defs><linearGradient id="ccg-rayo" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fef9c3"/><stop offset=".5" stop-color="#facc15"/><stop offset="1" stop-color="#ea580c"/></linearGradient></defs>`,
};

// Los degradados van una sola vez en un SVG invisible pero «pintado» (si vivieran dentro de una
// pantalla oculta con display:none, el navegador no los aplicaría en las demás).
if (typeof document !== 'undefined' && !document.getElementById('ccg-degradados')) {
    const poner = () => document.body.insertAdjacentHTML('afterbegin',
        `<svg id="ccg-degradados" width="0" height="0" style="position:absolute;width:0;height:0" aria-hidden="true">${Object.values(GRAD).join('')}</svg>`);
    if (document.body) poner(); else document.addEventListener('DOMContentLoaded', poner);
}

/** Iconos SVG de los recursos principales (los demás siguen con Font Awesome).
 *  `energia` es el rayo morado del poder; `rayo` el amarillo de la energía de juego. */
export const ICONOS = {
    rayo: `<svg class="ccg-ico" viewBox="0 0 32 32" aria-hidden="true">
      <path d="M18 3L6 18h8l-2 11 13-16h-8z" fill="url(#ccg-rayo)" stroke="#fffbeb" stroke-width="1.3" stroke-linejoin="round"/>
      <path d="M17 6.5L10 16" stroke="#fff" stroke-width="1.4" stroke-linecap="round" opacity=".7"/></svg>`,
    diamantes: `<svg class="ccg-ico" viewBox="0 0 32 32" aria-hidden="true">
      <path d="M9 5h14l6 8-13 15L3 13z" fill="url(#ccg-diam)" stroke="#e0f2fe" stroke-width="1.3" stroke-linejoin="round"/>
      <path d="M3 13h26M9 5l4 8 3 15M23 5l-4 8-3 15M13 13l3-8 3 8" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="1"/>
      <path d="M10 7l2.6 5H5.6z" fill="#fff" opacity=".75"/></svg>`,
    monedas: `<svg class="ccg-ico" viewBox="0 0 32 32" aria-hidden="true">
      <circle cx="16" cy="16" r="13" fill="url(#ccg-mon)" stroke="#92400e" stroke-width="1.5"/>
      <circle cx="16" cy="16" r="9.6" fill="none" stroke="#fde68a" stroke-width="1.2" opacity=".85"/>
      <path d="M16 9.5l1.9 4 4.3.5-3.2 2.9.9 4.3-3.9-2.2-3.9 2.2.9-4.3-3.2-2.9 4.3-.5z" fill="#fde047" stroke="#b45309" stroke-width=".8"/>
      <path d="M8 11a9 9 0 0 1 6-4" stroke="#fff" stroke-width="1.7" stroke-linecap="round" fill="none" opacity=".85"/></svg>`,
    energia: `<svg class="ccg-ico" viewBox="0 0 32 32" aria-hidden="true">
      <path d="M18 3L6 18h8l-2 11 13-16h-8z" fill="url(#ccg-ene)" stroke="#fae8ff" stroke-width="1.3" stroke-linejoin="round"/></svg>`,
    // Arte propio de los recursos que antes usaban iconos genéricos (colores sólidos, sin gradientes compartidos)
    insignias: `<svg class="ccg-ico" viewBox="0 0 32 32" aria-hidden="true">
      <path d="M9 2h5l2 7 2-7h5l-4 10H13z" fill="#dc2626" stroke="#fecaca" stroke-width=".8"/>
      <circle cx="16" cy="20" r="9" fill="#f59e0b" stroke="#fef3c7" stroke-width="1.4"/>
      <path d="M16 14.5l1.7 3.5 3.8.5-2.8 2.6.7 3.8-3.4-1.9-3.4 1.9.7-3.8-2.8-2.6 3.8-.5z" fill="#fffbeb"/></svg>`,
    materialAscenso: `<svg class="ccg-ico" viewBox="0 0 32 32" aria-hidden="true">
      <path d="M16 3l10 9h-6v6h-8v-6H6z" fill="#a855f7" stroke="#f3e8ff" stroke-width="1.3" stroke-linejoin="round"/>
      <rect x="10" y="21" width="12" height="3" rx="1.5" fill="#c084fc"/><rect x="11" y="26" width="10" height="3" rx="1.5" fill="#7c3aed"/></svg>`,
    libroHabilidad: `<svg class="ccg-ico" viewBox="0 0 32 32" aria-hidden="true">
      <path d="M5 6c4-1 8-1 11 2v19c-3-3-7-3-11-2z" fill="#0ea5e9" stroke="#e0f2fe" stroke-width="1.2" stroke-linejoin="round"/>
      <path d="M27 6c-4-1-8-1-11 2v19c3-3 7-3 11-2z" fill="#0284c7" stroke="#e0f2fe" stroke-width="1.2" stroke-linejoin="round"/>
      <path d="M20 12l1 2 2 .3-1.5 1.4.4 2-1.9-1-1.9 1 .4-2-1.5-1.4 2-.3z" fill="#fde047"/></svg>`,
    tokensGuerra: `<svg class="ccg-ico" viewBox="0 0 32 32" aria-hidden="true">
      <circle cx="16" cy="16" r="13" fill="#7f1d1d" stroke="#fca5a5" stroke-width="1.5"/>
      <path d="M12 8v16M12 9h10l-3 4 3 4H12" fill="#ef4444" stroke="#fee2e2" stroke-width="1.4" stroke-linejoin="round"/></svg>`,
};

/** Arte de los sobres (SVG): 'gratis' (verde), 'uno' (azul y morado) y 'diez' (dorado, tres sobres apilados). */
const COLORES_SOBRE = { gratis: ['#16a34a', '#0e7490', '#bbf7d0'], uno: ['#1d4ed8', '#7c3aed', '#c4b5fd'], diez: ['#b45309', '#f59e0b', '#fde68a'], cien: ['#6d28d9', '#db2777', '#fbcfe8'], evento: ['#b91c1c', '#f59e0b', '#fde68a'] };
export function sobreArte(tipo = 'uno') {
    const [a, b, luz] = COLORES_SOBRE[tipo] || COLORES_SOBRE.uno;
    const id = `ccg-sobre-${tipo}`;
    const uno = (dx, dy, giro, op = 1) => `<g transform="translate(${dx} ${dy}) rotate(${giro} 40 52)" opacity="${op}">
        <rect x="10" y="6" width="60" height="92" rx="8" fill="url(#${id})" stroke="${luz}" stroke-width="2.4"/>
        <path d="M10 30 L40 50 L70 30" fill="none" stroke="${luz}" stroke-width="2" stroke-linejoin="round" opacity=".8"/>
        <path d="M14 10h22l-20 64z" fill="#fff" opacity=".12"/>
        <circle cx="40" cy="62" r="13" fill="rgba(2,6,23,.35)" stroke="${luz}" stroke-width="2"/>
        <path d="M40 53.5l2.6 5.4 5.9.8-4.3 4.1 1 5.8-5.2-2.8-5.2 2.8 1-5.8-4.3-4.1 5.9-.8z" fill="${luz}"/>
      </g>`;
    return `<svg class="ccg-sobre-arte" viewBox="0 0 80 104" aria-hidden="true">
      <defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs>
      ${tipo === 'diez' ? uno(-7, 3, -9, .55) + uno(7, 3, 9, .75) : ''}${tipo === 'cien' ? uno(-12, 6, -16, .4) + uno(12, 6, 16, .4) + uno(-6, 3, -8, .65) + uno(6, 3, 8, .65) : ''}${uno(0, 0, 0)}
    </svg>`;
}

export const iconoRecurso = (k, fa = 'fa-circle') => ICONOS[k] || `<i class="fa-solid ${fa}"></i>`;

const sinMovimiento = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; } };
const fmt = (n) => Math.round(n).toLocaleString('es-MX');

/** Píldora de recurso al estilo de los gacha: icono grande a la izquierda y el número. */
export function pildora(k, n, etiqueta = '') {
    return `<span class="ccg-pildora" data-recurso="${k}" title="${etiqueta}">${iconoRecurso(k)}<b data-valor="${Math.round(n)}">${fmt(n)}</b></span>`;
}

/** Sube (o baja) el número de `el` hasta `a` en `ms`. */
export function contar(el, a, ms = 700) {
    if (!el) return;
    const de = Number(el.dataset.valor ?? String(el.textContent).replace(/[^\d-]/g, '')) || 0;
    el.dataset.valor = String(Math.round(a));
    if (de === a || sinMovimiento()) { el.textContent = fmt(a); return; }
    const t0 = performance.now();
    el.classList.add('ccg-subiendo');
    const paso = (t) => {
        const k = Math.min(1, (t - t0) / ms), e = 1 - (1 - k) ** 3;
        el.textContent = fmt(de + (a - de) * e);
        if (k < 1) requestAnimationFrame(paso); else el.classList.remove('ccg-subiendo');
    };
    requestAnimationFrame(paso);
}

/** Monedas o diamantes que salen de `desde` (elemento o {x,y}) y vuelan a `hacia` (elemento). */
export function lluvia(tipo, desde, hacia, cuantos = 8) {
    if (!hacia || sinMovimiento() || !ICONOS[tipo]) return;
    const r0 = desde?.getBoundingClientRect ? desde.getBoundingClientRect() : { left: desde?.x ?? innerWidth / 2, top: desde?.y ?? innerHeight / 2, width: 0, height: 0 };
    const r1 = hacia.getBoundingClientRect();
    const x0 = r0.left + r0.width / 2, y0 = r0.top + r0.height / 2;
    const x1 = r1.left + 14, y1 = r1.top + r1.height / 2;
    for (let i = 0; i < cuantos; i++) {
        const el = document.createElement('div');
        el.className = 'ccg-vuela';
        el.innerHTML = ICONOS[tipo];
        document.body.appendChild(el);
        const ax = (Math.random() - 0.5) * 140, ay = -40 - Math.random() * 90;
        const anim = el.animate([
            { transform: `translate(${x0}px, ${y0}px) scale(.4)`, opacity: 0 },
            { transform: `translate(${x0 + ax}px, ${y0 + ay}px) scale(1.15)`, opacity: 1, offset: 0.35 },
            { transform: `translate(${x1}px, ${y1}px) scale(.6)`, opacity: 0.9 },
        ], { duration: 750 + i * 60, easing: 'cubic-bezier(.3,.7,.4,1)', fill: 'forwards' });
        anim.onfinish = () => { el.remove(); hacia.classList.remove('ccg-golpe'); void hacia.offsetWidth; hacia.classList.add('ccg-golpe'); };
    }
}

// ------------------------------------------------------------------ Vibración (la de sonido.js, que respeta el silencio)

let vibrarFn = (ms) => { try { navigator.vibrate?.(ms); } catch { /* sin vibración */ } };
/** juego.js conecta aquí el `vibrar` de sonido.js (no vibra con el sonido apagado). */
export function ponerVibrar(fn) { if (typeof fn === 'function') vibrarFn = fn; }
export const vibrar = (ms) => vibrarFn(ms);

/** Un icono que vuela de (x0, y0) a (x1, y1). */
function volarUno(x0, y0, x1, y1, html, { dur = 700, retraso = 0, clase = '', alLlegar = null, padre = document.body } = {}) {
    const el = document.createElement('div');
    el.className = `ccg-vuela ${clase}`;
    el.innerHTML = html;
    padre.appendChild(el);
    const ax = (Math.random() - 0.5) * 120, ay = -30 - Math.random() * 70;
    const anim = el.animate([
        { transform: `translate(${x0}px, ${y0}px) scale(.5)`, opacity: 0 },
        { transform: `translate(${x0 + ax}px, ${y0 + ay}px) scale(1.1)`, opacity: 1, offset: 0.35 },
        { transform: `translate(${x1}px, ${y1}px) scale(.6)`, opacity: 0.9 },
    ], { duration: dur, delay: retraso, easing: 'cubic-bezier(.3,.7,.4,1)', fill: 'forwards' });
    anim.onfinish = () => { el.remove(); alLlegar?.(); };
}
const centro = (el) => { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; };

/** Temblor de la capa y destello blanco: más fuerte cuanto más rara la carta (1 épico, 2 leyenda, 3 MVP). */
function sacudir(capa, n) {
    if (!n || sinMovimiento()) return;
    capa.classList.remove('temblor-1', 'temblor-2', 'temblor-3');
    void capa.offsetWidth;
    capa.classList.add(`temblor-${Math.min(3, n)}`);
    const d = document.createElement('i');
    d.className = `ccg-destello d-${Math.min(3, n)}`;
    capa.appendChild(d);
    setTimeout(() => d.remove(), 700);
    vibrar(20 + n * 25);
}

/**
 * Apertura de sobre. El sobre (con el arte de su tipo) brilla del color de la mejor carta que trae; se abre
 * deslizando el dedo para rasgarlo (o tocándolo / Enter). Explota en luz y las cartas se voltean una por una:
 * las épicas o mejores hacen temblar la pantalla con un destello, y las leyendas y MVP tienen su revelación a
 * pantalla completa (silueta negra y luego el jugador). «Saltar» (o tocar) voltea de golpe las comunes pero se
 * detiene en cada leyenda o MVP. Con varias cartas termina en un resumen ordenado por rareza; los fragmentos
 * vuelan al contador de arriba. «Continuar» cierra. Regresa una promesa.
 * `cartas` = [{ id, rareza, cantidad, veces? }], `nombreDe(id)`, `arteDe(id)` (busto SVG, opcional),
 * `tipo` del sobre (gratis, uno, diez, cien, evento), `sonar(nombre)`.
 */
export function revelarSobre(cartas, { nombreDe = (id) => id, sonar = () => {}, arteDe = null, tipo = 'uno' } = {}) {
    return new Promise((listo) => {
        const mejor = mejorRareza(cartas);
        const rapido = sinMovimiento();
        const conArte = !!arteDe && cartas.length <= 12;
        const arte = (id) => { try { return arteDe ? arteDe(id) : ''; } catch { return ''; } };
        const nombreR = (r) => NOMBRE_RAREZA[r] || escapar(r);
        const frente = (c) => `<div class="ccg-cara frente">${conArte ? `<span class="ccg-carta-arte">${arte(c.id)}</span>` : ''}<small>${nombreR(c.rareza)}</small><b>${escapar(nombreDe(c.id))}</b><span>+${c.cantidad} frag.</span>${c.veces > 1 ? `<em class="ccg-veces">×${c.veces}</em>` : ''}</div>`;
        const capa = document.createElement('div');
        capa.className = `ccg-revelar mejor-${mejor}`;
        capa.setAttribute('role', 'dialog');
        capa.setAttribute('aria-modal', 'true');
        capa.setAttribute('aria-label', 'Abriendo sobre');
        capa.innerHTML = `
          <div class="ccg-rayos"></div>
          <div class="ccg-frag-total" hidden><i class="fa-solid fa-puzzle-piece"></i><b data-valor="0">0</b><small>fragmentos</small></div>
          <button class="ccg-sobre-cerrado brillo-${mejor}" aria-label="Abrir el sobre (desliza o toca)">
            <span class="ccg-sobre-cuerpo">${sobreArte(tipo)}</span>
            <span class="ccg-tira" aria-hidden="true"></span>
            <span class="ccg-chispas" aria-hidden="true">${Array.from({ length: 8 }, (_, k) => `<i style="--k:${k}"></i>`).join('')}</span>
          </button>
          <p class="ccg-pista" aria-hidden="true"><i class="fa-solid fa-hand-pointer"></i> Desliza para rasgar</p>
          <div class="ccg-cartas ${cartas.length > 1 ? 'muchas' : ''} ${cartas.length > 12 ? 'montones' : ''}">${cartas.map((c, i) => `
            <div class="ccg-carta rareza-${c.rareza}" style="--i:${i}">
              <div class="ccg-cara atras"><i class="fa-solid fa-futbol"></i></div>${frente(c)}
            </div>`).join('')}</div>
          <div class="ccg-resumen" hidden></div>
          <div class="ccg-botones">
            <button class="btn ccg-saltar" hidden><i class="fa-solid fa-forward"></i> Saltar</button>
            <button class="btn primario ccg-continuar" hidden>Continuar</button>
          </div>`;
        document.body.appendChild(capa);
        const sobre = capa.querySelector('.ccg-sobre-cerrado');
        const cartasEl = [...capa.querySelectorAll('.ccg-carta')];
        const btnSaltar = capa.querySelector('.ccg-saltar'), btnSeguir = capa.querySelector('.ccg-continuar');
        const tiempos = [];
        const esperar = (ms) => new Promise(r => { tiempos.push(setTimeout(r, rapido ? 0 : ms)); });
        let saltando = false, abierto = false, despertar = null;
        // Espera entre cartas que «Saltar» corta de inmediato
        const pausa = (ms) => new Promise(r => { despertar = r; tiempos.push(setTimeout(r, rapido ? 0 : ms)); });

        const voltear = (el, c) => {
            if (el.classList.contains('volteada')) return;
            el.classList.add('volteada');
            if (esEspecial(c.rareza)) sonar('victoria');
            else if (c.rareza === 'epico') sonar('superListo');
            if (!saltando || esEspecial(c.rareza)) sacudir(capa, temblorDe(c.rareza));
        };

        // Leyenda o MVP: pantalla completa con la silueta negra que luego se revela
        const revelacion = (c) => new Promise((r) => {
            const capaE = document.createElement('div');
            capaE.className = `ccg-especial rareza-${c.rareza}`;
            capaE.innerHTML = `<div class="ccg-rayos"></div>
              <div class="ccg-especial-silueta">${arte(c.id) || '<i class="fa-solid fa-crown"></i>'}</div>
              <div class="ccg-especial-texto"><small>¡${nombreR(c.rareza)}!</small><b>${escapar(nombreDe(c.id))}</b><span>+${c.cantidad} fragmentos</span></div>
              <small class="ccg-especial-toca">Toca para seguir</small>`;
            capa.appendChild(capaE);
            let puede = false, hecho = false;
            const cerrar = () => {
                if (!puede || hecho) return;
                hecho = true;
                capaE.classList.add('saliendo');
                setTimeout(() => { capaE.remove(); r(); }, 250);
            };
            tiempos.push(setTimeout(() => { capaE.classList.add('revelada'); sacudir(capa, temblorDe(c.rareza)); sonar('victoria'); puede = true; }, 900));
            tiempos.push(setTimeout(cerrar, 3400));
            capaE.addEventListener('click', (e) => { e.stopPropagation(); cerrar(); });
        });

        // Los fragmentos vuelan de las cartas al contador de arriba
        const volarFragmentos = (origenes) => {
            const caja = capa.querySelector('.ccg-frag-total');
            caja.hidden = false;
            const destino = centro(caja.querySelector('i'));
            const vuelan = rapido ? [] : origenes.slice(0, 24);
            vuelan.forEach((o, k) => {
                const p = centro(o);
                volarUno(p.x, p.y, destino.x, destino.y, '<i class="fa-solid fa-puzzle-piece"></i>', {
                    dur: 650, retraso: k * 45, clase: 'ccg-vuela-frag', padre: capa,
                    alLlegar: () => { caja.classList.remove('ccg-golpe'); void caja.offsetWidth; caja.classList.add('ccg-golpe'); },
                });
            });
            contar(caja.querySelector('b'), totalFragmentos(cartas), 650 + vuelan.length * 45);
        };

        const resumen = async () => {
            const orden = ordenarResumen(cartas);
            const n = conteoRarezas(cartas);
            const caja = capa.querySelector('.ccg-resumen');
            caja.innerHTML = `<div class="ccg-resumen-cabeza">${ORDEN_RAREZA.filter(r => n[r]).reverse().map(r => `<span class="cc-etiqueta rareza-${r}">${nombreR(r)} ×${n[r]}</span>`).join('')}</div>
              <div class="ccg-resumen-grid">${orden.map((c, k) => `<div class="ccg-mini rareza-${c.rareza}" style="--i:${Math.min(k, 30)}">${conArte ? `<span class="ccg-carta-arte">${arte(c.id)}</span>` : ''}<small>${nombreR(c.rareza)}</small><b>${escapar(nombreDe(c.id))}</b><span>+${c.cantidad}</span>${c.veces > 1 ? `<em class="ccg-veces">×${c.veces}</em>` : ''}</div>`).join('')}</div>`;
            capa.classList.remove('fase-cartas');
            capa.classList.add('fase-resumen');
            caja.hidden = false;
            await esperar(380);
            volarFragmentos([...caja.querySelectorAll('.ccg-mini')]);
        };

        async function abrir() {
            if (abierto) return;
            abierto = true;
            sobre.disabled = true;
            sobre.style.setProperty('--corte', 1);
            capa.classList.remove('fase-sobre', 'con-pista');
            capa.classList.add('fase-luz');
            sonar('superListo');
            sacudir(capa, Math.max(1, temblorDe(mejor)));
            await esperar(650);
            capa.classList.remove('fase-luz');
            capa.classList.add('fase-cartas');
            btnSaltar.hidden = cartasEl.length < 2;
            await esperar(350);
            // Con muchas cartas (sobre de 100) se voltean más rápido para no esperar tanto
            const paso = cartasEl.length > 12 ? 70 : 180;
            for (let i = 0; i < cartasEl.length; i++) {
                if (!saltando) await pausa(paso);
                voltear(cartasEl[i], cartas[i]);
                if (esEspecial(cartas[i].rareza) && !rapido) { await esperar(350); await revelacion(cartas[i]); }
            }
            btnSaltar.hidden = true;
            await esperar(cartasEl.length > 1 ? 550 : 300);
            if (cartas.length > 1) await resumen();
            else volarFragmentos(cartasEl);
            btnSeguir.hidden = false;
            btnSeguir.focus({ preventScroll: true });
        }

        const cerrarTodo = () => {
            tiempos.forEach(clearTimeout);
            capa.classList.add('saliendo');
            setTimeout(() => { capa.remove(); listo(); }, rapido ? 0 : 250);
        };

        capa.classList.add('fase-sobre');
        if (rapido) abrir();
        else {
            // Rasgar: deslizar sobre el sobre corta la tira de arriba; al 65 % se abre
            let x0 = null, ancho = 1, movio = false;
            sobre.addEventListener('pointerdown', (e) => {
                x0 = e.clientX; ancho = sobre.getBoundingClientRect().width || 1; movio = false;
                try { sobre.setPointerCapture(e.pointerId); } catch { /* sin captura */ }
            });
            sobre.addEventListener('pointermove', (e) => {
                if (x0 === null || abierto) return;
                const k = Math.max(0, Math.min(1, Math.abs(e.clientX - x0) / ancho));
                if (k > 0.06) movio = true;
                sobre.style.setProperty('--corte', k.toFixed(3));
                if (k >= 0.65) { x0 = null; vibrar(30); abrir(); }
            });
            const soltar = () => { if (x0 === null) return; x0 = null; if (!abierto) sobre.style.setProperty('--corte', 0); };
            sobre.addEventListener('pointerup', soltar);
            sobre.addEventListener('pointercancel', soltar);
            // Tocar (o Enter con el teclado) también lo abre
            sobre.addEventListener('click', () => { if (!movio) abrir(); });
            tiempos.push(setTimeout(() => { if (!abierto) capa.classList.add('con-pista'); }, 900));
            sobre.focus({ preventScroll: true });
        }

        capa.addEventListener('click', (e) => {
            if (e.target.closest('.ccg-continuar')) { cerrarTodo(); return; }
            if (e.target.closest('.ccg-especial')) return;
            // «Saltar» o tocar mientras se voltean: las comunes de golpe, pero se detiene en leyendas y MVP
            if (e.target.closest('.ccg-saltar') || capa.classList.contains('fase-cartas')) {
                saltando = true;
                btnSaltar.hidden = true;
                despertar?.();
            }
        });
    });
}

// ------------------------------------------------------------------ Holográfico y paralaje

let movimientoActivo = false;
/**
 * Pone --px y --py (de -1 a 1) en la raíz según el puntero (computadora) o la inclinación del teléfono.
 * Los usan el brillo holográfico de las cartas altas y el paralaje del estadio del home.
 */
export function activarMovimiento() {
    if (movimientoActivo || typeof document === 'undefined' || sinMovimiento()) return;
    movimientoActivo = true;
    const raiz = document.documentElement;
    let pend = null;
    const poner = (x, y) => {
        const v = [Math.max(-1, Math.min(1, x)), Math.max(-1, Math.min(1, y))];
        if (pend) { pend = v; return; }
        pend = v;
        requestAnimationFrame(() => { raiz.style.setProperty('--px', pend[0].toFixed(3)); raiz.style.setProperty('--py', pend[1].toFixed(3)); pend = null; });
    };
    addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') poner(e.clientX / innerWidth * 2 - 1, e.clientY / innerHeight * 2 - 1); }, { passive: true });
    // Inclinación: relativa a como se tenía el teléfono al empezar (acostado, los ejes se cruzan)
    let base = null;
    addEventListener('deviceorientation', (e) => {
        if (e.beta == null || e.gamma == null) return;
        const acostado = Math.abs(screen.orientation?.angle || 0) === 90;
        const a = acostado ? e.beta : e.gamma, b = acostado ? e.gamma : e.beta;
        if (!base) base = [a, b];
        poner((a - base[0]) / 25, (b - base[1]) / 25);
    }, { passive: true });
}

/** Partículas que suben del jugador según su categoría (chispas, pétalos, llamas o estrellas). */
export function particulasHtml(cat) {
    const t = particulasDe(cat);
    if (!t) return '';
    return `<span class="ccg-particulas p-${t}" aria-hidden="true">${Array.from({ length: 7 }, (_, k) => `<i style="--k:${k}"></i>`).join('')}</span>`;
}

/** Explosión de luz alrededor de `el` (subir de nivel, estrella nueva). */
export function estallido(el, color = 'var(--cc-oro)') {
    if (!el || sinMovimiento()) return;
    const { x, y } = centro(el);
    for (let k = 0; k < 14; k++) {
        const p = document.createElement('i');
        p.className = 'ccg-estallido';
        p.style.background = color;
        document.body.appendChild(p);
        const a = k / 14 * Math.PI * 2, d = 36 + Math.random() * 46;
        p.animate([
            { transform: `translate(${x}px, ${y}px) scale(1)`, opacity: 1 },
            { transform: `translate(${x + Math.cos(a) * d}px, ${y + Math.sin(a) * d}px) scale(.2)`, opacity: 0 },
        ], { duration: 720, easing: 'cubic-bezier(.2,.8,.3,1)' }).onfinish = () => p.remove();
    }
}

// ------------------------------------------------------------------ Cofre de premios

const COFRE_SVG = `<svg viewBox="0 0 96 80" aria-hidden="true">
  <path class="ccg-cofre-tapa" d="M10 30 Q48 2 86 30 V38 H10z" fill="#b45309" stroke="#fde68a" stroke-width="3" stroke-linejoin="round"/>
  <rect x="10" y="36" width="76" height="38" rx="5" fill="#92400e" stroke="#fde68a" stroke-width="3"/>
  <path d="M10 48h76M30 36v38M66 36v38" stroke="#fbbf24" stroke-width="3"/>
  <rect x="41" y="42" width="14" height="16" rx="3" fill="#facc15" stroke="#78350f" stroke-width="2"/>
  <path d="M14 40h18" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity=".5"/></svg>`;

/** Monedas, diamantes (o lo que sea `icono`) caen a un cofre con un contador que sube. No bloquea. */
export function cofre(icono, cantidad, { sonar = () => {} } = {}) {
    if (typeof document === 'undefined' || sinMovimiento() || !(cantidad > 0)) return Promise.resolve();
    return new Promise((listo) => {
        const capa = document.createElement('div');
        capa.className = 'ccg-cofre';
        capa.setAttribute('aria-hidden', 'true');
        capa.innerHTML = `<div class="ccg-cofre-caja">${COFRE_SVG}</div><b class="ccg-cofre-cuenta">+0</b>`;
        document.body.appendChild(capa);
        const caja = capa.querySelector('.ccg-cofre-caja'), cuenta = capa.querySelector('b');
        const { x: x1, y: yc } = centro(caja), y1 = yc - 6;
        const n = Math.min(10, 3 + Math.floor(Math.log10(cantidad + 1) * 2));
        let llegaron = 0;
        for (let k = 0; k < n; k++) {
            const el = document.createElement('div');
            el.className = 'ccg-vuela';
            el.innerHTML = icono;
            capa.appendChild(el);
            const x0 = x1 + (Math.random() - 0.5) * 180;
            el.animate([
                { transform: `translate(${x0}px, -40px) rotate(0deg)`, opacity: 0 },
                { transform: `translate(${x0}px, ${y1 * 0.45}px) rotate(120deg)`, opacity: 1, offset: 0.4 },
                { transform: `translate(${x1}px, ${y1}px) scale(.5) rotate(240deg)`, opacity: 0.8 },
            ], { duration: 620, delay: 180 + k * 75, easing: 'cubic-bezier(.5,0,.7,1)', fill: 'forwards' }).onfinish = () => {
                el.remove();
                llegaron++;
                caja.classList.remove('golpe'); void caja.offsetWidth; caja.classList.add('golpe');
                cuenta.textContent = `+${fmt(cantidad * llegaron / n)}`;
                if (llegaron === n) {
                    capa.classList.add('lleno');
                    sonar('superListo');
                    setTimeout(() => { capa.classList.add('saliendo'); setTimeout(() => { capa.remove(); listo(); }, 300); }, 750);
                }
            };
        }
    });
}

// ------------------------------------------------------------------ Partido: VS, estrellas y confeti

/** Pantalla «VS» antes del partido: los dos equipos entran por los lados y chocan al centro. */
export function introVs({ mio, suyo, titulo = '' }) {
    if (typeof document === 'undefined' || sinMovimiento()) return Promise.resolve();
    return new Promise((listo) => {
        const capa = document.createElement('div');
        capa.className = 'ccg-vs';
        capa.setAttribute('role', 'dialog');
        capa.setAttribute('aria-label', `${mio.nombre} contra ${suyo.nombre}`);
        const lado = (x, cls) => `<div class="ccg-vs-lado ${cls}"><span class="ccg-vs-figura">${x.figura || ''}</span><b>${escapar(x.nombre)}</b>${x.dato ? `<small>${escapar(x.dato)}</small>` : ''}</div>`;
        capa.innerHTML = `${lado(mio, 'mio')}${lado(suyo, 'suyo')}<div class="ccg-vs-centro"><i>VS</i>${titulo ? `<small>${escapar(titulo)}</small>` : ''}</div>`;
        document.body.appendChild(capa);
        let fuera = false;
        const cerrar = () => { if (fuera) return; fuera = true; capa.classList.add('saliendo'); setTimeout(() => { capa.remove(); listo(); }, 300); };
        setTimeout(() => vibrar(40), 600);
        setTimeout(cerrar, 2100);
        capa.addEventListener('click', cerrar);
    });
}

/** 3 estrellas del resultado: las ganadas caen una por una con sonido. */
export function estrellasCaen(el, n, { sonar = () => {} } = {}) {
    if (!el) return;
    el.innerHTML = [0, 1, 2].map(k => `<i class="fa-solid fa-star ${k < n ? 'si' : ''}" style="--k:${k}"></i>`).join('');
    el.setAttribute('aria-label', `${n} de 3 estrellas`);
    el.hidden = false;
    if (sinMovimiento()) return;
    for (let k = 0; k < n; k++) setTimeout(() => { sonar(k === 2 ? 'victoria' : 'boton'); vibrar(20); }, 450 + k * 380);
}

/** Confeti de colores (los del uniforme) dentro de `el` (un .confeti). Vacío si no hay ganador. */
export function confeti(el, colores = []) {
    if (!el) return;
    if (sinMovimiento() || !colores.length) { el.innerHTML = ''; return; }
    el.innerHTML = Array.from({ length: 60 }, (_, i) =>
        `<i style="left:${(Math.random() * 100).toFixed(1)}%;background:${colores[i % colores.length]};animation-duration:${(2.2 + Math.random() * 2.5).toFixed(2)}s;animation-delay:${(Math.random() * 1.5).toFixed(2)}s"></i>`).join('');
}

// ------------------------------------------------------------------ Carga y toques

/** Pantalla de carga con un jugador corriendo y tips (sale solo si tarda más de `tras` ms). */
export function pantallaCarga({ tras = 250, texto = 'Entrando al vestidor…' } = {}) {
    let capa = null, giro = null;
    const t = setTimeout(() => {
        capa = document.createElement('div');
        capa.className = 'ccg-carga';
        capa.setAttribute('role', 'status');
        capa.setAttribute('aria-live', 'polite');
        let n = Math.floor(Math.random() * 1000);
        capa.innerHTML = `<div class="ccg-carga-cancha" aria-hidden="true"><span class="ccg-carga-jugador">${figuraPorDefecto('carga', { dorsal: 10 })}</span><i class="ccg-carga-balon fa-solid fa-futbol"></i></div>
          <b>${escapar(texto)}</b><p class="ccg-carga-tip"><i class="fa-solid fa-lightbulb"></i> <span>${escapar(tipDe(n))}</span></p>`;
        document.body.appendChild(capa);
        giro = setInterval(() => { const s = capa?.querySelector('.ccg-carga-tip span'); if (s) s.textContent = tipDe(++n); }, 3500);
    }, tras);
    return {
        cerrar() {
            clearTimeout(t); clearInterval(giro);
            if (!capa) return;
            const c = capa; capa = null;
            c.classList.add('saliendo');
            setTimeout(() => c.remove(), 250);
        },
    };
}

/** Filas esqueleto con brillo mientras carga una lista. */
export const esqueletoFilas = (n = 4, texto = 'Cargando…') => `<ul class="cc-lista ccg-esqueletos" role="status" aria-label="${escapar(texto)}">${'<li class="cc-fila ccg-esqueleto"><i></i><span><i></i><i></i></span></li>'.repeat(n)}</ul>`;

/** Vibración ligera al tocar botones del gacha (en teléfonos; respeta el sonido apagado). */
export function activarToques() {
    if (typeof document === 'undefined' || document.documentElement.dataset.ccgToques) return;
    document.documentElement.dataset.ccgToques = '1';
    document.addEventListener('pointerdown', (e) => {
        if (e.pointerType !== 'touch') return;
        const b = e.target.closest?.('.btn, .gh-op, .gh-ficha, .gh-tarjeta, .gh-evento-mvp, .cc-tarjeta, .chip, .cc-pestana, .icono, button.ccg-pildora, .gacha-cap, .gacha-nivel-historia, .ccg-volteable');
        if (!b || b.disabled || !b.closest('[id^="p-gacha"], .ccg-revelar')) return;
        vibrar(8);
    }, { passive: true });
}

function escapar(t) {
    return String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
