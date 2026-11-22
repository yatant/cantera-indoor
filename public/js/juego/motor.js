// Copa Cantera: motor del partido (física arcade, reglas, posesión, entradas, tiros y puntos).
// Sin DOM: la pantalla (pantalla.js) dibuja `partido` y le pasa los controles en cada cuadro.
// Pruebas en scripts/juego.test.mjs.
import {
    ANCHO, LARGO, ARCO, POSTE_IZQ, POSTE_DER, RADIO_BALON, FORMACION,
    aMetros, avance, centroArcoRival, cruceLinea, dentro, dist, distSegmento, enArea, entrePostes,
    limitar, normalizar, sentido,
} from './cancha.js';
import { decidir, equipoConBalon, elegirPase, apuntarTiro, presionEn } from './ia.js';
import { azar, dificultadDe } from './estadisticas.js';
import { nuevoMarcadorPuntos, anotar, PUNTOS } from './puntos.js';
import { PODERES, poderDe, nuevoEfecto, desvioInicial, aplicarEfecto } from './poderes.js';

/** Segundos de juego por partido y del gol de oro si terminan empatados. */
export const DURACION = 120;
export const DURACION_ORO = 45;

const ACELERACION = 34;           // m/s²: respuesta rápida, estilo arcade
const RADIO_CONTROL = 0.95;
const CARGA_MAXIMA = 0.9;         // segundos para cargar el tiro al máximo

/** `autopiloto`: la máquina también juega por el participante (pruebas y demostración). */
export function crearPartido({ miEquipo, rival, nivel, semilla = Date.now(), duracion = DURACION, autopiloto = false }) {
    duracion = duracion || DURACION;
    const rnd = azar(semilla);
    const jugadores = [];
    const agregar = (eq, lista) => lista.forEach((s, slot) => jugadores.push({
        i: jugadores.length, eq, slot, rol: slot === 0 ? 'portero' : 'campo', s, nombre: s.nombre,
        dorsal: slot === 0 ? 1 : slot + 1 + (eq ? 0 : 0),
        x: 0, y: 0, vx: 0, vy: 0, dir: { x: 0, y: sentido(eq) }, objetivo: { x: 0, y: 0 }, correr: 0,
        tDecision: rnd() * 0.3, enfriamiento: 0, enfriamientoEntrada: 0, aturdido: 0, conBalon: 0,
        ruido: { x: 0, y: 0 }, desmarque: 0, recibir: 0, reaccion: 0, barrida: 0, carrera: 0,
        controlado: false, celebra: 0, poder: s.poder || poderDe(s.id), barridaResuelta: true, estirada: 0,
        ladoEstirada: 0, congelado: 0,
    }));
    agregar(0, miEquipo);
    agregar(1, rival.jugadores);
    const partido = {
        rnd, nivel, autopiloto, dif: [dificultadDe(0), dificultadDe(nivel)],
        tiempo: 0, duracion, oro: false, fase: 'saque', faseT: 0, goles: [0, 0],
        jugadores, controlado: null, ultimoCambio: 0, cargaTiro: null,
        balon: { x: ANCHO / 2, y: LARGO / 2, z: 0, vx: 0, vy: 0, vz: 0, dueno: null, ultimo: null, tipo: null, intentos: new Set(), fuego: false, efecto: null },
        ultimoPase: null, eventos: [], puntos: nuevoMarcadorPuntos(),
        stats: { tiros: [0, 0], tirosPuerta: [0, 0], faltas: [0, 0], posesion: [0, 0] },
        resultado: null,
    };
    saque(partido, 0);
    return partido;
}

const difDe = (partido, j) => partido.dif[j.eq === 0 ? 0 : 1];
const gauss = (rnd) => (rnd() + rnd() + rnd() - 1.5) * 2;
const emitir = (partido, e) => partido.eventos.push(e);

function velMax(partido, j) {
    let v = (6.4 + 3.4 * j.s.velocidad / 99) * difDe(partido, j).velocidad;
    if (j.rol === 'portero') v *= 0.85;
    if (partido.balon.dueno === j.i) v *= 0.9;
    return v;
}

/** Suma puntos al participante si la acción es de su equipo (0) y avisa a la pantalla. */
function anotarEq(partido, eq, accion, pos) {
    if (eq !== 0) return 0;
    const valor = anotar(partido.puntos, accion);
    emitir(partido, { tipo: 'puntos', accion, valor, x: pos.x, y: pos.y });
    return valor;
}

