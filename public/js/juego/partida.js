// Copa Cantera: corre un partido en pantalla (ciclo de cuadros, HUD, avisos, narrador, repetición
// del gol, sonidos y pausa). Une el motor (motor.js), el dibujo (dibujo.js) y los controles.
import { crearPartido, paso, DURACION_ORO, factorCamaraLenta, jugadasActuales, motivoJugada, relojTiro } from './motor.js';
import { ENERGIA, furiaLista, tiene, FURIA } from './gacha/combate.js';
import { crearDibujo, UNIFORMES } from './dibujo.js';
import { crearDibujo3d } from './dibujo3d.js';
import { tresCargado, cargarTres } from './tres.js';
import { OPCIONES_VISTA, NOMBRES_VISTA, vistaQueSeUsa } from './vista3d.js';
import { ETIQUETAS } from './puntos.js';
import { PODERES, PODERES_DEFENSA } from './poderes.js';
import { SUPER, SUPER_LLENO } from './superpoderes.js';
import { EVENTOS_LOCOS, LOCO } from './loco.js';
import { sonar, vibrar, iniciarPublico, intensidadPublico, festejoPublico, detenerPublico } from './sonido.js';
import { LARGO } from './cancha.js';
import { narrar, puedeHablar } from './narrador.js';
import { crearGrabadora, indiceGol, velocidadEn, vistaDe } from './repeticion.js';

const PASO_FIJO = 1 / 120;
const ESPERA_REPETICION = 1.4;   // segundos de festejo antes de la repetición
const $ = (id) => document.getElementById(id);
const formatoPuntos = (n) => n.toLocaleString('es-MX');

// Gráficos: 'auto' (baja sola si el teléfono va lento), 'alta' o 'baja'
const OPCIONES_GRAFICOS = ['auto', 'alta', 'baja'];
let graficos = (() => { try { return localStorage.getItem('copaCanteraGraficos') || 'auto'; } catch { return 'auto'; } })();
export const configGraficos = () => graficos;
export function siguienteGraficos() {
    graficos = OPCIONES_GRAFICOS[(OPCIONES_GRAFICOS.indexOf(graficos) + 1) % OPCIONES_GRAFICOS.length];
    try { localStorage.setItem('copaCanteraGraficos', graficos); } catch { /* sin almacenamiento */ }
    return graficos;
}
// Cámara: qué tan cerca se ve el partido ('normal', 'cerca' o 'lejos')
const OPCIONES_CAMARA = ['normal', 'cerca', 'lejos'];
export const NOMBRES_CAMARA = { normal: 'normal', cerca: 'cerca', lejos: 'lejos' };
let camara = (() => { try { return OPCIONES_CAMARA.includes(localStorage.getItem('copaCanteraCamara')) ? localStorage.getItem('copaCanteraCamara') : 'normal'; } catch { return 'normal'; } })();
export const configCamara = () => camara;
export function siguienteCamara() {
    camara = OPCIONES_CAMARA[(OPCIONES_CAMARA.indexOf(camara) + 1) % OPCIONES_CAMARA.length];
    try { localStorage.setItem('copaCanteraCamara', camara); } catch { /* sin almacenamiento */ }
    return camara;
}
// Vista: 'tresd' (por defecto) o 'clasica' (2D); la 3D solo si el teléfono la soporta
export { NOMBRES_VISTA };
let vista = (() => { try { return OPCIONES_VISTA.includes(localStorage.getItem('copaCanteraVista')) ? localStorage.getItem('copaCanteraVista') : 'tresd'; } catch { return 'tresd'; } })();
export const configVista = () => vista;
export function siguienteVista() {
    vista = OPCIONES_VISTA[(OPCIONES_VISTA.indexOf(vista) + 1) % OPCIONES_VISTA.length];
    try { localStorage.setItem('copaCanteraVista', vista); } catch { /* sin almacenamiento */ }
    if (vista === 'tresd') cargarTres();
    return vista;
}

/** Dibujo del partido según la vista elegida: el 3D si se puede; si no (o si falla), el clásico. */
export function nuevoDibujo(canvas) {
    const T = tresCargado();
    if (vistaQueSeUsa(vista, !!T) === 'tresd') {
        try { return crearDibujo3d(canvas, T); } catch (e) { console.warn('Copa Cantera: sin 3D, se usa la vista clásica', e); }
    }
    return crearDibujo(canvas);
}

