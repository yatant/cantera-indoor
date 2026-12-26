/**
 * Página de estreno (/estreno): presenta las canchas nuevas antes de abrir. Estilos en css/estreno.css, la
 * escena 3D en estreno/escena.js y las cuentas en estreno/recorrido.js. Sin 3D (teléfono sin WebGL, ahorro de
 * datos) se ve la misma historia con las canchas dibujadas.
 */
import { conviene3D } from './public-index/visor3d.js';
import { montarEscena } from './estreno/escena.js';
import { avance, limitar } from './estreno/recorrido.js';

const raiz = document.documentElement;
const quieto = matchMedia('(prefers-reduced-motion: reduce)').matches;
const paradas = [...document.querySelectorAll('.parada')];
const textos = paradas.map(s => s.querySelector('.parada-txt'));
const focos = [...document.querySelectorAll('.focos a')];
const pagina = document.querySelector('.pagina');
const mas = document.querySelector('.mas');
let escena = null, tramos = [], tapa = { ini: 0, fin: 0 }, pintado = -1;

const medir = () => {
    tramos = paradas.map(s => {
        const ini = s.getBoundingClientRect().top + scrollY;
        return { ini, fin: ini + Math.max(1, s.offsetHeight - s.firstElementChild.offsetHeight) };
    });
    // De la página al final de «muchas cosas más» el fondo es liso y tapa la escena
    tapa = { ini: pagina.getBoundingClientRect().top + scrollY, fin: mas.getBoundingClientRect().bottom + scrollY };
    pintado = -1;
    escena?.ponerTramos(tramos);
    alDesplazar();
};

function alDesplazar() {
    // Aquí no se mide nada de la página: medir en cada paso del desplazamiento lo traba
    const y = scrollY, p = avance(y, tramos);
    escena?.tapar(y >= tapa.ini && y + innerHeight <= tapa.fin);
    escena?.desplazar(y);
    if (p === pintado) return;
    pintado = p;
    textos.forEach((t, i) => {
        const v = limitar(1.25 - Math.abs(p - i) * 3.2);
        t.style.opacity = v;
        t.style.transform = quieto ? '' : `translateY(${(i - p) * 60}px)`;
        t.classList.toggle('visto', v > 0.4);
    });
    focos.forEach((f, i) => {
        f.classList.toggle('on', p > i - 0.12);
        if (Math.round(p) === i) f.setAttribute('aria-current', 'step'); else f.removeAttribute('aria-current');
    });
}

/* ---------- Tablero de la página: enseña lo que dice el renglón que se está leyendo ---------- */
const renglones = [...document.querySelectorAll('.funcion')];
const caras = [...document.querySelectorAll('.cara')];
const elegir = (n) => {
    renglones.forEach((r, i) => r.classList.toggle('on', i === n));
    caras.forEach((c, i) => c.classList.toggle('on', i === n));
};
const lector = new IntersectionObserver((es) => {
    for (const e of es) if (e.isIntersecting) elegir(renglones.indexOf(e.target));
}, { rootMargin: '-58% 0px -40% 0px' });
renglones.forEach(r => lector.observe(r));
elegir(0);

// En el tablero «en vivo» cae un gol cada tanto
const gol = document.querySelector('[data-gol]');
if (gol && !quieto) setInterval(() => {
    if (document.hidden || !caras[0].classList.contains('on')) return;
    gol.textContent = gol.textContent === '2' ? '3' : '2';
    gol.classList.remove('cae'); void gol.offsetWidth; gol.classList.add('cae');
}, 2600);

/* ---------- Letreros de lo que sigue: cada uno se prende al aparecer y así se queda ---------- */
const prende = new IntersectionObserver((es) => {
    for (const e of es) if (e.isIntersecting) { e.target.classList.add('on'); prende.unobserve(e.target); }
}, { threshold: 0.35 });
document.querySelectorAll('.neones li').forEach(l => prende.observe(l));

/* ---------- Arranque ---------- */
addEventListener('scroll', alDesplazar, { passive: true });
addEventListener('resize', medir);
document.fonts?.ready.then(medir);
medir();

const sin3D = () => { escena = null; raiz.classList.add('sin-3d', 'lista'); medir(); };
if (!conviene3D()) sin3D();
else montarEscena(document.querySelector('.escena'), { quieto, alPerder: sin3D })
    .then(e => {
        if (!e) return sin3D();
        escena = e;
        medir();
        raiz.classList.add('lista');
        setTimeout(() => escena?.empezar(), quieto ? 0 : 350);
    })
    .catch(sin3D);
