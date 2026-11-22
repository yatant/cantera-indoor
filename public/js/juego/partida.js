// Copa Cantera: corre un partido en pantalla (ciclo de cuadros, HUD, avisos, narrador, repetición
// del gol, sonidos y pausa). Une el motor (motor.js), el dibujo (dibujo.js) y los controles.
import { crearPartido, paso, DURACION_ORO } from './motor.js';
import { crearDibujo, UNIFORMES } from './dibujo.js';
import { ETIQUETAS } from './puntos.js';
import { PODERES } from './poderes.js';
import { sonar, vibrar } from './sonido.js';
import { narrar, puedeHablar } from './narrador.js';
import { crearGrabadora, indiceGol, velocidadEn, vistaDe } from './repeticion.js';

const PASO_FIJO = 1 / 120;
const ESPERA_REPETICION = 1.4;   // segundos de festejo antes de la repetición
const $ = (id) => document.getElementById(id);
const formatoPuntos = (n) => n.toLocaleString('es-MX');

// Voz del narrador (opcional; se activa en la pausa)
let voz = (() => { try { return localStorage.getItem('copaCanteraVoz') === '1'; } catch { return false; } })();
export const vozActiva = () => voz;
export function alternarVoz() {
    voz = !voz;
    try { localStorage.setItem('copaCanteraVoz', voz ? '1' : '0'); } catch { /* sin almacenamiento */ }
    if (!voz) try { speechSynthesis.cancel(); } catch { /* sin voz */ }
    return voz;
}
function decir(texto, urgente) {
    if (!voz || !('speechSynthesis' in window)) return;
    try {
        if (urgente) speechSynthesis.cancel();
        else if (speechSynthesis.speaking) return;
        const u = new SpeechSynthesisUtterance(texto.replace(/[¡!¿?…]/g, ''));
        u.lang = 'es-MX'; u.rate = 1.15; u.pitch = 1.05;
        speechSynthesis.speak(u);
    } catch { /* sin voz */ }
}

/**
 * `alEvento(e)`: recibe cada evento del motor (lo usa la práctica para avanzar los pasos).
 * `opciones`: { difRival } para el partido de práctica.
 */