/** Saque de centro para el equipo `eq`: todos a su mitad y el balón al medio. */
export function saque(partido, eq) {
    for (const j of partido.jugadores) {
        const f = FORMACION[j.slot];
        const p = aMetros(j.eq, f.x, Math.min(f.y, 0.4));
        j.x = p.x; j.y = p.y; j.vx = j.vy = 0; j.objetivo = { ...p };
        j.aturdido = j.enfriamiento = j.recibir = j.celebra = j.estirada = j.barrida = j.congelado = 0;
        j.dir = { x: 0, y: sentido(j.eq) };
    }
    const saca = partido.jugadores.find(j => j.eq === eq && j.slot === 3);
    saca.x = ANCHO / 2; saca.y = LARGO / 2 - sentido(eq) * 0.8;
    const b = partido.balon;
    Object.assign(b, { x: ANCHO / 2, y: LARGO / 2, z: 0, vx: 0, vy: 0, vz: 0, tipo: null, fuego: false, efecto: null, intentos: new Set() });
    darBalon(partido, saca);
    partido.cargaTiro = null;
    partido.fase = 'saque';
    partido.faseT = 1.1;
    elegirControlado(partido, true);
}

function darBalon(partido, j) {
    const b = partido.balon;
    b.dueno = j.i; b.ultimo = j.i; b.tipo = null; b.fuego = false; b.efecto = null; b.z = 0; b.vz = 0;
    j.conBalon = 0;
    if (j.eq === 0 && j.rol !== 'portero') cambiarControl(partido, j);
}

function cambiarControl(partido, j) {
    for (const o of partido.jugadores) o.controlado = false;
    j.controlado = true;
    partido.controlado = j.i;
    partido.ultimoCambio = partido.tiempo;
}

/** Elige a quién controla el participante: el que trae el balón o el más cercano a él. */
function elegirControlado(partido, forzar = false) {
    const b = partido.balon;
    const dueno = b.dueno !== null ? partido.jugadores[b.dueno] : null;
    if (dueno && dueno.eq === 0 && dueno.rol !== 'portero') {
        if (partido.controlado !== dueno.i) cambiarControl(partido, dueno);
        return;
    }
    const mios = partido.jugadores.filter(j => j.eq === 0 && j.rol !== 'portero');
    // Mientras viaja un pase propio, el control ya es del que va a recibir.
    if (b.tipo === 'pase' && partido.jugadores[b.origen]?.eq === 0) return;
    const cercano = mios.reduce((m, j) => (dist(j, b) < dist(m, b) ? j : m));
    const actual = partido.jugadores[partido.controlado];
    if (forzar || !actual || (cercano !== actual && dist(cercano, b) + 2.5 < dist(actual, b) && partido.tiempo - partido.ultimoCambio > 0.45)) {
        cambiarControl(partido, cercano);
    }
}

/**
 * Avanza el partido `dt` segundos con los controles del participante:
 * entrada = { mx, my (dirección en metros de cancha, -1..1), a, b (recién presionados), bSostenido, bSuelto }
 */
export function paso(partido, dt, entrada = {}) {
    dt = Math.min(dt, 0.05);
    if (partido.fase === 'fin') return;
    if (partido.fase !== 'juego') {
        partido.faseT -= dt;
        moverJugadores(partido, dt, {}, true);
        moverBalon(partido, dt, true);
        if (partido.faseT > 0) return;
        if (partido.fase === 'gol') {
            if (partido.oro) return finalizar(partido);
            return saque(partido, partido.ultimoGol === 0 ? 1 : 0);
        }
        partido.fase = 'juego';
        emitir(partido, { tipo: 'sonido', nombre: 'silbato' });
        return;
    }

    partido.tiempo += dt;
    if (!partido.oro && partido.tiempo >= partido.duracion) {
        if (partido.goles[0] !== partido.goles[1]) return finalizar(partido);
        partido.oro = true;
        emitir(partido, { tipo: 'texto', texto: '¡Gol de oro!' });
        emitir(partido, { tipo: 'sonido', nombre: 'silbato' });
    }
    if (partido.oro && partido.tiempo >= partido.duracion + DURACION_ORO) return finalizar(partido);

    elegirControlado(partido);
    if (!partido.autopiloto) controlesParticipante(partido, dt, entrada);
    pensar(partido, dt);
    moverJugadores(partido, dt, entrada, false);
    moverBalon(partido, dt, false);
    const conBalon = equipoConBalon(partido);
    if (conBalon !== null) partido.stats.posesion[conBalon] += dt;
}

