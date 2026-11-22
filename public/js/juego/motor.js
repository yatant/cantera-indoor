// Copa Cantera: motor del partido (física arcade, reglas, posesión, entradas, tiros y puntos).
// Sin DOM: la pantalla (partida.js) dibuja `partido` y le pasa los controles en cada cuadro.
// Pruebas en scripts/juego.test.mjs.
import {
    ANCHO, LARGO, ARCO, POSTE_IZQ, POSTE_DER, RADIO_BALON, RADIO_AREA, ALTO_ARCO, FORMACION,
    aMetros, avance, centroArcoRival, cruceLinea, dentro, dist, distSegmento, enArea, entrePostes,
    limitar, normalizar, sentido, yArcoRival,
} from './cancha.js';
import {
    decidir, equipoConBalon, elegirPase, mejorPase, apuntarTiro, presionEn, puntoHueco, porteroEnArco, enCancha,
} from './ia.js';
import { azar, dificultadDe, endurecer, golEndurece } from './estadisticas.js';
import { nuevoMarcadorPuntos, anotar, PUNTOS } from './puntos.js';
import { PODERES, poderDe, nuevoEfecto, desvioInicial, aplicarEfecto } from './poderes.js';

/** Segundos de juego por partido y del gol de oro si terminan empatados. */
export const DURACION = 120;
export const DURACION_ORO = 45;
/** Segundos que se queda fuera el expulsado (después entra otro: reglas de fútbol rápido). */
export const EXPULSION = 30;
/** Festejo después de un gol (la repetición se ve a la mitad). */
export const FESTEJO = 3.2;

const ACELERACION = 34;           // m/s²: respuesta rápida, estilo arcade
const RADIO_CONTROL = 0.95;
const CARGA_MAXIMA = 0.9;         // segundos para cargar el tiro al máximo
const PASE_HUECO = 0.22;          // mantener el pase más de esto = pase al hueco
const SPRINT = 1.3;               // velocidad extra al correr
const GASTO = 0.32;               // energía por segundo al correr
const RECUPERA = 0.14;            // energía que se recupera por segundo sin correr
const DISTANCIA_TIRO_LIBRE = 20;  // falta a menos de esto de la portería rival = tiro libre con barrera

/**
 * `autopiloto`: la máquina también juega por el participante (pruebas y demostración).
 * `difRival`: inteligencia del rival en vez de la del nivel (partido de práctica).
 */
export function crearPartido({ miEquipo, rival, nivel, semilla = Date.now(), duracion = DURACION, autopiloto = false, difRival = null }) {
    duracion = duracion || DURACION;
    const rnd = azar(semilla);
    const jugadores = [];
    const agregar = (eq, lista) => lista.forEach((s, slot) => jugadores.push({
        i: jugadores.length, eq, slot, rol: slot === 0 ? 'portero' : 'campo', s, nombre: s.nombre,
        dorsal: slot === 0 ? 1 : slot + 1,
        x: 0, y: 0, vx: 0, vy: 0, dir: { x: 0, y: sentido(eq) }, objetivo: { x: 0, y: 0 }, correr: 0,
        tDecision: rnd() * 0.3, enfriamiento: 0, enfriamientoEntrada: 0, aturdido: 0, conBalon: 0,
        ruido: { x: 0, y: 0 }, desmarque: 0, recibir: 0, reaccion: 0, barrida: 0, carrera: 0,
        controlado: false, celebra: 0, poder: s.poder || poderDe(s.id), barridaResuelta: true, estirada: 0,
        ladoEstirada: 0, congelado: 0, energia: 1, amarillas: 0, fuera: 0, alHueco: 0, barrera: false,
        tarjeta: null, cabeza: 0,
    }));
    agregar(0, miEquipo);
    agregar(1, rival.jugadores);
    const difBase = difRival || dificultadDe(nivel);
    const partido = {
        rnd, nivel, autopiloto, dif: [dificultadDe(0), difBase], difBase, refuerzo: 0,
        tiempo: 0, duracion, oro: false, fase: 'saque', faseT: 0, goles: [0, 0],
        jugadores, controlado: null, ultimoCambio: 0, cargaTiro: null, cargaPase: null, sprint: false,
        objetivoPase: null, tiroLibre: null, autorGol: null, golesPor: {},
        balon: {
            x: ANCHO / 2, y: LARGO / 2, z: 0, vx: 0, vy: 0, vz: 0, dueno: null, ultimo: null, tipo: null,
            intentos: new Set(), fuego: false, efecto: null, hueco: false, centro: false, meta: null,
        },
        ultimoPase: null, eventos: [], puntos: nuevoMarcadorPuntos(),
        stats: { tiros: [0, 0], tirosPuerta: [0, 0], faltas: [0, 0], posesion: [0, 0], amarillas: [0, 0], rojas: [0, 0] },
        resultado: null,
    };
    saque(partido, 0);
    return partido;
}

const difDe = (partido, j) => partido.dif[j.eq === 0 ? 0 : 1];
const gauss = (rnd) => (rnd() + rnd() + rnd() - 1.5) * 2;
const emitir = (partido, e) => partido.eventos.push(e);
/** Aviso para el narrador (narrador.js): `clave` de la jugada, quién y de qué equipo. */
const jugada = (partido, clave, j, extra = {}) => emitir(partido, {
    tipo: 'jugada', clave, nombre: j?.nombre || '', eq: j?.eq ?? null, humano: !!j?.controlado && !partido.autopiloto, ...extra,
});

function velMax(partido, j) {
    let v = (6.4 + 3.4 * j.s.velocidad / 99) * difDe(partido, j).velocidad;
    if (j.rol === 'portero') v *= 0.85;
    if (partido.balon.dueno === j.i) v *= 0.9;
    v *= 0.84 + 0.16 * j.energia;                        // cansado corre menos
    if (j.controlado && !partido.autopiloto && partido.sprint) v *= SPRINT;
    else if (corriendoMaquina(partido, j)) v *= 1.08;
    return v;
}