// Juego gacha: simular solo (AUTO) y velocidad del partido (se recuerdan entre partidos)
export const VELOCIDADES = [1, 2, 3, 5, 10];
const leerLocal = (k, d) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } };
const guardarLocal = (k, v) => { try { localStorage.setItem(k, String(v)); } catch { /* sin almacenamiento */ } };
/** Siguiente velocidad de la lista (después de x10 vuelve a x1). */
export const siguienteVelocidad = (v) => VELOCIDADES[(VELOCIDADES.indexOf(v) + 1) % VELOCIDADES.length];

/** Segundos finales en los que se avisa y el reloj se pone rojo (en partidos de más de 30 s). */
export const AVISO_FINAL = 15;

/** Cuadros por segundo debajo de los cuales se bajan los gráficos (en 'auto'). */
export const FPS_MINIMO = 45;

/**
 * ¿Hay que bajar la calidad? `cuadros` = duraciones (s) de los últimos cuadros; baja si en promedio
 * van a menos de FPS_MINIMO (ignorando saltos grandes, como al volver de otra app).
 */
export function vaLento(cuadros) {
    const buenos = cuadros.filter(d => d > 0 && d < 0.25);
    if (buenos.length < 60) return false;
    const prom = buenos.reduce((t, d) => t + d, 0) / buenos.length;
    return 1 / prom < FPS_MINIMO;
}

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
 * Contra un amigo en otro teléfono (enLinea.js): el anfitrión pasa `alCuadro(partido)` (manda la
 * foto) y el invitado pasa `vista` = { cuadro(partido, entrada, dt) }: no corre el motor, solo pone
 * la última foto que llegó, junta sus eventos y manda sus controles. `sinRepeticion` quita la
 * repetición de los goles (en línea los dos teléfonos deben ir al mismo tiempo).
 * `gacha`: { energiaInicial } en la Copa del juego gacha: energía, 3 botones de jugada (1, 2 y 3 o
 * teclas 1 2 3) y furia de cada jugador en el botón Súper.
 */