function controlesParticipante(partido, dt, e) {
    const j = partido.jugadores[partido.controlado];
    if (!j) return;
    const b = partido.balon;
    const dir = (e.mx || e.my) ? normalizar(e.mx || 0, e.my || 0) : null;

    if (b.dueno === j.i) {
        if (e.a && partido.fase === 'juego') {
            const c = elegirPase(partido, j, 1, dir || j.dir);
            if (c) ejecutarPase(partido, j, c);
            partido.cargaTiro = null;
            return;
        }
        if (e.b) partido.cargaTiro = 0;
        if (partido.cargaTiro !== null) {
            partido.cargaTiro += dt;
            if (e.bSuelto || !e.bSostenido || partido.cargaTiro >= CARGA_MAXIMA) {
                const potencia = 0.3 + 0.7 * Math.min(1, partido.cargaTiro / CARGA_MAXIMA);
                const c = centroArcoRival(0);
                const lado = e.mx || 0;
                const x = Math.abs(lado) > 0.25 ? c.x + Math.sign(lado) * (ARCO / 2 - 0.6) : (apuntarTiro(partido, j) + c.x) / 2;
                ejecutarTiro(partido, j, x, potencia);
                partido.cargaTiro = null;
            }
        }
        return;
    }
    partido.cargaTiro = null;
    if (e.a) {
        // Cambiar al compañero más cercano al balón
        const otro = partido.jugadores.filter(o => o.eq === 0 && o.rol !== 'portero' && o !== j)
            .reduce((m, o) => (!m || dist(o, b) < dist(m, b) ? o : m), null);
        if (otro) cambiarControl(partido, otro);
    }
    if (e.b && j.enfriamientoEntrada <= 0 && j.aturdido <= 0) {
        const dueno = b.dueno !== null ? partido.jugadores[b.dueno] : null;
        if (dueno && dueno.eq !== 0 && dist(j, dueno) < 1.6 && !(dueno.rol === 'portero' && enArea(dueno.eq, dueno))) {
            intentarEntrada(partido, j, dueno, 0.08);
        } else {
            // Barrida: se lanza hacia donde apunta (o hacia el balón) y quita si alcanza al rival
            const d = dir || (dueno ? normalizar(dueno.x - j.x, dueno.y - j.y) : j.dir);
            barrerse(partido, j, d);
        }
    }
}

/** Los jugadores de la máquina deciden cada `reaccion` segundos y ejecutan su intención. */
function pensar(partido, dt) {
    const b = partido.balon;
    for (const j of partido.jugadores) {
        j.desmarque = Math.max(0, j.desmarque - dt);
        if (j.controlado && !partido.autopiloto) continue;
        if (j.recibir > 0) {
            // Espera quieto el pase
            j.objetivo = { x: j.x, y: j.y };
            continue;
        }
        if (j.aturdido > 0 || j.estirada > 0 || j.barrida > 0) continue;
        j.tDecision -= dt;
        // El portero sigue el balón cada cuadro; los demás piensan con su tiempo de reacción.
        const dif = difDe(partido, j);
        if (j.tDecision > 0 && j.rol !== 'portero') continue;
        if (j.tDecision <= 0) {
            j.tDecision = dif.reaccion * (0.7 + partido.rnd() * 0.6) * (b.dueno === j.i ? 0.8 : 1);
            if (partido.rnd() < 0.3) j.ruido = { x: gauss(partido.rnd) * 1.5, y: gauss(partido.rnd) * 1.5 };
            if (j.slot >= 4 && equipoConBalon(partido) === j.eq && partido.rnd() < dif.lectura * 0.22) j.desmarque = 1.3;
        }
        if (j.rol === 'portero' && b.tipo === 'tiro' && b.tiro.eq !== j.eq) {
            lanzarse(partido, j, dt);
            continue;
        }
        const intento = decidir(partido, j, dif);
        j.objetivo = intento.objetivo;
        j.correr = intento.correr;
        const a = intento.accion;
        if (!a || partido.fase !== 'juego') continue;
        if (a.tipo === 'pase' && b.dueno === j.i) ejecutarPase(partido, j, partido.jugadores[a.a]);
        else if (a.tipo === 'tiro' && b.dueno === j.i) ejecutarTiro(partido, j, a.x, a.potencia);
        else if (a.tipo === 'entrada' && b.dueno !== null && j.enfriamientoEntrada <= 0) {
            const dueno = partido.jugadores[b.dueno];
            if (dist(j, dueno) < 1.5 && partido.rnd() < dif.entrada * Math.max(dif.reaccion, 0.2)) intentarEntrada(partido, j, dueno, 0);
        } else if (a.tipo === 'barrida' && b.dueno !== null && j.enfriamientoEntrada <= 0) {
            barrerse(partido, j, a.dir);
        }
    }
}

/** El portero reacciona al tiro (tarda según sus reflejos) y se tira hacia donde cruzará el balón. */
function lanzarse(partido, g, dt) {
    const b = partido.balon;
    g.reaccion -= dt;
    if (g.reaccion > 0) return;
    const x = b.tiro.cruce ?? cruceLinea(b, { x: b.vx, y: b.vy }, g.y);
    if (x === null) return;
    const meta = limitar(x, POSTE_IZQ - 0.8, POSTE_DER + 0.8);
    const dx = meta - g.x;
    if (!b.tiro.estirada && Math.abs(dx) > 0.8) {
        // Se lanza: impulso lateral hacia donde va el balón
        b.tiro.estirada = true;
        const dif = difDe(partido, g);
        g.estirada = 0.55;
        g.ladoEstirada = Math.sign(dx);
        g.vx = Math.sign(dx) * Math.min(6 + dif.reflejos * 6 + g.s.porteria / 33, Math.abs(dx) / 0.22);
        g.vy = 0;
        emitir(partido, { tipo: 'sonido', nombre: 'robo' });
        return;
    }
    g.objetivo = { x: meta, y: g.y };
    g.correr = 1.8;
}

