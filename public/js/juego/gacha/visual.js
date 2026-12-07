// Juego gacha: lo visual propio del gacha (iconos de recursos dibujados en SVG, números que suben,
// monedas y diamantes que vuelan a la barra y la apertura de sobres con cartas que se voltean).
// Arte original de Copa Cantera. Respeta «reducir movimiento» del sistema.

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

// «mvp»: la carta dorada con los fragmentos del MVP de un sobre del evento (subasta)
const NOMBRE_RAREZA = { normal: 'Normal', epico: 'Épico', leyenda: 'Leyenda', mvp: 'MVP' };
const ORDEN_RAREZA = ['normal', 'epico', 'leyenda', 'mvp'];

/**
 * Apertura de sobre: el sobre tiembla, explota en luz del color de la mejor carta y las cartas
 * salen boca abajo y se voltean una por una. Tocar volta todas; «Continuar» cierra. Regresa una promesa.
 * `cartas` = [{ id, rareza, cantidad }], `nombreDe(id)`, `sonar(nombre)`.
 */
export function revelarSobre(cartas, { nombreDe = (id) => id, sonar = () => {} } = {}) {
    return new Promise((listo) => {
        const mejor = cartas.reduce((m, c) => (ORDEN_RAREZA.indexOf(c.rareza) > ORDEN_RAREZA.indexOf(m) ? c.rareza : m), 'normal');
        const capa = document.createElement('div');
        capa.className = `ccg-revelar mejor-${mejor}`;
        capa.setAttribute('role', 'dialog');
        capa.setAttribute('aria-label', 'Abriendo sobre');
        capa.innerHTML = `
          <div class="ccg-rayos"></div>
          <div class="ccg-sobre-cerrado"><i class="fa-solid fa-futbol"></i><b>COPA CANTERA</b></div>
          <div class="ccg-cartas ${cartas.length > 1 ? 'muchas' : ''} ${cartas.length > 12 ? 'montones' : ''}">${cartas.map((c, i) => `
            <div class="ccg-carta rareza-${c.rareza}" style="--i:${i}">
              <div class="ccg-cara atras"><i class="fa-solid fa-futbol"></i></div>
              <div class="ccg-cara frente"><small>${NOMBRE_RAREZA[c.rareza] || c.rareza}</small><b>${escapar(nombreDe(c.id))}</b><span>+${c.cantidad} frag.</span>${c.veces > 1 ? `<em class="ccg-veces">×${c.veces}</em>` : ''}</div>
            </div>`).join('')}</div>
          <button class="btn primario ccg-continuar" hidden>Continuar</button>`;
        document.body.appendChild(capa);
        const cartasEl = [...capa.querySelectorAll('.ccg-carta')];
        const boton = capa.querySelector('.ccg-continuar');
        const tiempos = [];
        let volteadas = 0;
        const voltear = (el) => {
            if (el.classList.contains('volteada')) return;
            el.classList.add('volteada');
            volteadas++;
            if (el.classList.contains('rareza-leyenda')) sonar('victoria');
            else if (el.classList.contains('rareza-epico')) sonar('superListo');
            if (volteadas === cartasEl.length) boton.hidden = false;
        };
        const rapido = sinMovimiento();
        capa.classList.add('fase-sobre');
        tiempos.push(setTimeout(() => { capa.classList.remove('fase-sobre'); capa.classList.add('fase-luz'); sonar('superListo'); }, rapido ? 0 : 900));
        tiempos.push(setTimeout(() => {
            capa.classList.remove('fase-luz'); capa.classList.add('fase-cartas');
            // Con muchas cartas (sobre de 100) se voltean más rápido para no esperar tanto
            const paso = cartasEl.length > 12 ? 70 : 180;
            cartasEl.forEach((el, i) => tiempos.push(setTimeout(() => voltear(el), rapido ? 0 : 450 + i * paso)));
        }, rapido ? 0 : 1500));
        capa.addEventListener('click', (e) => {
            if (e.target === boton) {
                tiempos.forEach(clearTimeout);
                capa.classList.add('saliendo');
                setTimeout(() => { capa.remove(); listo(); }, rapido ? 0 : 250);
                return;
            }
            // Tocar adelanta: se voltean todas
            if (capa.classList.contains('fase-cartas')) cartasEl.forEach(voltear);
        });
    });
}

function escapar(t) {
    return String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
