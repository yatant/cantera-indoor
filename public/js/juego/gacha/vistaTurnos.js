// Juego gacha: partido por turnos en la pantalla de partido de siempre (p-partido). Usa el mismo dibujo
// del juego (dibujo.js o dibujo3d.js: jugadores, estadio, balón y efectos), el mismo marcador y los mismos
// botones; solo la cámara se queda fija mostrando la cancha completa, con cada equipo en su mitad.
// Las reglas están en turnos.js; el torneo no usa este archivo.
import {
    CANCHA, DEFENSAS, PLANES, crearPartidoTurnos, accionesDisponibles, elegirDefensa, jugar, defensaIa, accionIa,
    resultadoTurnos, posesionesTotales, prepararDuelo, calidadPulso, planVisible, pasesDe, comboDe,
} from './turnos.js';
import { ENERGIA, FURIA } from './combate.js';
import { crearPartido } from '../motor.js';
import { LARGO, ANCHO, sentido } from '../cancha.js';
import { nuevoDibujo, configGraficos, configVista, VELOCIDADES, siguienteVelocidad } from '../partida.js';
import { cargarTres } from '../tres.js';
import { SUPER } from '../superpoderes.js';
import { sonar, vibrar, iniciarPublico, intensidadPublico, festejoPublico, detenerPublico } from '../sonido.js';
import { tonoPotencia } from './efectos.js';
import { crearDuelo } from './duelo.js';
import { deporteDe, lugarBeisbol, vueloBeisbol, narrarBeisbol, carreras, DIAMANTE, PITCHER } from './deportes.js';
import { crearCampoBeisbol } from './campoBeisbol.js';
import { prepararPorteria, soltarPorteria } from './porteria3d.js';
import { confeti } from './visual.js';
import { coloresConfeti } from './efectos.js';

/** Color del número de potencia de cada tiro (efectos.js → tonoPotencia). */
const COLOR_POTENCIA = { oro: '#fde047', rojo: '#ff6b5a', blanco: '#f8fafc', gris: '#cbd5e1' };

const $ = (id) => document.getElementById(id);
const leerLocal = (k, d) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } };
const guardarLocal = (k, v) => { try { localStorage.setItem(k, String(v)); } catch { /* sin almacenamiento */ } };
/** Nombre corto para los botones de pase: «Juan P.» (o «Refuerzo 3»). */
const corto = (n) => {
    const [a = '', b = ''] = String(n || '').trim().split(/\s+/);
    return (b ? `${a.slice(0, 10)} ${/^\d+$/.test(b) ? b : `${b[0]}.`}` : a.slice(0, 12));
};
const limitar = (v, a, b) => Math.max(a, Math.min(b, v));

/** Punto de turnos.js (x a lo largo, tu equipo a la izquierda) → punto de la cancha del dibujo. */
export function aCancha(t) {
    return { x: ANCHO * t.y / CANCHA.ancho, y: LARGO * (1 - t.x / CANCHA.largo) };
}

/**
 * Empieza un partido por turnos. `mios`: tus jugadores (el primero es el portero); `rival`: el rival
 * del torneo ({ nombre, jugadores }). `uniformes`, `estiloBalon` y `clima`: los mismos del partido de
 * siempre. `mods` ([tuyos, del rival]) y `posesiones`: los pone la Gira de leyendas. `alTerminar(resultado)` recibe lo que pide cerrarPartido. Regresa lo mismo que
 * iniciarPartida (pausar, reanudar, detener…), así la pausa del juego funciona igual.
 */
