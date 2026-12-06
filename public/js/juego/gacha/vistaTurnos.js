// Juego gacha: pantalla del partido por turnos (p-gacha-turnos). Dibuja la cancha completa en un canvas
// (tu equipo a la izquierda, el rival a la derecha, cada uno en su mitad), los botones de la acción del
// turno y anima el balón de un lado a otro. Las reglas están en turnos.js; el torneo no usa esta pantalla.
import {
    CANCHA, TURNOS, DEFENSAS, crearPartidoTurnos, accionesDisponibles, elegirDefensa, jugar, defensaIa, accionIa,
    resultadoTurnos, posesionesTotales,
} from './turnos.js';
import { ENERGIA, FURIA } from './combate.js';

const VELOCIDADES = [1, 2, 3];
const espera = (ms) => new Promise(r => setTimeout(r, ms));

/**
 * Empieza un partido por turnos. `mios` y `rivales`: jugadores del partido (el primero es el portero).
 * `colores` = [tuyo, rival] ({ camisa, numero, portero }). `alTerminar(partido)` recibe lo que pide
 * cerrarPartido; `alAbandonar()` cuando el jugador sale.
 */
export function iniciarPartidoTurnos({ $, esc, sonar = () => {}, mios, rivales, nombreRival, formacion, semilla, energiaInicial, nivelCuenta, nivel, colores, alTerminar, alAbandonar }) {
    const p = crearPartidoTurnos({ mios, rivales, formacion, semilla, energiaInicial, nivelCuenta, nivel });
    const canvas = $('gt-cancha'), ctx2d = canvas.getContext('2d');
    const estado = { auto: false, vel: 0, ocupado: false, balon: null, flash: null, terminado: false, eligePase: false };
    const bal = { x: 0, y: 0 };
    let escala = 1, ox = 0, oy = 0, cuadro = 0;
    $('gt-nombre-rival').textContent = nombreRival;
    $('gt-auto').classList.remove('activo');
    $('gt-vel').textContent = 'x1';

    // ------------------------------------------------------------ Dibujo

    function ajustar() {
        const caja = canvas.parentElement.getBoundingClientRect();
        const dpr = Math.min(2, devicePixelRatio || 1);
        const w = Math.max(200, caja.width), h = Math.max(120, caja.height);
        canvas.width = w * dpr; canvas.height = h * dpr;
        canvas.style.width = `${w}px`; canvas.style.height = `${h}px`;
        // La cancha completa cabe entera (con margen para las porterías)
        escala = Math.min((w - 24) / (CANCHA.largo + 2), (h - 16) / CANCHA.ancho) * dpr;
        ox = (w * dpr - CANCHA.largo * escala) / 2; oy = (h * dpr - CANCHA.ancho * escala) / 2;
    }
    const X = (x) => ox + x * escala, Y = (y) => oy + y * escala;

    function dibujarCancha() {
        const c = ctx2d, L = CANCHA.largo, A = CANCHA.ancho;
        c.fillStyle = '#0b3d1f'; c.fillRect(0, 0, canvas.width, canvas.height);
        for (let k = 0; k < 10; k++) { c.fillStyle = k % 2 ? '#15803d' : '#16a34a'; c.fillRect(X(k * L / 10), Y(0), escala * L / 10 + 1, escala * A); }
        // Las mitades se tiñen un poco con el color de cada equipo
        c.fillStyle = `${colores[0].camisa}22`; c.fillRect(X(0), Y(0), escala * L / 2, escala * A);
        c.fillStyle = `${colores[1].camisa}22`; c.fillRect(X(L / 2), Y(0), escala * L / 2, escala * A);
        c.strokeStyle = '#ffffffcc'; c.lineWidth = Math.max(1.5, escala * 0.12);
        c.strokeRect(X(0), Y(0), escala * L, escala * A);
        c.beginPath(); c.moveTo(X(L / 2), Y(0)); c.lineTo(X(L / 2), Y(A)); c.stroke();
        c.beginPath(); c.arc(X(L / 2), Y(A / 2), escala * 3, 0, Math.PI * 2); c.stroke();
        for (const lado of [0, 1]) {
            const x0 = lado ? L - 5 : 0;
            c.strokeRect(X(x0), Y(A / 2 - 5), escala * 5, escala * 10);
            // Portería
            c.fillStyle = '#ffffffdd';
            c.fillRect(lado ? X(L) : X(-1), Y(A / 2 - 2.5), escala, escala * 5);
        }
    }

    function dibujarJugador(j, t) {
        const c = ctx2d, col = colores[j.eq];
        const conBalon = !p.fin && j.eq === p.eq && j.i === p.portador;
        const vaiven = j.lesionado ? 0 : Math.sin(t / 500 + j.i * 1.7 + j.eq) * 0.18;
        const x = X(j.x), y = Y(j.y + vaiven), r = escala * 1.15;
        if (conBalon) { c.fillStyle = '#facc1555'; c.beginPath(); c.arc(x, y, r * 1.9, 0, Math.PI * 2); c.fill(); }
        // Furia: anillo que se llena
        c.lineWidth = Math.max(2, escala * 0.22);
        c.strokeStyle = '#00000055'; c.beginPath(); c.arc(x, y, r * 1.35, 0, Math.PI * 2); c.stroke();
        if (j.furia > 0 && !j.portero) {
            c.strokeStyle = j.furia >= FURIA.llena ? '#f43f5e' : '#fb923c';
            c.beginPath(); c.arc(x, y, r * 1.35, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * j.furia / FURIA.llena); c.stroke();
        }
        c.fillStyle = j.lesionado ? '#6b7280' : j.portero ? col.portero : col.camisa;
        c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
        c.strokeStyle = estado.eligePase && j.eq === 0 && !j.portero && j.i !== p.portador && !j.lesionado ? '#facc15' : '#ffffff';
        c.lineWidth = Math.max(1.5, escala * (estado.eligePase && j.eq === 0 ? 0.25 : 0.12));
        c.stroke();
        if (j.mvp) { c.fillStyle = '#fbbf24'; c.font = `${Math.round(r * 0.9)}px system-ui`; c.textAlign = 'center'; c.fillText('♛', x, y - r * 1.6); }
        c.fillStyle = col.numero || '#fff';
        c.font = `700 ${Math.round(r * 0.95)}px system-ui`; c.textAlign = 'center'; c.textBaseline = 'middle';
        c.fillText(j.portero ? 'P' : String(j.i + 1), x, y + 1);
        c.fillStyle = '#fff'; c.font = `600 ${Math.round(r * 0.62)}px system-ui`; c.textBaseline = 'top';
        c.fillText(corto(j.nombre), x, y + r * 1.45);
    }
    const corto = (n) => String(n || '').split(' ')[0].slice(0, 10);

    function dibujar(t) {
        dibujarCancha();
        for (const eq of p.equipos) for (const j of eq) dibujarJugador(j, t);
        // Defensa elegida (icono en la mitad del que defiende)
        if (p.defensa) {
            const lado = 1 - p.eq;
            ctx2d.fillStyle = '#ffffffcc'; ctx2d.font = `600 ${Math.round(escala * 0.8)}px system-ui`; ctx2d.textAlign = 'center'; ctx2d.textBaseline = 'top';
            ctx2d.fillText(DEFENSAS[p.defensa].nombre.toUpperCase(), X(lado ? CANCHA.largo * 0.75 : CANCHA.largo * 0.25), Y(0.4));
        }
        // Balón
        const b = estado.balon ? estado.balon : posicionBalon();
        bal.x = b.x; bal.y = b.y;
        ctx2d.fillStyle = '#ffffff'; ctx2d.strokeStyle = '#111'; ctx2d.lineWidth = Math.max(1, escala * 0.08);
        ctx2d.beginPath(); ctx2d.arc(X(b.x), Y(b.y), escala * 0.5, 0, Math.PI * 2); ctx2d.fill(); ctx2d.stroke();
        if (estado.flash && t < estado.flash.hasta) {
            ctx2d.fillStyle = estado.flash.color; ctx2d.font = `900 ${Math.round(escala * 4)}px system-ui`; ctx2d.textAlign = 'center'; ctx2d.textBaseline = 'middle';
            ctx2d.strokeStyle = '#000a'; ctx2d.lineWidth = escala * 0.4;
            ctx2d.strokeText(estado.flash.texto, X(CANCHA.largo / 2), Y(CANCHA.ancho / 2));
            ctx2d.fillText(estado.flash.texto, X(CANCHA.largo / 2), Y(CANCHA.ancho / 2));
        }
    }
    function posicionBalon() {
        const j = p.equipos[p.eq][p.portador];
        return { x: j.x + (j.eq === 0 ? 1.2 : -1.2), y: j.y + 0.6 };
    }
    function bucle(t) {
        if (estado.terminado) return;
        dibujar(t);
        cuadro = requestAnimationFrame(bucle);
    }

    /** Mueve el balón de `a` a `b` en `ms` (más rápido con x2/x3). */
    async function moverBalon(a, b, ms, arco = 0) {
        const dur = ms / VELOCIDADES[estado.vel];
        const t0 = performance.now();
        while (true) {
            const k = Math.min(1, (performance.now() - t0) / dur);
            const e = 1 - (1 - k) ** 2;
            estado.balon = { x: a.x + (b.x - a.x) * e, y: a.y + (b.y - a.y) * e - Math.sin(Math.PI * k) * arco };
            if (k >= 1) break;
            await espera(16);
        }
        estado.balon = null;
    }
    function flash(texto, color = '#facc15', ms = 1100) {
        estado.flash = { texto, color, hasta: performance.now() + ms / VELOCIDADES[estado.vel] };
    }
    const narrar = (html) => { $('gt-narrador').innerHTML = html; };

    // ------------------------------------------------------------ Barra de arriba y botones

    function pintarHud() {
        $('gt-goles-mio').textContent = p.goles[0];
        $('gt-goles-suyo').textContent = p.goles[1];
        const n = Math.min(posesionesTotales(p), Math.max(p.posesiones[0], p.posesiones[1]) + 1);
        $('gt-posesion').textContent = p.extra ? `Prórroga · ronda ${p.extra}` : `Posesión ${n} de ${p.posesionesPorEquipo}`;
        $('gt-turno').textContent = p.fin ? 'Final' : p.eq === 0 ? (p.defensaPendiente ? 'El rival se acomoda' : 'Tu balón') : (p.defensaPendiente ? 'Elige cómo defender' : 'Balón del rival');
        $('gt-energia').innerHTML = `<i class="fa-solid fa-bolt"></i> ${p.energia[0]}/${ENERGIA.maxima}<small>${p.pases}/${TURNOS.pasesMaximos} pases${p.eq === 0 && p.combo ? ` · racha +${p.combo * 8} %` : ''}</small>`;
    }

    function pintarBotones() {
        const caja = $('gt-acciones');
        const mio = !estado.auto && !estado.ocupado && !p.fin;
        estado.eligePase = false;
        if (mio && p.eq === 1 && p.defensaPendiente) {
            caja.innerHTML = `<div class="gt-fila">${Object.entries(DEFENSAS).map(([k, d]) => `<button class="btn gt-btn" data-defensa="${k}"><i class="fa-solid ${d.icono}"></i> ${esc(d.nombre)}<small>${esc(d.detalle)}</small></button>`).join('')}</div>`;
            return;
        }
        if (mio && p.eq === 0 && !p.defensaPendiente) {
            const acc = accionesDisponibles(p);
            const pases = acc.filter(a => a.tipo === 'pase');
            estado.eligePase = pases.some(a => !a.motivo);
            const b = (a, html, extra = '') => `<button class="btn gt-btn ${extra}" data-tipo="${a.tipo}" ${a.a !== undefined ? `data-a="${a.a}"` : ''} ${a.k !== undefined ? `data-k="${a.k}"` : ''} ${a.motivo ? `disabled title="${esc(a.motivo)}"` : ''}>${html}</button>`;
            caja.innerHTML = `<div class="gt-fila">${pases.map(a => b(a, `<i class="fa-solid fa-arrow-right"></i> ${esc(corto(a.nombre))}`, 'gt-pase')).join('')}</div>
              <div class="gt-fila">${b(acc.find(a => a.tipo === 'tiro'), '<i class="fa-solid fa-futbol"></i> Tirar', 'primario')}
              ${acc.filter(a => a.tipo === 'jugada').map(a => b(a, `${a.k + 1} · ${esc(a.nombre)}<small>${a.costo} <i class="fa-solid fa-bolt"></i>${a.motivo ? ` · ${esc(a.motivo)}` : ''}</small>`)).join('')}
              ${(() => { const s = acc.find(a => a.tipo === 'super'); return b(s, `<i class="fa-solid fa-fire"></i> ${esc(s.nombre)}<small>${s.motivo ? esc(s.motivo) : '¡Súper listo!'}</small>`, s.motivo ? '' : 'gt-super'); })()}</div>`;
            return;
        }
        caja.innerHTML = `<p class="gt-espera">${p.fin ? '' : estado.auto ? 'AUTO: la máquina juega por ti' : p.eq === 1 ? 'Juega el rival…' : '…'}</p>`;
    }

    // ------------------------------------------------------------ Animar lo que pasó

    async function animar(e) {
        const eqs = p.equipos;
        if (!e) return;
        if (e.tipo === 'defensa') {
            narrar(`${e.eq === 0 ? 'Defiendes' : 'El rival defiende'} con <b>${esc(DEFENSAS[e.modo].nombre)}</b>`);
            await espera(350 / VELOCIDADES[estado.vel]);
            return;
        }
        if (e.tipo === 'jugada') {
            const j = eqs[e.eq][e.de];
            sonar('boton');
            narrar(`<b>${esc(j.nombre)}</b> prepara <b>${esc(e.nombre)}</b> (${e.costo} <i class="fa-solid fa-bolt"></i>)`);
            flash(e.nombre, '#a5f3fc', 800);
            await espera(700 / VELOCIDADES[estado.vel]);
            return;
        }
        if (e.tipo === 'pase') {
            const de = eqs[e.eq][e.de], a = eqs[e.eq][e.a];
            sonar('pase');
            const destino = e.resultado === 'cortado' ? eqs[1 - e.eq][e.por] : a;
            await moverBalon(posicionDe(de), posicionDe(destino), 380 + Math.hypot(de.x - destino.x, de.y - destino.y) * 22, 0.6);
            narrar(e.resultado === 'cortado'
                ? `¡<b>${esc(eqs[1 - e.eq][e.por].nombre)}</b> corta el pase de ${esc(de.nombre)}!`
                : `${esc(de.nombre)} la pasa a <b>${esc(a.nombre)}</b>`);
            if (e.resultado === 'cortado') { flash('¡CORTADO!', '#fca5a5', 800); await espera(500 / VELOCIDADES[estado.vel]); }
            return;
        }
        if (e.tipo === 'tiro') {
            const j = eqs[e.eq][e.de], otro = eqs[1 - e.eq];
            if (e.superNombre) { flash(e.superNombre.toUpperCase(), e.mvp ? '#fbbf24' : '#f43f5e', 1000); sonar('super'); await espera(800 / VELOCIDADES[estado.vel]); }
            else sonar('tiro');
            const fin = e.resultado === 'bloqueado' ? posicionDe(otro[e.por]) : e.resultado === 'atajada' ? posicionDe(otro[0]) : e.resultado === 'fuera' ? { x: e.destino.x, y: e.destino.y + (e.destino.y > 10 ? 5 : -5) } : e.destino;
            await moverBalon(posicionDe(j), fin, 520, 1.2);
            const extra = `${e.critico ? ' ¡Crítico!' : ''}${e.jugada ? ` (${esc(e.jugada)})` : ''}`;
            if (e.resultado === 'gol') {
                sonar('gol'); navigator.vibrate?.(e.eq === 0 ? [60, 40, 120] : 40);
                flash('¡GOL!', e.eq === 0 ? '#facc15' : '#f87171', 1400);
                narrar(`¡Gol de <b>${esc(j.nombre)}</b>!${extra}`);
                await espera(1300 / VELOCIDADES[estado.vel]);
            } else if (e.resultado === 'atajada') {
                sonar('atajada');
                narrar(`Tira ${esc(j.nombre)}${extra} y <b>${esc(otro[0].nombre)}</b> la ataja`);
                flash('¡ATAJADA!', '#93c5fd', 900);
                await espera(700 / VELOCIDADES[estado.vel]);
            } else if (e.resultado === 'bloqueado') {
                sonar('atajada');
                narrar(`¡Balonazo! <b>${esc(otro[e.por].nombre)}</b> bloquea el tiro de ${esc(j.nombre)} (−${e.dano} aguante)${e.lesionado ? ' y sale lesionado' : ''}`);
                flash('¡BLOQUEO!', '#c4b5fd', 900);
                await espera(700 / VELOCIDADES[estado.vel]);
            } else {
                narrar(`Tira ${esc(j.nombre)}… ¡afuera!`);
                await espera(600 / VELOCIDADES[estado.vel]);
            }
            return;
        }
        if (e.tipo === 'prorroga') { narrar(`<b>Empate:</b> prórroga, ronda ${e.ronda}. Cada tiro pega más fuerte.`); flash('PRÓRROGA', '#fde68a', 1200); await espera(1000 / VELOCIDADES[estado.vel]); }
    }
    const posicionDe = (j) => ({ x: j.x + (j.eq === 0 ? 1.2 : -1.2), y: j.y + 0.6 });

    /** Hace una acción (tuya o de la máquina) y anima lo que salió. */
    async function hacer(fn) {
        if (estado.ocupado || estado.terminado) return;
        estado.ocupado = true;
        pintarBotones();
        const antes = p.eventos.length;
        fn();
        for (const e of p.eventos.slice(antes)) await animar(e);
        estado.ocupado = false;
        pintarHud();
        if (p.fin) return terminar();
        siguiente();
    }

    /** Lo que sigue: si le toca a la máquina (o AUTO), juega sola después de una pausa. */
    function siguiente() {
        pintarHud();
        pintarBotones();
        const maquina = estado.auto || (p.defensaPendiente ? p.eq === 0 : p.eq === 1);
        if (!maquina) {
            if (p.eq === 0 && !p.defensaPendiente) narrar(`<b>${esc(p.equipos[0][p.portador].nombre)}</b> tiene el balón: pasa (toca a un compañero), tira o usa una jugada`);
            else if (p.defensaPendiente) narrar('El rival ataca: <b>elige cómo defender</b>');
            return;
        }
        setTimeout(() => {
            if (estado.terminado || estado.ocupado) return;
            hacer(() => (p.defensaPendiente ? elegirDefensa(p, defensaIa(p)) : jugar(p, accionIa(p))));
        }, (p.defensaPendiente ? 250 : 650) / VELOCIDADES[estado.vel]);
    }

    function terminar() {
        if (estado.terminado) return;
        estado.terminado = true;
        cancelAnimationFrame(cuadro);
        dibujar(performance.now());
        narrar(p.ganador === 0 ? '<b>¡Ganaste!</b>' : 'Perdiste este partido');
        flash(p.ganador === 0 ? '¡GANASTE!' : 'FINAL', p.ganador === 0 ? '#facc15' : '#e5e7eb', 2000);
        dibujar(performance.now());
        quitar();
        setTimeout(() => alTerminar(resultadoTurnos(p)), 1500);
    }

    // ------------------------------------------------------------ Eventos

    const alClicBoton = (ev) => {
        const b = ev.target.closest('button');
        if (!b || b.disabled || estado.ocupado) return;
        if (b.dataset.defensa) return hacer(() => elegirDefensa(p, b.dataset.defensa));
        const tipo = b.dataset.tipo;
        if (!tipo) return;
        const accion = { tipo, a: b.dataset.a !== undefined ? Number(b.dataset.a) : undefined, k: b.dataset.k !== undefined ? Number(b.dataset.k) : undefined };
        hacer(() => jugar(p, accion));
    };
    // Tocar a un compañero en la cancha = pasarle
    const alClicCancha = (ev) => {
        if (!estado.eligePase || estado.ocupado || estado.auto) return;
        const r = canvas.getBoundingClientRect(), dpr = canvas.width / r.width;
        const x = ((ev.clientX - r.left) * dpr - ox) / escala, y = ((ev.clientY - r.top) * dpr - oy) / escala;
        const cerca = p.equipos[0].filter(j => !j.portero && j.i !== p.portador && !j.lesionado).sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))[0];
        if (cerca && Math.hypot(cerca.x - x, cerca.y - y) < 3.5) hacer(() => jugar(p, { tipo: 'pase', a: cerca.i }));
    };
    const alAuto = () => {
        estado.auto = !estado.auto;
        $('gt-auto').classList.toggle('activo', estado.auto);
        sonar('boton');
        if (!estado.ocupado) siguiente();
    };
    const alVel = () => {
        estado.vel = (estado.vel + 1) % VELOCIDADES.length;
        $('gt-vel').textContent = `x${VELOCIDADES[estado.vel]}`;
    };
    const alSalir = () => {
        if (!confirm('¿Salir del partido? Cuenta como derrota.')) return;
        estado.terminado = true;
        cancelAnimationFrame(cuadro);
        quitar();
        alAbandonar();
    };
    function quitar() {
        $('gt-acciones').removeEventListener('click', alClicBoton);
        canvas.removeEventListener('click', alClicCancha);
        $('gt-auto').removeEventListener('click', alAuto);
        $('gt-vel').removeEventListener('click', alVel);
        $('gt-salir').removeEventListener('click', alSalir);
        removeEventListener('resize', ajustar);
    }
    $('gt-acciones').addEventListener('click', alClicBoton);
    canvas.addEventListener('click', alClicCancha);
    $('gt-auto').addEventListener('click', alAuto);
    $('gt-vel').addEventListener('click', alVel);
    $('gt-salir').addEventListener('click', alSalir);
    addEventListener('resize', ajustar);

    requestAnimationFrame(() => {
        ajustar();
        cuadro = requestAnimationFrame(bucle);
        narrar('¡Empieza el partido! Cada equipo en su mitad: el balón va de un lado a otro por turnos.');
        siguiente();
    });
    return { partido: p, detener: () => { estado.terminado = true; cancelAnimationFrame(cuadro); quitar(); } };
}
