// Copa Cantera · Arcade: la pantalla de los minijuegos (cómo se juega, cuenta regresiva, pausa y resultado con
// estrellas, récord, premios y misiones). El 3D y los toques están en escenario.js; las cuentas, en reglas.js.
import { JUEGOS, registrarPartida, misionesDe, estrellasDe, sorpresa } from './reglas.js';
import { montarEscenario } from './escenario.js';
import { estrellasHtml } from '../complejo/pantalla.js';

const MODULOS = {
    tiro: () => import('./tiro.js'), guantes: () => import('./guantes.js'), corcholatas: () => import('./corcholatas.js'), padel: () => import('./padel.js'),
    muro: () => import('./muro.js'), tochito: () => import('./tochito.js'), bateo: () => import('./bateo.js'),
};
const fmt = (n) => Math.round(n).toLocaleString('es-MX');
const espera = (ms) => new Promise(r => setTimeout(r, ms));

/** `leer()`: el avance del arcade en tu cuenta; `cobrar(r)`: guarda la partida y paga → { antes, despues, xp, monedas, tope }; `premiar(n)`: puntos del vestidor; `gente(n)`: jugadores reales. */
export function crearArcade({ $, ir, sonar, vibrar, calidad, gente, leer, cobrar, premiar, dia, lugar }) {
    const panel = $('arcade-panel'), pantalla = $('p-arcade');
    const ui = { puntos: $('arcade-puntos'), izq: $('arcade-izq'), combo: $('arcade-combo'), aviso: $('arcade-aviso'), flotantes: $('arcade-flotantes'), botones: $('arcade-botones') };
    let id = null, esc = null, fase = 'fuera', turno = 0;

    const mostrar = (html, clase = '') => { panel.hidden = false; panel.className = `ar-panel ${clase}`; panel.innerHTML = html; panel.querySelector('.primario')?.focus({ preventScroll: true }); };
    const metasHtml = (j, puntos = -1) => `<ol class="ar-metas">${j.metas.map((m, i) => `<li class="${puntos >= m ? 'on' : ''}">${estrellasHtml(i + 1, i + 1)}<b>${fmt(m)}</b></li>`).join('')}</ol>`;
    const tactil = () => matchMedia('(pointer: coarse)').matches;

    async function preparar() {
        const mio = ++turno;
        esc?.destruir(); esc = null; ui.puntos.textContent = '0'; ui.combo.hidden = true;
        const [{ crear }, e] = await Promise.all([MODULOS[id](), montarEscenario({ caja: $('arcade-mundo'), ui, calidad, sonar, vibrar, gente, alTerminar: terminar })]);
        if (mio !== turno) { e?.destruir(); return false; }
        if (!e) throw new Error('sin 3D');
        esc = e; await e.preparar(crear);
        return mio === turno;
    }
    async function abrir(cual) {
        id = cual; fase = 'cargando'; const j = JUEGOS[id], a = leer();
        ir('arcade'); $('arcade-nombre').textContent = j.nombre; pantalla.style.setProperty('--c', j.color); pantalla.classList.remove('jugando');
        mostrar(`<div class="ar-caja ar-intro"><h2>${j.nombre}</h2><ol class="ar-como">${j.como.map(t => `<li>${t}</li>`).join('')}</ol>${tactil() ? '' : `<p class="ar-teclas"><i class="fa-solid fa-keyboard"></i> ${j.teclas}</p>`}
            ${metasHtml(j, a.records[id] || 0)}<p class="ar-record">${a.records[id] ? `Tu récord: <b>${fmt(a.records[id])}</b>` : 'Todavía no lo juegas'}</p>
            <div class="ar-acciones"><button class="btn fantasma" data-ar="salir"><i class="fa-solid fa-arrow-left"></i> Complejo</button><button class="btn grande primario" data-ar="empezar" disabled><i class="fa-solid fa-spinner fa-spin"></i> Preparando…</button></div></div>`, 'intro');
        try {
            if (!await preparar()) return;
            fase = 'intro'; const b = panel.querySelector('[data-ar="empezar"]');
            if (b) { b.disabled = false; b.innerHTML = '<i class="fa-solid fa-play"></i> Jugar'; b.focus({ preventScroll: true }); }
        } catch (e) { fallo(e); }
    }
    function fallo(e) {
        console.error(e); fase = 'error'; esc?.destruir(); esc = null;
        mostrar('<div class="ar-caja"><h2>No abrió</h2><p>Este minijuego necesita gráficos 3D y conexión la primera vez. Revisa tu internet y vuelve a intentar.</p><div class="ar-acciones"><button class="btn fantasma" data-ar="salir">Complejo</button><button class="btn primario" data-ar="reintentar">Reintentar</button></div></div>');
    }
    async function empezar() {
        if (fase !== 'intro') return;
        fase = 'cuenta'; const mio = turno; panel.hidden = true; pantalla.classList.add('jugando');
        for (const n of ['3', '2', '1']) { cuenta(n); sonar('boton'); await espera(560); if (mio !== turno) return; }
        cuenta('¡Ya!'); sonar('silbato'); fase = 'jugando'; esc.empezar();
        if (document.hidden) pausar(true);
    }
    function cuenta(t) { ui.aviso.textContent = t; ui.aviso.className = 'ar-aviso cuenta'; void ui.aviso.offsetWidth; ui.aviso.classList.add('ver'); clearTimeout(cuenta.t); cuenta.t = setTimeout(() => ui.aviso.classList.remove('ver'), 520); }
    function pausar(si) {
        if (si && fase === 'jugando') { fase = 'pausa'; esc.pausar(true); mostrar('<div class="ar-caja ar-pausa"><h2>Pausa</h2><div class="ar-acciones columna"><button class="btn grande primario" data-ar="seguir"><i class="fa-solid fa-play"></i> Seguir</button><button class="btn" data-ar="otra"><i class="fa-solid fa-rotate-right"></i> Empezar de nuevo</button><button class="btn fantasma" data-ar="salir"><i class="fa-solid fa-arrow-left"></i> Complejo</button></div></div>'); } else if (!si && fase === 'pausa') { fase = 'jugando'; panel.hidden = true; esc.pausar(false); }
    }
    async function otra() {
        fase = 'cargando'; pantalla.classList.remove('jugando');
        mostrar('<div class="ar-caja ar-espera"><i class="fa-solid fa-spinner fa-spin"></i></div>');
        try { if (await preparar()) { fase = 'intro'; empezar(); } } catch (e) { fallo(e); }
    }
    /** Si tu cuenta no pudo guardar, igual sale el resultado (con sus botones) en vez de quedarse la cancha congelada. */
    function cobrarSeguro(r) {
        try { return cobrar(r); } catch (e) { console.error(e); return { antes: { nivel: 1, avance: 0 }, despues: { nivel: 1, avance: 0 }, xp: 0, monedas: 0, fallo: true }; }
    }
    async function terminar({ puntos, hechos }) {
        if (fase !== 'jugando' && fase !== 'pausa') return;
        fase = 'fin'; const mio = turno, j = JUEGOS[id], antes = leer(), r = registrarPartida(antes, id, puntos, hechos, dia());
        const pago = cobrarSeguro(r), n0 = pago.antes, n1 = pago.despues, subio = n1.nivel > n0.nivel;
        pantalla.classList.remove('jugando');
        const sig = j.metas.find(m => puntos < m), mis = misionesDe(dia()).find(m => m.juego === id && !r.arcade.cobradas.includes(m.id));
        mostrar(`<div class="ar-caja ar-fin"><div class="ar-dos"><div><h2>${r.estrellas === 3 ? '¡Perfecto!' : r.estrellas ? '¡Bien jugado!' : 'Buen intento'}</h2>
            <div class="ar-fin-estrellas">${[0, 1, 2].map(i => `<i class="fa-solid fa-star" data-e="${i}"></i>`).join('')}</div>
            <p class="ar-total" id="arcade-total">0</p>${r.record ? '<p class="ar-nuevo"><i class="fa-solid fa-crown"></i> Récord nuevo</p>' : `<p class="ar-record">Tu récord: <b>${fmt(r.mejor)}</b></p>`}
            </div><div><p class="ar-meta">${sig ? `Te faltaron <b>${fmt(sig - puntos)}</b> para ${j.metas.indexOf(sig) + 1 === 1 ? 'la primera estrella' : `${j.metas.indexOf(sig) + 1} estrellas`}` : 'Tienes las 3 estrellas'}</p>
            <div class="ar-xp"><b>${n1.nivel}</b><span class="cc-progreso" id="arcade-xp" style="--v:${Math.round((subio ? 0 : n0.avance) * 100)}%"></span><small>Nivel de tu cuenta</small></div>
            <ul class="ar-premios"><li><i class="fa-solid fa-star"></i> +${fmt(pago.xp)} XP</li><li><i class="fa-solid fa-coins"></i> +${fmt(pago.monedas)}</li><li><i class="fa-solid fa-people-group"></i> +${r.xpJugador} XP a tus 6</li></ul>${pago.fallo ? '<p class="ar-record">No se pudieron guardar tus premios.</p>' : ''}${pago.tope ? '<p class="ar-record">Llegaste al tope de hoy: mañana sigues sumando.</p>' : ''}
            ${subio ? `<p class="ar-nuevo">¡Tu cuenta subió al nivel ${n1.nivel}!</p>` : ''}${r.cumplidas.map(m => `<p class="ar-mision hecha"><i class="fa-solid fa-circle-check"></i> ${m.texto}</p>`).join('')}${mis ? `<p class="ar-mision"><i class="fa-solid fa-gift"></i> ${mis.texto} <b>${r.arcade.avance[mis.id] || 0}/${mis.meta}</b></p>` : ''}</div></div>
            <div class="ar-acciones"><button class="btn fantasma" data-ar="salir"><i class="fa-solid fa-map"></i> Complejo</button><button class="btn" data-ar="sorpresa"><i class="fa-solid fa-shuffle"></i> Otro juego</button><button class="btn grande primario" data-ar="otra"><i class="fa-solid fa-rotate-right"></i> Otra vez</button></div></div>`, 'fin');
        premiar(r.vestidor);
        // Cuenta los puntos y prende las estrellas una por una
        const total = $('arcade-total'), quieto = matchMedia('(prefers-reduced-motion: reduce)').matches, t0 = performance.now(), dura = quieto ? 1 : 900; let puestas = 0;
        while (mio === turno && total.isConnected) {
            const u = Math.min(1, (performance.now() - t0) / dura), v = puntos * (1 - (1 - u) ** 3); total.textContent = fmt(v);
            const e = u >= 1 ? r.estrellas : Math.min(r.estrellas, estrellasDe(id, v));
            while (puestas < e) { panel.querySelector(`[data-e="${puestas}"]`)?.classList.add('on'); puestas++; sonar('superListo'); vibrar(25); }
            if (u >= 1) break;
            await new Promise(q => (document.hidden ? setTimeout(q, 30) : requestAnimationFrame(q)));
        }
        if (mio !== turno) return;
        $('arcade-xp')?.style.setProperty('--v', `${Math.round(n1.avance * 100)}%`);
        if (r.record || subio || r.cumplidas.length) sonar('victoria');
    }
    function salir() { turno++; fase = 'fuera'; esc?.destruir(); esc = null; panel.hidden = true; ir('inicio'); lugar?.(id); }

    pantalla.addEventListener('click', (e) => {
        const b = e.target.closest('[data-ar]'); if (!b || b.disabled) return;
        const q = b.dataset.ar; if (q !== 'empezar') sonar('boton');
        if (q === 'empezar') empezar(); else if (q === 'pausa') pausar(true); else if (q === 'seguir') pausar(false); else if (q === 'otra') otra(); else if (q === 'reintentar') abrir(id); else if (q === 'sorpresa') abrir(sorpresa(leer(), id)); else if (q === 'salir') salir();
    });
    document.addEventListener('visibilitychange', () => { if (document.hidden) pausar(true); });
    addEventListener('keydown', (e) => { if (!pantalla.classList.contains('activa')) return; if (e.key === 'Escape' || e.key.toLowerCase() === 'p') { if (fase === 'jugando') pausar(true); else if (fase === 'pausa') pausar(false); else if (e.key === 'Escape' && fase !== 'cuenta') salir(); } });
    return { abrir, get escenario() { return esc; }, get fase() { return fase; } };
}