/** Barrida: se lanza al piso en `d`; si alcanza al que trae el balón intenta quitárselo. */
export function barrerse(partido, j, d) {
    const dir = normalizar(d.x, d.y);
    if (!dir.x && !dir.y) return;
    j.vx = dir.x * 10.5; j.vy = dir.y * 10.5;
    j.barrida = 0.42;
    j.barridaResuelta = false;
    j.enfriamientoEntrada = 1.1;
    emitir(partido, { tipo: 'sonido', nombre: 'robo' });
}

export function ejecutarPase(partido, j, c) {
    const b = partido.balon;
    // El que recibe se queda quieto esperando: el pase va a donde está
    const meta = { x: c.x, y: c.y };
    const d = dist(j, meta);
    const vel = limitar(9 + d * 0.85, 11, 26) * (0.92 + j.s.pase / 1200);
    const prec = j.controlado ? 0.86 : difDe(partido, j).precision;
    const error = gauss(partido.rnd) * (1 - prec) * (1.15 - j.s.pase / 99) * 0.32;
    const base = Math.atan2(meta.y - j.y, meta.x - j.x) + error;
    Object.assign(b, {
        dueno: null, ultimo: j.i, tipo: 'pase', origen: j.i, destino: c.i, desde: { x: j.x, y: j.y },
        vx: Math.cos(base) * vel, vy: Math.sin(base) * vel, vz: d > 13 ? 5 : 0, intentos: new Set(), fuego: false,
    });
    j.enfriamiento = 0.3;
    c.recibir = 3;
    c.vx = c.vy = 0;
    if (j.eq === 0) cambiarControl(partido, c);
    emitir(partido, { tipo: 'sonido', nombre: 'pase' });
}

export function ejecutarTiro(partido, j, xMeta, potencia) {
    const b = partido.balon;
    const c = centroArcoRival(j.eq);
    // Tiro cargado al máximo: se activa el poder del jugador
    const poder = potencia >= 0.97 ? PODERES[j.poder] ? j.poder : 'fuego' : null;
    const datos = poder ? PODERES[poder] : null;
    const efecto = poder ? nuevoEfecto(poder, partido.rnd() < 0.5 ? -1 : 1) : null;
    const vel = (20 + 18 * potencia) * (0.86 + j.s.tiro / 700) * (datos ? datos.velocidad : 1);
    const prec = j.controlado ? 0.84 : difDe(partido, j).precision;
    const error = gauss(partido.rnd) * (1 - prec) * (0.07 + 0.1 * potencia) * (1.35 - j.s.tiro / 99);
    const base = Math.atan2(c.y - j.y, xMeta - j.x) + error + (efecto ? desvioInicial(efecto) : 0);
    const v = { x: Math.cos(base) * vel, y: Math.sin(base) * vel };
    Object.assign(b, {
        dueno: null, ultimo: j.i, tipo: 'tiro', vx: v.x, vy: v.y, vz: 2 + potencia * 3.5, intentos: new Set(),
        fuego: poder === 'fuego', efecto,
    });
    const cruce = simularCruce(b, c.y);
    b.tiro = {
        eq: j.eq, de: j.i, potencia, distancia: dist(j, c), aPuerta: entrePostes(cruce), cruce,
        rodado: false, poste: false, poder, estirada: false,
    };
    partido.stats.tiros[j.eq]++;
    j.enfriamiento = 0.35;
    const portero = partido.jugadores.find(o => o.eq !== j.eq && o.rol === 'portero');
    portero.reaccion = Math.max(0.04, 0.3 - difDe(partido, portero).reflejos * 0.24) + (datos ? datos.reaccion : 0);
    if (poder === 'hielo') {
        // Congela a los rivales que estén cerca de la línea del tiro
        for (const o of partido.jugadores) {
            if (o.eq === j.eq || o.rol === 'portero') continue;
            if (distSegmento(o, j, { x: cruce ?? xMeta, y: c.y }).d < 3) { o.congelado = 1.2; o.aturdido = Math.max(o.aturdido, 1.2); }
        }
    }
    if (poder) emitir(partido, { tipo: 'poder', poder, eq: j.eq, nombre: j.nombre });
    emitir(partido, { tipo: 'sonido', nombre: poder ? 'tiroFuego' : 'tiro' });
    if (j.eq === 0) emitir(partido, { tipo: 'vibrar', ms: poder ? 50 : 20 });
}