export function iniciarPartida({
    controles, miEquipo, rival, nivel, semilla, duracion, nombreRival, alTerminar, alEvento = null, difRival = null,
    controles2 = null, dosJugadores = false, uniformes: uniformesDados = null, estiloBalon = null, formaciones = [],
    nombreMio = 'Tú', vista = null, alCuadro = null, sinRepeticion = false, clima = 'despejado', gacha = null,
    cancha = null, pasto = null, futbolistas = true, loco = false,
}) {
    // `cancha` (medidas) y `pasto` (colores): canchas azul, verde y roja del juego gacha (cancha.js → CANCHAS)
    const partido = crearPartido({ miEquipo, rival, nivel, semilla, duracion, difRival, formaciones, dosJugadores, clima, gacha, cancha, loco });
    if (futbolistas) partido.futbolistas = true;   // solo cambia el dibujo 3D (dibujo3d.js), no las reglas
    const canvas = $('cancha');
    const uniformes = uniformesDados || [UNIFORMES[0], UNIFORMES[Math.max(1, nivel)]];
    const cuadros = [];
    let revisarCalidad = graficos === 'auto';
    let calidadBaja = graficos === 'baja';
    let dibujo = null;
    function prepararDibujo() {
        dibujo?.destruir?.();
        dibujo = nuevoDibujo(canvas);
        dibujo.camara(camara);
        dibujo.estiloBalon(estiloBalon);
        dibujo.fiesta?.();                 // estadio de día con colores de juguete
        dibujo.pasto?.(pasto);
        if (calidadBaja) dibujo.calidad('baja');
        dibujo.ajustar();
        dibujo.centrar(partido);
    }
    prepararDibujo();
    iniciarPublico();
    const grabadora = crearGrabadora();
    controles.reiniciar();

    $('hud-suyo').textContent = nombreRival;
    $('hud-mio').textContent = nombreMio;
    controles2?.reiniciar();
    const reloj = $('hud-reloj'), goles = $('hud-goles'), puntos = $('hud-puntos');
    const etiquetaA = $('etiqueta-a'), etiquetaB = $('etiqueta-b');
    const botonB = etiquetaB.closest('.boton-juego');
    const botonC = $('boton-c'), refuerzo = $('hud-refuerzo');
    const botonD = $('boton-d'), iconoSuper = $('icono-super'), barrasSuper = [$('super-mio'), $('super-suyo')];
    const mensaje = $('mensaje'), narrador = $('narrador'), racha = $('hud-racha');
    const hudLoco = $('hud-loco');
    refuerzo.hidden = true;
    racha.hidden = true;
    hudLoco.hidden = true; delete hudLoco.dataset.e;
    // Juego gacha: energía en el marcador y los 3 botones de jugada (fuera del gacha no se ven)
    const enGacha = !!partido.gacha;
    const panelJugadas = $('jugadas-gacha'), hudEnergia = $('hud-energia');
    const botonesJugada = [...panelJugadas.querySelectorAll('[data-jugada]')];
    const energiaMia = $('energia-mia'), energiaSuya = $('energia-suya'), barraEnergia = $('energia-barra');
    $('p-partido').classList.toggle('modo-gacha', enGacha);
    panelJugadas.hidden = !enGacha;
    hudEnergia.hidden = !enGacha;
    // AUTO y velocidad (solo gacha; en el torneo todo sigue igual)
    const controlGacha = $('control-gacha'), btnAuto = $('btn-auto'), btnVel = $('btn-velocidad'), relojTiroEl = $('reloj-tiro');
    controlGacha.hidden = !enGacha;
    relojTiroEl.hidden = true;
    let velocidad = 1;
    const ponerAuto = (on) => {
        partido.autopiloto = on;
        partido.humanos[0] = !on;
        btnAuto.classList.toggle('activo', on);
        btnAuto.setAttribute('aria-pressed', String(on));
        $('p-partido').classList.toggle('en-auto', on);
        if (enGacha) guardarLocal('copaGachaAuto', on ? '1' : '0');
    };
    const ponerVelocidad = (v) => {
        velocidad = VELOCIDADES.includes(v) ? v : 1;
        btnVel.textContent = `x${velocidad}`;
        btnVel.classList.toggle('activo', velocidad > 1);
        if (enGacha) guardarLocal('copaGachaVelocidad', velocidad);
    };
    const tocarAuto = (e) => { e.preventDefault(); e.stopPropagation(); ponerAuto(!partido.autopiloto); };
    const tocarVel = (e) => { e.preventDefault(); e.stopPropagation(); ponerVelocidad(siguienteVelocidad(velocidad)); };
    if (enGacha) {
        ponerAuto(leerLocal('copaGachaAuto', '0') === '1');
        ponerVelocidad(Number(leerLocal('copaGachaVelocidad', '1')));
        btnAuto.addEventListener('click', tocarAuto);
        btnVel.addEventListener('click', tocarVel);
    }
    let jugadaPedida = 0;
    const pedirJugada = (e) => {
        const btn = e.target.closest('[data-jugada]');
        if (!btn) return;
        e.preventDefault();
        jugadaPedida = Number(btn.dataset.jugada);
        btn.classList.add('presionado');
        setTimeout(() => btn.classList.remove('presionado'), 140);
    };
    const teclaJugada = (e) => {
        if (e.repeat || !['1', '2', '3'].includes(e.key)) return;
        jugadaPedida = Number(e.key);
    };
    if (enGacha) {
        panelJugadas.addEventListener('pointerdown', pedirJugada);
        window.addEventListener('keydown', teclaJugada);
    }
    reloj.classList.remove('final');
    let avisoFinal = false, lento = 1;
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

    let tFin = 0;   // espera del «Final»; se cancela si sales antes (si no, terminaría dos veces)
    let pausado = false, terminado = false, ultimo = performance.now(), acumulado = 0, raf = 0;
    let ultimaFase = null;
    // Repetición: espera unos segundos de festejo y luego repite en cámara lenta (se salta tocando)
    let esperaRepeticion = null, repeticion = null;

    function eventos() {
        // Se vacía antes de leerla: si un evento falla no se repite en cada cuadro (el partido se quedaría trabado)
        const lista = partido.eventos.splice(0);
        for (const e of lista) try {
            if (alEvento) alEvento(e, partido);
            if (e.tipo === 'jugada') narrarEvento(e);
            if (e.tipo === 'puntos') {
                const signo = e.valor > 0 ? '+' : '';
                dibujo.flotante(e.x, e.y, `${signo}${e.valor} ${ETIQUETAS[e.accion]}`, e.valor);
            } else if (e.tipo === 'sonido') sonar(e.nombre);
            else if (e.tipo === 'vibrar') vibrar(e.ms);
            else if (e.tipo === 'texto') avisar(e.texto, 1300);
            else if (e.tipo === 'polvo') dibujo.polvo(e.x, e.y);
            else if (e.tipo === 'racha') {
                if (e.eq === 0) { vibrar(25); racha.classList.remove('premio'); void racha.offsetWidth; racha.classList.add('premio'); }
                dibujo.racha(e.eq, partido.balon);
            }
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
                festejoPublico(e.eq === 0 || dosJugadores);
                narrarEvento(e);
                if (!sinRepeticion && velocidad === 1 && !partido.autopiloto) esperaRepeticion = ESPERA_REPETICION;
            } else if (e.tipo === 'poder') {
                const p = PODERES[e.poder];
                mensaje.style.setProperty('--c', p.color);
                mensaje.classList.add('poder');
                avisar(`<i class="fa-solid ${p.icono}"></i> ${p.nombre}<small>${e.nombre}</small>`, 900);
                setTimeout(() => mensaje.classList.remove('poder'), 1000);
                dibujo.sacudir(0.25);
                dibujo.poder(e.poder, e.x, e.y);
                if (e.poder === 'gigante') sonar('gigante');
                if (e.poder === 'hielo') sonar('hielo');
            } else if (e.tipo === 'poderDef') {
                const p = PODERES_DEFENSA[e.poder];
                mensaje.style.setProperty('--c', p.color);
                mensaje.classList.add('poder');
                avisar(`<i class="fa-solid ${p.icono}"></i> ${p.nombre}<small>${e.nombre}</small>`, 900);
                setTimeout(() => mensaje.classList.remove('poder'), 1000);
                dibujo.poderDefensa(e.poder, e.x, e.y);
                if (e.eq === 0) vibrar(60);
            } else if (e.tipo === 'super') {
                const p = SUPER[e.poder];
                mensaje.style.setProperty('--c', p.color);
                mensaje.classList.add('poder');
                avisar(`<i class="fa-solid ${p.icono}"></i> ${p.nombre}<small>${e.nombre}</small>`, 1100);
                setTimeout(() => mensaje.classList.remove('poder'), 1200);
                dibujo.superPoder(e);
            } else if (e.tipo === 'jugadaGacha') {
                dibujo.flotante(e.x, e.y, `${'●'.repeat(e.costo)} ${e.nombre}`, 1, e.eq === 0 ? '#93c5fd' : '#fda4af');
                if (e.eq === 0) sonar(e.costo === 3 ? 'superListo' : 'pase');
            } else if (e.tipo === 'estadoGacha') {
                dibujo.flotante(e.x, e.y - 0.6, e.texto, e.valor);
            } else if (e.tipo === 'turnoGacha') {
                dibujo.flotante(e.x, e.y - 1, e.eq === 0 ? 'Tu turno' : 'Turno rival', e.eq === 0 ? 1 : -1, e.eq === 0 ? '#fde68a' : '#fda4af');
            } else if (e.tipo === 'balonazo') {
                if (velocidad <= 2) dibujo.sacudir(e.eq === 0 ? 0.18 : 0.1);
                if (e.eq === 0) vibrar(40);
            } else if (e.tipo === 'lesion') {
                avisar(`<i class="fa-solid fa-kit-medical"></i> ¡Lesionado!<small>${e.nombre}</small>`, 1600);
                if (e.eq === 0) vibrar(150);
            } else if (e.tipo === 'loco') {
                const q = EVENTOS_LOCOS[e.evento];
                mensaje.style.setProperty('--c', q.color); mensaje.classList.add('poder');
                avisar(`<i class="fa-solid ${q.icono}"></i> ${q.nombre}<small>${q.texto}</small>`, 1700);
                setTimeout(() => mensaje.classList.remove('poder'), 1800);
                sonar('super'); vibrar(50); dibujo.sacudir(0.3);
            } else if (e.tipo === 'cajaNueva') sonar('boton');
            else if (e.tipo === 'caja') {
                dibujo.flotante(e.x, e.y, e.nombre, 1, e.eq === 0 ? '#ffd92e' : '#ff9aa5');
                dibujo.polvo(e.x, e.y);
                sonar(e.eq === 0 ? 'superListo' : 'robo'); if (e.eq === 0) vibrar(40);
            } else if (e.tipo === 'finta') {
                if (e.eq === 0 || dosJugadores) { dibujo.flotante(e.x, e.y, '¡Finta!', 1, '#ffd92e'); vibrar(18); }
                sonar('robo');
            } else if (e.tipo === 'superListo') {
                if (e.eq === 0) { sonar('superListo'); vibrar(30); }
            } else if (e.tipo === 'efecto') {
                dibujo.efecto(e.efecto, e.x, e.y);
                if (e.efecto === 'congelar') sonar('hielo');
                if (e.efecto === 'electrocutar' && partido.jugadores[e.i]?.eq === 0) vibrar(120);
            } else if (e.tipo === 'fin') {
                terminado = true;
                avisar('Final', 1500);
                tFin = setTimeout(() => { detener(); alTerminar(partido); }, 1600);
            }
        } catch (error) { console.error(error); }
    }

    function hud() {
        goles.textContent = `${partido.goles[0]} – ${partido.goles[1]}`;
        const restante = partido.oro
            ? partido.duracion + DURACION_ORO - partido.tiempo
            : partido.duracion - partido.tiempo;
        const s = Math.max(0, Math.ceil(restante));
        reloj.textContent = `${partido.oro ? 'Oro ' : ''}${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
        reloj.classList.toggle('oro', partido.oro);
        // Últimos segundos: reloj rojo que late, aviso y el narrador lo grita (una vez)
        const final = !partido.oro && partido.duracion > 30 && restante <= AVISO_FINAL && partido.fase !== 'fin';
        reloj.classList.toggle('final', final);
        if (final && !avisoFinal && partido.fase === 'juego') {
            avisoFinal = true;
            avisar(`¡Últimos ${AVISO_FINAL} segundos!`, 1300);
            narrarEvento({ tipo: 'jugada', clave: 'ultimos' });
        }
        // Racha de pases de tu equipo (desde 3)
        const r = partido.racha;
        const verRacha = !!r && r.eq === 0 && r.n >= 3 && partido.fase === 'juego';
        if (racha.hidden === verRacha) racha.hidden = !verRacha;
        if (verRacha) { const t = `×${r.n} pases`; if (racha.textContent !== t) racha.textContent = t; }
        puntos.textContent = formatoPuntos(partido.puntos.puntos);
        const b = partido.balon;
        const conBalon = b.dueno !== null && b.dueno === partido.controlado;
        etiquetaA.textContent = conBalon ? (partido.cargaPase !== null && partido.cargaPase >= 0.22 ? 'Hueco' : 'Pase') : 'Cambiar';
        etiquetaB.textContent = conBalon ? 'Tiro' : 'Entrada';
        // El botón brilla con el color del poder defensivo cuando ya se puede usar
        const def = partido.defensa?.[0];
        const controlado = partido.jugadores[partido.controlado];
        const listo = !conBalon && def && def.enfriamiento <= 0 && partido.fase === 'juego' && controlado;
        botonB.classList.toggle('def-listo', !!listo);
        if (listo) botonB.style.setProperty('--c', (PODERES_DEFENSA[controlado.poderDef] || PODERES_DEFENSA.guante).color);
        const j = partido.jugadores[partido.controlado];
        if (j) {
            botonC.style.setProperty('--energia', `${Math.round(j.energia * 100)}%`);
            botonC.classList.toggle('cansado', j.energia < 0.2);
        }
        if (enGacha) return hudGacha(j);
        const ev = partido.loco?.evento;
        if (hudLoco.hidden === !!ev) hudLoco.hidden = !ev;
        if (ev) { if (hudLoco.dataset.e !== ev) { hudLoco.dataset.e = ev; hudLoco.style.setProperty('--c', EVENTOS_LOCOS[ev].color); hudLoco.innerHTML = `<i class="fa-solid ${EVENTOS_LOCOS[ev].icono}"></i> ${EVENTOS_LOCOS[ev].nombre}`; } hudLoco.style.setProperty('--v', `${Math.round(partido.loco.t / LOCO.dura * 100)}%`); }
        // Barras del súper (las dos en el marcador; la tuya también en el botón con el color de tu jugador)
        partido.super?.forEach((s, eq) => {
            const barra = barrasSuper[eq];
            const activo = s.t > 0 && SUPER[s.poder];
            barra.style.setProperty('--v', `${activo ? Math.round(s.t / (SUPER[s.poder].duracion || 1) * 100) : Math.round(s.carga / SUPER_LLENO * 100)}%`);
            barra.style.setProperty('--c', activo ? SUPER[s.poder].color : eq === 0 ? '#facc15' : '#f87171');
            barra.classList.toggle('listo', s.carga >= SUPER_LLENO);
        });
        const s0 = partido.super?.[0];
        if (s0 && j) {
            const p = SUPER[j.super] || SUPER.turbo;
            const listo = s0.carga >= SUPER_LLENO && !(s0.t > 0);
            botonD.style.setProperty('--carga', `${Math.round(s0.carga / SUPER_LLENO * 100)}%`);
            botonD.style.setProperty('--c', p.color);
            botonD.classList.toggle('listo', listo);
            const icono = `fa-solid ${p.icono}`;
            if (iconoSuper.className !== icono) iconoSuper.className = icono;
        }
        if (partido.fase === 'saque' && ultimaFase !== 'saque' && partido.tiempo === 0) avisar('¡A jugar!', 1000);
        ultimaFase = partido.fase;
    }

    /** HUD del gacha: energía, los 3 botones (cambian con o sin balón) y la furia del jugador en Súper. */
    function hudGacha(j) {
        const g = partido.gacha;
        const e0 = g.energia[0];
        if (energiaMia.textContent !== String(e0.valor)) energiaMia.textContent = e0.valor;
        if (energiaSuya.textContent !== String(g.energia[1].valor)) energiaSuya.textContent = g.energia[1].valor;
        barraEnergia.style.setProperty('--v', `${e0.valor / ENERGIA.maxima * 100}%`);
        barraEnergia.style.setProperty('--sig', `${(e0.valor + (e0.valor < ENERGIA.maxima ? e0.t / ENERGIA.cadaSegundos : 0)) / ENERGIA.maxima * 100}%`);
        const lista = jugadasActuales(partido, j);
        botonesJugada.forEach((btn, k) => {
            const jug = lista[k];
            const span = btn.querySelector('span');
            const motivo = jug ? motivoJugada(partido, j, k) : 'sin jugada';
            // Fase 3: la jugada 3 se abre en el nivel 3 de cuenta
            const texto = motivo === 'bloqueada' ? 'Nivel 3' : jug ? jug.nombre : '—';
            if (span.textContent !== texto) span.textContent = texto;
            btn.classList.toggle('apagada', !!motivo);
            btn.classList.toggle('bloqueada', motivo === 'bloqueada');
            btn.classList.toggle('sin-energia', motivo === 'energia');
            btn.title = motivo === 'bloqueada' ? 'Se desbloquea en nivel 3' : motivo === 'silencio' ? 'Silenciado' : motivo === 'lejos' ? 'Acércate al que trae el balón' : '';
        });
        // Reloj de tiro: barra que se acaba (tu color o el del rival)
        const r = relojTiro(partido);
        if (relojTiroEl.hidden === !!r) relojTiroEl.hidden = !r;
        if (r) { relojTiroEl.style.setProperty('--v', `${Math.round(r.resta * 100)}%`); relojTiroEl.classList.toggle('suyo', r.eq !== 0); relojTiroEl.classList.toggle('poco', r.resta < 0.3); }
        if (!j) return;
        const p = SUPER[j.super] || SUPER.turbo;
        const listo = furiaLista(j) && !tiene(j.ef, 'silencio') && !(partido.super?.[0]?.t > 0);
        botonD.style.setProperty('--carga', `${Math.round((j.furia || 0) / FURIA.llena * 100)}%`);
        botonD.style.setProperty('--c', p.color);
        botonD.classList.toggle('listo', listo);
        const icono = `fa-solid ${p.icono}`;
        if (iconoSuper.className !== icono) iconoSuper.className = icono;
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
        const dtReal = (ahora - ultimo) / 1000;
        const dt = Math.min(0.1, dtReal);
        ultimo = ahora;
        if (pausado) return;
        // Calidad automática: si el teléfono no da 45 cuadros por segundo, gráficos ligeros
        if (revisarCalidad) {
            cuadros.push(dtReal);
            if (cuadros.length > 150) cuadros.shift();
            if (cuadros.length >= 120 && vaLento(cuadros)) {
                revisarCalidad = false;
                calidadBaja = true;
                dibujo.calidad('baja');
                avisar('Gráficos ligeros<small>para que vaya fluido</small>', 1500);
            }
        }
        const entrada = controles.leer();
        const entrada2 = controles2 ? controles2.leer() : {};
        if (jugadaPedida) { if (!repeticion) entrada.jugada = jugadaPedida; jugadaPedida = 0; }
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
        let jugado = 0;
        if (vista) {
            // Invitado en línea: la foto del anfitrión manda; aquí solo se mandan los controles
            vista.cuadro(partido, entrada, dt);
            jugado = dt;
        } else {
            // Cámara lenta dramática en los tiros a portería del final (y del gol de oro)
            // (con velocidad x2 o más no hay cámara lenta)
            lento += ((velocidad > 1 ? 1 : factorCamaraLenta(partido)) - lento) * Math.min(1, dt * 10);
            partido.lento = lento;
            acumulado += dt * lento * velocidad;
            let primero = true;
            while (acumulado >= PASO_FIJO) {
                // Los botones "recién presionados" solo cuentan en el primer paso del cuadro
                const sinToques = (e) => ({ ...e, a: false, b: false, bSuelto: false, aSuelto: false, d: false, jugada: 0 });
                paso(partido, PASO_FIJO, primero ? entrada : sinToques(entrada), primero ? entrada2 : sinToques(entrada2));
                primero = false;
                acumulado -= PASO_FIJO;
                jugado += PASO_FIJO;
            }
            if (alCuadro) alCuadro(partido);
        }
        if (!sinRepeticion) grabadora.grabar(partido, jugado);
        // El público se emociona cuando el balón se acerca a una portería (y más con un tiro)
        const b = partido.balon;
        const cerca = Math.max(0, 1 - Math.min(b.y, LARGO - b.y) / 16);
        const apuro = reloj.classList.contains('final') ? 0.35 : 0;
        intensidadPublico(partido.fase === 'juego' ? Math.min(1, cerca * (b.tipo === 'tiro' ? 1 : 0.7) + apuro) : 0.2);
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
        terminado = true;
        clearTimeout(tFin);
        cancelAnimationFrame(raf);
        dibujo?.destruir?.();
        window.removeEventListener('resize', alCambiarTamano);
        canvas.removeEventListener('pointerdown', alTocar);
        panelJugadas.removeEventListener('pointerdown', pedirJugada);
        window.removeEventListener('keydown', teclaJugada);
        $('p-partido').classList.remove('modo-gacha', 'en-auto');
        btnAuto.removeEventListener('click', tocarAuto);
        btnVel.removeEventListener('click', tocarVel);
        controlGacha.hidden = true;
        relojTiroEl.hidden = true;
        panelJugadas.hidden = true;
        hudEnergia.hidden = true;
        clearTimeout(tMensaje);
        clearTimeout(tNarrador);
        mensaje.classList.remove('ver');
        narrador.classList.remove('ver');
        $('p-partido').classList.remove('repitiendo');
        try { speechSynthesis.cancel(); } catch { /* sin voz */ }
        detenerPublico();
    }

    return {
        partido,
        pausar() { pausado = true; intensidadPublico(0); },
        /** Cambia la calidad de gráficos ya en el partido (desde la pausa). */
        calidad(c) { revisarCalidad = c === 'auto'; calidadBaja = c === 'baja'; dibujo.calidad(calidadBaja ? 'baja' : 'alta'); },
        /** Cambia la cámara ya en el partido (desde la pausa). */
        camara(c) { dibujo.camara(c); },
        /** Cambia entre la vista 3D y la clásica ya en el partido (si la 3D aún no carga, cuando llegue). */
        vista() {
            prepararDibujo();
            if (configVista() === 'tresd' && !dibujo.tresd) cargarTres().then(T => { if (T && !terminado && configVista() === 'tresd' && !dibujo.tresd) prepararDibujo(); });
        },
        /** Qué vista se está viendo de verdad ('tresd' o 'clasica'). */
        get vistaActual() { return dibujo.tresd ? 'tresd' : 'clasica'; },
        reanudar() { pausado = false; ultimo = performance.now(); controles.reiniciar(); },
        get pausado() { return pausado; },
        get terminado() { return terminado; },
        detener,
    };
}