export function iniciarPartida({ controles, miEquipo, rival, nivel, semilla, duracion, nombreRival, alTerminar, alEvento = null, difRival = null }) {
    const partido = crearPartido({ miEquipo, rival, nivel, semilla, duracion, difRival });
    const canvas = $('cancha');
    const dibujo = crearDibujo(canvas);
    const uniformes = [UNIFORMES[0], UNIFORMES[Math.max(1, nivel)]];
    const grabadora = crearGrabadora();
    dibujo.ajustar();
    dibujo.centrar(partido);
    controles.reiniciar();

    $('hud-suyo').textContent = nombreRival;
    $('hud-mio').textContent = 'Tú';
    const reloj = $('hud-reloj'), goles = $('hud-goles'), puntos = $('hud-puntos');
    const etiquetaA = $('etiqueta-a'), etiquetaB = $('etiqueta-b');
    const botonC = $('boton-c'), refuerzo = $('hud-refuerzo');
    const mensaje = $('mensaje'), narrador = $('narrador');
    refuerzo.hidden = true;
    narrador.classList.remove('ver');
    let tMensaje = null, tNarrador = null;

    function avisar(html, ms = 1400) {
        mensaje.innerHTML = html;
        mensaje.classList.add('ver');
        clearTimeout(tMensaje);
        tMensaje = setTimeout(() => mensaje.classList.remove('ver'), ms);
    }

    // Narrador: subtítulo abajo (y voz si está activa); lo importante interrumpe a lo demás
    let frase = null, fraseT = 0;
    function narrarEvento(e) {
        const nueva = narrar(e);
        if (!puedeHablar(nueva, frase, (performance.now() - fraseT) / 1000)) return;
        frase = nueva; fraseT = performance.now();
        narrador.textContent = nueva.texto;
        narrador.classList.add('ver');
        clearTimeout(tNarrador);
        tNarrador = setTimeout(() => { narrador.classList.remove('ver'); frase = null; }, nueva.prioridad >= 2 ? 3200 : 2200);
        decir(nueva.texto, nueva.prioridad >= 2);
    }

    let pausado = false, terminado = false, ultimo = performance.now(), acumulado = 0, raf = 0;
    let ultimaFase = null;
    // Repetición: espera unos segundos de festejo y luego repite en cámara lenta (se salta tocando)
    let esperaRepeticion = null, repeticion = null;

    function eventos() {
        for (const e of partido.eventos) {
            if (alEvento) alEvento(e, partido);
            if (e.tipo === 'jugada') narrarEvento(e);
            if (e.tipo === 'puntos') {
                const signo = e.valor > 0 ? '+' : '';
                dibujo.flotante(e.x, e.y, `${signo}${e.valor} ${ETIQUETAS[e.accion]}`, e.valor);
            } else if (e.tipo === 'sonido') sonar(e.nombre);
            else if (e.tipo === 'vibrar') vibrar(e.ms);
            else if (e.tipo === 'texto') avisar(e.texto, 1300);
            else if (e.tipo === 'polvo') dibujo.polvo(e.x, e.y);
            else if (e.tipo === 'jugada' && e.clave === 'endurece') {
                refuerzo.hidden = false;
                refuerzo.innerHTML = `<i class="fa-solid fa-fire"></i>${e.nivel > 1 ? ` ×${e.nivel}` : ''}`;
                setTimeout(() => avisar('¡El rival se pone serio!', 1500), 2100);
            } else if (e.tipo === 'gol') {
                const texto = e.eq === 0 ? '¡Gol!' : 'Gol rival';
                const quien = e.autogol ? 'Autogol' : e.autor;
                avisar(`${texto}<small>${quien}</small>`, 2000);
                dibujo.sacudir(e.eq === 0 ? 0.45 : 0.2);
                dibujo.gol(e.eq, partido.balon);
                narrarEvento(e);
                esperaRepeticion = ESPERA_REPETICION;
            } else if (e.tipo === 'poder') {
                const p = PODERES[e.poder];
                mensaje.style.setProperty('--c', p.color);
                mensaje.classList.add('poder');
                avisar(`<i class="fa-solid ${p.icono}"></i> ${p.nombre}<small>${e.nombre}</small>`, 900);
                setTimeout(() => mensaje.classList.remove('poder'), 1000);
                dibujo.sacudir(0.25);
            } else if (e.tipo === 'fin') {
                terminado = true;
                avisar('Final', 1500);
                setTimeout(() => { detener(); alTerminar(partido); }, 1600);
            }
        }
        partido.eventos.length = 0;
    }

    function hud() {
        goles.textContent = `${partido.goles[0]} – ${partido.goles[1]}`;
        const restante = partido.oro
            ? partido.duracion + DURACION_ORO - partido.tiempo
            : partido.duracion - partido.tiempo;
        const s = Math.max(0, Math.ceil(restante));
        reloj.textContent = `${partido.oro ? 'Oro ' : ''}${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
        reloj.classList.toggle('oro', partido.oro);
        puntos.textContent = formatoPuntos(partido.puntos.puntos);
        const b = partido.balon;
        const conBalon = b.dueno !== null && b.dueno === partido.controlado;
        etiquetaA.textContent = conBalon ? (partido.cargaPase !== null && partido.cargaPase >= 0.22 ? 'Hueco' : 'Pase') : 'Cambiar';
        etiquetaB.textContent = conBalon ? 'Tiro' : 'Entrada';
        const j = partido.jugadores[partido.controlado];
        if (j) {
            botonC.style.setProperty('--energia', `${Math.round(j.energia * 100)}%`);
            botonC.classList.toggle('cansado', j.energia < 0.2);
        }
        if (partido.fase === 'saque' && ultimaFase !== 'saque' && partido.tiempo === 0) avisar('¡A jugar!', 1000);
        ultimaFase = partido.fase;
    }

    function empezarRepeticion() {
        const fotos = grabadora.clip();
        if (fotos.length < 10) return;
        repeticion = { fotos, i: 0, gol: indiceGol(fotos) };
        $('p-partido').classList.add('repitiendo');
    }

    function terminarRepeticion() {
        repeticion = null;
        grabadora.reiniciar();
        $('p-partido').classList.remove('repitiendo');
        controles.reiniciar();
    }

    function cuadro(ahora) {
        raf = requestAnimationFrame(cuadro);
        const dt = Math.min(0.1, (ahora - ultimo) / 1000);
        ultimo = ahora;
        if (pausado) return;
        const entrada = controles.leer();
        if (repeticion) {
            // Avanza la repetición (cámara lenta cerca del gol); cualquier botón la salta
            if (entrada.a || entrada.b || saltar) { saltar = false; terminarRepeticion(); }
            else {
                repeticion.i += dt * grabadora.fps * velocidadEn(Math.floor(repeticion.i), repeticion.gol);
                if (repeticion.i >= repeticion.fotos.length - 1) terminarRepeticion();
                else {
                    dibujo.dibujar(vistaDe(partido, repeticion.fotos[Math.floor(repeticion.i)]), dt, uniformes);
                    return;
                }
            }
        }
        saltar = false;
        acumulado += dt;
        let primero = true, jugado = 0;
        while (acumulado >= PASO_FIJO) {
            // Los botones "recién presionados" solo cuentan en el primer paso del cuadro
            paso(partido, PASO_FIJO, primero ? entrada : { ...entrada, a: false, b: false, bSuelto: false, aSuelto: false });
            primero = false;
            acumulado -= PASO_FIJO;
            jugado += PASO_FIJO;
        }
        grabadora.grabar(partido, jugado);
        eventos();
        hud();
        dibujo.dibujar(partido, dt, uniformes);
        if (esperaRepeticion !== null && (esperaRepeticion -= dt) <= 0) {
            esperaRepeticion = null;
            if (!terminado) empezarRepeticion();
        }
    }

    let saltar = false;
    const alTocar = () => { if (repeticion) saltar = true; };
    canvas.addEventListener('pointerdown', alTocar);
    const alCambiarTamano = () => dibujo.ajustar();
    window.addEventListener('resize', alCambiarTamano);
    raf = requestAnimationFrame(cuadro);

    function detener() {
        cancelAnimationFrame(raf);
        window.removeEventListener('resize', alCambiarTamano);
        canvas.removeEventListener('pointerdown', alTocar);
        clearTimeout(tMensaje);
        clearTimeout(tNarrador);
        mensaje.classList.remove('ver');
        narrador.classList.remove('ver');
        $('p-partido').classList.remove('repitiendo');
        try { speechSynthesis.cancel(); } catch { /* sin voz */ }
    }

    return {
        partido,
        pausar() { pausado = true; },
        reanudar() { pausado = false; ultimo = performance.now(); controles.reiniciar(); },
        get pausado() { return pausado; },
        get terminado() { return terminado; },
        detener,
    };
}