/** Simula el vuelo del balón (sin jugadores ni paredes) y regresa la x donde cruza la línea de gol. */
function simularCruce(b, yLinea) {
    const s = { x: b.x, y: b.y, vx: b.vx, vy: b.vy, efecto: b.efecto ? { ...b.efecto } : null };
    const dt = 1 / 120;
    for (let i = 0; i < 360; i++) {
        aplicarEfecto(s, dt);
        const k = Math.exp(-0.3 * dt);
        s.vx *= k; s.vy *= k;
        const x0 = s.x, y0 = s.y;
        s.x += s.vx * dt; s.y += s.vy * dt;
        if (Math.sign(y0 - yLinea) !== Math.sign(s.y - yLinea)) {
            return x0 + (s.x - x0) * ((yLinea - y0) / (s.y - y0));
        }
        if (Math.hypot(s.vx, s.vy) < 3) return null;
    }
    return null;
}

/** Entrada de `d` sobre el que trae el balón `o`: roba, falla o comete falta. */
export function intentarEntrada(partido, d, o, bonus = 0, { barrida = false } = {}) {
    d.enfriamientoEntrada = Math.max(d.enfriamientoEntrada, 0.9);
    d.barridaResuelta = true;
    if (!barrida) d.entrando = 0.25;
    const haciaD = normalizar(d.x - o.x, d.y - o.y);
    const porDetras = haciaD.x * o.dir.x + haciaD.y * o.dir.y < -0.35;
    const exito = limitar(0.34 + (d.s.defensa - o.s.control) / 140 + bonus + (barrida ? 0.12 : 0) + (difDe(partido, d).entrada - 0.9) * 0.08, 0.1, 0.85);
    // El árbitro marca fácil: por detrás casi siempre es falta y la barrida arriesga más
    const falta = limitar(0.16 + (porDetras ? 0.32 : 0) + (barrida ? 0.1 : 0) - d.s.defensa / 700, 0.08, 0.65);
    const r = partido.rnd();
    if (r < falta) return cometerFalta(partido, d, o), 'falta';
    if (r < falta + exito) {
        darBalon(partido, d);
        o.aturdido = barrida ? 0.7 : 0.45;
        o.enfriamiento = 0.6;
        anotarEq(partido, d.eq, 'robo', d);
        emitir(partido, { tipo: 'sonido', nombre: 'robo' });
        return 'robo';
    }
    d.aturdido = 0.35;
    return 'fallo';
}

function cometerFalta(partido, d, o) {
    partido.stats.faltas[d.eq]++;
    anotarEq(partido, d.eq, 'falta', d);
    darBalon(partido, o);
    d.aturdido = 1;
    for (const j of partido.jugadores) {
        if (j.eq === d.eq && dist(j, o) < 3.5) {
            const lejos = normalizar(j.x - o.x, j.y - o.y);
            const p = dentro({ x: o.x + (lejos.x || 1) * 3.5, y: o.y + (lejos.y || 0) * 3.5 });
            j.x = p.x; j.y = p.y; j.vx = j.vy = 0;
        }
    }
    partido.fase = 'falta';
    partido.faseT = 1.1;
    emitir(partido, { tipo: 'texto', texto: d.eq === 0 ? 'Falta tuya' : 'Falta a tu favor' });
    emitir(partido, { tipo: 'sonido', nombre: 'silbato' });
}