/** La máquina "corre" (gasta energía) cuando va a toda velocidad por el balón. */
const corriendoMaquina = (partido, j) => (!j.controlado || partido.autopiloto) && j.rol !== 'portero' && j.correr >= 1 && j.energia > 0.3;

/** Suma puntos al participante si la acción es de su equipo (0) y avisa a la pantalla. */
function anotarEq(partido, eq, accion, pos) {
    if (eq !== 0) return 0;
    const valor = anotar(partido.puntos, accion);
    emitir(partido, { tipo: 'puntos', accion, valor, x: pos.x, y: pos.y });
    return valor;
}

/** Lugar del expulsado: en la banca, afuera de la pared cercana. */
const banca = (j) => ({ x: ANCHO + 1.4, y: LARGO / 2 + (j.eq === 0 ? 3 : -3) + j.slot * 0.9 * (j.eq === 0 ? 1 : -1) });

/** Saque de centro para el equipo `eq`: todos a su mitad y el balón al medio. */
export function saque(partido, eq) {
    for (const j of partido.jugadores) {
        const f = FORMACION[j.slot];
        const p = j.fuera > 0 ? banca(j) : aMetros(j.eq, f.x, Math.min(f.y, 0.4));
        j.x = p.x; j.y = p.y; j.vx = j.vy = 0; j.objetivo = { ...p };
        j.aturdido = j.enfriamiento = j.recibir = j.celebra = j.estirada = j.barrida = j.congelado = j.alHueco = 0;
        j.barrera = false;
        j.dir = { x: 0, y: sentido(j.eq) };
    }
    const campo = enCancha(partido).filter(j => j.eq === eq && j.rol !== 'portero');
    const saca = campo.find(j => j.slot === 3) || campo[0];
    saca.x = ANCHO / 2; saca.y = LARGO / 2 - sentido(eq) * 0.8;
    const b = partido.balon;
    Object.assign(b, { x: ANCHO / 2, y: LARGO / 2, z: 0, vx: 0, vy: 0, vz: 0, tipo: null, fuego: false, efecto: null, intentos: new Set() });
    darBalon(partido, saca);
    partido.cargaTiro = partido.cargaPase = null;
    partido.tiroLibre = null;
    partido.autorGol = null;
    partido.fase = 'saque';
    partido.faseT = 1.1;
    elegirControlado(partido, true);
}

function darBalon(partido, j) {
    const b = partido.balon;
    b.dueno = j.i; b.ultimo = j.i; b.tipo = null; b.fuego = false; b.efecto = null; b.z = 0; b.vz = 0;
    b.hueco = false; b.centro = false; b.meta = null;
    j.conBalon = 0;
    j.alHueco = 0;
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
    const mios = enCancha(partido).filter(j => j.eq === 0 && j.rol !== 'portero');
    if (!mios.length) return;
    const actual = partido.jugadores[partido.controlado];
    if (actual && actual.fuera > 0) forzar = true;
    // Mientras viaja un pase propio, el control ya es del que va a recibir.
    if (!forzar && b.tipo === 'pase' && partido.jugadores[b.origen]?.eq === 0) return;
    const cercano = mios.reduce((m, j) => (dist(j, b) < dist(m, b) ? j : m));
    if (forzar || !actual || (cercano !== actual && dist(cercano, b) + 2.5 < dist(actual, b) && partido.tiempo - partido.ultimoCambio > 0.45)) {
        cambiarControl(partido, cercano);
    }
}

/**
 * Avanza el partido `dt` segundos con los controles del participante:
 * entrada = { mx, my (dirección en metros de cancha, -1..1), a, b (recién presionados), aSostenido,
 *             aSuelto, bSostenido, bSuelto, correr (botón de correr sostenido) }
 */
export function paso(partido, dt, entrada = {}) {
    dt = Math.min(dt, 0.05);
    if (partido.fase === 'fin') return;
    if (partido.fase === 'tiroLibre') return pasoTiroLibre(partido, dt, entrada);
    if (partido.fase !== 'juego') {
        partido.faseT -= dt;
        partido.sprint = false;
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
        jugada(partido, 'oro', null);
    }
    if (partido.oro && partido.tiempo >= partido.duracion + DURACION_ORO) return finalizar(partido);

    elegirControlado(partido);
    if (!partido.autopiloto) controlesParticipante(partido, dt, entrada);
    else partido.sprint = false;
    pensar(partido, dt);
    moverJugadores(partido, dt, entrada, false);
    moverBalon(partido, dt, false);
    const conBalon = equipoConBalon(partido);
    if (conBalon !== null) partido.stats.posesion[conBalon] += dt;
}

/** Tiro libre: todos quietos (barrera incluida) hasta que el que cobra tira o pasa. */
function pasoTiroLibre(partido, dt, entrada) {
    const tl = partido.tiroLibre;
    const j = partido.jugadores[tl.de];
    partido.faseT -= dt;
    partido.sprint = false;
    moverJugadores(partido, dt, {}, true);
    moverBalon(partido, dt, true);
    if (partido.faseT > 0) return;
    const b = partido.balon;
    if (j.eq === 0 && !partido.autopiloto) {
        // El participante apunta y cobra con los mismos botones (o se cobra solo a los 8 s)
        if (partido.controlado !== j.i) cambiarControl(partido, j);
        controlesParticipante(partido, dt, entrada, true);
        if (b.dueno === j.i && partido.faseT < -8) ejecutarTiro(partido, j, apuntarTiro(partido, j), 0.85);
    } else {
        const c = centroArcoRival(j.eq);
        if (dist(j, c) < DISTANCIA_TIRO_LIBRE + 2) {
            // Al palo contrario de la barrera, a veces con poder
            const hacia = normalizar(c.x - j.x, c.y - j.y);
            const x = c.x + Math.sign(tl.lado * hacia.y || 1) * (ARCO / 2 - 0.6);
            ejecutarTiro(partido, j, limitar(x, POSTE_IZQ + 0.5, POSTE_DER - 0.5), partido.rnd() < 0.3 ? 1 : 0.8 + partido.rnd() * 0.15);
        } else {
            const c2 = elegirPase(partido, j, difDe(partido, j).lectura);
            if (c2) ejecutarPase(partido, j, c2); else ejecutarTiro(partido, j, apuntarTiro(partido, j), 0.9);
        }
    }
    if (b.dueno !== j.i) {
        partido.fase = 'juego';
        partido.tiroLibre = null;
        partido.cargaTiro = partido.cargaPase = null;
        for (const o of partido.jugadores) o.barrera = false;
    }
}

