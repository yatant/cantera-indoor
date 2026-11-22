// Copa Cantera: corre un partido en pantalla (ciclo de cuadros, HUD, avisos, sonidos y pausa).
// Une el motor (motor.js), el dibujo (dibujo.js) y los controles (controles.js).
import { crearPartido, paso, DURACION_ORO } from './motor.js';
import { crearDibujo, UNIFORMES } from './dibujo.js';
import { ETIQUETAS } from './puntos.js';
import { PODERES } from './poderes.js';
import { sonar, vibrar } from './sonido.js';

const PASO_FIJO = 1 / 120;
const $ = (id) => document.getElementById(id);
const formatoPuntos = (n) => n.toLocaleString('es-MX');

export function iniciarPartida({ controles, miEquipo, rival, nivel, semilla, duracion, nombreRival, alTerminar }) {
    const partido = crearPartido({ miEquipo, rival, nivel, semilla, duracion });
    const canvas = $('cancha');
    const dibujo = crearDibujo(canvas);
    const uniformes = [UNIFORMES[0], UNIFORMES[nivel]];
    dibujo.ajustar();
    dibujo.centrar(partido);
    controles.reiniciar();

    $('hud-suyo').textContent = nombreRival;
    $('hud-mio').textContent = 'Tú';
    const reloj = $('hud-reloj'), goles = $('hud-goles'), puntos = $('hud-puntos');
    const etiquetaA = $('etiqueta-a'), etiquetaB = $('etiqueta-b');
    const mensaje = $('mensaje');
    let tMensaje = null;

    function avisar(html, ms = 1400) {
        mensaje.innerHTML = html;
        mensaje.classList.add('ver');
        clearTimeout(tMensaje);
        tMensaje = setTimeout(() => mensaje.classList.remove('ver'), ms);
    }

    let pausado = false, terminado = false, ultimo = performance.now(), acumulado = 0, raf = 0;
    let ultimaFase = null;

    function eventos() {
        for (const e of partido.eventos) {
            if (e.tipo === 'puntos') {
                const signo = e.valor > 0 ? '+' : '';
                dibujo.flotante(e.x, e.y, `${signo}${e.valor} ${ETIQUETAS[e.accion]}`, e.valor);
            } else if (e.tipo === 'sonido') sonar(e.nombre);
            else if (e.tipo === 'vibrar') vibrar(e.ms);
            else if (e.tipo === 'texto') avisar(e.texto, 1200);
            else if (e.tipo === 'gol') {
                const texto = e.eq === 0 ? '¡Gol!' : 'Gol rival';
                const quien = e.autogol ? 'Autogol' : e.autor;
                avisar(`${texto}<small>${quien}</small>`, 2000);
                dibujo.sacudir(e.eq === 0 ? 0.45 : 0.2);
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
        etiquetaA.textContent = conBalon ? 'Pase' : 'Cambiar';
        etiquetaB.textContent = conBalon ? 'Tiro' : 'Entrada';
        if (partido.fase === 'saque' && ultimaFase !== 'saque' && partido.tiempo === 0) avisar('¡A jugar!', 1000);
        ultimaFase = partido.fase;
    }

    function cuadro(ahora) {
        raf = requestAnimationFrame(cuadro);
        const dt = Math.min(0.1, (ahora - ultimo) / 1000);
        ultimo = ahora;
        if (pausado) return;
        acumulado += dt;
        const entrada = controles.leer();
        let primero = true;
        while (acumulado >= PASO_FIJO) {
            // Los botones "recién presionados" solo cuentan en el primer paso del cuadro
            paso(partido, PASO_FIJO, primero ? entrada : { ...entrada, a: false, b: false, bSuelto: false });
            primero = false;
            acumulado -= PASO_FIJO;
        }
        eventos();
        hud();
        dibujo.dibujar(partido, dt, uniformes);
    }

    const alCambiarTamano = () => dibujo.ajustar();
    window.addEventListener('resize', alCambiarTamano);
    raf = requestAnimationFrame(cuadro);

    function detener() {
        cancelAnimationFrame(raf);
        window.removeEventListener('resize', alCambiarTamano);
        clearTimeout(tMensaje);
        mensaje.classList.remove('ver');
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