function moverJugadores(partido, dt, e, pausa) {
    const b = partido.balon;
    for (const j of partido.jugadores) {
        j.enfriamiento = Math.max(0, j.enfriamiento - dt);
        j.enfriamientoEntrada = Math.max(0, j.enfriamientoEntrada - dt);
        j.aturdido = Math.max(0, j.aturdido - dt);
        j.congelado = Math.max(0, j.congelado - dt);
        j.entrando = Math.max(0, (j.entrando || 0) - dt);
        if (j.barrida > 0) {
            j.barrida -= dt;
            if (j.barrida <= 0) { j.barrida = 0; if (!pausa) j.aturdido = Math.max(j.aturdido, 0.3); }
        }
        if (j.estirada > 0) {
            j.estirada -= dt;
            if (j.estirada <= 0) { j.estirada = 0; if (b.dueno !== j.i && !pausa) j.aturdido = Math.max(j.aturdido, 0.4); }
        }
        // El receptor deja de esperar si el pase ya no es para él o el balón se le fue
        if (j.recibir > 0) {
            const alejandose = (b.x - j.x) * b.vx + (b.y - j.y) * b.vy > 0 && dist(b, j) > 1.6;
            if (b.tipo !== 'pase' || b.destino !== j.i || b.dueno !== null || alejandose) j.recibir = 0;
        }
        if (b.dueno === j.i) j.conBalon += dt;
        let dx = 0, dy = 0;
        const max = velMax(partido, j);
        if (pausa) {
            if (partido.fase === 'gol' && j.celebra > 0) { dx = j.vx * 0.5; dy = j.vy * 0.5; }
        } else if (j.aturdido > 0 || j.recibir > 0) {
            // quieto (caído, congelado o esperando el pase)
        } else if (j.controlado && !partido.autopiloto) {
            const m = Math.min(1, Math.hypot(e.mx || 0, e.my || 0));
            if (m > 0.12) {
                const d = normalizar(e.mx, e.my);
                dx = d.x * max * m; dy = d.y * max * m;
            }
        } else {
            const ox = j.objetivo.x - j.x, oy = j.objetivo.y - j.y;
            const d = Math.hypot(ox, oy);
            if (d > 0.25) {
                const v = max * Math.min(j.correr, 1.8) * Math.min(1, d / 1.4);
                dx = ox / d * v; dy = oy / d * v;
            }
        }
        if ((j.barrida > 0 || j.estirada > 0) && !pausa) {
            // Deslizándose o en el aire: conserva el impulso y se frena poco a poco
            const f = Math.exp(-2.2 * dt);
            j.vx *= f; j.vy *= f;
        } else {
            const acc = ACELERACION * dt * (j.rol === 'portero' && j.correr > 1 ? 1.8 : 1);
            j.vx += limitar(dx - j.vx, -acc, acc);
            j.vy += limitar(dy - j.vy, -acc, acc);
        }
        j.x += j.vx * dt;
        j.y += j.vy * dt;
        const p = dentro(j);
        j.x = p.x; j.y = p.y;
        const rapidez = Math.hypot(j.vx, j.vy);
        if (rapidez > 0.6) j.dir = { x: j.vx / rapidez, y: j.vy / rapidez };
        j.carrera += rapidez * dt;
        // La barrida alcanza al que trae el balón
        if (j.barrida > 0 && !j.barridaResuelta && !pausa && b.dueno !== null) {
            const o = partido.jugadores[b.dueno];
            if (o.eq !== j.eq && dist(j, o) < 1.2 && !(o.rol === 'portero' && enArea(o.eq, o))) {
                intentarEntrada(partido, j, o, 0, { barrida: true });
            }
        }
    }
    // Que no se encimen
    const js = partido.jugadores;
    for (let a = 0; a < js.length; a++) {
        for (let c = a + 1; c < js.length; c++) {
            const p = js[a], q = js[c];
            const d = dist(p, q);
            if (d < 1.05 && d > 1e-4) {
                const empuje = (1.05 - d) / 2;
                const nx = (q.x - p.x) / d, ny = (q.y - p.y) / d;
                p.x -= nx * empuje; p.y -= ny * empuje;
                q.x += nx * empuje; q.y += ny * empuje;
            }
        }
    }
}

const POSTES = [
    { x: POSTE_IZQ, y: 0 }, { x: POSTE_DER, y: 0 }, { x: POSTE_IZQ, y: LARGO }, { x: POSTE_DER, y: LARGO },
];

function moverBalon(partido, dt, pausa) {
    const b = partido.balon;
    if (b.dueno !== null) {
        const o = partido.jugadores[b.dueno];
        b.x = o.x + o.dir.x * 0.65; b.y = o.y + o.dir.y * 0.65;
        b.vx = o.vx; b.vy = o.vy; b.z = 0;
        return;
    }
    if (b.tipo !== 'tiro') b.efecto = null;
    aplicarEfecto(b, dt);
    b.x += b.vx * dt; b.y += b.vy * dt;
    b.vz -= 26 * dt; b.z += b.vz * dt;
    if (b.z < 0) { b.z = 0; b.vz = Math.abs(b.vz) > 2 ? -b.vz * 0.4 : 0; }
    const k = Math.exp(-(b.z > 0.05 ? 0.3 : 1.05) * dt);
    b.vx *= k; b.vy *= k;
    const rapidez = Math.hypot(b.vx, b.vy);
    if (rapidez < 0.25) { b.vx = b.vy = 0; }

    // Paredes laterales
    if (b.x < RADIO_BALON) { b.x = RADIO_BALON; b.vx = Math.abs(b.vx) * 0.72; rebote(partido); }
    if (b.x > ANCHO - RADIO_BALON) { b.x = ANCHO - RADIO_BALON; b.vx = -Math.abs(b.vx) * 0.72; rebote(partido); }

    // Postes
    for (const p of POSTES) {
        const d = dist(b, p);
        if (d < 0.32 && d > 1e-4) {
            const n = { x: (b.x - p.x) / d, y: (b.y - p.y) / d };
            const dot = b.vx * n.x + b.vy * n.y;
            if (dot < 0) {
                b.vx = (b.vx - 2 * dot * n.x) * 0.8; b.vy = (b.vy - 2 * dot * n.y) * 0.8;
                b.x = p.x + n.x * 0.33; b.y = p.y + n.y * 0.33;
                if (b.tipo === 'tiro' && !b.tiro.poste && !pausa) {
                    b.tiro.poste = true;
                    anotarEq(partido, b.tiro.eq, 'tiroPoste', b);
                    emitir(partido, { tipo: 'sonido', nombre: 'poste' });
                }
            }
        }
    }

    // Líneas de fondo: gol entre los postes, rebote fuera de ellos
    const entre = b.x > POSTE_IZQ && b.x < POSTE_DER;
    if (b.y < RADIO_BALON && !entre) { b.y = RADIO_BALON; b.vy = Math.abs(b.vy) * 0.72; rebote(partido); }
    if (b.y > LARGO - RADIO_BALON && !entre) { b.y = LARGO - RADIO_BALON; b.vy = -Math.abs(b.vy) * 0.72; rebote(partido); }
    if (entre && (b.y < -0.2 || b.y > LARGO + 0.2)) {
        // Dentro de la red: se frena
        b.y = limitar(b.y, -1.6, LARGO + 1.6);
        b.x = limitar(b.x, POSTE_IZQ + 0.2, POSTE_DER - 0.2);
        if (b.y <= -1.6 || b.y >= LARGO + 1.6) { b.vx *= 0.3; b.vy *= -0.15; }
        if (!pausa && partido.fase === 'juego') gol(partido, b.y < 0 ? 0 : 1);
        return;
    }
    if (pausa) return;

    if (b.tipo === 'tiro') revisarAtajada(partido);
    if (b.dueno === null) revisarControl(partido, rapidez);
    if (b.tipo && rapidez < 5) b.tipo = null;
}