function controlesParticipante(partido, dt, e, cobro = false) {
    const j = partido.jugadores[partido.controlado];
    if (!j) return;
    const b = partido.balon;
    const dir = (e.mx || e.my) ? normalizar(e.mx || 0, e.my || 0) : null;
    const moviendo = Math.hypot(e.mx || 0, e.my || 0) > 0.12;
    partido.sprint = !cobro && !!e.correr && moviendo && j.energia > 0.05;

    if (b.dueno === j.i) {
        const objetivo = mejorPase(partido, j, dir || j.dir);
        partido.objetivoPase = objetivo ? objetivo.i : null;
        // Pase: toque = al pie; mantener = al hueco (adelante del compañero)
        if (e.a && partido.cargaPase === null) { partido.cargaPase = 0; partido.cargaTiro = null; }
        if (partido.cargaPase !== null) {
            partido.cargaPase += dt;
            if (e.aSuelto || !e.aSostenido || partido.cargaPase >= 0.6) {
                const hueco = partido.cargaPase >= PASE_HUECO;
                const c = mejorPase(partido, j, dir || j.dir);
                partido.cargaPase = null;
                if (c) {
                    if (hueco) ejecutarPaseHueco(partido, j, c, dir);
                    else ejecutarPase(partido, j, c);
                }
                return;
            }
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
                // Joystick hacia atrás (hacia tu portería) = vaselina por encima del portero
                if ((e.my || 0) * sentido(0) < -0.5) ejecutarVaselina(partido, j, Math.abs(lado) > 0.25 ? x : c.x);
                else ejecutarTiro(partido, j, x, potencia);
                partido.cargaTiro = null;
            }
        }
        return;
    }
    partido.objetivoPase = null;
    partido.cargaTiro = partido.cargaPase = null;
    if (cobro) return;
    if (e.a) {
        // Cambiar al compañero más cercano al balón
        const otro = enCancha(partido).filter(o => o.eq === 0 && o.rol !== 'portero' && o !== j)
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
        if (j.fuera > 0) continue;
        j.desmarque = Math.max(0, j.desmarque - dt);
        if (j.controlado && !partido.autopiloto) continue;
        if (j.alHueco > 0 && b.tipo === 'pase' && b.destino === j.i && b.meta) {
            // Corre al hueco a donde va el balón
            j.objetivo = { x: b.meta.x, y: b.meta.y };
            j.correr = 1.2;
            continue;
        }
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
        else if (a.tipo === 'paseHueco' && b.dueno === j.i) ejecutarPaseHueco(partido, j, partido.jugadores[a.a], null);
        else if (a.tipo === 'tiro' && b.dueno === j.i) ejecutarTiro(partido, j, a.x, a.potencia);
        else if (a.tipo === 'vaselina' && b.dueno === j.i) ejecutarVaselina(partido, j, a.x);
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
    emitir(partido, { tipo: 'polvo', x: j.x, y: j.y });
}

/** ¿Es un centro? Desde la banda, cerca del área rival, a un compañero en medio del área. */
export function esCentro(j, c) {
    const meta = centroArcoRival(j.eq);
    return Math.abs(j.x - ANCHO / 2) > 8 && dist(j, meta) < 20 && dist(c, meta) < 11 && Math.abs(c.x - ANCHO / 2) < 7;
}

export function ejecutarPase(partido, j, c) {
    const b = partido.balon;
    // El que recibe se queda quieto esperando: el pase va a donde está
    const meta = { x: c.x, y: c.y };
    const d = dist(j, meta);
    const centro = esCentro(j, c);
    let vel = limitar(9 + d * 0.85, 11, 26) * (0.92 + j.s.pase / 1200);
    let vz = d > 13 ? 5 : 0;
    if (centro) {
        // Centro bombeado: llega a la altura de la cabeza del compañero
        vel = limitar(9 + d * 0.6, 12, 20);
        const t = d / vel;
        vz = (2 + 13 * t * t) / t;           // un poco más alto: el aire lo frena y llega más bajo
    }
    const prec = j.controlado ? 0.86 : difDe(partido, j).precision;
    const error = gauss(partido.rnd) * (1 - prec) * (1.15 - j.s.pase / 99) * (centro ? 0.2 : 0.32);
    const base = Math.atan2(meta.y - j.y, meta.x - j.x) + error;
    Object.assign(b, {
        dueno: null, ultimo: j.i, tipo: 'pase', origen: j.i, destino: c.i, desde: { x: j.x, y: j.y },
        vx: Math.cos(base) * vel, vy: Math.sin(base) * vel, vz, intentos: new Set(), fuego: false,
        hueco: false, centro, meta: null, deHumano: j.controlado && !partido.autopiloto,
    });
    j.enfriamiento = 0.3;
    c.recibir = 3;
    c.vx = c.vy = 0;
    if (j.eq === 0) cambiarControl(partido, c);
    if (centro) jugada(partido, 'centro', j);
    emitir(partido, { tipo: 'sonido', nombre: 'pase' });
}