export function iniciarPartidoTurnos({ esc, mios, rival, formacion, semilla, energiaInicial, nivelCuenta, nivel, uniformes, estiloBalon = null, clima = 'despejado', ventaja = [1, 1], cancha = null, pasto = null, formacionRival = '2-1-2', mods = null, posesiones = undefined, deporte = 'futbol', alTerminar }) {
    // `deporte`: 'beisbol' en el reto diario (mismas reglas; deportes.js pone los nombres y lugares, campoBeisbol.js lo dibuja)
    const D = deporteDe(deporte), beis = D.id === 'beisbol', TIPOS_DEFENSA = D.defensas || DEFENSAS;
    // `cancha`/`pasto`: la cancha elegida en la previa (azul de 7, verde o roja; cancha.js → CANCHAS)
    const p = crearPartidoTurnos({ mios, rivales: rival.jugadores, formacion, semilla, energiaInicial, nivelCuenta, nivel, ventaja, formacionRival, manual: true, mods, deporte: D.id, ...(posesiones ? { posesiones } : {}) });
    // Partido del motor solo para dibujar: no se corre; sus jugadores y su balón se ponen desde `p`
    const vista = crearPartido({ miEquipo: mios, rival, nivel, semilla, duracion: 999, formaciones: [formacion, formacionRival], clima, gacha: { energiaInicial, nivelCuenta }, cancha });
    vista.fase = 'juego';
    vista.humanos = [true, false];
    vista.sinRadar = true;
    const n0 = mios.length;
    const fig = (j) => vista.jugadores[j.eq === 0 ? j.i : n0 + j.i];
    const portador = () => p.equipos[p.eq][p.portador];
    /** Béisbol: lo que se ve en el campo. Va un paso atrás de las reglas: cambia al terminar cada animación. */
    const campo = { eq: 0, portador: p.portador, corredores: [], defensa: null, central: 0, lanza: 0, swing: 0, vuela: false, bateador: null, pitcher: null };
    function fotoCampo() {
        Object.assign(campo, { eq: p.eq, portador: p.fin ? -1 : p.portador, corredores: [...p.corredores], defensa: p.defensa, central: 0, vuela: false });
        campo.bateador = p.fin ? null : fig(portador());
        campo.pitcher = fig(p.equipos[1 - p.eq][PITCHER]);
    }
    if (beis) { vista.beis = campo; fotoCampo(); }

    const pantalla = $('p-partido'), canvas = $('cancha');
    const goles = $('hud-goles'), reloj = $('hud-reloj'), puntos = $('hud-puntos'), racha = $('hud-racha');
    const mensaje = $('mensaje'), narrador = $('narrador');
    const botonA = $('boton-a'), botonB = $('boton-b'), botonC = $('boton-c'), botonD = $('boton-d');
    const etiquetaA = $('etiqueta-a'), etiquetaB = $('etiqueta-b'), etiquetaC = botonC.querySelector('span'), iconoSuper = $('icono-super');
    const panelJugadas = $('jugadas-gacha'), botonesJugada = [...panelJugadas.querySelectorAll('[data-jugada]')];
    const panelPases = $('pases-turnos');
    const hudEnergia = $('hud-energia'), energiaMia = $('energia-mia'), energiaSuya = $('energia-suya'), barraEnergia = $('energia-barra');
    const controlGacha = $('control-gacha'), btnAuto = $('btn-auto'), btnVel = $('btn-velocidad');

    const estado = { auto: false, velocidad: 1, ocupado: false, terminado: false, pausado: false, eligePase: false };
    const conDuelo3d = !beis && configGraficos() !== 'baja';
    const duelo = crearDuelo($('duelo-turnos'), { esc, sonar, vibrar, deporte: D.id, porteria: conDuelo3d ? prepararPorteria : null });
    if (conDuelo3d) prepararPorteria();
    /** El portero del equipo `eq` para dibujarlo en el duelo. */
    const porteroDe = (eq) => { const j = (eq ? rival.jugadores : mios)?.[0]; return { id: j?.id, dorsal: j?.dorsal, uniforme: uniformes?.[eq] }; };
    let dibujo = null, raf = 0, ultimo = performance.now(), t = 0, primero = true;
    let vuelo = null;            // { de, a, t0, dur, arco, tipo } del balón en el aire
    const pendientes = [];       // esperas en tiempo de juego (se detienen en la pausa y van más rápido con x2…)
    const esperar = (seg) => new Promise(r => pendientes.push({ hasta: t + seg, r }));

    // ------------------------------------------------------------ Dibujo (el de siempre)

    function prepararDibujo() {
        dibujo?.destruir?.();
        dibujo = beis ? crearCampoBeisbol({ canvas, en3d: configVista() === 'tresd', mini: configGraficos() === 'baja' }) : nuevoDibujo(canvas);
        dibujo.completa(true);
        dibujo.fiesta?.();
        dibujo.pasto?.(pasto);
        dibujo.estiloBalon(estiloBalon);
        if (configGraficos() === 'baja') dibujo.calidad('baja');
        dibujo.ajustar();
        dibujo.centrar(vista);
    }

    /** A dónde va cada jugador: su lugar de turnos.js, un poco adelante si ataca, sin salir de su mitad. */
    function meta(j) {
        if (beis) return fig(j).ruta?.[0] || lugarBeisbol(campo, j.eq, j.i);
        const c = aCancha(j);
        if (j.portero || j.lesionado) return c;
        const ataca = !p.fin && j.eq === p.eq;
        let paso = ataca ? 1.6 : 0;
        if (!ataca && p.defensa === 'presion') paso = 1.4;
        if (!ataca && p.defensa === 'bloque') paso = -1.8;
        const mitad = LARGO / 2;
        const y = c.y + sentido(j.eq) * paso;
        return { x: c.x, y: j.eq === 0 ? Math.max(mitad + 0.9, y) : Math.min(mitad - 0.9, y) };
    }

    function moverJugadores(dt) {
        const b = vista.balon;
        const conBalon = vuelo ? null : portador(), rapidez = beis ? 11 : 6;
        for (const eq of p.equipos) for (const j of eq) {
            const f = fig(j), m = meta(j);
            const quieto = beis || j.portero || j.lesionado;
            const mx = m.x + (quieto ? 0 : Math.sin(t * 0.7 + j.i * 1.9 + j.eq) * 0.45);
            const my = m.y + (quieto ? 0 : Math.cos(t * 0.55 + j.i * 1.3 + j.eq * 2) * 0.35);
            if (primero) { f.x = mx; f.y = my; }
            const dx = mx - f.x, dy = my - f.y, d = Math.hypot(dx, dy);
            const avance = Math.min(d, (f.ruta ? 15 : rapidez) * dt);
            if (f.ruta && d < 0.4) { f.ruta.shift(); if (!f.ruta.length) f.ruta = null; }
            const vx = d > 1e-3 ? dx / d * avance / Math.max(dt, 1e-3) : 0, vy = d > 1e-3 ? dy / d * avance / Math.max(dt, 1e-3) : 0;
            f.x += d > 1e-3 ? dx / d * avance : 0;
            f.y += d > 1e-3 ? dy / d * avance : 0;
            f.vx = vx; f.vy = vy;
            f.carrera += Math.hypot(vx, vy) * dt;
            // El que trae el balón mira a la portería rival; los demás, al balón
            if (!beis && conBalon === j) f.dir = { x: 0, y: sentido(j.eq) };
            else {
                const bx = b.x - f.x, by = b.y - f.y, n = Math.hypot(bx, by);
                if (n > 0.3) f.dir = { x: bx / n, y: by / n };
            }
            f.controlado = !!conBalon && conBalon === j && !p.fin;
            f.furia = j.furia;
            f.aturdido = j.lesionado ? 1 : 0;
            if (f.estirada > 0) f.estirada = Math.max(0, f.estirada - dt);
            if (f.barrida > 0) f.barrida = Math.max(0, f.barrida - dt);
        }
        vista.controlado = conBalon && conBalon.eq === 0 ? fig(conBalon).i : null;
        primero = false;
    }

    function moverBalon(dt) {
        const b = vista.balon;
        let x, y, z = 0;
        if (vuelo) {
            const k = limitar((t - vuelo.t0) / vuelo.dur, 0, 1);
            const e = vuelo.tipo === 'tiro' ? k : 1 - (1 - k) ** 2;
            x = vuelo.de.x + (vuelo.a.x - vuelo.de.x) * e;
            y = vuelo.de.y + (vuelo.a.y - vuelo.de.y) * e;
            z = Math.sin(Math.PI * k) * vuelo.arco + (vuelo.de.z || 0) * (1 - k) + (vuelo.a.z || 0) * k;
        } else {
            const f = fig(portador());
            x = f.x + f.dir.x * 0.45; y = f.y + f.dir.y * 0.45;
            if (beis) { x = campo.pitcher.x + 0.35; y = campo.pitcher.y + 0.2; z = 1; }
        }
        const d = Math.max(dt, 1e-3);
        b.vx = (x - b.x) / d; b.vy = (y - b.y) / d;
        b.x = x; b.y = y; b.z = z;
        b.dueno = vuelo ? null : fig(portador()).i;
        b.tipo = vuelo && vuelo.tipo === 'tiro' ? 'tiro' : null;
    }

    /** El balón va de donde está a `a` en `seg` (tiempo de juego); regresa cuando llega. */
    function lanzar(a, seg, arco = 0.4, tipo = 'pase') {
        const b = vista.balon;
        vuelo = { de: { x: b.x, y: b.y, z: beis ? b.z : 0 }, a, t0: t, dur: seg, arco, tipo };
        return esperar(seg);
    }
    /** Después de un tiro o un corte, el balón llega al que lo tiene ahora. */
    async function devolverBalon() {
        if (beis) { fotoCampo(); if (vuelo && !p.fin) await lanzar({ x: campo.pitcher.x, y: campo.pitcher.y, z: 1 }, 0.4, 1); vuelo = null; return; }
        if (!vuelo || p.fin) return;
        const f = fig(portador()), b = vista.balon;
        const destino = { x: f.x + f.dir.x * 0.45, y: f.y + f.dir.y * 0.45 };
        const d = Math.hypot(destino.x - b.x, destino.y - b.y);
        if (d > 0.6) await lanzar(destino, limitar(0.25 + d * 0.035, 0.3, 0.9), Math.min(2, d * 0.12));
        vuelo = null;
    }

    function cuadro(ahora) {
        raf = requestAnimationFrame(cuadro);
        const dt = Math.min(0.1, (ahora - ultimo) / 1000);
        ultimo = ahora;
        if (estado.pausado) return;
        const dj = dt * estado.velocidad;
        t += dj;
        if (beis) { campo.lanza = Math.max(0, campo.lanza - dj * 2); campo.swing = Math.max(0, campo.swing - dj * 2.6); }
        duelo.avanzar(dt);   // en tiempo real: la velocidad x2 no lo hace más difícil
        for (let k = pendientes.length - 1; k >= 0; k--) if (pendientes[k].hasta <= t) pendientes.splice(k, 1)[0].r();
        moverJugadores(dj);
        moverBalon(dj);
        const b = vista.balon;
        intensidadPublico(beis ? (b.tipo === 'tiro' ? 0.9 : 0.35) : Math.max(0, 1 - Math.min(b.y, LARGO - b.y) / 12) * (b.tipo === 'tiro' ? 1 : 0.6));
        dibujo.dibujar(vista, dt, uniformes);
    }

    // ------------------------------------------------------------ Marcador, avisos y narrador (los de siempre)

    let tMensaje = null, tNarrador = null;
    /** Gol tuyo: confeti de los colores de tu uniforme sobre la cancha, un par de segundos. */
    function fiestaGol() {
        $('fiesta-gol')?.remove();
        const el = document.createElement('div');
        el.id = 'fiesta-gol'; el.className = 'confeti'; el.setAttribute('aria-hidden', 'true');
        confeti(el, coloresConfeti(uniformes?.[0]));
        mensaje.before(el);
        setTimeout(() => el.remove(), 2600);
    }
    function avisar(html, seg = 1.4, color = null) {
        mensaje.classList.toggle('poder', !!color);
        if (color) mensaje.style.setProperty('--c', color);
        mensaje.innerHTML = html;
        mensaje.classList.toggle('largo', mensaje.textContent.length > 14 && !mensaje.querySelector('small'));
        mensaje.classList.add('ver');
        clearTimeout(tMensaje);
        tMensaje = setTimeout(() => mensaje.classList.remove('ver', 'poder'), seg * 1000 / Math.min(2, estado.velocidad));
    }
    function narrar(texto, seg = 2.6) {
        narrador.textContent = texto;
        narrador.classList.add('ver');
        clearTimeout(tNarrador);
        tNarrador = setTimeout(() => narrador.classList.remove('ver'), seg * 1000);
    }

    function hud() {
        goles.textContent = `${p.goles[0]} – ${p.goles[1]}`;
        const n = Math.min(posesionesTotales(p), p.posesiones[p.eq] + 1);
        reloj.textContent = p.fin ? 'Final' : p.extra ? D.extra(p.extra) : `${beis ? (p.eq === 0 ? '▲ ' : '▼ ') : ''}${n}/${p.posesionesPorEquipo}`;
        reloj.title = beis ? 'Entrada (▲ bateas tú, ▼ batea el rival)' : D.turno;
        reloj.classList.toggle('oro', !!p.extra);
        puntos.textContent = (p.puntos?.puntos || 0).toLocaleString('es-MX');
        energiaMia.textContent = p.energia[0];
        energiaSuya.textContent = p.energia[1];
        barraEnergia.style.setProperty('--v', `${p.energia[0] / ENERGIA.maxima * 100}%`);
        barraEnergia.style.setProperty('--sig', `${p.energia[0] / ENERGIA.maxima * 100}%`);
        // Pases del equipo con el balón (máximo 3 antes de tirar)
        const ver = !p.fin && !p.defensaPendiente;
        racha.hidden = !ver;
        if (ver) racha.textContent = `${p.eq === 0 ? 'Tú' : 'Rival'} · ${beis ? D.racha(p.corredores.length) : D.racha(p.pases, pasesDe(p))}${p.eq === 0 && p.combo ? ` · +${Math.round(p.combo * comboDe(p) * 100)} %` : ''}${p.eq === 0 && p.defensa ? ` · Rival: ${TIPOS_DEFENSA[p.defensa].nombre}` : ''}`;
    }

    /** Qué toca hacer: 'ataque' (tu balón), 'defensa' (elige cómo defender) o 'espera'. */
    const modo = () => (estado.ocupado || estado.auto || p.fin ? 'espera'
        : p.eq === 1 && p.defensaPendiente ? 'defensa'
            : p.eq === 0 && !p.defensaPendiente ? 'ataque' : 'espera');

    /** Los botones de siempre cambian de nombre según el turno (como Pase/Cambiar y Tiro/Entrada). */
    function botones() {
        const m = modo();
        pantalla.classList.toggle('turno-espera', m === 'espera' && !estado.auto);
        pantalla.classList.toggle('turno-defensa', m === 'defensa');
        if (m === 'defensa') {
            etiquetaA.textContent = TIPOS_DEFENSA.presion.nombre;
            etiquetaB.textContent = TIPOS_DEFENSA.bloque.nombre;
            etiquetaC.textContent = TIPOS_DEFENSA.portero.nombre;
            botonA.title = TIPOS_DEFENSA.presion.detalle; botonB.title = TIPOS_DEFENSA.bloque.detalle; botonC.title = TIPOS_DEFENSA.portero.detalle;
            botonA.classList.remove('apagado'); botonB.classList.remove('apagado');
            panelPases.hidden = true;
            estado.eligePase = false;
            return;
        }
        botonA.title = D.tituloPase; botonB.title = D.tituloTiro; botonC.title = '';
        const acc = m === 'ataque' ? accionesDisponibles(p) : [];
        const pases = acc.filter(a => a.tipo === 'pase');
        const tiro = acc.find(a => a.tipo === 'tiro');
        const sup = acc.find(a => a.tipo === 'super');
        etiquetaA.textContent = D.pase;
        etiquetaB.textContent = D.tiro;
        botonA.classList.toggle('apagado', m === 'ataque' && !pases.some(a => !a.motivo));
        botonB.classList.toggle('apagado', m === 'ataque' && !!tiro?.motivo);
        if (tiro?.motivo) botonB.title = tiro.motivo;
        // Pases: un botón por compañero (con el estilo de los botones de jugada)
        if (estado.eligePase && m === 'ataque') {
            panelPases.innerHTML = pases.map(a => `<button class="jugada-gacha pase${a.motivo ? ' apagada' : ''}" data-pase="${a.a}" ${a.motivo ? `title="${esc(a.motivo)}"` : ''}><b>${beis ? 'Sigue' : 'Pase'}</b><span>${esc(corto(a.nombre))}</span></button>`).join('');
            panelPases.hidden = false;
        } else { panelPases.hidden = true; estado.eligePase = false; }
        // Jugadas 1, 2 y 3 del que trae el balón
        const jugadas = acc.filter(a => a.tipo === 'jugada');
        const j = p.eq === 0 && !p.fin ? portador() : null;
        botonesJugada.forEach((btn, k) => {
            const ju = jugadas[k];
            const span = btn.querySelector('span');
            const bloqueada = ju?.motivo?.startsWith('Se desbloquea');
            const texto = bloqueada ? 'Nivel 3' : ju ? ju.nombre : '—';
            if (span.textContent !== texto) span.textContent = texto;
            btn.classList.toggle('apagada', !ju || !!ju.motivo);
            btn.classList.toggle('bloqueada', !!bloqueada);
            btn.classList.toggle('sin-energia', ju?.motivo === 'Falta energía');
            btn.title = ju?.motivo || '';
        });
        // Súper: se llena con la furia del que trae el balón (o del más furioso de los tuyos)
        const conFuria = j && !j.portero ? j : p.equipos[0].filter(o => !o.portero).sort((a, b) => b.furia - a.furia)[0];
        const f = conFuria ? fig(conFuria) : null;
        const s = SUPER[f?.super] || SUPER.turbo;
        botonD.style.setProperty('--carga', `${Math.round(limitar((conFuria?.furia || 0) / FURIA.llena, 0, 1) * 100)}%`);
        botonD.style.setProperty('--c', s.color);
        botonD.classList.toggle('listo', m === 'ataque' && !!sup && !sup.motivo);
        botonD.title = sup ? (sup.motivo || sup.nombre) : '';
        const icono = `fa-solid ${s.icono}`;
        if (iconoSuper.className !== icono) iconoSuper.className = icono;
    }

    // ------------------------------------------------------------ Animar lo que pasó

    const vel = () => estado.velocidad;
    /** Béisbol: el pitcher la lanza, el bateador la busca y la pelota va a donde dice el resultado. */
    async function animarBeisbol(e) {
        const eqs = p.equipos, nombre = (eq, i) => eqs[eq][i]?.nombre || '', otro = 1 - e.eq, bat = campo.bateador, mio = e.eq === 0;
        if (e.tipo === 'jugada') { dibujo.flotante(bat.x, bat.y, `${'●'.repeat(e.costo)} ${e.nombre}`, 1); sonar(e.costo === 3 ? 'superListo' : 'pase'); narrar(narrarBeisbol(e, nombre)); await esperar(0.8); return; }
        if (e.superNombre) { avisar(`<i class="fa-solid fa-fire"></i> ${esc(e.superNombre)}<small>${esc(nombre(e.eq, e.de))}</small>`, 1.1, '#fbbf24'); dibujo.superPoder(bat); sonar('super'); await esperar(0.7); }
        // Lanzamiento y swing
        campo.lanza = 1; await esperar(0.28);
        sonar('pase'); vista.balon.z = 1.6;
        await lanzar({ x: 0, y: 0, z: 1.1 }, 0.42, 0.2);
        campo.swing = 1; campo.vuela = true;
        const lado = Number.isInteger(e.zona) ? (e.zona - 1) * (mio ? 1 : -1) : e.tipo === 'tiro' ? Math.sign(Math.round((e.destino.y - CANCHA.ancho / 2) * 1.2)) : 0;
        if (e.calidad === 'perfecto') { avisar('¡Perfecto!', 0.7); vibrar(40); } else if (e.calidad === 'mal') dibujo.flotante(bat.x, bat.y, 'Le pegó mal', -1);
        if (e.potencia > 0) dibujo.flotante(bat.x, bat.y, `Potencia ${e.potencia}`, mio ? 1 : -1, COLOR_POTENCIA[tonoPotencia(e.potencia, { critico: e.critico, superTiro: !!e.superNombre })]);
        sonar(e.tipo === 'pase' ? 'boton' : 'tiro');
        if (e.tipo === 'pase') {
            if (e.resultado === 'cortado') {
                const f = fig(eqs[otro][e.por]);
                bat.ruta = [{ ...DIAMANTE.bases[0], x: 7 }];
                await lanzar({ x: f.x, y: f.y, z: 0.3 }, 0.55, 0.5);
                sonar('atajada'); dibujo.flotante(f.x, f.y, '¡Out!', mio ? -1 : 1); avisar(mio ? 'Out<small>Cambio de turno</small>' : '¡Out!<small>Se acabó su turno</small>', 1);
                if (!mio) vibrar(30);
                narrar(narrarBeisbol(e, nombre)); await esperar(0.7); bat.ruta = null;
                return;
            }
            const v = vueloBeisbol(e);
            // Todos avanzan una base y sale el siguiente al bat
            campo.corredores = [...campo.corredores, e.de]; campo.portador = e.a; campo.bateador = fig(eqs[e.eq][e.a]);
            narrar(narrarBeisbol(e, nombre), 2);
            await lanzar({ x: v.x, y: v.y, z: v.z }, v.seg, v.arco);
            dibujo.flotante(v.x, v.y, '¡Hit!', mio ? 1 : -1); if (campo.corredores.length === 3) { avisar('¡Casa llena!<small>Un jonrón vale 4</small>', 1.1); sonar('superListo'); }
            await lanzar({ x: campo.pitcher.x, y: campo.pitcher.y, z: 1 }, 0.5, 1.5);
            vuelo = null; campo.vuela = false;
            return;
        }
        if (Number.isInteger(e.lance) && e.resultado !== 'bloqueado') campo.central = (e.lance - 1) * (mio ? 1 : -1);
        if (e.resultado === 'gol') {
            const v = vueloBeisbol(e, lado);
            await lanzar({ x: v.x, y: v.y, z: v.z }, v.seg, v.arco, 'tiro');
            // Los que anotan dan la vuelta hasta home; en el jonrón también el que bateó
            const { home, bases } = DIAMANTE, n = campo.corredores.length, corren = campo.corredores.map((i, k) => [i, n - 1 - k]);
            if (e.jonron) corren.push([e.de, -1]);
            for (const [i, base] of corren) fig(eqs[e.eq][i]).ruta = [...bases.slice(base + 1).map(b => ({ ...b })), { ...home, y: 0.6 }];
            if (!e.jonron) bat.ruta = [{ ...bases[0] }];
            vista.fase = 'gol'; hud();
            avisar(mio ? `<span class="gol-letras" aria-label="${e.jonron ? '¡Jonrón!' : '¡Carrera!'}">${[...(e.jonron ? '¡JONRÓN!' : '¡CARRERA!')].map((l, k) => `<i style="--i:${k}">${l}</i>`).join('')}</span><small>${carreras(e.carreras)} · ${esc(nombre(0, e.de))}</small>` : `${e.jonron ? 'Jonrón rival' : 'Anota el rival'}<small>${carreras(e.carreras)} · ${esc(nombre(1, e.de))}</small>`, 2);
            if (mio) { fiestaGol(); vibrar(120); }
            dibujo.sacudir(mio ? 0.45 : 0.2); dibujo.gol(e.eq, vista.balon); festejoPublico(mio); sonar('gol');
            narrar(narrarBeisbol(e, nombre)); await esperar(e.jonron ? 3 : 2.2);
            vista.fase = 'juego'; for (const f of vista.jugadores) f.ruta = null;
            return;
        }
        const f = fig(eqs[otro][e.resultado === 'bloqueado' ? e.por : 0]);
        if (e.resultado === 'bloqueado') await lanzar({ x: f.x, y: f.y, z: 1.2 }, 0.32, 0.4, 'tiro');
        else { const v = vueloBeisbol(e, lado); await lanzar({ x: v.x, y: v.y, z: v.z }, v.seg, v.arco, 'tiro'); }
        if (e.resultado === 'fuera') { sonar('silbato'); dibujo.flotante(vista.balon.x, vista.balon.y, '¡Foul y out!', mio ? -1 : 1); } else {
            f.estirada = 0.7; sonar('atajada');
            dibujo.flotante(f.x, f.y, e.resultado === 'bloqueado' ? `¡Línea! −${e.dano}` : e.eq === 1 && e.adivino ? '¡La adivinaste!' : '¡Atrapada!', mio ? -1 : 1);
            if (e.eq === 1 && e.adivino && e.resultado === 'atajada') { avisar('¡Atrapadón!<small>Adivinaste el lado</small>', 1); vibrar(60); festejoPublico(true); }
            if (e.lesionado) avisar(`<i class="fa-solid fa-kit-medical"></i> ¡Lesionado!<small>${esc(nombre(otro, e.por))}</small>`, 1.6);
        }
        narrar(narrarBeisbol(e, nombre)); await esperar(0.9);
    }
    async function animar(e) {
        const eqs = p.equipos;
        if (beis && ['jugada', 'pase', 'tiro'].includes(e.tipo)) return animarBeisbol(e);
        if (e.tipo === 'defensa') {
            const lado = e.eq === 0 ? LARGO * 0.75 : LARGO * 0.25;
            if (beis) campo.defensa = e.modo;
            dibujo.flotante(beis ? 0 : ANCHO / 2, beis ? -13 : lado, TIPOS_DEFENSA[e.modo].nombre, e.eq === 0 ? 1 : -1, e.eq === 0 ? '#bfdbfe' : '#fda4af');
            if (e.lectura) { avisar('¡Le leíste la jugada!<small>Tu defensa rinde más y ganas 1 de energía</small>', 1.3); sonar('superListo'); vibrar(25); hud(); await esperar(0.7); }
            narrar(`${e.eq === 0 ? 'Defiendes' : 'El rival defiende'} con ${TIPOS_DEFENSA[e.modo].nombre.toLowerCase()}`);
            await esperar(0.45);
            return;
        }
        if (e.tipo === 'jugada') {
            const f = fig(eqs[e.eq][e.de]);
            dibujo.flotante(f.x, f.y, `${'●'.repeat(e.costo)} ${e.nombre}`, 1, e.eq === 0 ? '#93c5fd' : '#fda4af');
            sonar(e.costo === 3 ? 'superListo' : 'pase');
            narrar(`${eqs[e.eq][e.de].nombre} prepara ${e.nombre}`);
            await esperar(0.8);
            return;
        }
        if (e.tipo === 'pase') {
            const de = eqs[e.eq][e.de], a = eqs[e.eq][e.a];
            const destino = e.resultado === 'cortado' ? eqs[1 - e.eq][e.por] : a;
            const fd = fig(destino);
            sonar('pase');
            const d = Math.hypot(fd.x - vista.balon.x, fd.y - vista.balon.y);
            await lanzar({ x: fd.x, y: fd.y }, 0.35 + d * 0.03, Math.min(1.6, d * 0.07));
            if (e.resultado === 'cortado') {
                const corta = eqs[1 - e.eq][e.por];
                dibujo.flotante(fd.x, fd.y, '¡Cortado!', e.eq === 0 ? -1 : 1);
                narrar(`¡${corta.nombre} corta el pase de ${de.nombre}!`);
                if (corta.eq === 0) vibrar(30);
                await esperar(0.5);
            } else narrar(`${de.nombre} la pasa a ${a.nombre}`, 1.6);
            vuelo = null;
            return;
        }
        if (e.tipo === 'tiro') {
            const j = eqs[e.eq][e.de], otro = eqs[1 - e.eq];
            const fj = fig(j);
            if (e.superNombre) {
                const s = SUPER[fj.super];
                avisar(`<i class="fa-solid ${s ? s.icono : 'fa-fire'}"></i> ${esc(e.superNombre)}<small>${esc(j.nombre)}</small>`, 1.1, e.mvp ? '#fbbf24' : s?.color || '#f43f5e');
                if (s) dibujo.superPoder({ poder: fj.super, x: fj.x, y: fj.y, x2: fj.x, y2: fj.y });
                sonar('super');
                await esperar(0.7);
            } else sonar('tiro');
            // A dónde va: la red, las manos del portero, el que bloquea o afuera
            const linea = e.eq === 0 ? -0.9 : LARGO + 0.9;
            const dest = aCancha(e.destino);
            let fin;
            if (e.resultado === 'gol') fin = { x: dest.x, y: linea };
            else if (e.resultado === 'atajada') { const fp = fig(otro[0]); fin = { x: fp.x, y: fp.y }; fp.estirada = 0.7; fp.ladoEstirada = dest.x - fp.x; }
            else if (e.resultado === 'bloqueado') { const fb = fig(otro[e.por]); fin = { x: fb.x, y: fb.y }; fb.barrida = 0.5; }
            else fin = { x: dest.x + (dest.x > ANCHO / 2 ? 6 : -6), y: linea };
            // Con duelo, el portero se lanza al lado que eligió aunque sea el equivocado
            if (Number.isInteger(e.lance) && e.resultado !== 'bloqueado') {
                const fp = fig(otro[0]), lado = (e.lance - 1) * (e.eq === 0 ? 1 : -1);
                if (lado) { fp.estirada = 0.8; fp.ladoEstirada = lado; }
            }
            dibujo.polvo(fj.x, fj.y);
            if (e.calidad === 'perfecto') { avisar('¡Perfecto!', 0.7); vibrar(40); }
            else if (e.calidad === 'mal') dibujo.flotante(fj.x, fj.y - 1.4, 'Le pegó mal', 1, '#cbd5e1');
            // La potencia del tiro flota sobre el que tira (dorada en críticos, súper y cañonazos)
            if (e.potencia > 0) dibujo.flotante(fj.x, fj.y, `Potencia ${e.potencia}`, e.eq === 0 ? 1 : -1, COLOR_POTENCIA[tonoPotencia(e.potencia, { critico: e.critico, superTiro: !!e.superNombre })]);
            const d = Math.hypot(fin.x - vista.balon.x, fin.y - vista.balon.y);
            await lanzar(fin, 0.25 + d * 0.018, e.resultado === 'fuera' ? 1.6 : 0.5, 'tiro');
            if (e.critico) dibujo.flotante(fin.x, fin.y, '¡Crítico!', e.eq === 0 ? 1 : -1, '#fde047');
            if (e.resultado === 'gol') {
                vista.fase = 'gol'; vista.autorGol = fj.i;
                hud();
                for (const o of eqs[e.eq]) fig(o).celebra = 1;
                avisar(e.eq === 0 ? `<span class="gol-letras" aria-label="¡Gol!">${[...(e.golazo ? '¡GOLAZO!' : '¡GOOOL!')].map((l, k) => `<i style="--i:${k}">${l}</i>`).join('')}</span><small>${e.golazo ? 'Vale 2 · ' : ''}${esc(j.nombre)}</small>` : `Gol rival<small>${esc(j.nombre)}</small>`, 2);
                if (e.eq === 0) fiestaGol();
                dibujo.sacudir(e.eq === 0 ? 0.45 : 0.2);
                dibujo.gol(e.eq, vista.balon);
                festejoPublico(e.eq === 0);
                sonar('gol');
                if (e.eq === 0) vibrar(120);
                narrar(`¡Gol de ${j.nombre}!${e.jugada ? ` (${e.jugada})` : ''}`);
                await esperar(1.8);
                vista.fase = 'juego'; vista.autorGol = null;
                for (const o of eqs[e.eq]) fig(o).celebra = 0;
            } else if (e.resultado === 'atajada') {
                sonar('atajada');
                dibujo.flotante(fin.x, fin.y, e.rebote ? '¡Rebote!' : e.eq === 1 && e.adivino ? '¡La adivinaste!' : '¡Atajada!', e.eq === 0 ? -1 : 1);
                if (e.eq === 1 && e.adivino) { avisar('¡Atajadón!<small>Adivinaste el lado</small>', 1); vibrar(60); festejoPublico(true); }
                narrar(e.rebote ? `${otro[0].nombre} la suelta… ¡el rebote es de ${j.nombre}!` : `Tira ${j.nombre} y ${otro[0].nombre} la ataja`);
                await esperar(0.8);
            } else if (e.resultado === 'bloqueado') {
                sonar('atajada');
                dibujo.flotante(fin.x, fin.y, `¡Bloqueo! −${e.dano}`, e.eq === 0 ? -1 : 1);
                if (e.lesionado) avisar(`<i class="fa-solid fa-kit-medical"></i> ¡Lesionado!<small>${esc(otro[e.por].nombre)}</small>`, 1.6);
                narrar(`¡Balonazo! ${otro[e.por].nombre} bloquea el tiro de ${j.nombre}`);
                await esperar(0.8);
            } else {
                narrar(`Tira ${j.nombre}… ¡afuera!`);
                await esperar(0.7);
            }
            return;
        }
        if (e.tipo === 'prorroga') {
            avisar(D.extraAviso(e.ronda), 1.6);
            await esperar(1.2);
        }
    }

    /** Hace una acción (tuya o de la máquina) y anima lo que salió. */
    async function hacer(fn) {
        if (estado.ocupado || estado.terminado) return;
        estado.ocupado = true;
        estado.eligePase = false;
        botones();
        const antes = p.eventos.length;
        const eqAntes = p.eq;
        fn();
        for (const e of p.eventos.slice(antes)) {
            if (estado.terminado) return;
            // Si falla una animación, el partido sigue (si no, los botones se quedarían apagados para siempre)
            try { await animar(e); } catch (error) { console.error(error); vuelo = null; for (const f of vista.jugadores) f.ruta = null; }
        }
        if (estado.terminado) return;
        await devolverBalon();
        estado.ocupado = false;
        hud();
        if (p.fin) return terminar();
        if (p.eq !== eqAntes) {
            const f = fig(portador());
            dibujo.flotante(f.x, f.y - 1, D.cambio(p.eq === 0, p.contra), p.eq === 0 ? 1 : -1, p.eq === 0 ? '#fde68a' : '#fda4af');
        }
        siguiente();
    }

    /** Lo que sigue: si le toca a la máquina (o AUTO), juega sola después de una pausa. */
    function siguiente() {
        hud();
        botones();
        const maquina = estado.auto || (p.defensaPendiente ? p.eq === 0 : p.eq === 1);
        if (!maquina) {
            if (p.eq === 0 && !p.defensaPendiente) narrar(D.ataca(portador().nombre), 3);
            else if (p.defensaPendiente) avisarPlan();
            return;
        }
        esperar(p.defensaPendiente ? 0.3 : 0.7).then(() => {
            if (estado.terminado || estado.ocupado) return;
            // Si en la espera apagaste AUTO y ahora te toca a ti, decides tú
            if (!(estado.auto || (p.defensaPendiente ? p.eq === 0 : p.eq === 1))) return botones();
            if (p.defensaPendiente) return hacer(() => elegirDefensa(p, defensaIa(p)));
            const a = accionIa(p);
            // El rival tira y juegas tú: eliges a qué lado se lanza tu portero
            if (!estado.auto && p.eq === 1 && a && (a.tipo === 'tiro' || a.tipo === 'super')) return atajar(a);
            hacer(() => jugar(p, a));
        });
    }

    /** Qué trae el rival en esta posesión (o «¿?» si lo esconde) y, las primeras veces, con qué se le gana. */
    function avisarPlan() {
        const id = planVisible(p), plan = id && { ...PLANES[id], ...D.planes?.[id] };
        const veces = Number(leerLocal('copaGachaPlanes', '0')) || 0;
        if (plan && veces < 6) guardarLocal('copaGachaPlanes', veces + 1);
        avisar(plan ? `<i class="fa-solid ${plan.icono}"></i> ${plan.nombre}<small>${veces < 6 ? `Se le gana con ${TIPOS_DEFENSA[plan.gana].nombre}` : 'Elige cómo defender'}</small>` : '¿Qué trae?<small>El rival esconde su plan: elige cómo defender</small>', 2.4, plan ? '#38bdf8' : null);
        racha.hidden = false;
        racha.textContent = `Rival: ${plan ? plan.nombre : '¿?'}`;
    }

    /** Tu tiro con pulso: abre la portería y, cuando tocas una esquina, tira. */
    async function apuntar(accion) {
        if (estado.ocupado) return;
        estado.ocupado = true; estado.eligePase = false;
        botones();
        const d = prepararDuelo(p), j = portador();
        if (beis) campo.central = d.pista - 1;   // el jardinero se carga hacia un lado
        const r = await duelo.tirar({ duelo: d, nivel: p.nivelIa, nombre: j.nombre, detalle: accion.tipo === 'super' ? accion.nombre : p.bono?.nombre || '', calidad: (x) => calidadPulso(d, x), portero: porteroDe(1) });
        if (estado.terminado) return;
        estado.ocupado = false;
        hacer(() => jugar(p, { tipo: accion.tipo, ...(r || {}) }));
    }
    /** El tiro del rival: tu portero se lanza al lado que toques (si no eliges, juega como siempre). */
    async function atajar(accion) {
        estado.ocupado = true;
        botones();
        const d = prepararDuelo(p);
        const r = await duelo.atajar({ duelo: d, nivel: p.nivelIa, nombre: portador().nombre, detalle: accion.tipo === 'super' ? accion.nombre : p.bono?.nombre || '', portero: porteroDe(0) });
        if (estado.terminado) return;
        estado.ocupado = false;
        hacer(() => jugar(p, { ...accion, ...(r || {}) }));
    }

    function terminar() {
        if (estado.terminado) return;
        estado.ocupado = true;
        botones();
        avisar(p.ganador === 0 ? '¡Ganaste!' : 'Final', 2);
        if (p.ganador === 0) festejoPublico(true);
        esperar(1.6).then(() => {
            if (estado.terminado) return;
            detener();
            alTerminar(resultadoTurnos(p));
        });
    }

    // ------------------------------------------------------------ Botones

    const presionar = (btn) => { btn.classList.add('presionado'); setTimeout(() => btn.classList.remove('presionado'), 140); };
    function tocar(e) {
        const btn = e.currentTarget;
        e.preventDefault();
        if (estado.ocupado || estado.terminado || estado.pausado) return;
        const m = modo();
        presionar(btn);
        if (m === 'defensa') {
            const d = btn === botonA ? 'presion' : btn === botonB ? 'bloque' : btn === botonC ? 'portero' : null;
            if (d) { sonar('boton'); hacer(() => elegirDefensa(p, d)); }
            return;
        }
        if (m !== 'ataque') return;
        const acc = accionesDisponibles(p);
        if (btn === botonA) {
            estado.eligePase = !estado.eligePase;
            sonar('boton');
            return botones();
        }
        const tipo = btn === botonB ? 'tiro' : btn === botonD ? 'super' : null;
        const a = acc.find(x => x.tipo === tipo);
        if (!a) return;
        if (a.motivo) return avisar(esc(a.motivo), 1.2);
        apuntar(a);
    }
    function tocarPase(e) {
        const btn = e.target.closest('[data-pase]');
        if (!btn) return;
        e.preventDefault();
        if (estado.ocupado || modo() !== 'ataque') return;
        const a = accionesDisponibles(p).find(x => x.tipo === 'pase' && x.a === Number(btn.dataset.pase));
        if (!a) return;
        if (a.motivo) return avisar(esc(a.motivo), 1.2);
        presionar(btn);
        hacer(() => jugar(p, { tipo: 'pase', a: a.a }));
    }
    function pedirJugada(k) {
        if (estado.ocupado || estado.terminado || estado.pausado || modo() !== 'ataque') return;
        const a = accionesDisponibles(p).find(x => x.tipo === 'jugada' && x.k === k);
        if (!a) return;
        if (a.motivo) return avisar(esc(a.motivo), 1.2);
        hacer(() => jugar(p, { tipo: 'jugada', k }));
    }
    function tocarJugada(e) {
        const btn = e.target.closest('[data-jugada]');
        if (!btn) return;
        e.preventDefault();
        presionar(btn);
        pedirJugada(Number(btn.dataset.jugada) - 1);
    }
    const teclaJugada = (e) => { if (duelo.abierto) return duelo.tecla(e); if (!e.repeat && ['1', '2', '3'].includes(e.key)) pedirJugada(Number(e.key) - 1); };

    const ponerAuto = (on) => {
        estado.auto = on;
        // En AUTO juega la máquina por los dos: sin planes ni duelos, con los números de siempre
        p.manual = !on;
        if (on) { p.plan = null; p.lectura = false; }
        btnAuto.classList.toggle('activo', on);
        btnAuto.setAttribute('aria-pressed', String(on));
        pantalla.classList.toggle('en-auto', on);
        guardarLocal('copaGachaAuto', on ? '1' : '0');
    };
    const ponerVelocidad = (v) => {
        estado.velocidad = VELOCIDADES.includes(v) ? v : 1;
        btnVel.textContent = `x${estado.velocidad}`;
        btnVel.classList.toggle('activo', estado.velocidad > 1);
        guardarLocal('copaGachaVelocidad', estado.velocidad);
    };
    const tocarAuto = (e) => {
        e.preventDefault(); e.stopPropagation();
        ponerAuto(!estado.auto);
        sonar('boton');
        if (estado.auto) duelo.cerrar();
        if (!estado.ocupado && !estado.terminado) siguiente();
    };
    const tocarVel = (e) => { e.preventDefault(); e.stopPropagation(); ponerVelocidad(siguienteVelocidad(estado.velocidad)); };
    const alCambiarTamano = () => dibujo?.ajustar();

    // ------------------------------------------------------------ Empezar

    pantalla.classList.add('modo-gacha', 'modo-turnos');
    $('hud-suyo').textContent = rival.nombre;
    $('hud-mio').textContent = 'Tú';
    $('hud-refuerzo').hidden = true;
    $('reloj-tiro').hidden = true;
    reloj.classList.remove('final');
    panelJugadas.hidden = false;
    hudEnergia.hidden = false;
    controlGacha.hidden = false;
    botonC.style.setProperty('--energia', '100%');
    botonC.classList.remove('cansado');
    botonB.classList.remove('def-listo');
    narrador.classList.remove('ver');
    ponerAuto(leerLocal('copaGachaAuto', '0') === '1');
    ponerVelocidad(Number(leerLocal('copaGachaVelocidad', '1')));
    for (const b of [botonA, botonB, botonC, botonD]) b.addEventListener('pointerdown', tocar);
    panelPases.addEventListener('pointerdown', tocarPase);
    panelJugadas.addEventListener('pointerdown', tocarJugada);
    window.addEventListener('keydown', teclaJugada);
    btnAuto.addEventListener('click', tocarAuto);
    btnVel.addEventListener('click', tocarVel);
    window.addEventListener('resize', alCambiarTamano);
    prepararDibujo();
    iniciarPublico();
    hud();
    botones();
    raf = requestAnimationFrame(cuadro);
    avisar(D.inicio, 1.6);
    esperar(0.9).then(() => { if (!estado.terminado) siguiente(); });

    function detener() {
        estado.terminado = true;
        duelo.destruir();
        soltarPorteria();
        $('fiesta-gol')?.remove();
        cancelAnimationFrame(raf);
        dibujo?.destruir?.();
        for (const b of [botonA, botonB, botonC, botonD]) b.removeEventListener('pointerdown', tocar);
        panelPases.removeEventListener('pointerdown', tocarPase);
        panelJugadas.removeEventListener('pointerdown', tocarJugada);
        window.removeEventListener('keydown', teclaJugada);
        btnAuto.removeEventListener('click', tocarAuto);
        btnVel.removeEventListener('click', tocarVel);
        window.removeEventListener('resize', alCambiarTamano);
        // Todo como estaba para el partido de siempre
        pantalla.classList.remove('modo-gacha', 'modo-turnos', 'en-auto', 'turno-espera', 'turno-defensa');
        etiquetaA.textContent = 'Pase'; etiquetaB.textContent = 'Tiro'; etiquetaC.textContent = 'Correr';
        for (const b of [botonA, botonB, botonC, botonD]) { b.title = ''; b.classList.remove('apagado'); }
        reloj.title = ''; reloj.classList.remove('oro');
        panelPases.hidden = true; panelPases.innerHTML = '';
        panelJugadas.hidden = true; hudEnergia.hidden = true; controlGacha.hidden = true; racha.hidden = true;
        clearTimeout(tMensaje); clearTimeout(tNarrador);
        mensaje.classList.remove('ver', 'poder');
        narrador.classList.remove('ver');
        detenerPublico();
    }

    return {
        partido: p,
        pausar() { estado.pausado = true; dibujo?.pausar?.(true); intensidadPublico(0); },
        reanudar() { estado.pausado = false; dibujo?.pausar?.(false); ultimo = performance.now(); },
        get pausado() { return estado.pausado; },
        get terminado() { return estado.terminado; },
        calidad(c) { dibujo.calidad(c === 'baja' ? 'baja' : 'alta'); },
        /** La cámara se queda fija en la cancha completa. */
        camara() {},
        vista() {
            prepararDibujo();
            if (!beis && configVista() === 'tresd' && !dibujo.tresd) cargarTres().then(T => { if (T && !estado.terminado && configVista() === 'tresd' && !dibujo.tresd) prepararDibujo(); });
        },
        get vistaActual() { return dibujo.tresd ? 'tresd' : 'clasica'; },
        detener,
    };
}