function rebote(partido) {
    const b = partido.balon;
    if (b.tipo === 'pase') b.tipo = null;
}

function revisarAtajada(partido) {
    const b = partido.balon;
    const t = b.tiro;
    if (t.rodado) return;
    const g = partido.jugadores.find(o => o.eq !== t.eq && o.rol === 'portero');
    const dif = difDe(partido, g);
    const alcance = 0.95 + g.s.porteria / 99 * 0.75 + dif.reflejos * 0.45 + (g.estirada > 0 ? 0.7 : 0);
    if (dist(b, g) > alcance || g.aturdido > 0) return;
    t.rodado = true;
    if (!t.aPuerta) return;
    const vel = Math.hypot(b.vx, b.vy);
    const extra = t.poder ? PODERES[t.poder].atajada : 0;
    const prob = limitar(0.5 + dif.reflejos * 0.42 + (g.s.porteria - 60) / 240 - (vel - 22) / 38 + extra + (g.estirada > 0 ? 0.08 : 0), 0.1, 0.96);
    if (partido.rnd() >= prob) return;
    partido.stats.tirosPuerta[t.eq]++;
    const tirador = partido.jugadores[t.de];
    anotarEq(partido, t.eq, 'tiroPuerta', tirador);
    extrasTiro(partido, t, tirador);
    anotarEq(partido, g.eq, 'parada', g);
    emitir(partido, { tipo: 'sonido', nombre: 'atajada' });
    if (t.poder === 'canon') {
        // El cañonazo lo tumba y el balón sale rebotado
        g.aturdido = 0.9;
        b.vx = -b.vx * 0.55 + (partido.rnd() - 0.5) * 6;
        b.vy = -b.vy * 0.55;
        b.vz = 4;
        b.tipo = null; b.fuego = false; b.efecto = null; b.ultimo = g.i;
    } else if (vel < 27 && partido.rnd() < 0.55 && g.estirada <= 0) {
        darBalon(partido, g);
        g.tDecision = 0;
    } else {
        // Despeja hacia un lado
        const lado = partido.rnd() < 0.5 ? -1 : 1;
        b.vx = lado * (7 + partido.rnd() * 7);
        b.vy = -b.vy * 0.3;
        b.vz = 3;
        b.tipo = null;
        b.fuego = false;
        b.efecto = null;
        b.ultimo = g.i;
    }
}

function extrasTiro(partido, t, tirador) {
    if (t.potencia >= 0.75) anotarEq(partido, t.eq, 'tiroFuerte', tirador);
    if (t.distancia > 14) anotarEq(partido, t.eq, 'tiroLejano', tirador);
}

/** ¿Alguien controla el balón suelto? Pases completos, intercepciones, bloqueos y despejes. */
function revisarControl(partido, rapidez) {
    const b = partido.balon;
    if (b.z > 1.4) return;
    const cerca = partido.jugadores
        .filter(j => j.enfriamiento <= 0 && j.aturdido <= 0 && !b.intentos.has(j.i))
        .map(j => ({ j, d: dist(j, b) }))
        .filter(o => o.d < (o.j.rol === 'portero' || (b.tipo === 'pase' && b.destino === o.j.i) ? RADIO_CONTROL + 0.4 : RADIO_CONTROL))
        .sort((p, q) => p.d - q.d);
    for (const { j } of cerca) {
        if (b.tipo === 'tiro') {
            if (j.eq === b.tiro.eq) continue;
            if (j.rol === 'portero' && !b.tiro.rodado) continue;
            b.intentos.add(j.i);
            if (j.rol !== 'portero' && partido.rnd() < 0.4 + j.s.defensa / 400) {
                // Bloqueo con el cuerpo
                const a = Math.atan2(b.vy, b.vx) + Math.PI + gauss(partido.rnd) * 0.9;
                const v = rapidez * 0.35;
                b.vx = Math.cos(a) * v; b.vy = Math.sin(a) * v; b.vz = 2;
                b.tipo = null; b.fuego = false; b.ultimo = j.i;
                anotarEq(partido, j.eq, 'intercepcion', j);
                emitir(partido, { tipo: 'sonido', nombre: 'robo' });
                return;
            }
            continue;
        }
        if (b.tipo === 'pase' && rapidez >= 8) {
            const origen = partido.jugadores[b.origen];
            b.intentos.add(j.i);
            const prob = j.i === b.destino ? 1 : j.eq === origen.eq
                ? 0.86 + j.s.control / 700
                : 0.3 + j.s.defensa / 260 + difDe(partido, j).lectura * 0.15;
            if (partido.rnd() >= prob) continue;
        }
        tomar(partido, j);
        return;
    }
}