/** Pase al hueco: el balón va adelante del compañero y él corre a alcanzarlo. */
export function ejecutarPaseHueco(partido, j, c, direccion = null) {
    const b = partido.balon;
    const meta = puntoHueco(j, c, direccion);
    const d = dist(j, meta);
    // Que llegue más o menos cuando llegue el compañero (el balón rodando se frena: arrastre 1.05/s)
    const t = limitar(dist(c, meta) / Math.max(4, velMax(partido, c)), 0.55, 1.4);
    const vel = limitar(1.05 * d / (1 - Math.exp(-1.05 * t)), 10, 26);
    const prec = j.controlado ? 0.86 : difDe(partido, j).precision;
    const error = gauss(partido.rnd) * (1 - prec) * (1.15 - j.s.pase / 99) * 0.3;
    const base = Math.atan2(meta.y - j.y, meta.x - j.x) + error;
    Object.assign(b, {
        dueno: null, ultimo: j.i, tipo: 'pase', origen: j.i, destino: c.i, desde: { x: j.x, y: j.y },
        vx: Math.cos(base) * vel, vy: Math.sin(base) * vel, vz: 0, intentos: new Set(), fuego: false,
        hueco: true, centro: false, meta, deHumano: j.controlado && !partido.autopiloto,
    });
    j.enfriamiento = 0.3;
    c.recibir = 0;
    c.alHueco = 2.5;
    if (j.eq === 0) cambiarControl(partido, c);
    emitir(partido, { tipo: 'sonido', nombre: 'pase' });
}

/** Tiro. `cabeza`: remate de cabeza después de un centro (sale de donde está el balón, hacia abajo). */
export function ejecutarTiro(partido, j, xMeta, potencia, { cabeza = false } = {}) {
    const b = partido.balon;
    const c = centroArcoRival(j.eq);
    // Tiro cargado al máximo: se activa el poder del jugador
    const poder = !cabeza && potencia >= 0.97 ? PODERES[j.poder] ? j.poder : 'fuego' : null;
    const datos = poder ? PODERES[poder] : null;
    const efecto = poder ? nuevoEfecto(poder, partido.rnd() < 0.5 ? -1 : 1) : null;
    const vel = (cabeza ? 16 + 10 * potencia : 20 + 18 * potencia) * (0.86 + j.s.tiro / 700) * (datos ? datos.velocidad : 1);
    const prec = j.controlado ? 0.84 : difDe(partido, j).precision;
    const error = gauss(partido.rnd) * (1 - prec) * (0.07 + 0.1 * potencia) * (1.35 - j.s.tiro / 99) * (cabeza ? 1.3 : 1);
    const desde = cabeza ? b : j;
    const base = Math.atan2(c.y - desde.y, xMeta - desde.x) + error + (efecto ? desvioInicial(efecto) : 0);
    const v = { x: Math.cos(base) * vel, y: Math.sin(base) * vel };
    const libre = partido.fase === 'tiroLibre';
    Object.assign(b, {
        dueno: null, ultimo: j.i, tipo: 'tiro', vx: v.x, vy: v.y, vz: cabeza ? -1 : 2 + potencia * 3.5, intentos: new Set(),
        fuego: poder === 'fuego', efecto, hueco: false, centro: false, meta: null,
    });
    if (!cabeza) b.z = 0;
    const cruce = simularCruce(b, c.y);
    b.tiro = {
        eq: j.eq, de: j.i, potencia, distancia: dist(j, c), aPuerta: entrePostes(cruce), cruce,
        rodado: false, poste: false, poder, estirada: false, cabeza, vaselina: false, libre,
    };
    partido.stats.tiros[j.eq]++;
    j.enfriamiento = 0.35;
    if (cabeza) j.cabeza = 0.35;
    const portero = partido.jugadores.find(o => o.eq !== j.eq && o.rol === 'portero');
    portero.reaccion = Math.max(0.04, 0.3 - difDe(partido, portero).reflejos * 0.24) + (datos ? datos.reaccion : 0) + (cabeza ? 0.05 : 0);
    if (poder === 'hielo') {
        // Congela a los rivales que estén cerca de la línea del tiro
        for (const o of partido.jugadores) {
            if (o.eq === j.eq || o.rol === 'portero' || o.fuera > 0) continue;
            if (distSegmento(o, j, { x: cruce ?? xMeta, y: c.y }).d < 3) { o.congelado = 1.2; o.aturdido = Math.max(o.aturdido, 1.2); }
        }
    }
    if (poder) emitir(partido, { tipo: 'poder', poder, eq: j.eq, nombre: j.nombre });
    jugada(partido, cabeza ? 'cabezazo' : 'tiro', j);
    if (!cabeza && potencia >= 0.8 && !poder) emitir(partido, { tipo: 'polvo', x: j.x, y: j.y });
    emitir(partido, { tipo: 'sonido', nombre: poder ? 'tiroFuego' : 'tiro' });
    if (j.eq === 0) emitir(partido, { tipo: 'vibrar', ms: poder ? 50 : 20 });
}

/**
 * Vaselina: globo que sube por encima del portero (y de la barrera) y baja antes de la línea,
 * por debajo del travesaño. Más lenta: si el portero está en su línea la alcanza.
 */
export function ejecutarVaselina(partido, j, xMeta) {
    const b = partido.balon;
    const c = centroArcoRival(j.eq);
    const meta = { x: xMeta, y: c.y };
    const d = dist(j, meta);
    const vel = limitar(d * 1.25, 9, 22);
    const t = d / vel;
    const vz = (1.3 + 13 * t * t) / t;
    const prec = j.controlado ? 0.84 : difDe(partido, j).precision;
    const error = gauss(partido.rnd) * (1 - prec) * 0.08 * (1.35 - j.s.tiro / 99);
    const base = Math.atan2(meta.y - j.y, meta.x - j.x) + error;
    const libre = partido.fase === 'tiroLibre';
    Object.assign(b, {
        dueno: null, ultimo: j.i, tipo: 'tiro', vx: Math.cos(base) * vel, vy: Math.sin(base) * vel, vz, z: 0,
        intentos: new Set(), fuego: false, efecto: null, hueco: false, centro: false, meta: null,
    });
    const cruce = simularCruce(b, c.y);
    b.tiro = {
        eq: j.eq, de: j.i, potencia: 0.5, distancia: dist(j, c), aPuerta: entrePostes(cruce), cruce,
        rodado: false, poste: false, poder: null, estirada: false, cabeza: false, vaselina: true, libre,
    };
    partido.stats.tiros[j.eq]++;
    j.enfriamiento = 0.35;
    const portero = partido.jugadores.find(o => o.eq !== j.eq && o.rol === 'portero');
    portero.reaccion = Math.max(0.1, 0.4 - difDe(partido, portero).reflejos * 0.24);
    jugada(partido, 'vaselina', j);
    emitir(partido, { tipo: 'sonido', nombre: 'pase' });
    if (j.eq === 0) emitir(partido, { tipo: 'vibrar', ms: 20 });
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
    if (r < falta) return cometerFalta(partido, d, o, { porDetras, barrida }), 'falta';
    if (r < falta + exito) {
        darBalon(partido, d);
        o.aturdido = barrida ? 0.7 : 0.45;
        o.enfriamiento = 0.6;
        anotarEq(partido, d.eq, 'robo', d);
        emitir(partido, { tipo: 'sonido', nombre: 'robo' });
        jugada(partido, 'robo', d);
        return 'robo';
    }
    d.aturdido = 0.35;
    return 'fallo';
}

/** Probabilidad de tarjeta según la falta: por detrás y barrida es la más grave. */
export function probTarjeta({ porDetras = false, barrida = false } = {}) {
    if (porDetras && barrida) return 0.75;
    if (porDetras) return 0.4;
    if (barrida) return 0.22;
    return 0.06;
}

/** Saca tarjeta (o no) al que hizo la falta: la segunda amarilla es roja y se va 30 s a la banca. */
function tarjeta(partido, d, gravedad) {
    if (partido.rnd() >= probTarjeta(gravedad)) return null;
    d.amarillas++;
    if (d.amarillas >= 2 && d.rol !== 'portero') {
        d.amarillas = 0;
        d.fuera = EXPULSION;
        d.tarjeta = { color: 'roja', t: 2.2 };
        partido.stats.rojas[d.eq]++;
        anotarEq(partido, d.eq, 'roja', d);
        jugada(partido, 'roja', d);
        const p = banca(d);
        d.x = p.x; d.y = p.y; d.vx = d.vy = 0;
        d.barrida = d.estirada = 0; d.recibir = d.alHueco = 0;
        if (d.controlado) elegirControlado(partido, true);
        return 'roja';
    }
    d.tarjeta = { color: 'amarilla', t: 2.2 };
    partido.stats.amarillas[d.eq]++;
    anotarEq(partido, d.eq, 'amarilla', d);
    jugada(partido, 'amarilla', d);
    return 'amarilla';
}

function cometerFalta(partido, d, o, gravedad = {}) {
    partido.stats.faltas[d.eq]++;
    anotarEq(partido, d.eq, 'falta', d);
    darBalon(partido, o);
    d.aturdido = 1;
    jugada(partido, 'falta', d);
    const t = tarjeta(partido, d, gravedad);
    emitir(partido, { tipo: 'sonido', nombre: 'silbato' });
    if (o.rol !== 'portero' && dist(o, centroArcoRival(o.eq)) < DISTANCIA_TIRO_LIBRE) return prepararTiroLibre(partido, o, d.eq, t);
    for (const j of partido.jugadores) {
        if (j.eq === d.eq && dist(j, o) < 3.5 && !(j.fuera > 0)) {
            const lejos = normalizar(j.x - o.x, j.y - o.y);
            const p = dentro({ x: o.x + (lejos.x || 1) * 3.5, y: o.y + (lejos.y || 0) * 3.5 });
            j.x = p.x; j.y = p.y; j.vx = j.vy = 0;
        }
    }
    partido.fase = 'falta';
    partido.faseT = t ? 1.8 : 1.1;
    const textoTarjeta = t === 'roja' ? ' · ¡Roja!' : t === 'amarilla' ? ' · Amarilla' : '';
    emitir(partido, { tipo: 'texto', texto: (d.eq === 0 ? 'Falta tuya' : 'Falta a tu favor') + textoTarjeta });
}

/**
 * Tiro libre cerca del área: el balón fuera del área (si la falta fue adentro), 2 defensores en
 * barrera a 4 m tapando el palo cercano, los demás a 4 m del balón y todos quietos hasta el cobro.
 */
export function prepararTiroLibre(partido, o, eqDefensa = 1 - o.eq, t = null) {
    const c = centroArcoRival(o.eq);
    let pos = { x: o.x, y: o.y };
    if (dist(pos, c) < RADIO_AREA + 1.2) {
        const h = normalizar(pos.x - c.x, pos.y - c.y);
        pos = { x: c.x + (h.x || 0) * (RADIO_AREA + 1.2), y: c.y + (h.y || -sentido(o.eq)) * (RADIO_AREA + 1.2) };
    }
    pos = dentro(pos, 1);
    const hacia = normalizar(c.x - pos.x, c.y - pos.y);
    const perp = { x: -hacia.y, y: hacia.x };
    // La barrera tapa el lado del poste más cercano al balón
    const lado = Math.sign((pos.x - c.x) * perp.x + (pos.y - c.y) * perp.y) || 1;
    o.x = pos.x; o.y = pos.y; o.vx = o.vy = 0; o.dir = { ...hacia };
    o.aturdido = 0; o.recibir = 0;
    for (const j of partido.jugadores) { j.barrera = false; j.recibir = 0; j.alHueco = 0; }
    const defensores = enCancha(partido).filter(j => j.eq === eqDefensa && j.rol !== 'portero')
        .sort((a, b) => dist(a, pos) - dist(b, pos));
    const barrera = defensores.slice(0, 2);
    barrera.forEach((j, k) => {
        const off = [0.1, 1.15][k] * lado;
        const p = dentro({ x: pos.x + hacia.x * 4 + perp.x * off, y: pos.y + hacia.y * 4 + perp.y * off });
        Object.assign(j, { x: p.x, y: p.y, vx: 0, vy: 0, dir: { x: -hacia.x, y: -hacia.y }, barrera: true, aturdido: 0, barrida: 0 });
    });
    for (const j of enCancha(partido)) {
        if (j === o || j.barrera) continue;
        if (j.rol === 'portero' && j.eq === eqDefensa) {
            const p = porteroEnArco(j.eq, pos);
            j.x = p.x; j.y = p.y; j.vx = j.vy = 0; j.estirada = 0; j.aturdido = 0;
            continue;
        }
        if (dist(j, pos) < 4) {
            const lejos = normalizar(j.x - pos.x, j.y - pos.y);
            const p = dentro({ x: pos.x + (lejos.x || 1) * 4, y: pos.y + (lejos.y || 0) * 4 });
            j.x = p.x; j.y = p.y;
        }
        j.vx = j.vy = 0; j.barrida = 0;
    }
    const b = partido.balon;
    b.x = pos.x + hacia.x * 0.65; b.y = pos.y + hacia.y * 0.65; b.vx = b.vy = 0;
    partido.tiroLibre = { de: o.i, eq: o.eq, x: pos.x, y: pos.y, lado };
    partido.cargaTiro = partido.cargaPase = null;
    partido.fase = 'tiroLibre';
    partido.faseT = t ? 1.9 : 1.3;
    if (o.eq === 0) cambiarControl(partido, o);
    const textoTarjeta = t === 'roja' ? ' · ¡Roja!' : t === 'amarilla' ? ' · Amarilla' : '';
    emitir(partido, { tipo: 'texto', texto: `Tiro libre${o.eq === 0 ? ' a tu favor' : ''}${textoTarjeta}` });
    jugada(partido, 'tiroLibre', o);
}