function tomar(partido, j) {
    const b = partido.balon;
    if (b.tipo === 'pase') {
        const origen = partido.jugadores[b.origen];
        if (origen.eq === j.eq && origen !== j) paseCompleto(partido, origen, j, b.desde);
        else if (origen.eq !== j.eq) {
            anotarEq(partido, j.eq, 'intercepcion', j);
            anotarEq(partido, origen.eq, 'paseCortado', origen);
        }
    } else if (j.rol === 'portero' && enArea(j.eq, j) && presionEn(partido, j.eq, j) < 4) {
        anotarEq(partido, j.eq, 'despeje', j);
    }
    darBalon(partido, j);
    j.recibir = 0;
}

function paseCompleto(partido, o, r, desde) {
    partido.ultimoPase = { de: o.i, a: r.i, t: partido.tiempo, eq: o.eq };
    if (o.eq !== 0) return;
    anotarEq(partido, 0, 'pase', r);
    if (avance(0, desde, r) > 7) anotarEq(partido, 0, 'paseAdelante', r);
    if (dist(desde, r) > 16) anotarEq(partido, 0, 'paseLargo', r);
    const superados = partido.jugadores.filter(q => q.eq !== 0 && q.rol !== 'portero').filter(q => {
        const s = distSegmento(q, desde, r);
        return s.t > 0.15 && s.t < 0.85 && s.d < 1.8;
    }).length;
    // Filtrado: pasó cerca de un rival, avanzó y el que recibió quedó solo
    if (superados >= 1 && avance(0, desde, r) > 5 && presionEn(partido, 0, r) > 3) anotarEq(partido, 0, 'paseFiltrado', r);
}

function gol(partido, eq) {
    const b = partido.balon;
    partido.goles[eq]++;
    partido.ultimoGol = eq;
    const autor = b.ultimo !== null ? partido.jugadores[b.ultimo] : null;
    const tiro = b.tipo === 'tiro' ? b.tiro : null;
    if (tiro && !tiro.rodado) partido.stats.tirosPuerta[tiro.eq]++;
    if (eq === 0) {
        if (autor && autor.eq === 0) {
            anotarEq(partido, 0, 'gol', autor);
            if (tiro && tiro.de === autor.i) extrasTiro(partido, tiro, autor);
            const up = partido.ultimoPase;
            if (up && up.eq === 0 && up.a === autor.i && up.de !== autor.i && partido.tiempo - up.t < 6) {
                anotarEq(partido, 0, 'asistencia', partido.jugadores[up.de]);
            }
        }
    } else {
        const valor = anotar(partido.puntos, 'golRecibido');
        emitir(partido, { tipo: 'puntos', accion: 'golRecibido', valor, x: b.x, y: b.y });
    }
    for (const j of partido.jugadores) {
        j.celebra = j.eq === eq ? 1 : 0;
        if (j.celebra) { const a = partido.rnd() * Math.PI * 2; j.vx = Math.cos(a) * 3; j.vy = Math.sin(a) * 3; }
    }
    b.dueno = null; b.tipo = null; b.fuego = false; b.efecto = null;
    partido.cargaTiro = null;
    partido.fase = 'gol';
    partido.faseT = 2.3;
    const autogol = autor && autor.eq !== eq;
    emitir(partido, { tipo: 'gol', eq, autor: autor ? autor.nombre : '', autogol });
    emitir(partido, { tipo: 'sonido', nombre: eq === 0 ? 'gol' : 'golContra' });
    emitir(partido, { tipo: 'vibrar', ms: eq === 0 ? 180 : 60 });
}

function finalizar(partido) {
    partido.fase = 'fin';
    const [gf, gc] = partido.goles;
    partido.resultado = { golesFavor: gf, golesContra: gc, empate: gf === gc, oro: partido.oro };
    emitir(partido, { tipo: 'sonido', nombre: 'final' });
    emitir(partido, { tipo: 'fin' });
}

export { PUNTOS };