function moverJugadores(partido, dt, e, pausa) {
    const b = partido.balon;
    for (const j of partido.jugadores) {
        if (j.tarjeta) { j.tarjeta.t -= dt; if (j.tarjeta.t <= 0) j.tarjeta = null; }
        if (j.fuera > 0) {
            // Expulsado: en la banca hasta que se cumpla su tiempo (solo corre con el reloj)
            if (!pausa) j.fuera -= dt;
            const p = banca(j);
            j.x = p.x; j.y = p.y; j.vx = j.vy = 0;
            if (j.fuera <= 0) {
                j.fuera = 0;
                const r = aMetros(j.eq, 0.5, 0.3);
                j.x = ANCHO - 1.2; j.y = r.y; j.aturdido = 0;
                emitir(partido, { tipo: 'texto', texto: `${j.eq === 0 ? 'Regresa' : 'Regresa el rival'} ${j.nombre.split(' ')[0]}` });
                jugada(partido, 'regresa', j);
            }
            continue;
        }
        j.enfriamiento = Math.max(0, j.enfriamiento - dt);
        j.enfriamientoEntrada = Math.max(0, j.enfriamientoEntrada - dt);
        j.aturdido = Math.max(0, j.aturdido - dt);
        j.congelado = Math.max(0, j.congelado - dt);
        j.entrando = Math.max(0, (j.entrando || 0) - dt);
        j.alHueco = Math.max(0, j.alHueco - dt);
        j.cabeza = Math.max(0, j.cabeza - dt);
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
            if (partido.fase === 'gol' && j.celebra > 0) ({ dx, dy } = festejo(partido, j));
        } else if (j.aturdido > 0 || j.recibir > 0) {
            // quieto (caído, congelado o esperando el pase)
        } else if (j.controlado && !partido.autopiloto) {
            const m = Math.min(1, Math.hypot(e.mx || 0, e.my || 0));
            if (m > 0.12) {
                const d = normalizar(e.mx, e.my);
                dx = d.x * max * m; dy = d.y * max * m;
            } else if (b.tipo === 'pase' && b.destino === j.i && b.meta) {
                // Pase al hueco y el joystick suelto: corre solo a buscarlo
                const ox = b.meta.x - j.x, oy = b.meta.y - j.y, d = Math.hypot(ox, oy);
                if (d > 0.3) { dx = ox / d * max; dy = oy / d * max; }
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
        // Energía: correr la gasta (menos a los rápidos) y se recupera sola
        const sprintando = !pausa && rapidez > 2 && ((j.controlado && !partido.autopiloto && partido.sprint) || corriendoMaquina(partido, j));
        if (sprintando) {
            const gasto = j.controlado && !partido.autopiloto ? GASTO : GASTO * 0.45;
            j.energia = Math.max(0, j.energia - gasto * dt * (1.25 - j.s.velocidad / 400));
        } else {
            j.energia = Math.min(1, j.energia + RECUPERA * dt * (pausa ? 1.5 : 1));
        }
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
        if (js[a].fuera > 0) continue;
        for (let c = a + 1; c < js.length; c++) {
            const p = js[a], q = js[c];
            if (q.fuera > 0) continue;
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

/** Festejo: el que anotó corre a la esquina y sus compañeros van a abrazarlo. */
function festejo(partido, j) {
    const autor = partido.autorGol !== null ? partido.jugadores[partido.autorGol] : null;
    let meta;
    if (!autor || autor.eq !== j.eq) {
        return { dx: j.vx * 0.5, dy: j.vy * 0.5 };
    }
    if (j === autor) meta = { x: j.x < ANCHO / 2 ? 1.4 : ANCHO - 1.4, y: yArcoRival(j.eq) - sentido(j.eq) * 1.6 };
    else if (j.rol === 'portero') return { dx: 0, dy: 0 };
    else meta = autor;
    const ox = meta.x - j.x, oy = meta.y - j.y, d = Math.hypot(ox, oy);
    const cerca = j === autor ? 0.4 : 1.4;
    if (d < cerca) return { dx: 0, dy: 0 };
    const v = j === autor ? 7.5 : 6.5;
    return { dx: ox / d * v, dy: oy / d * v };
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
    if (b.z < 0) {
        b.z = 0;
        if (Math.abs(b.vz) > 2) { b.vz = -b.vz * 0.4; if (b.centro) b.centro = false; } else b.vz = 0;
    }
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
        if (d < 0.32 && d > 1e-4 && b.z < ALTO_ARCO) {
            const n = { x: (b.x - p.x) / d, y: (b.y - p.y) / d };
            const dot = b.vx * n.x + b.vy * n.y;
            if (dot < 0) {
                b.vx = (b.vx - 2 * dot * n.x) * 0.8; b.vy = (b.vy - 2 * dot * n.y) * 0.8;
                b.x = p.x + n.x * 0.33; b.y = p.y + n.y * 0.33;
                if (b.tipo === 'tiro' && !b.tiro.poste && !pausa) {
                    b.tiro.poste = true;
                    anotarEq(partido, b.tiro.eq, 'tiroPoste', b);
                    emitir(partido, { tipo: 'sonido', nombre: 'poste' });
                    jugada(partido, 'poste', partido.jugadores[b.tiro.de]);
                }
            }
        }
    }

    // Líneas de fondo: gol entre los postes y por debajo del travesaño; rebote en lo demás
    const dentroRed = b.y < 0 || b.y > LARGO;
    const entre = b.x > POSTE_IZQ && b.x < POSTE_DER && (b.z < ALTO_ARCO || dentroRed);
    const porArriba = b.x > POSTE_IZQ && b.x < POSTE_DER && !entre;
    if (b.y < RADIO_BALON && !entre) { b.y = RADIO_BALON; b.vy = Math.abs(b.vy) * (porArriba ? 0.45 : 0.72); rebote(partido); }
    if (b.y > LARGO - RADIO_BALON && !entre) { b.y = LARGO - RADIO_BALON; b.vy = -Math.abs(b.vy) * (porArriba ? 0.45 : 0.72); rebote(partido); }
    if (entre && (b.y < -0.2 || b.y > LARGO + 0.2)) {
        // Dentro de la red: se frena
        b.y = limitar(b.y, -1.6, LARGO + 1.6);
        b.x = limitar(b.x, POSTE_IZQ + 0.2, POSTE_DER - 0.2);
        b.z = Math.min(b.z, ALTO_ARCO - 0.2);
        if (b.y <= -1.6 || b.y >= LARGO + 1.6) { b.vx *= 0.3; b.vy *= -0.15; }
        if (!pausa && partido.fase === 'juego') gol(partido, b.y < 0 ? 0 : 1);
        return;
    }
    if (pausa) return;

    if (b.tipo === 'tiro') revisarAtajada(partido);
    if (b.dueno === null) revisarControl(partido, rapidez);
    if (b.tipo && rapidez < (b.hueco ? 2.5 : 5)) b.tipo = null;
}

function rebote(partido) {
    const b = partido.balon;
    if (b.tipo === 'pase') b.tipo = null;
    b.centro = false;
}

function revisarAtajada(partido) {
    const b = partido.balon;
    const t = b.tiro;
    if (t.rodado) return;
    const g = partido.jugadores.find(o => o.eq !== t.eq && o.rol === 'portero');
    // Por encima de sus manos (vaselina) no la alcanza
    if (b.z > 1.9 + (g.estirada > 0 ? 0.35 : 0)) return;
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
    jugada(partido, 'atajada', g, { tirador: tirador.nombre });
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

/** Centro en el aire: el compañero cabecea a portería, el rival la despeja o el portero la atrapa. */
function cabecear(partido) {
    const b = partido.balon;
    const origen = partido.jugadores[b.origen];
    const cerca = enCancha(partido)
        .filter(j => j !== origen && j.aturdido <= 0 && !b.intentos.has(j.i) && dist(j, b) < (j.i === b.destino ? 1.7 : j.rol === 'portero' ? 1.3 : 1.15))
        .sort((p, q) => dist(p, b) - dist(q, b));
    for (const j of cerca) {
        b.intentos.add(j.i);
        if (j.eq === origen.eq) {
            if (j.rol === 'portero') continue;
            ejecutarTiro(partido, j, apuntarTiro(partido, j), 0.72, { cabeza: true });
            return true;
        }
        if (j.rol === 'portero') {
            if (b.z < 2.4 && partido.rnd() < 0.6) { tomar(partido, j); return true; }
            continue;
        }
        if (partido.rnd() < 0.45 + j.s.defensa / 300) {
            // Despeje de cabeza
            const a = Math.atan2(b.vy, b.vx) + Math.PI + gauss(partido.rnd) * 0.8;
            b.vx = Math.cos(a) * 9; b.vy = Math.sin(a) * 9; b.vz = 3;
            b.tipo = null; b.centro = false; b.ultimo = j.i;
            j.cabeza = 0.35;
            anotarEq(partido, j.eq, 'intercepcion', j);
            emitir(partido, { tipo: 'sonido', nombre: 'robo' });
            jugada(partido, 'despejeCabeza', j);
            return true;
        }
    }
    return false;
}

/** ¿Alguien controla el balón suelto? Pases completos, intercepciones, bloqueos y despejes. */
function revisarControl(partido, rapidez) {
    const b = partido.balon;
    if (b.centro && b.tipo === 'pase' && b.z > 0.8 && b.z < 2.5 && cabecear(partido)) return;
    if (b.z > 1.4) return;
    const cerca = enCancha(partido)
        .filter(j => j.enfriamiento <= 0 && j.aturdido <= 0 && !b.intentos.has(j.i))
        .map(j => ({ j, d: dist(j, b) }))
        .filter(o => o.d < (o.j.barrera && b.tipo === 'tiro' ? 0.6
            : o.j.rol === 'portero' || (b.tipo === 'pase' && b.destino === o.j.i) ? RADIO_CONTROL + 0.4 : RADIO_CONTROL))
        .sort((p, q) => p.d - q.d);
    for (const { j } of cerca) {
        if (b.tipo === 'tiro') {
            if (j.eq === b.tiro.eq) continue;
            if (j.rol === 'portero' && !b.tiro.rodado) continue;
            b.intentos.add(j.i);
            const bloquea = j.barrera ? 0.75 : 0.4 + j.s.defensa / 400;
            if (j.rol !== 'portero' && partido.rnd() < bloquea) {
                // Bloqueo con el cuerpo
                const a = Math.atan2(b.vy, b.vx) + Math.PI + gauss(partido.rnd) * 0.9;
                const v = rapidez * 0.35;
                b.vx = Math.cos(a) * v; b.vy = Math.sin(a) * v; b.vz = 2;
                b.tipo = null; b.fuego = false; b.ultimo = j.i;
                anotarEq(partido, j.eq, 'intercepcion', j);
                emitir(partido, { tipo: 'sonido', nombre: 'robo' });
                jugada(partido, j.barrera ? 'barrera' : 'bloqueo', j);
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
        if (origen.eq === j.eq && origen !== j) paseCompleto(partido, origen, j, b.desde, b.hueco && b.destino === j.i, !!b.deHumano);
        else if (origen.eq !== j.eq) {
            anotarEq(partido, j.eq, 'intercepcion', j);
            anotarEq(partido, origen.eq, 'paseCortado', origen);
            jugada(partido, 'intercepcion', j);
        }
    } else if (j.rol === 'portero' && enArea(j.eq, j) && presionEn(partido, j.eq, j) < 4) {
        anotarEq(partido, j.eq, 'despeje', j);
    }
    darBalon(partido, j);
    j.recibir = 0;
}

function paseCompleto(partido, o, r, desde, hueco = false, humano = false) {
    partido.ultimoPase = { de: o.i, a: r.i, t: partido.tiempo, eq: o.eq };
    jugada(partido, 'paseCompleto', o, { humano });
    if (hueco) jugada(partido, 'paseHueco', o, { receptor: r.nombre, humano });
    if (o.eq !== 0) return;
    anotarEq(partido, 0, 'pase', r);
    if (avance(0, desde, r) > 7) anotarEq(partido, 0, 'paseAdelante', r);
    if (dist(desde, r) > 16) anotarEq(partido, 0, 'paseLargo', r);
    if (hueco) anotarEq(partido, 0, 'paseHueco', r);
    const superados = enCancha(partido).filter(q => q.eq !== 0 && q.rol !== 'portero').filter(q => {
        const s = distSegmento(q, desde, r);
        return s.t > 0.15 && s.t < 0.85 && s.d < 1.8;
    }).length;
    // Filtrado: pasó cerca de un rival, avanzó y el que recibió quedó solo
    if (superados >= 1 && avance(0, desde, r) > 5 && presionEn(partido, 0, r) > 3) anotarEq(partido, 0, 'paseFiltrado', r);
}

/** Cómo fue el gol (para el narrador y la repetición). */
function formaDelGol(tiro, autor) {
    if (!tiro || !autor || tiro.de !== autor.i) return null;
    if (tiro.libre) return 'libre';
    if (tiro.cabeza) return 'cabeza';
    if (tiro.vaselina) return 'vaselina';
    if (tiro.poder) return tiro.poder;
    if (tiro.distancia > 14) return 'lejos';
    return null;
}

function gol(partido, eq) {
    const b = partido.balon;
    partido.goles[eq]++;
    partido.ultimoGol = eq;
    const autor = b.ultimo !== null ? partido.jugadores[b.ultimo] : null;
    const tiro = b.tipo === 'tiro' ? b.tiro : null;
    const autogol = !!autor && autor.eq !== eq;
    const forma = autogol ? null : formaDelGol(tiro, autor);
    if (tiro && !tiro.rodado) partido.stats.tirosPuerta[tiro.eq]++;
    if (eq === 0) {
        if (autor && autor.eq === 0) {
            anotarEq(partido, 0, 'gol', autor);
            if (tiro && tiro.de === autor.i) {
                extrasTiro(partido, tiro, autor);
                if (forma === 'cabeza') anotarEq(partido, 0, 'golCabeza', autor);
                if (forma === 'vaselina') anotarEq(partido, 0, 'golVaselina', autor);
                if (forma === 'libre') anotarEq(partido, 0, 'golTiroLibre', autor);
            }
            const up = partido.ultimoPase;
            if (up && up.eq === 0 && up.a === autor.i && up.de !== autor.i && partido.tiempo - up.t < 6) {
                anotarEq(partido, 0, 'asistencia', partido.jugadores[up.de]);
            }
            if (autor.s.id) partido.golesPor[autor.s.id] = (partido.golesPor[autor.s.id] || 0) + 1;
        }
    } else {
        const valor = anotar(partido.puntos, 'golRecibido');
        emitir(partido, { tipo: 'puntos', accion: 'golRecibido', valor, x: b.x, y: b.y });
    }
    partido.autorGol = autor && !autogol ? autor.i : null;
    for (const j of partido.jugadores) {
        j.celebra = j.eq === eq && !(j.fuera > 0) ? 1 : 0;
        j.barrera = false;
        if (j.celebra && j !== autor) { const a = partido.rnd() * Math.PI * 2; j.vx = Math.cos(a) * 3; j.vy = Math.sin(a) * 3; }
    }
    b.dueno = null; b.tipo = null; b.fuego = false; b.efecto = null; b.centro = false; b.hueco = false;
    partido.cargaTiro = partido.cargaPase = null;
    partido.objetivoPase = null;
    partido.sprint = false;
    partido.fase = 'gol';
    partido.faseT = FESTEJO;
    emitir(partido, { tipo: 'gol', eq, autor: autor ? autor.nombre : '', autogol, forma, goles: [...partido.goles] });
    emitir(partido, { tipo: 'sonido', nombre: eq === 0 ? 'gol' : 'golContra' });
    emitir(partido, { tipo: 'vibrar', ms: eq === 0 ? 180 : 60 });
    // Dificultad dinámica: goleado por 3 o más, cada gol que recibe el rival lo pone más difícil
    if (eq === 0 && golEndurece(partido.goles[0], partido.goles[1])) {
        partido.refuerzo++;
        partido.dif[1] = endurecer(partido.difBase, partido.refuerzo);
        jugada(partido, 'endurece', null, { nivel: partido.refuerzo });
    }
}

function finalizar(partido) {
    partido.fase = 'fin';
    const [gf, gc] = partido.goles;
    partido.resultado = { golesFavor: gf, golesContra: gc, empate: gf === gc, oro: partido.oro };
    emitir(partido, { tipo: 'sonido', nombre: 'final' });
    emitir(partido, { tipo: 'fin' });
}

export { PUNTOS };
