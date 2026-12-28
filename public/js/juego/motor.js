// Copa Cantera: motor del partido (física arcade, reglas, posesión, entradas, tiros y puntos).
// Sin DOM: la pantalla (partida.js) dibuja `partido` y le pasa los controles en cada cuadro.
// Pruebas en scripts/juego.test.mjs.
import { pasoLoco, nuevoLoco, NORMAL } from './loco.js';
import {
    ANCHO, LARGO, ARCO, POSTE_IZQ, POSTE_DER, RADIO_BALON, RADIO_AREA, ALTO_ARCO, formacionDe, formacionRival,
    aMetros, avance, centroArcoRival, cruceLinea, dentro, dist, distSegmento, enArea, entrePostes,
    limitar, normalizar, sentido, yArcoRival, usarCancha, CANCHA_NORMAL, CANCHA_MITAD,
} from './cancha.js';
import {
    decidir, equipoConBalon, elegirPase, mejorPase, apuntarTiro, presionEn, puntoHueco, porteroEnArco, enCancha,
} from './ia.js';
import { azar, dificultadDe, endurecer, golEndurece } from './estadisticas.js';
import { nuevoMarcadorPuntos, anotar, PUNTOS } from './puntos.js';
import {
    PODERES, poderDe, nuevoEfecto, desvioInicial, aplicarEfecto, segundosEfecto,
    PODERES_DEFENSA, poderDefensaDe, nuevaDefensa, defensaActiva, frenoPorDefensa, CARGA_DEFENSA, ENFRIAMIENTO_DEFENSA, GUANTE,
} from './poderes.js';
import {
    SUPER, superDe, nuevoSuper, cargarSuper, superListo, superActivo, conSuper, convieneSuper, destinoTeletransporte,
    HUMO_FRENO, TURBO, MURALLA,
} from './superpoderes.js';
import { datosClima } from './clima.js';
import {
    nuevaEnergia, tickEnergia, gastarEnergia, nuevosEstados, tiene, tickEstados, limpiarEstados, frenoEstados, probEfecto,
    ponerEstado, aguantaEntrada, sumarFuria, furiaLista, jugadasDe, statsCombate, convieneJugada, ESTADOS,
    TURNOS, siguienteTurno, LESION, danoBalonazo, ENERGIA,
} from './gacha/combate.js';
const ENERGIA_MAXIMA = ENERGIA.maxima;
import { estiloDe } from './gacha/catalogo.js';
import { desbloqueado, estadoAbierto } from './gacha/progreso.js';
import { MVP, poderEnTurno, PODERES_MVP } from './gacha/mvp.js';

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
/** Cada cuántos pases seguidos (sin que la toque el rival) hay premio de racha. */
export const RACHA_PASES = 5;
/** Segundos finales en los que un tiro a portería se ve en cámara lenta (y siempre en el gol de oro). */
export const FINAL_DRAMATICO = 10;

/**
 * `autopiloto`: la máquina también juega por el participante (pruebas y demostración).
 * `difRival`: inteligencia del rival en vez de la del nivel (partido de práctica).
 * `formaciones`: [la del participante, la del rival] (cancha.js → FORMACIONES); sin la del rival
 * se usa la de su nivel.
 * `dosJugadores`: el rival (equipo 1) también lo controla una persona (mismo teclado).
 * `gacha`: { energiaInicial, nivelCuenta } solo en la Copa del juego gacha: energía, jugadas, furia y estados
 * (sección «Juego gacha» al final; sin esto el partido es igual que siempre).
 */
export function crearPartido({
    miEquipo, rival, nivel, semilla = Date.now(), duracion = DURACION, autopiloto = false, difRival = null,
    formaciones = [], dosJugadores = false, clima = 'despejado', gacha = null, cancha = null, loco = false,
}) {
    duracion = duracion || DURACION;
    // El torneo juega en la cancha normal; el gacha, en la de la mitad (o la que se pida)
    const medidas = cancha || (gacha ? CANCHA_MITAD : CANCHA_NORMAL);
    usarCancha(medidas);
    const rnd = azar(semilla);
    const jugadores = [];
    const agregar = (eq, lista) => lista.forEach((s, slot) => jugadores.push({
        i: jugadores.length, eq, slot, rol: slot === 0 ? 'portero' : 'campo', s, nombre: s.nombre,
        dorsal: slot === 0 ? 1 : slot + 1,
        x: 0, y: 0, vx: 0, vy: 0, dir: { x: 0, y: sentido(eq) }, objetivo: { x: 0, y: 0 }, correr: 0,
        tDecision: rnd() * 0.3, enfriamiento: 0, enfriamientoEntrada: 0, aturdido: 0, conBalon: 0,
        ruido: { x: 0, y: 0 }, desmarque: 0, recibir: 0, reaccion: 0, barrida: 0, carrera: 0,
        controlado: false, celebra: 0, poder: s.poder || poderDe(s.id), poderDef: s.poderDef || poderDefensaDe(s.id), barridaResuelta: true, estirada: 0,
        ladoEstirada: 0, congelado: 0, energia: 1, amarillas: 0, fuera: 0, alHueco: 0, barrera: false,
        tarjeta: null, cabeza: 0, electrocutado: 0, super: s.super || superDe(s.id), barridaGigante: false,
    }));
    agregar(0, miEquipo);
    agregar(1, rival.jugadores);
    const difBase = difRival || dificultadDe(nivel);
    const partido = {
        medidas,
        rnd, nivel, autopiloto, clima: datosClima(clima) === datosClima(null) ? 'despejado' : clima, dif: [dificultadDe(0), difBase], difBase, refuerzo: 0,
        humanos: [!autopiloto, !!dosJugadores],
        formacion: [formaciones[0] || '2-1-2', formaciones[1] || formacionRival(nivel)],
        controlado2: null, cargaTiro2: null, cargaPase2: null, sprint2: false, objetivoPase2: null,
        defensa: [nuevaDefensa(), nuevaDefensa()], cargaDef: null, cargaDef2: null,
        super: [nuevoSuper(), nuevoSuper()],
        tiempo: 0, duracion, oro: false, fase: 'saque', faseT: 0, goles: [0, 0],
        jugadores, controlado: null, ultimoCambio: 0, cargaTiro: null, cargaPase: null, sprint: false,
        objetivoPase: null, tiroLibre: null, autorGol: null, golesPor: {},
        balon: {
            x: ANCHO / 2, y: LARGO / 2, z: 0, vx: 0, vy: 0, vz: 0, dueno: null, ultimo: null, tipo: null,
            intentos: new Set(), fuego: false, efecto: null, hueco: false, centro: false, meta: null,
        },
        ultimoPase: null, eventos: [], puntos: nuevoMarcadorPuntos(),
        stats: { tiros: [0, 0], tirosPuerta: [0, 0], faltas: [0, 0], posesion: [0, 0], amarillas: [0, 0], rojas: [0, 0], pases: [0, 0] },
        mapaTiros: [],    // cada tiro: { eq, x, y, r } (r: fuera, atajada, bloqueado, poste o gol) para el resumen
        racha: { eq: 0, n: 0 },   // pases completos seguidos del equipo que trae el balón
        mira: null, mira2: null,  // a dónde va el tiro que carga cada persona (para dibujar la mira)
        registro: {},     // por jugador real (id): goles, asistencias, tiros, faltas, tarjetas, atajadas, robos y súper
        resultado: null,
        gacha: null,
        loco: loco ? nuevoLoco() : null,     // Fútbol Loco (loco.js)
        finta: [nuevaFinta(), nuevaFinta()],
    };
    if (gacha) prepararGacha(partido, gacha);
    saque(partido, 0);
    return partido;
}

const nuevaFinta = () => ({ corria: false, toque: 9, espera: 0 });
/** Finta: dos toques seguidos a Correr con el balón. Segundos de ventana, de duración y de descanso, y energía que gasta. */
export const FINTA = { ventana: 0.32, dura: 0.3, descanso: 1.6, gasto: 0.16, velocidad: 1.7 };
/** ¿Los dos toques a Correr ya hacen finta? Lleva la cuenta en `f` (uno por equipo). */
export function pideFinta(f, correr, dt) {
    f.toque += dt; f.espera = Math.max(0, f.espera - dt);
    const toca = correr && !f.corria;
    f.corria = !!correr;
    if (!toca) return false;
    const si = f.toque < FINTA.ventana && f.espera <= 0;
    f.toque = si ? 9 : 0;
    if (si) f.espera = FINTA.descanso;
    return si;
}

const difDe = (partido, j) => partido.dif[j.eq === 0 ? 0 : 1];
/** Nombre del campo de cada equipo humano: `controlado`/`controlado2`, `cargaTiro`/`cargaTiro2`… */
const K = (base, eq) => (eq ? `${base}2` : base);
/** ¿A este jugador lo mueve una persona? (el controlado de un equipo humano) */
export const esHumano = (partido, j) => !!j && j.controlado && partido.humanos[j.eq];
const gauss = (rnd) => (rnd() + rnd() + rnd() - 1.5) * 2;
const emitir = (partido, e) => partido.eventos.push(e);
/** Aviso para el narrador (narrador.js): `clave` de la jugada, quién y de qué equipo. */
const jugada = (partido, clave, j, extra = {}) => emitir(partido, {
    tipo: 'jugada', clave, nombre: j?.nombre || '', eq: j?.eq ?? null, humano: esHumano(partido, j), ...extra,
});

function velMax(partido, j) {
    let v = (6.4 + 3.4 * j.s.velocidad / 99) * difDe(partido, j).velocidad;
    if (j.rol === 'portero') v *= 0.85;
    if (partido.balon.dueno === j.i) v *= 0.9;
    v *= 0.84 + 0.16 * j.energia;                        // cansado corre menos
    v *= datosClima(partido.clima).velocidad;            // en la nieve todos van un poco más lento
    const sp = partido.super?.[j.eq], rivalSp = partido.super?.[j.eq ? 0 : 1];
    if (!conSuper(sp, j.i, 'escudo')) v *= frenoPorDefensa(partido.defensa?.[j.eq ? 0 : 1], j);   // Cámara lenta o Lodazal del rival
    if (enHumo(rivalSp, j)) v *= HUMO_FRENO;
    if (conSuper(sp, j.i, 'turbo')) v *= TURBO;
    if (conSuper(sp, j.i, 'coloso')) v *= 1.1;
    if (partido.gacha) v *= frenoEstados(j.ef) * (1 + j.cb.extraVel);
    if (partido.loco) v *= partido.loco.efectos.velocidad;
    if (j.finta > 0) v *= FINTA.velocidad;
    if (esHumano(partido, j) && partido[K('sprint', j.eq)]) v *= SPRINT;
    else if (corriendoMaquina(partido, j)) v *= 1.08;
    return v;
}

/** ¿El jugador está dentro de la Bomba de humo del súper `s` (del equipo rival)? */
const enHumo = (s, j) => superActivo(s, 'humo') && Math.hypot(j.x - s.x, j.y - s.y) <= SUPER.humo.radio;
/** Suma a la barra del súper del equipo `eq` por una acción. */
function cargar(partido, eq, accion, cantidad = 1) {
    const s = partido.super?.[eq];
    if (partido.gacha) return;      // en el gacha cada jugador tiene su furia (no hay barra de equipo)
    if (s && cargarSuper(s, accion, cantidad) && (eq === 0 || partido.humanos[eq])) emitir(partido, { tipo: 'superListo', eq });
}
/** Suma 1 a `campo` del jugador real `j` en el registro del partido (para las estadísticas del teléfono). */
function registrar(partido, j, campo) {
    const id = j?.s?.id;
    if (!id || String(id).startsWith('refuerzo-')) return;
    const r = partido.registro[id] || (partido.registro[id] = {});
    r[campo] = (r[campo] || 0) + 1;
}
/** Agrega el tiro que acaba de salir (`partido.balon.tiro`) al mapa de tiros; empieza como «fuera». */
function anotarTiro(partido, j) {
    const t = partido.balon.tiro;
    partido.mapaTiros.push({ eq: j.eq, x: Math.round(j.x * 10) / 10, y: Math.round(j.y * 10) / 10, r: 'fuera' });
    if (t) t.mapa = partido.mapaTiros.length - 1;
}
/** Cambia cómo terminó un tiro en el mapa (el gol manda sobre el poste). */
function resultadoTiro(partido, t, r) {
    const m = t && t.mapa !== undefined ? partido.mapaTiros[t.mapa] : null;
    if (m && m.r !== 'gol') m.r = r;
}

/** ¿Al jugador no le pueden hacer nada (Escudo)? */
const blindado = (partido, j) => conSuper(partido.super?.[j.eq], j.i, 'escudo') || (!!partido.gacha && tiene(j.ef, 'invencible'));

/** La máquina "corre" (gasta energía) cuando va a toda velocidad por el balón. */
const corriendoMaquina = (partido, j) => !esHumano(partido, j) && j.rol !== 'portero' && j.correr >= 1 && j.energia > 0.3;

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
        const f = formacionDe(partido, j);
        const p = j.fuera > 0 ? banca(j) : aMetros(j.eq, f.x, Math.min(f.y, 0.4));
        j.x = p.x; j.y = p.y; j.vx = j.vy = 0; j.objetivo = { ...p };
        j.aturdido = j.enfriamiento = j.recibir = j.celebra = j.estirada = j.barrida = j.congelado = j.alHueco = 0;
        j.barrera = false;
        j.dir = { x: 0, y: sentido(j.eq) };
    }
    const campo = enCancha(partido).filter(j => j.eq === eq && j.rol !== 'portero');
    const saca = partido.gacha?.turnos ? quienTiene(partido, eq) || campo[0] : campo.find(j => j.slot === 3) || campo[0];
    saca.x = ANCHO / 2; saca.y = LARGO / 2 - sentido(eq) * 0.8;
    const b = partido.balon;
    Object.assign(b, { x: ANCHO / 2, y: LARGO / 2, z: 0, vx: 0, vy: 0, vz: 0, tipo: null, fuego: false, efecto: null, intentos: new Set() });
    partido.racha = { eq, n: 0 };
    if (partido.gacha) Object.assign(partido.gacha, { tiroEq: null, cambio: 0, reloj: 0, relojEq: eq });
    darBalon(partido, saca);
    partido.cargaTiro = partido.cargaPase = partido.cargaTiro2 = partido.cargaPase2 = null;
    partido.tiroLibre = null;
    partido.autorGol = null;
    partido.mira = partido.mira2 = null;
    partido.fase = 'saque';
    partido.faseT = 1.1;
    elegirControlado(partido, true, 0);
    if (partido.humanos[1]) elegirControlado(partido, true, 1);
}

function darBalon(partido, j) {
    const b = partido.balon;
    if (partido.racha && partido.racha.eq !== j.eq) partido.racha = { eq: j.eq, n: 0 };
    b.dueno = j.i; b.ultimo = j.i; b.tipo = null; b.fuego = false; b.efecto = null; b.z = 0; b.vz = 0;
    b.hueco = false; b.centro = false; b.meta = null; b.pared = null; b.meteoro = false;
    j.conBalon = 0;
    j.alHueco = 0;
    if ((j.eq === 0 || partido.humanos[j.eq]) && j.rol !== 'portero') cambiarControl(partido, j);
}

function cambiarControl(partido, j) {
    for (const o of partido.jugadores) if (o.eq === j.eq) o.controlado = false;
    j.controlado = true;
    partido[K('controlado', j.eq)] = j.i;
    partido[K('ultimoCambio', j.eq)] = partido.tiempo;
}

/** Elige a quién controla el equipo `eq`: el que trae el balón o el más cercano a él. */
function elegirControlado(partido, forzar = false, eq = 0) {
    const b = partido.balon;
    const dueno = b.dueno !== null ? partido.jugadores[b.dueno] : null;
    const clave = K('controlado', eq);
    if (dueno && dueno.eq === eq && dueno.rol !== 'portero') {
        if (partido[clave] !== dueno.i) cambiarControl(partido, dueno);
        return;
    }
    const enPie = enCancha(partido).filter(j => j.eq === eq && j.rol !== 'portero');
    if (!enPie.length) return;
    // Los electrocutados no se pueden mover: mejor controlar a otro
    const mios = enPie.filter(j => !(j.electrocutado > 0)).length ? enPie.filter(j => !(j.electrocutado > 0)) : enPie;
    const actual = partido.jugadores[partido[clave]];
    if (actual && (actual.fuera > 0 || (actual.electrocutado > 0 && b.dueno !== actual.i))) forzar = true;
    // Mientras viaja un pase propio, el control ya es del que va a recibir.
    if (!forzar && b.tipo === 'pase' && partido.jugadores[b.origen]?.eq === eq) return;
    const cercano = mios.reduce((m, j) => (dist(j, b) < dist(m, b) ? j : m));
    if (forzar || !actual || (cercano !== actual && dist(cercano, b) + 2.5 < dist(actual, b) && partido.tiempo - (partido[K('ultimoCambio', eq)] || 0) > 0.45)) {
        cambiarControl(partido, cercano);
    }
}

/**
 * Avanza el partido `dt` segundos con los controles del participante:
 * entrada = { mx, my (dirección en metros de cancha, -1..1), a, b (recién presionados), aSostenido,
 *             aSuelto, bSostenido, bSuelto, correr (botón de correr sostenido) }
 */
export function paso(partido, dt, entrada = {}, entrada2 = {}) {
    dt = Math.min(dt, 0.05);
    if (partido.medidas) usarCancha(partido.medidas);
    if (partido.fase === 'fin') return;
    if (partido.fase === 'tiroLibre') return pasoTiroLibre(partido, dt, entrada, entrada2);
    if (partido.fase !== 'juego') {
        partido.faseT -= dt;
        partido.sprint = partido.sprint2 = false;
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

    elegirControlado(partido, false, 0);
    if (partido.humanos[1]) elegirControlado(partido, false, 1);
    if (!partido.autopiloto) controlesParticipante(partido, dt, entrada, false, 0);
    else partido.sprint = false;
    if (partido.humanos[1]) controlesParticipante(partido, dt, entrada2, false, 1);
    pensar(partido, dt);
    tickDefensa(partido, dt);
    tickSuper(partido, dt);
    if (partido.gacha) tickGacha(partido, dt, entrada);
    if (partido.loco) partido.eventos.push(...pasoLoco(partido, dt, { ancho: ANCHO, largo: LARGO }));
    moverJugadores(partido, dt, entrada, false, entrada2);
    moverBalon(partido, dt, false);
    const conBalon = equipoConBalon(partido);
    if (conBalon !== null) partido.stats.posesion[conBalon] += dt;
}

/** Tiro libre: todos quietos (barrera incluida) hasta que el que cobra tira o pasa. */
function pasoTiroLibre(partido, dt, entrada, entrada2 = {}) {
    const tl = partido.tiroLibre;
    const j = partido.jugadores[tl.de];
    partido.faseT -= dt;
    partido.sprint = partido.sprint2 = false;
    moverJugadores(partido, dt, {}, true);
    moverBalon(partido, dt, true);
    if (partido.faseT > 0) return;
    const b = partido.balon;
    if (partido.humanos[j.eq]) {
        // El participante apunta y cobra con los mismos botones (o se cobra solo a los 8 s)
        if (partido[K('controlado', j.eq)] !== j.i) cambiarControl(partido, j);
        controlesParticipante(partido, dt, j.eq === 0 ? entrada : entrada2, true, j.eq);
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
        partido.cargaTiro = partido.cargaPase = partido.cargaTiro2 = partido.cargaPase2 = null;
        for (const o of partido.jugadores) o.barrera = false;
    }
}

function controlesParticipante(partido, dt, e, cobro = false, eq = 0) {
    const j = partido.jugadores[partido[K('controlado', eq)]];
    if (!j) return;
    const b = partido.balon;
    const dir = (e.mx || e.my) ? normalizar(e.mx || 0, e.my || 0) : null;
    const moviendo = Math.hypot(e.mx || 0, e.my || 0) > 0.12;
    const kTiro = K('cargaTiro', eq), kPase = K('cargaPase', eq);
    partido[K('sprint', eq)] = !cobro && !!e.correr && moviendo && j.energia > 0.05;

    const kDef = K('cargaDef', eq);
    partido[K('mira', eq)] = null;
    if (pideFinta(partido.finta[eq], e.correr, dt) && !cobro && b.dueno === j.i && moviendo && j.energia > FINTA.gasto) {
        j.finta = FINTA.dura; j.energia -= FINTA.gasto;
        j.vx = dir.x * velMax(partido, j); j.vy = dir.y * velMax(partido, j);
        emitir(partido, { tipo: 'finta', eq, x: j.x, y: j.y }); emitir(partido, { tipo: 'polvo', x: j.x, y: j.y });
    }
    if (e.d && !cobro && (partido.gacha ? superGachaListo(partido, j) : superListo(partido.super?.[eq]))) activarSuper(partido, j);
    if (b.dueno === j.i) {
        partido[kDef] = null;
        const objetivo = mejorPase(partido, j, dir || j.dir);
        partido[K('objetivoPase', eq)] = objetivo ? objetivo.i : null;
        // Pase: toque = al pie; mantener = al hueco (adelante del compañero)
        if (e.a && partido[kPase] === null) { partido[kPase] = 0; partido[kTiro] = null; }
        if (partido[kPase] !== null) {
            partido[kPase] += dt;
            if (e.aSuelto || !e.aSostenido || partido[kPase] >= 0.6) {
                const hueco = partido[kPase] >= PASE_HUECO;
                const c = mejorPase(partido, j, dir || j.dir);
                partido[kPase] = null;
                if (c) {
                    if (hueco) ejecutarPaseHueco(partido, j, c, dir);
                    else ejecutarPase(partido, j, c);
                }
            }
            return;
        }
        if (e.b) partido[kTiro] = 0;
        if (partido[kTiro] !== null) {
            partido[kTiro] += dt;
            const meta = metaTiro(partido, j, e);
            if (e.bSuelto || !e.bSostenido || partido[kTiro] >= CARGA_MAXIMA) {
                const potencia = 0.3 + 0.7 * Math.min(1, partido[kTiro] / CARGA_MAXIMA);
                if (meta.vaselina) ejecutarVaselina(partido, j, meta.x);
                else ejecutarTiro(partido, j, meta.x, potencia);
                partido[kTiro] = null;
            } else partido[K('mira', eq)] = meta;     // mientras carga, la pantalla dibuja la mira
        }
        return;
    }
    partido[K('objetivoPase', eq)] = null;
    partido[kTiro] = partido[kPase] = null;
    if (cobro) return;
    if (e.a) {
        // Pared: si tu pase va en camino y vuelves a tocar Pase, el que recibe te la regresa al hueco
        const origen = b.tipo === 'pase' && b.dueno === null ? partido.jugadores[b.origen] : null;
        if (origen && origen.eq === j.eq && origen !== j && b.deHumano && b.destino === j.i && partido.tiempo - (b.t0 ?? -9) < 0.7 && b.pared == null) {
            b.pared = origen.i;
            jugada(partido, 'paredPedida', origen);
        } else {
            // Cambiar al compañero más cercano al balón
            const otro = enCancha(partido).filter(o => o.eq === j.eq && o.rol !== 'portero' && o !== j && !(o.electrocutado > 0))
                .reduce((m, o) => (!m || dist(o, b) < dist(m, b) ? o : m), null);
            if (otro) cambiarControl(partido, otro);
        }
    }
    // Poder defensivo: mantener Entrada hasta llenar la barra y soltar
    if (e.b) partido[kDef] = 0;
    if (partido[kDef] !== null) {
        if (e.bSostenido && !e.bSuelto) partido[kDef] += dt;
        else {
            if (partido[kDef] >= CARGA_DEFENSA) activarDefensa(partido, j);
            partido[kDef] = null;
        }
    }
    if (e.b && j.enfriamientoEntrada <= 0 && j.aturdido <= 0) {
        const dueno = b.dueno !== null ? partido.jugadores[b.dueno] : null;
        if (dueno && dueno.eq !== j.eq && dist(j, dueno) < 1.6 && !(dueno.rol === 'portero' && enArea(dueno.eq, dueno))) {
            intentarEntrada(partido, j, dueno, 0.08);
        } else {
            // Barrida: se lanza hacia donde apunta (o hacia el balón) y quita si alcanza al rival
            const d = dir || (dueno ? normalizar(dueno.x - j.x, dueno.y - j.y) : j.dir);
            barrerse(partido, j, d);
        }
    }
}

/**
 * A dónde apunta el tiro de una persona según el joystick `e`: a un palo si lo inclina a un lado; si
 * no, entre el centro y el palo que deja libre el portero. Joystick hacia atrás (hacia tu portería)
 * = vaselina por encima del portero (al centro si no apunta a un lado). Regresa { x, vaselina }.
 */
export function metaTiro(partido, j, e = {}) {
    const c = centroArcoRival(j.eq);
    const lado = e.mx || 0;
    const aUnLado = Math.abs(lado) > 0.25;
    const vaselina = (e.my || 0) * sentido(j.eq) < -0.5;
    const x = aUnLado ? c.x + Math.sign(lado) * (ARCO / 2 - 0.6) : vaselina ? c.x : (apuntarTiro(partido, j) + c.x) / 2;
    return { x, vaselina };
}

/**
 * Cámara lenta dramática: en los últimos FINAL_DRAMATICO segundos (o en el gol de oro), un tiro que
 * va a portería se ve más lento cuando le faltan menos de 9 m. Regresa la velocidad del juego (0.35 a 1).
 */
export function factorCamaraLenta(partido) {
    const b = partido.balon;
    const t = b.tiro;
    if (partido.fase !== 'juego' || b.tipo !== 'tiro' || !t || !t.aPuerta || t.rodado) return 1;
    const decisivo = partido.oro || partido.duracion - partido.tiempo <= FINAL_DRAMATICO;
    if (!decisivo) return 1;
    const falta = Math.abs(b.y - yArcoRival(t.eq));
    return falta < 9 ? 0.35 : 1;
}

/**
 * Activa el poder defensivo de `j` para su equipo si ya pasó el enfriamiento. Devuelve si se activó.
 * El Ventarrón y la Cámara lenta hacen efecto al instante; los demás duran unos segundos (tickDefensa).
 */
export function activarDefensa(partido, j) {
    const d = partido.defensa[j.eq];
    if (partido.fase !== 'juego' || d.enfriamiento > 0 || j.fuera > 0) return false;
    const poder = PODERES_DEFENSA[j.poderDef] ? j.poderDef : 'guante';
    const datos = PODERES_DEFENSA[poder];
    Object.assign(d, { poder, t: datos.duracion, enfriamiento: ENFRIAMIENTO_DEFENSA, autor: j.i, x: j.x, y: j.y });
    const b = partido.balon;
    if (poder === 'viento') {
        // Ráfaga: tumba a los rivales cercanos y les quita el balón
        for (const o of enCancha(partido)) {
            if (o.eq === j.eq || dist(o, j) > datos.radio || blindado(partido, o)) continue;
            const a = normalizar(o.x - j.x || 0.01, o.y - j.y);
            o.vx = a.x * 9; o.vy = a.y * 9;
            o.aturdido = Math.max(o.aturdido, 1.1);
            o.barrida = 0; o.recibir = 0; o.alHueco = 0;
            if (b.dueno === o.i) {
                b.dueno = null; b.tipo = null; b.efecto = null; b.fuego = false; b.ultimo = o.i;
                b.vx = a.x * 8; b.vy = a.y * 8; b.vz = 3; b.intentos = new Set([o.i]);
            }
        }
    } else if (poder === 'lento' && b.dueno === null && b.tipo === 'tiro' && b.tiro.eq !== j.eq) {
        b.vx *= 0.5; b.vy *= 0.5;
    }
    emitir(partido, { tipo: 'poderDef', poder, eq: j.eq, nombre: j.nombre, x: j.x, y: j.y });
    emitir(partido, { tipo: 'sonido', nombre: 'poderDef' });
    jugada(partido, `def_${poder}`, j);
    return true;
}

/** Corre el tiempo de los poderes defensivos, el Imán jala el balón y la máquina decide si usa uno. */
function tickDefensa(partido, dt) {
    const b = partido.balon;
    partido.defensa.forEach((d, eq) => {
        d.enfriamiento = Math.max(0, d.enfriamiento - dt);
        if (d.t > 0) {
            d.t = Math.max(0, d.t - dt);
            const autor = partido.jugadores[d.autor];
            if (d.poder === 'iman' && autor && !(autor.fuera > 0)) {
                const radio = PODERES_DEFENSA.iman.radio;
                const dueno = b.dueno !== null ? partido.jugadores[b.dueno] : null;
                if (dueno && dueno.eq !== eq && dist(dueno, autor) < radio && !blindado(partido, dueno)) {
                    // Se lo arranca al rival
                    b.dueno = null; b.ultimo = dueno.i; b.vz = 1.5; dueno.enfriamiento = 0.8;
                }
                if (b.dueno === null && b.z < 2.2 && dist(b, autor) < radio) {
                    b.tipo = null; b.efecto = null; b.fuego = false; b.centro = false;
                    b.intentos.delete(autor.i);
                    const a = normalizar(autor.x - b.x, autor.y - b.y);
                    b.vx += a.x * 45 * dt; b.vy += a.y * 45 * dt;
                    const v = Math.hypot(b.vx, b.vy);
                    if (v > 14) { b.vx *= 14 / v; b.vy *= 14 / v; }
                }
            }
        }
        // La máquina usa su poder cuando el rival trae el balón cerca de su portería
        if (partido.humanos[eq] || d.enfriamiento > 0 || b.dueno === null) return;
        const dueno = partido.jugadores[b.dueno];
        if (dueno.eq === eq || dist(dueno, centroArcoRival(eq ? 0 : 1)) > 15) return;
        const dif = partido.dif[eq];
        if (partido.rnd() >= dt * (0.15 + 0.35 * dif.lectura)) return;
        const cercano = enCancha(partido).filter(o => o.eq === eq && o.rol !== 'portero' && !(o.aturdido > 0))
            .reduce((m, o) => (!m || dist(o, dueno) < dist(m, dueno) ? o : m), null);
        if (cercano) activarDefensa(partido, cercano);
    });
}

// ── Súper poderes (superpoderes.js) ──

/** Tumba a `o` (si no tiene Escudo) y, si traía el balón, lo suelta. Regresa si lo tumbó. */
function tumbar(partido, o, desde, segundos, empuje = 7) {
    if (blindado(partido, o)) return false;
    if (partido.gacha && aguantaEntrada(o.ef)) { avisoEstado(partido, o, '¡Escudo!', 1); return false; }
    const a = normalizar(o.x - desde.x || 0.01, o.y - desde.y);
    o.vx = a.x * empuje; o.vy = a.y * empuje;
    o.aturdido = Math.max(o.aturdido, segundos);
    o.barrida = 0; o.estirada = 0; o.recibir = 0; o.alHueco = 0;
    const b = partido.balon;
    if (b.dueno === o.i) {
        b.dueno = null; b.tipo = null; b.efecto = null; b.fuego = false; b.ultimo = o.i; b.meteoro = false;
        b.vx = a.x * 6; b.vy = a.y * 6; b.vz = 3; b.intentos = new Set([o.i]);
    }
    return true;
}

/**
 * Activa el súper de `j` si la barra de su equipo está llena. Devuelve si se activó.
 * Los instantáneos (teletransporte, terremoto, meteoro) hacen todo aquí; los demás duran (tickSuper).
 */
export function activarSuper(partido, j) {
    const s = partido.super?.[j.eq];
    const listo = partido.gacha ? superGachaListo(partido, j) : superListo(s);
    if (partido.fase !== 'juego' || !listo || j.fuera > 0 || j.rol === 'portero') return false;
    if (partido.gacha) j.furia = 0;
    // MVP de evento (gacha/mvp.js): su súper es un poder MVP
    if (partido.gacha && j.mvp?.poderes?.length) return poderMvp(partido, j, s);
    const kitSuper = partido.gacha ? (j.kit?.super || 1) : 1;
    const poder = SUPER[j.super] ? j.super : 'turbo';
    const datos = SUPER[poder];
    const b = partido.balon;
    const conBalon = b.dueno === j.i;
    Object.assign(s, { carga: 0, poder, t: datos.duracion * kitSuper, autor: j.i, x: j.x, y: j.y, usados: s.usados + 1 });
    registrar(partido, j, 'supers');
    const evento = { tipo: 'super', poder, eq: j.eq, nombre: j.nombre, i: j.i, x: j.x, y: j.y };
    const rivales = enCancha(partido).filter(o => o.eq !== j.eq);
    const dueno = b.dueno !== null ? partido.jugadores[b.dueno] : null;
    if (poder === 'barrida') {
        // Barrida enorme hacia el balón (o hacia el rival que lo trae, o hacia la portería rival si lo trae él)
        const meta = conBalon ? centroArcoRival(j.eq) : dueno || b;
        const d = normalizar(meta.x - j.x, meta.y - j.y);
        j.vx = (d.x || 0) * 15; j.vy = (d.y || sentido(j.eq)) * 15;
        j.barrida = datos.duracion; j.barridaResuelta = true; j.barridaGigante = true; j.enfriamientoEntrada = 1;
        emitir(partido, { tipo: 'polvo', x: j.x, y: j.y });
    } else if (poder === 'teletransporte') {
        let p;
        if (conBalon) p = destinoTeletransporte(j, normalizar(centroArcoRival(j.eq).x - j.x, centroArcoRival(j.eq).y - j.y), datos.distancia, ANCHO, LARGO);
        else {
            const meta = dueno && dueno.eq !== j.eq ? dueno : b;
            const haciaMiArco = normalizar(centroArcoRival(j.eq ? 0 : 1).x - meta.x, centroArcoRival(j.eq ? 0 : 1).y - meta.y);
            p = dentro({ x: meta.x + haciaMiArco.x * 0.9, y: meta.y + haciaMiArco.y * 0.9 });
        }
        j.x = p.x; j.y = p.y; j.vx = j.vy = 0; j.aturdido = 0; j.recibir = 0;
        Object.assign(evento, { x2: p.x, y2: p.y });
        if (!conBalon && dueno && dueno.eq !== j.eq && !blindado(partido, dueno) && !(dueno.rol === 'portero' && enArea(dueno.eq, dueno))) {
            darBalon(partido, j);
            dueno.aturdido = Math.max(dueno.aturdido, 0.7);
            jugada(partido, 'robo', j);
        } else if (!conBalon && b.dueno === null && b.z < 1.5) darBalon(partido, j);
    } else if (poder === 'terremoto') {
        for (const o of rivales) tumbar(partido, o, j, 1.8, 2);
    } else if (poder === 'meteoro') {
        if (conBalon) tiroMeteoro(partido, j);
        else {
            // Le cae un meteoro al que trae el balón (o al rival más cercano al balón)
            const blanco = dueno && dueno.eq !== j.eq ? dueno
                : rivales.filter(o => o.rol !== 'portero').reduce((m, o) => (!m || dist(o, b) < dist(m, b) ? o : m), null);
            if (blanco) {
                tumbar(partido, blanco, { x: blanco.x - 0.1, y: blanco.y }, 1.6, 3);
                Object.assign(evento, { x2: blanco.x, y2: blanco.y });
                emitir(partido, { tipo: 'efecto', efecto: 'aplastar', i: blanco.i, x: blanco.x, y: blanco.y });
            }
        }
    } else if (poder === 'turbo') {
        j.energia = 1;
    }
    emitir(partido, evento);
    emitir(partido, { tipo: 'sonido', nombre: 'super' });
    if (j.eq === 0 || partido.humanos[j.eq]) emitir(partido, { tipo: 'vibrar', ms: 80 });
    jugada(partido, `super_${poder}`, j);
    return true;
}

/** Meteoro con el balón: sube muy alto y cae en la portería rival; el portero casi no reacciona. */
function tiroMeteoro(partido, j) {
    const b = partido.balon;
    const c = centroArcoRival(j.eq);
    const lado = partido.rnd() < 0.5 ? -1 : 1;
    const meta = { x: c.x + lado * (ARCO / 2 - 1.1), y: c.y };
    const d = dist(j, meta);
    const vel = limitar(d * 1.5, 12, 30);
    const t = d / vel;
    const base = Math.atan2(meta.y - j.y, meta.x - j.x);
    Object.assign(b, {
        dueno: null, ultimo: j.i, tipo: 'tiro', vx: Math.cos(base) * vel / Math.exp(-0.15 * t), vy: Math.sin(base) * vel / Math.exp(-0.15 * t),
        vz: (1.1 + 13 * t * t) / t, z: 0, intentos: new Set(), fuego: false, efecto: null, hueco: false, centro: false, meta: null,
        golpeados: new Set(), meteoro: true,
    });
    const cruce = simularCruce(b, c.y);
    b.tiro = {
        eq: j.eq, de: j.i, potencia: 1, distancia: dist(j, c), aPuerta: entrePostes(cruce), cruce,
        rodado: false, poste: false, poder: null, estirada: false, cabeza: false, vaselina: false, libre: false, meteoro: true,
    };
    partido.stats.tiros[j.eq]++;
    anotarTiro(partido, j);
    registrar(partido, j, 'tiros');
    cargar(partido, j.eq, 'tiro');
    j.enfriamiento = 0.35;
    const portero = partido.jugadores.find(o => o.eq !== j.eq && o.rol === 'portero');
    portero.reaccion = 0.75;
    jugada(partido, 'tiro', j);
}

/** Corre el tiempo de los súper, aplica los que duran y la máquina decide si usa el suyo. */
function tickSuper(partido, dt) {
    const b = partido.balon;
    partido.super.forEach((s, eq) => {
        cargar(partido, eq, 'tiempo', dt);
        if (s.t > 0) {
            s.t = Math.max(0, s.t - dt);
            const autor = partido.jugadores[s.autor];
            const vivo = autor && !(autor.fuera > 0);
            if (vivo && (s.poder === 'barrida' || s.poder === 'tornado')) {
                // Tumban y avientan a los rivales cercanos; el balón suelto cerca es suyo
                const radio = SUPER[s.poder].radio;
                for (const o of enCancha(partido)) {
                    if (o.eq === eq || o.aturdido > 0.3 || dist(o, autor) > radio) continue;
                    if (o.rol === 'portero' && enArea(o.eq, o) && b.dueno === o.i) continue;
                    const tenia = b.dueno === o.i;
                    if (tumbar(partido, o, autor, s.poder === 'barrida' ? 1.2 : 0.8, s.poder === 'barrida' ? 6 : 9) && tenia) {
                        darBalon(partido, autor);
                        jugada(partido, 'robo', autor);
                    }
                }
                if (b.dueno === null && b.z < 1.5 && dist(b, autor) < radio * 0.6 && autor.aturdido <= 0.3) darBalon(partido, autor);
            }
            if (s.t <= 0 && autor) autor.barridaGigante = false;
        }
        // La máquina usa su súper cuando le conviene
        const hayListo = partido.gacha ? !(s.t > 0) : superListo(s);
        if (partido.humanos[eq] || !hayListo || partido.fase !== 'juego' || b.dueno === null) return;
        const dueno = partido.jugadores[b.dueno];
        const dif = partido.dif[eq];
        if (partido.rnd() >= dt * (0.25 + 0.6 * dif.lectura)) return;
        let quien = null;
        if (dueno.eq === eq && dueno.rol !== 'portero') {
            const dGol = dist(dueno, centroArcoRival(eq));
            const p = dueno.super;
            const ok = convieneSuper(p, 'ataque') && dGol < 28
                && (p !== 'meteoro' || (dGol > 8 && dGol < 24)) && (p !== 'teletransporte' || dGol > 12)
                && (p !== 'escudo' || presionEn(partido, eq, dueno) < 2.5);
            if (ok) quien = dueno;
        } else if (dueno.eq !== eq && dist(dueno, centroArcoRival(eq ? 0 : 1)) < 18) {
            const cercano = enCancha(partido).filter(o => o.eq === eq && o.rol !== 'portero' && o.aturdido <= 0)
                .reduce((m, o) => (!m || dist(o, dueno) < dist(m, dueno) ? o : m), null);
            const p = cercano?.super;
            if (cercano && convieneSuper(p, 'defensa') && (p !== 'barrida' || dist(cercano, dueno) < 6) && (p !== 'tornado' || dist(cercano, dueno) < 3.5)) quien = cercano;
        }
        if (quien && (!partido.gacha || superGachaListo(partido, quien))) activarSuper(partido, quien);
    });
}

/** Los jugadores de la máquina deciden cada `reaccion` segundos y ejecutan su intención. */
function pensar(partido, dt) {
    const b = partido.balon;
    for (const j of partido.jugadores) {
        if (j.fuera > 0) continue;
        j.desmarque = Math.max(0, j.desmarque - dt);
        if (esHumano(partido, j)) continue;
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
    const linea = yArcoRival(g.eq ? 0 : 1);
    // Globo o meteoro: retrocede hacia su línea, debajo de donde va a caer
    if ((b.tiro.vaselina || b.tiro.meteoro) && b.z > 1.2) {
        // (de espaldas va lento: solo los porteros de mejores reflejos alcanzan a regresar)
        g.objetivo = { x: meta, y: linea + (g.eq === 0 ? -0.5 : 0.5) };
        g.correr = 0.35 + 0.6 * difDe(partido, g).reflejos;
        return;
    }
    // Un tiro que va claramente afuera no se lo tira: lo ve pasar
    if (!b.tiro.aPuerta && Math.abs(x - ANCHO / 2) > ARCO / 2 + 1.2) {
        g.objetivo = { x: limitar(g.x, POSTE_IZQ, POSTE_DER), y: g.y };
        return;
    }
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
    const error = gauss(partido.rnd) * (1 - prec) * (1.15 - j.s.pase / 99) * (centro ? 0.2 : 0.32) * (partido.gacha?.seguro ? 0 : 1);
    const base = Math.atan2(meta.y - j.y, meta.x - j.x) + error;
    Object.assign(b, {
        dueno: null, ultimo: j.i, tipo: 'pase', origen: j.i, destino: c.i, desde: { x: j.x, y: j.y },
        vx: Math.cos(base) * vel, vy: Math.sin(base) * vel, vz, intentos: new Set(), fuego: false,
        hueco: false, centro, meta: null, deHumano: esHumano(partido, j), t0: partido.tiempo, pared: null,
    });
    j.enfriamiento = 0.3;
    c.recibir = 3;
    c.vx = c.vy = 0;
    if (j.eq === 0 || partido.humanos[j.eq]) cambiarControl(partido, c);
    if (centro) jugada(partido, 'centro', j);
    emitir(partido, { tipo: 'sonido', nombre: 'pase' });
}

/** Pase al hueco: el balón va adelante del compañero y él corre a alcanzarlo. */
export function ejecutarPaseHueco(partido, j, c, direccion = null) {
    const b = partido.balon;
    const meta = puntoHueco(j, c, direccion);
    const d = dist(j, meta);
    // Que llegue más o menos cuando llegue el compañero (el balón rodando se frena: arrastre 1.05/s,
    // menos con lluvia y más con nieve)
    const t = limitar(dist(c, meta) / Math.max(4, velMax(partido, c)), 0.55, 1.4);
    const arrastre = 1.05 * datosClima(partido.clima).rodar;
    const vel = limitar(arrastre * d / (1 - Math.exp(-arrastre * t)), 10, 26);
    const prec = j.controlado ? 0.86 : difDe(partido, j).precision;
    const error = gauss(partido.rnd) * (1 - prec) * (1.15 - j.s.pase / 99) * 0.3 * (partido.gacha?.seguro ? 0 : 1);
    const base = Math.atan2(meta.y - j.y, meta.x - j.x) + error;
    Object.assign(b, {
        dueno: null, ultimo: j.i, tipo: 'pase', origen: j.i, destino: c.i, desde: { x: j.x, y: j.y },
        vx: Math.cos(base) * vel, vy: Math.sin(base) * vel, vz: 0, intentos: new Set(), fuego: false,
        hueco: true, centro: false, meta, deHumano: esHumano(partido, j), t0: partido.tiempo, pared: null,
    });
    j.enfriamiento = 0.3;
    c.recibir = 0;
    c.alHueco = 2.5;
    if (j.eq === 0 || partido.humanos[j.eq]) cambiarControl(partido, c);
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
    // Gacha: lo que el tiro pasa de 99, la jugada (más fuerte y sin tanto error) y el crítico
    const g = partido.gacha, gt = g?.tiro;
    const critico = !!g && partido.rnd() < j.cb.critico;
    const vel = (cabeza ? 16 + 10 * potencia : 20 + 18 * potencia) * (0.86 + j.s.tiro / 700) * (datos ? datos.velocidad : 1)
        * (conSuper(partido.super?.[j.eq], j.i, 'coloso') ? 1.15 : 1)
        * (g ? (1 + j.cb.extraTiro) * (gt?.vel || 1) * (critico ? 1.12 : 1) : 1);
    const prec = j.controlado ? 0.84 : difDe(partido, j).precision;
    const error = gauss(partido.rnd) * (1 - prec) * (0.07 + 0.1 * potencia) * (1.35 - j.s.tiro / 99) * (cabeza ? 1.3 : 1) * (gt?.seguro ? 0.35 : 1);
    const desde = cabeza ? b : j;
    const base = Math.atan2(c.y - desde.y, xMeta - desde.x) + error + (efecto ? desvioInicial(efecto) : 0);
    const v = { x: Math.cos(base) * vel, y: Math.sin(base) * vel };
    const libre = partido.fase === 'tiroLibre';
    Object.assign(b, {
        dueno: null, ultimo: j.i, tipo: 'tiro', vx: v.x, vy: v.y, vz: cabeza ? -1 : 2 + potencia * 3.5, intentos: new Set(),
        fuego: poder === 'fuego', efecto, hueco: false, centro: false, meta: null, golpeados: new Set(), meteoro: false,
    });
    if (!cabeza) b.z = 0;
    const cruce = simularCruce(b, c.y);
    b.tiro = {
        eq: j.eq, de: j.i, potencia, distancia: dist(j, c), aPuerta: entrePostes(cruce), cruce,
        rodado: false, poste: false, poder, estirada: false, cabeza, vaselina: false, libre,
    };
    partido.stats.tiros[j.eq]++;
    anotarTiro(partido, j);
    registrar(partido, j, 'tiros');
    cargar(partido, j.eq, 'tiro');
    j.enfriamiento = 0.35;
    if (cabeza) j.cabeza = 0.35;
    const portero = partido.jugadores.find(o => o.eq !== j.eq && o.rol === 'portero');
    portero.reaccion = Math.max(0.04, 0.3 - difDe(partido, portero).reflejos * 0.24) + (datos ? datos.reaccion : 0) + (cabeza ? 0.05 : 0);
    if (g) {
        if (critico) { portero.reaccion += 0.08; avisoEstado(partido, j, '¡Crítico!', 1); }
        if (tiene(portero.ef, 'atento')) portero.reaccion = 0.03;
    }
    if (poder === 'hielo') {
        // Congela a los rivales que estén cerca de la línea del tiro
        for (const o of partido.jugadores) {
            if (o.eq === j.eq || o.rol === 'portero' || o.fuera > 0) continue;
            if (distSegmento(o, j, { x: cruce ?? xMeta, y: c.y }).d < 3) {
                const segundos = segundosEfecto(partido.rnd());
                o.congelado = segundos; o.aturdido = Math.max(o.aturdido, segundos);
            }
        }
    }
    if (poder) emitir(partido, { tipo: 'poder', poder, eq: j.eq, nombre: j.nombre, x: j.x, y: j.y });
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
    anotarTiro(partido, j);
    registrar(partido, j, 'tiros');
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
    // Con Escudo o Tornado no se la quitan (rebota); dentro del humo del rival no ve para meter la pierna
    const so = partido.super?.[o.eq];
    if (o.finta > 0 || conSuper(so, o.i, 'escudo') || conSuper(so, o.i, 'tornado') || enHumo(so, d)) {
        d.aturdido = Math.max(d.aturdido, 0.5);
        return 'fallo';
    }
    // Gacha: invencible o con escudo no se la quitan; la barrida limpia no es falta
    const limpia = !!partido.gacha && partido.tiempo < (d.barridaLimpia || 0);
    if (partido.gacha) {
        if (aguantaEntrada(o.ef)) { d.aturdido = Math.max(d.aturdido, 0.5); avisoEstado(partido, o, '¡Escudo!', 1); return 'fallo'; }
        bonus += d.cb.extraEntrada + (limpia ? 0.25 : 0);
    }
    if (conSuper(partido.super?.[d.eq], d.i, 'coloso')) bonus += 0.4;
    const haciaD = normalizar(d.x - o.x, d.y - o.y);
    const porDetras = haciaD.x * o.dir.x + haciaD.y * o.dir.y < -0.35;
    const exito = limitar(0.34 + (d.s.defensa - o.s.control) / 140 + bonus + (barrida ? 0.12 : 0) + (difDe(partido, d).entrada - 0.9) * 0.08, 0.1, 0.85);
    // El árbitro marca fácil: por detrás casi siempre es falta y la barrida arriesga más
    const falta = limitar(0.16 + (porDetras ? 0.32 : 0) + (barrida ? 0.1 : 0) - d.s.defensa / 700, 0.08, 0.65);
    const r = partido.rnd();
    if (!limpia && r < falta) return cometerFalta(partido, d, o, { porDetras, barrida }), 'falta';
    if (r < falta + exito) {
        darBalon(partido, d);
        o.aturdido = barrida ? 0.7 : 0.45;
        if (limpia) estadoMalo(partido, d, o, 'aturdido');
        o.enfriamiento = 0.6;
        anotarEq(partido, d.eq, 'robo', d);
        cargar(partido, d.eq, 'robo');
        registrar(partido, d, 'robos');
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
        registrar(partido, d, 'rojas');
        anotarEq(partido, d.eq, 'roja', d);
        jugada(partido, 'roja', d);
        const p = banca(d);
        d.x = p.x; d.y = p.y; d.vx = d.vy = 0;
        d.barrida = d.estirada = 0; d.recibir = d.alHueco = 0;
        if (d.controlado) elegirControlado(partido, true, d.eq);
        return 'roja';
    }
    d.tarjeta = { color: 'amarilla', t: 2.2 };
    partido.stats.amarillas[d.eq]++;
    registrar(partido, d, 'amarillas');
    anotarEq(partido, d.eq, 'amarilla', d);
    jugada(partido, 'amarilla', d);
    return 'amarilla';
}

function cometerFalta(partido, d, o, gravedad = {}) {
    partido.stats.faltas[d.eq]++;
    registrar(partido, d, 'faltas');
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
    partido.cargaTiro = partido.cargaPase = partido.cargaTiro2 = partido.cargaPase2 = null;
    partido.fase = 'tiroLibre';
    partido.faseT = t ? 1.9 : 1.3;
    if (o.eq === 0 || partido.humanos[o.eq]) cambiarControl(partido, o);
    const textoTarjeta = t === 'roja' ? ' · ¡Roja!' : t === 'amarilla' ? ' · Amarilla' : '';
    emitir(partido, { tipo: 'texto', texto: `Tiro libre${o.eq === 0 ? ' a tu favor' : ''}${textoTarjeta}` });
    jugada(partido, 'tiroLibre', o);
}

function moverJugadores(partido, dt, e1, pausa, e2 = {}) {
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
        if (j.electrocutado > 0) {
            // Electrocutado: no se mueve hasta que se le pase (sigue aunque haya saque)
            j.electrocutado = Math.max(0, j.electrocutado - dt);
            if (j.electrocutado > 0) { j.aturdido = Math.max(j.aturdido, 0.05); j.vx *= 0.8; j.vy *= 0.8; }
        }
        j.entrando = Math.max(0, (j.entrando || 0) - dt);
        j.alHueco = Math.max(0, j.alHueco - dt);
        j.cabeza = Math.max(0, j.cabeza - dt);
        if (j.finta > 0) j.finta = Math.max(0, j.finta - dt);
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
        } else if (esHumano(partido, j)) {
            const e = j.eq === 0 ? e1 : e2;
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
        if (partido.gacha && !pausa && tiene(j.ef, 'mareo') && (dx || dy)) {
            // Mareado: se le va chueco
            const a = Math.sin(partido.tiempo * 7 + j.i) * 1.1, c = Math.cos(a), s = Math.sin(a);
            [dx, dy] = [dx * c - dy * s, dx * s + dy * c];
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
        const humano = esHumano(partido, j);
        const sprintando = !pausa && rapidez > 2 && ((humano && partido[K('sprint', j.eq)]) || corriendoMaquina(partido, j));
        if (conSuper(partido.super?.[j.eq], j.i, 'turbo')) j.energia = 1;
        else if (sprintando) {
            const gasto = humano ? GASTO : GASTO * 0.45;
            j.energia = Math.max(0, j.energia - gasto * dt * (1.25 - j.s.velocidad / 400) * (partido.gacha ? j.cb.gasto : 1));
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

// (función: las medidas cambian entre la cancha normal y la del gacha)
const postes = () => [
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
    const clima = datosClima(partido.clima), loco = partido.loco?.efectos || NORMAL;
    aplicarEfecto(b, dt);
    const yAntes = b.y;
    b.x += b.vx * dt; b.y += b.vy * dt;
    if (!pausa) murallas(partido, yAntes);
    b.vz -= 26 * loco.gravedad * dt; b.z += b.vz * dt;
    if (b.z < 0) {
        b.z = 0;
        if (Math.abs(b.vz) > 2) { b.vz = -b.vz * Math.min(0.9, clima.bote * loco.bote); if (b.centro) b.centro = false; } else b.vz = 0;
    }
    // Con lluvia el balón resbala (rueda más); con nieve se frena
    const k = Math.exp(-(b.z > 0.05 ? 0.3 : 1.05 * clima.rodar * loco.rodar) * dt);
    b.vx *= k; b.vy *= k;
    const rapidez = Math.hypot(b.vx, b.vy);
    if (rapidez < 0.25) { b.vx = b.vy = 0; }

    // Paredes laterales
    if (b.x < RADIO_BALON) { b.x = RADIO_BALON; b.vx = Math.abs(b.vx) * 0.72; rebote(partido); }
    if (b.x > ANCHO - RADIO_BALON) { b.x = ANCHO - RADIO_BALON; b.vx = -Math.abs(b.vx) * 0.72; rebote(partido); }

    // Postes
    for (const p of postes()) {
        const d = dist(b, p);
        if (d < 0.32 && d > 1e-4 && b.z < ALTO_ARCO) {
            const n = { x: (b.x - p.x) / d, y: (b.y - p.y) / d };
            const dot = b.vx * n.x + b.vy * n.y;
            if (dot < 0) {
                b.vx = (b.vx - 2 * dot * n.x) * 0.8; b.vy = (b.vy - 2 * dot * n.y) * 0.8;
                b.x = p.x + n.x * 0.33; b.y = p.y + n.y * 0.33;
                if (b.tipo === 'tiro' && !b.tiro.poste && !pausa) {
                    b.tiro.poste = true;
                    resultadoTiro(partido, b.tiro, 'poste');
                    anotarEq(partido, b.tiro.eq, 'tiroPoste', b);
                    cargar(partido, b.tiro.eq, 'poste');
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

    if (b.tipo === 'tiro') { atravesar(partido); if (partido.gacha) balonazos(partido); if (b.tipo === 'tiro') revisarAtajada(partido); }
    if (b.dueno === null) revisarControl(partido, rapidez);
    if (b.tipo && rapidez < (b.hueco ? 2.5 : 5)) b.tipo = null;
}

/** La Muralla rechaza el balón raso que va hacia la portería que protege. */
function murallas(partido, yAntes) {
    const b = partido.balon;
    partido.super.forEach((s, eq) => {
        if (!superActivo(s, 'muralla') || b.z >= MURALLA.alto) return;
        if (b.x < POSTE_IZQ - MURALLA.margen || b.x > POSTE_DER + MURALLA.margen) return;
        const yMuro = eq === 0 ? LARGO - MURALLA.distancia : MURALLA.distancia;
        const haciaArco = eq === 0 ? 1 : -1;
        if ((yAntes - yMuro) * haciaArco < 0 && (b.y - yMuro) * haciaArco >= 0) {
            b.y = yMuro - haciaArco * 0.05;
            b.vy = -b.vy * 0.6; b.vx *= 0.8; b.vz = Math.max(b.vz, 2);
            b.efecto = null; b.fuego = false; b.meteoro = false;
            if (b.tipo === 'tiro') { resultadoTiro(partido, b.tiro, 'bloqueado'); b.tipo = null; jugada(partido, 'muro', null); }
            emitir(partido, { tipo: 'sonido', nombre: 'poste' });
            emitir(partido, { tipo: 'polvo', x: b.x, y: b.y });
        }
    });
}

function rebote(partido) {
    const b = partido.balon;
    if (b.tipo === 'pase') b.tipo = null;
    b.centro = false;
}

/**
 * El poder del tiro le pega a un rival: el Congelador lo congela y el Rayo lo electrocuta de 1 a 5 s
 * (al azar), y el Balón gigante lo tumba. Avisa a la pantalla para los efectos.
 */
export function golpearConPoder(partido, j, poder) {
    if (blindado(partido, j)) return false;
    if (poder === 'hielo') {
        const segundos = segundosEfecto(partido.rnd());
        j.congelado = Math.max(j.congelado, segundos);
        j.aturdido = Math.max(j.aturdido, segundos);
        emitir(partido, { tipo: 'efecto', efecto: 'congelar', i: j.i, x: j.x, y: j.y });
        jugada(partido, 'congelado', j);
    } else if (poder === 'rayo') {
        const segundos = segundosEfecto(partido.rnd());
        j.electrocutado = Math.max(j.electrocutado || 0, segundos);
        j.aturdido = Math.max(j.aturdido, 0.1);
        j.barrida = 0; j.estirada = 0; j.recibir = 0; j.alHueco = 0;
        emitir(partido, { tipo: 'efecto', efecto: 'electrocutar', i: j.i, x: j.x, y: j.y, segundos });
        emitir(partido, { tipo: 'sonido', nombre: 'rayo' });
        jugada(partido, 'electrocutado', j, { segundos: Math.round(segundos) });
    } else if (poder === 'gigante') {
        const b = partido.balon;
        const d = normalizar(b.vx, b.vy);
        j.aturdido = Math.max(j.aturdido, 1.3);
        j.estirada = 0; j.barrida = 0;
        j.vx = d.x * 7; j.vy = d.y * 7;
        emitir(partido, { tipo: 'efecto', efecto: 'aplastar', i: j.i, x: j.x, y: j.y });
        emitir(partido, { tipo: 'sonido', nombre: 'atajada' });
        jugada(partido, 'aplastado', j);
    } else return false;
    return true;
}

/** Rayo y Balón gigante atraviesan a los jugadores de campo que tocan (y los electrocutan o tumban). */
function atravesar(partido) {
    const b = partido.balon;
    const t = b.tiro;
    if (!t || (t.poder !== 'rayo' && t.poder !== 'gigante') || b.z > 1.9) return;
    const radio = t.poder === 'gigante' ? 1.4 : 0.9;
    if (!b.golpeados) b.golpeados = new Set();
    for (const j of enCancha(partido)) {
        if (j.eq === t.eq || j.rol === 'portero' || b.golpeados.has(j.i) || dist(j, b) > radio) continue;
        b.golpeados.add(j.i);
        b.intentos.add(j.i);
        golpearConPoder(partido, j, t.poder);
        if (t.poder === 'gigante') { b.vx *= 0.92; b.vy *= 0.92; }
    }
}

function revisarAtajada(partido) {
    const b = partido.balon;
    const t = b.tiro;
    if (t.rodado) return;
    const g = partido.jugadores.find(o => o.eq !== t.eq && o.rol === 'portero');
    // Por encima de sus manos (vaselina) no la alcanza
    if (b.z > 1.9 + (g.estirada > 0 ? 0.35 : 0)) return;
    const dif = difDe(partido, g);
    const guante = defensaActiva(partido.defensa[g.eq], 'guante');
    const alcance = 0.95 + g.s.porteria / 99 * 0.75 + dif.reflejos * 0.45 + (g.estirada > 0 ? 0.7 : 0) + (guante ? GUANTE.alcance : 0);
    if (dist(b, g) > alcance || g.aturdido > 0) return;
    t.rodado = true;
    if (!t.aPuerta) return;
    const vel = Math.hypot(b.vx, b.vy);
    const extra = (t.poder ? PODERES[t.poder].atajada : 0) + (t.meteoro ? -0.4 : 0);
    const prob = limitar(0.5 + dif.reflejos * 0.42 + (g.s.porteria - 60) / 240 - (vel - 22) / 38 + extra + (g.estirada > 0 ? 0.08 : 0) + (guante ? GUANTE.atajada : 0), 0.1, 0.97);
    if (partido.rnd() >= prob) return;
    partido.stats.tirosPuerta[t.eq]++;
    resultadoTiro(partido, t, 'atajada');
    const tirador = partido.jugadores[t.de];
    anotarEq(partido, t.eq, 'tiroPuerta', tirador);
    extrasTiro(partido, t, tirador);
    anotarEq(partido, g.eq, 'parada', g);
    cargar(partido, g.eq, 'atajada');
    registrar(partido, g, 'atajadas');
    emitir(partido, { tipo: 'sonido', nombre: 'atajada' });
    jugada(partido, 'atajada', g, { tirador: tirador.nombre });
    if (t.poder === 'canon' || t.poder === 'hielo' || t.poder === 'rayo' || t.poder === 'gigante') {
        // El cañonazo y el gigante lo tumban, el congelador lo congela y el rayo lo electrocuta:
        // el balón sale rebotado
        if (t.poder === 'canon') g.aturdido = 0.9;
        else golpearConPoder(partido, g, t.poder);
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
    // El Coloso alcanza más lejos; dentro del humo del rival no se ve el balón
    const coloso = (j) => (conSuper(partido.super[j.eq], j.i, 'coloso') ? 0.8 : 0);
    const cerca = enCancha(partido)
        .filter(j => j.enfriamiento <= 0 && j.aturdido <= 0 && !b.intentos.has(j.i) && !enHumo(partido.super[j.eq ? 0 : 1], j))
        .map(j => ({ j, d: dist(j, b) }))
        .filter(o => o.d < coloso(o.j) + (o.j.barrera && b.tipo === 'tiro' ? 0.6
            : o.j.rol === 'portero' || (b.tipo === 'pase' && b.destino === o.j.i) ? RADIO_CONTROL + 0.4 : RADIO_CONTROL))
        .sort((p, q) => p.d - q.d);
    for (const { j } of cerca) {
        if (b.tipo === 'tiro') {
            if (j.eq === b.tiro.eq) continue;
            if (j.rol === 'portero' && !b.tiro.rodado) continue;
            b.intentos.add(j.i);
            const bloquea = j.barrera ? 0.75 : coloso(j) ? 0.9 : 0.4 + j.s.defensa / 400;
            if (j.rol !== 'portero' && partido.rnd() < bloquea) {
                // Bloqueo con el cuerpo
                const a = Math.atan2(b.vy, b.vx) + Math.PI + gauss(partido.rnd) * 0.9;
                const v = rapidez * 0.35;
                b.vx = Math.cos(a) * v; b.vy = Math.sin(a) * v; b.vz = 2;
                const poder = b.tiro.poder;
                resultadoTiro(partido, b.tiro, 'bloqueado');
                b.tipo = null; b.fuego = false; b.ultimo = j.i;
                anotarEq(partido, j.eq, 'intercepcion', j);
                emitir(partido, { tipo: 'sonido', nombre: 'robo' });
                jugada(partido, j.barrera ? 'barrera' : 'bloqueo', j);
                if (poder === 'hielo') golpearConPoder(partido, j, 'hielo');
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
            cargar(partido, j.eq, 'intercepcion');
            anotarEq(partido, origen.eq, 'paseCortado', origen);
            jugada(partido, 'intercepcion', j);
        }
    } else if (j.rol === 'portero' && enArea(j.eq, j) && presionEn(partido, j.eq, j) < 4) {
        anotarEq(partido, j.eq, 'despeje', j);
    }
    const pared = b.tipo === 'pase' && b.pared != null && b.destino === j.i ? partido.jugadores[b.pared] : null;
    darBalon(partido, j);
    j.recibir = 0;
    if (pared && !(pared.fuera > 0)) {
        // Pared (1-2): se la regresa de primera al hueco, adelante del que la pidió
        j.enfriamiento = 0;
        ejecutarPaseHueco(partido, j, pared, { x: 0, y: sentido(j.eq) });
        jugada(partido, 'pared', j, { receptor: pared.nombre });
        anotarEq(partido, j.eq, 'pared', j);
    }
}

function paseCompleto(partido, o, r, desde, hueco = false, humano = false) {
    partido.ultimoPase = { de: o.i, a: r.i, t: partido.tiempo, eq: o.eq };
    partido.stats.pases[o.eq]++;
    cargar(partido, o.eq, hueco ? 'paseHueco' : 'pase');
    // Racha de pases («toque, toque»): cada RACHA_PASES seguidos sin perderla, extra de súper y puntos
    const racha = partido.racha.eq === o.eq ? partido.racha : (partido.racha = { eq: o.eq, n: 0 });
    racha.n++;
    if (racha.n % RACHA_PASES === 0) {
        cargar(partido, o.eq, 'racha');
        anotarEq(partido, o.eq, 'rachaPases', r);
        emitir(partido, { tipo: 'racha', eq: o.eq, n: racha.n });
        jugada(partido, 'racha', o, { n: racha.n });
    }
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
    if (tiro.meteoro) return 'meteoro';
    if (tiro.cabeza) return 'cabeza';
    if (tiro.vaselina) return 'vaselina';
    if (tiro.poder) return tiro.poder;
    if (tiro.distancia > 14) return 'lejos';
    return null;
}

function gol(partido, eq) {
    const b = partido.balon;
    partido.goles[eq] += partido.loco?.efectos.gol || 1;
    partido.ultimoGol = eq;
    const autor = b.ultimo !== null ? partido.jugadores[b.ultimo] : null;
    const tiro = b.tipo === 'tiro' ? b.tiro : null;
    const autogol = !!autor && autor.eq !== eq;
    const forma = autogol ? null : formaDelGol(tiro, autor);
    if (tiro && !tiro.rodado) partido.stats.tirosPuerta[tiro.eq]++;
    if (tiro && tiro.mapa !== undefined && partido.mapaTiros[tiro.mapa]) partido.mapaTiros[tiro.mapa].r = 'gol';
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
    if (autor && !autogol) {
        registrar(partido, autor, 'goles');
        const up = partido.ultimoPase;
        if (up && up.eq === autor.eq && up.a === autor.i && up.de !== autor.i && partido.tiempo - up.t < 6) registrar(partido, partido.jugadores[up.de], 'asistencias');
    }
    partido.autorGol = autor && !autogol ? autor.i : null;
    for (const j of partido.jugadores) {
        j.celebra = j.eq === eq && !(j.fuera > 0) ? 1 : 0;
        j.barrera = false;
        if (j.celebra && j !== autor) { const a = partido.rnd() * Math.PI * 2; j.vx = Math.cos(a) * 3; j.vy = Math.sin(a) * 3; }
    }
    b.dueno = null; b.tipo = null; b.fuego = false; b.efecto = null; b.centro = false; b.hueco = false;
    partido.cargaTiro = partido.cargaPase = partido.cargaTiro2 = partido.cargaPase2 = null;
    partido.cargaDef = partido.cargaDef2 = null;
    for (const d of partido.defensa) d.t = 0;
    for (const s of partido.super) s.t = 0;
    for (const j of partido.jugadores) j.barridaGigante = false;
    cargar(partido, eq ? 0 : 1, 'golRecibido');
    partido.objetivoPase = partido.objetivoPase2 = null;
    partido.mira = partido.mira2 = null;
    partido.sprint = partido.sprint2 = false;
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

// ── Juego gacha (gacha/combate.js): energía, jugadas de 1/2/3 puntos, furia y estados ──
// Solo si el partido se creó con `gacha` (Copa del juego gacha). El torneo nunca entra aquí.

function prepararGacha(partido, { energiaInicial = 3, nivelCuenta = 40, turnos = true } = {}) {
    partido.gacha = {
        nivel: nivelCuenta,    // candados de la cuenta (fase 3); valen para los dos equipos
        usadas: [0, 0],        // jugadas usadas por equipo (misiones y eventos)
        goles: [0, 0],         // para la furia por gol
        visto: 0,              // eventos ya revisados (energía por robo o atajada)
        energia: [nuevaEnergia(energiaInicial), nuevaEnergia()],
        ia: [1, 1],            // segundos para que la máquina vuelva a pensar en una jugada
        tiro: null,            // datos de la jugada de tiro que se está haciendo
        seguro: false,         // pase de jugada (sin error)
        turnos,                // balón por turnos y reloj de tiro
        turno: [-1, -1],       // a quién le tocó el balón la última vez (por equipo)
        tiroEq: null,          // equipo del tiro que va en el aire
        cambio: 0,             // segundos para dar el balón al otro equipo
        cambioA: null,
        reloj: 0,              // segundos que lleva el equipo con el balón sin tirar
        relojEq: null,
        lesiones: [],          // { eq, id, nombre } de los que salieron lesionados
        balonazos: [0, 0],     // balonazos que recibió cada equipo
    };
    for (const j of partido.jugadores) {
        j.ef = nuevosEstados();
        j.furia = 0;
        j.estilo = j.s.estilo || estiloDe(j.s);
        j.cb = { ...(j.s.combate || statsCombate(j.s)) };
        j.kit = j.s.kit || { jugadas: [1, 1, 1], super: 1 };
        j.mvp = j.s.mvp || null;   // MVP de evento: su súper es un poder MVP (poderMvp)
        // Candados: sin crítico antes del nivel 6; sin acierto/resistencia de efectos antes del 9
        if (!desbloqueado(nivelCuenta, 'critico')) j.cb.critico = 0;
        if (!desbloqueado(nivelCuenta, 'precisionEfectos')) { j.cb.precision = 50; j.cb.resistencia = 50; }
        j.aguante = j.s.lesionado ? LESION.lesionado : LESION.aguante;
        j.lesionado = false;
    }
}

/** Jugador de campo de `eq` al que le toca el balón ahora (avanza la rotación). */
function quienTiene(partido, eq) {
    const g = partido.gacha;
    const campo = enCancha(partido).filter(j => j.eq === eq && j.rol !== 'portero').sort((a, c) => a.slot - c.slot);
    if (!campo.length) return null;
    g.turno[eq] = siguienteTurno(g.turno[eq], campo.length);
    return campo[g.turno[eq]];
}

/** Da el balón por turno al equipo `eq`: al siguiente de la rotación, donde esté parado. */
function darTurno(partido, eq) {
    const j = quienTiene(partido, eq);
    if (!j) return;
    const b = partido.balon;
    Object.assign(b, { vx: 0, vy: 0, vz: 0, tipo: null, intentos: new Set() });
    darBalon(partido, j);
    j.tDecision = 0.15;
    j.enfriamiento = 0.25;
    // Los rivales se abren un poco para que no se la quiten al instante
    for (const o of enCancha(partido)) if (o.eq !== eq) o.enfriamientoEntrada = Math.max(o.enfriamientoEntrada, 0.7);
    partido.gacha.reloj = 0; partido.gacha.relojEq = eq;
    emitir(partido, { tipo: 'turnoGacha', eq, i: j.i, nombre: j.nombre, x: j.x, y: j.y });
}

/** Balonazo: un tiro rápido le pega a un jugador de campo rival: le quita aguante y el balón rebota. */
function balonazos(partido) {
    const b = partido.balon, t = b.tiro;
    if (!t || b.z > 1.9 || t.poder === 'rayo' || t.poder === 'gigante') return;
    const vel = Math.hypot(b.vx, b.vy);
    if (vel < LESION.velMinima) return;
    if (!b.golpeados) b.golpeados = new Set();
    for (const j of enCancha(partido)) {
        if (j.eq === t.eq || j.rol === 'portero' || b.golpeados.has(j.i) || dist(j, b) > 0.7) continue;
        b.golpeados.add(j.i);
        const g = partido.gacha;
        g.balonazos[j.eq]++;
        resultadoTiro(partido, t, 'bloqueado');
        // El balón rebota en él
        b.vx = -b.vx * 0.35 + (partido.rnd() - 0.5) * 5; b.vy = -b.vy * 0.35; b.vz = 2.5;
        b.tipo = null; b.fuego = false; b.efecto = null; b.ultimo = j.i;
        emitir(partido, { tipo: 'sonido', nombre: 'atajada' });
        if (blindado(partido, j)) { avisoEstado(partido, j, '¡Escudo!', 1); return; }
        const dano = danoBalonazo(vel, j.cb.resistencia, partido.rnd());
        const quedan = enCancha(partido).filter(o => o.eq === j.eq && o.rol !== 'portero').length;
        j.aguante = Math.max(quedan > 2 ? 0 : 1, j.aguante - dano);
        j.aturdido = Math.max(j.aturdido, 0.5); j.barrida = 0; j.recibir = 0;
        emitir(partido, { tipo: 'balonazo', eq: j.eq, i: j.i, dano, aguante: j.aguante, x: j.x, y: j.y });
        avisoEstado(partido, j, `Balonazo −${dano}`, -1);
        if (j.aguante <= 0) {
            j.lesionado = true;
            j.fuera = 1e6;      // fuera el resto del partido (a la banca)
            j.controlado = false;
            g.lesiones.push({ eq: j.eq, id: j.s.id, nombre: j.nombre });
            emitir(partido, { tipo: 'lesion', eq: j.eq, i: j.i, id: j.s.id, nombre: j.nombre, x: j.x, y: j.y });
            emitir(partido, { tipo: 'texto', texto: `¡${j.eq === 0 ? '' : 'Rival '}${j.nombre.split(' ')[0]} lesionado!` });
            if (partido.controlado === j.i) elegirControlado(partido, true, 0);
        }
        return;
    }
}

/** Turnos y reloj de tiro (cada paso del gacha, en juego). */
function tickTurnos(partido, dt) {
    const g = partido.gacha, b = partido.balon;
    if (!g.turnos || partido.fase !== 'juego') { g.tiroEq = null; g.cambio = 0; return; }
    if (b.tipo === 'tiro' && b.tiro) { g.tiroEq = b.tiro.eq; g.cambio = 0; g.reloj = 0; return; }
    // El tiro terminó (atajada, rebote, balonazo o se frenó): en un momento el balón es del otro equipo
    if (g.tiroEq !== null) { g.cambioA = 1 - g.tiroEq; g.cambio = TURNOS.cambio; g.tiroEq = null; }
    if (g.cambio > 0) {
        if ((g.cambio -= dt) <= 0) { g.cambio = 0; darTurno(partido, g.cambioA); }
        return;
    }
    // Reloj de tiro
    const dueno = b.dueno !== null ? partido.jugadores[b.dueno] : null;
    if (!dueno) return;
    if (g.relojEq !== dueno.eq) { g.relojEq = dueno.eq; g.reloj = 0; }
    g.reloj += dt;
    if (dueno.rol === 'portero') {
        // El portero no se queda con él: lo sueltan al de campo que sigue
        if (g.reloj > 1.2) darTurno(partido, dueno.eq);
        return;
    }
    const limite = esHumano(partido, dueno) ? TURNOS.relojPersona : TURNOS.relojMaquina;
    if (g.reloj >= limite && dueno.enfriamiento <= 0 && !(dueno.aturdido > 0)) {
        g.reloj = 0;
        avisoEstado(partido, dueno, '¡Tiro!', 1);
        ejecutarTiro(partido, dueno, apuntarTiro(partido, dueno), 0.7 + partido.rnd() * 0.25);
    }
}

/** Reloj de tiro que le queda al equipo con el balón (0..1), para el HUD. */
export function relojTiro(partido) {
    const g = partido.gacha, b = partido.balon;
    if (!g?.turnos || b.dueno === null) return null;
    const d = partido.jugadores[b.dueno];
    if (d.rol === 'portero') return null;
    const limite = esHumano(partido, d) ? TURNOS.relojPersona : TURNOS.relojMaquina;
    return { eq: d.eq, resta: Math.max(0, 1 - g.reloj / limite) };
}

/** Aviso flotante sobre un jugador (estado puesto, escudo, crítico…). `valor` > 0 verde, < 0 rojo. */
function avisoEstado(partido, j, texto, valor) {
    emitir(partido, { tipo: 'estadoGacha', texto, valor, i: j.i, eq: j.eq, x: j.x, y: j.y });
}

/** ¿Puede usar su súper? Furia llena, sin silencio y sin otro súper de su equipo corriendo. */
function superGachaListo(partido, j) {
    return !!j && furiaLista(j) && !tiene(j.ef, 'silencio') && !(partido.super?.[j.eq]?.t > 0);
}

/**
 * Poder MVP (gacha/mvp.js → PODERES_MVP): hace en orden los bloques `efectos` del poder, que juntan los
 * súper que el motor ya sabe hacer (meteoro, muralla, coloso, tornado…) con estados del gacha. Con varios
 * poderes, cada súper usa el siguiente.
 */
function poderMvp(partido, j, s) {
    const poder = poderEnTurno(j.mvp, s.usados);
    const datos = PODERES_MVP[poder] || PODERES_MVP.remate_dorado;
    const b = partido.balon, g = partido.gacha;
    const rivales = () => enCancha(partido).filter(o => o.eq !== j.eq);
    const equipo = () => enCancha(partido).filter(o => o.eq === j.eq);
    const visual = SUPER[datos.visual] ? datos.visual : 'meteoro';
    Object.assign(s, { carga: 0, poder: visual, t: SUPER[visual].duracion, autor: j.i, x: j.x, y: j.y, usados: s.usados + 1 });
    registrar(partido, j, 'supers');
    const evento = { tipo: 'super', poder: visual, mvp: poder, eq: j.eq, nombre: j.nombre, i: j.i, x: j.x, y: j.y };

    /** Rivales a los que les toca: 'campo', 'todos', 'portero', 'cercano', 'dueno' o un radio en metros. */
    const blancos = (a = 'campo') => {
        const r = rivales();
        if (typeof a === 'number') return r.filter(o => dist(o, j) <= a);
        if (a === 'todos') return r;
        if (a === 'portero') return r.filter(o => o.rol === 'portero');
        if (a === 'dueno') { const d = duenoRival(partido, j); return d ? [d] : []; }
        const campo = r.filter(o => o.rol !== 'portero');
        if (a === 'cercano') return campo.length ? [campo.reduce((m, o) => (dist(o, j) < dist(m, j) ? o : m))] : [];
        return campo;
    };
    const malo = (o, estado, seg) => {
        if (blindado(partido, o) || ponerEstado(o.ef, estado, { segundos: seg }) !== 'puesto') return;
        if (estado === 'aturdido') { o.aturdido = Math.max(o.aturdido, seg); o.barrida = 0; o.recibir = 0; soltarBalon(partido, o); }
        if (estado === 'congelado') {
            o.congelado = Math.max(o.congelado || 0, seg); o.aturdido = Math.max(o.aturdido, seg); o.barrida = 0; o.recibir = 0; o.estirada = 0;
            soltarBalon(partido, o);
            emitir(partido, { tipo: 'efecto', efecto: 'congelar', i: o.i, x: o.x, y: o.y });
        }
        if (estado === 'paralisis') { o.electrocutado = Math.max(o.electrocutado || 0, seg); soltarBalon(partido, o); emitir(partido, { tipo: 'efecto', efecto: 'electrocutar', i: o.i, x: o.x, y: o.y }); }
    };
    const quedarseBalon = () => {
        const d = duenoRival(partido, j);
        if (d && !blindado(partido, d)) {
            const p = dentro({ x: d.x, y: d.y + sentido(j.eq) * 0.9 });
            j.x = p.x; j.y = p.y;
            soltarBalon(partido, d);
        }
        if (b.dueno === null || partido.jugadores[b.dueno]?.eq !== j.eq) darBalon(partido, j);
    };

    for (const e of datos.efectos) {
        if (e.t === 'malo') { for (const o of blancos(e.a)) malo(o, e.estado, e.seg); }
        else if (e.t === 'tumbar') { for (const o of blancos(e.a)) { if (o.rol !== 'portero') tumbar(partido, o, j, e.seg, e.empuje ?? 7); } }
        else if (e.t === 'bueno') {
            const lista = e.a === 'equipo' ? equipo() : e.a === 'portero' ? equipo().filter(o => o.rol === 'portero') : [j];
            for (const o of lista) ponerEstado(o.ef, e.estado, { segundos: e.seg ?? null });
        } else if (e.t === 'super' && SUPER[e.poder]) {
            Object.assign(s, { poder: e.poder, t: e.seg ?? SUPER[e.poder].duracion, x: j.x, y: j.y });
            if (e.poder === 'turbo') j.energia = 1;
        } else if (e.t === 'robar') quedarseBalon();
        else if (e.t === 'arco') {
            const p = dentro({ x: ANCHO / 2 + (partido.rnd() - 0.5) * 3, y: yArcoRival(j.eq) - sentido(j.eq) * 5 });
            j.x = p.x; j.y = p.y; j.vx = j.vy = 0; j.aturdido = 0; j.congelado = 0;
            Object.assign(evento, { x2: p.x, y2: p.y });
        } else if (e.t === 'meteoro' && b.dueno === j.i) {
            if (e.portero) for (const o of blancos('portero')) if (!blindado(partido, o)) o.aturdido = Math.max(o.aturdido, e.portero);
            tiroMeteoro(partido, j);
        } else if (e.t === 'energia' && g.energia?.[j.eq]) g.energia[j.eq].valor = Math.min(ENERGIA_MAXIMA, g.energia[j.eq].valor + e.n);
        else if (e.t === 'furia') { for (const o of equipo()) if (o !== j && o.rol !== 'portero') o.furia = Math.min(100, (o.furia || 0) + e.n); }
        else if (e.t === 'quitarFuria') { for (const o of rivales()) o.furia = 0; }
        else if (e.t === 'quitarEnergia' && g.energia?.[j.eq ? 0 : 1]) g.energia[j.eq ? 0 : 1].valor = 0;
        else if (e.t === 'limpiar') { for (const o of equipo()) { limpiarEstados(o.ef); o.aturdido = 0; o.congelado = 0; o.electrocutado = 0; } }
        else if (e.t === 'curar') { for (const o of equipo()) if (!o.lesionado) o.aguante = Math.min(LESION.aguante, (o.aguante || 0) + e.n); }
    }
    avisoEstado(partido, j, `¡${datos.nombre}!`, 1);
    emitir(partido, evento);
    emitir(partido, { tipo: 'sonido', nombre: 'super' });
    if (j.eq === 0 || partido.humanos[j.eq]) emitir(partido, { tipo: 'vibrar', ms: 140 });
    jugada(partido, `super_${visual}`, j);
    return true;
}

/** Suelta el balón si lo trae `o` (lo deja rodando cerca). */
function soltarBalon(partido, o) {
    const b = partido.balon;
    if (b.dueno !== o.i) return;
    const a = normalizar(o.dir.x || 0.01, o.dir.y);
    b.dueno = null; b.tipo = null; b.efecto = null; b.fuego = false; b.ultimo = o.i; b.meteoro = false;
    b.vx = -a.x * 3; b.vy = -a.y * 3; b.vz = 1.5; b.intentos = new Set([o.i]);
}

/**
 * `de` intenta ponerle a `o` un estado malo (precisión contra resistencia; puede ser crítico). `factor`
 * alarga la duración (nivel de la habilidad y potencial). Si la cuenta aún no tiene ese estado, es un
 * derribo (lo único abierto desde el nivel 1).
 */
function estadoMalo(partido, de, o, nombre, factor = 1) {
    if (!estadoAbierto(partido.gacha.nivel, nombre)) {
        if (blindado(partido, o)) return 'inmune';
        o.aturdido = Math.max(o.aturdido, 0.6); o.barrida = 0; o.recibir = 0; soltarBalon(partido, o);
        avisoEstado(partido, o, 'Derribo', -1);
        return 'puesto';
    }
    const critico = partido.rnd() < de.cb.critico;
    const r = ponerEstado(o.ef, nombre, { prob: probEfecto(de.cb.precision, o.cb.resistencia), azar: partido.rnd(), critico, segundos: ESTADOS[nombre].segundos * factor });
    if (r === 'escudo') return avisoEstado(partido, o, '¡Escudo!', 1), r;
    if (r === 'inmune') return avisoEstado(partido, o, 'Inmune', 1), r;
    if (r === 'resistio') return avisoEstado(partido, o, 'Resistió', 1), r;
    const seg = o.ef[nombre];
    // Los que paran al jugador usan lo que el motor ya sabe dibujar (caído, congelado, electrocutado)
    if (nombre === 'aturdido') { o.aturdido = Math.max(o.aturdido, seg); o.barrida = 0; o.recibir = 0; soltarBalon(partido, o); }
    if (nombre === 'congelado') { o.congelado = Math.max(o.congelado, seg); o.aturdido = Math.max(o.aturdido, seg); soltarBalon(partido, o); emitir(partido, { tipo: 'efecto', efecto: 'congelar', i: o.i, x: o.x, y: o.y }); }
    if (nombre === 'paralisis') { o.electrocutado = Math.max(o.electrocutado || 0, seg); emitir(partido, { tipo: 'efecto', efecto: 'electrocutar', i: o.i, x: o.x, y: o.y }); }
    avisoEstado(partido, o, `${critico ? '¡Crítico! ' : ''}${ESTADOS[nombre].nombre}`, -1);
    return r;
}

/** Las 3 jugadas que ve `j` ahora (cambian si trae o no el balón). */
export function jugadasActuales(partido, j) {
    if (!partido.gacha || !j) return [];
    return jugadasDe(j.estilo, partido.balon.dueno === j.i);
}

/** El rival que trae el balón (o null). */
function duenoRival(partido, j) {
    const b = partido.balon;
    const d = b.dueno !== null ? partido.jugadores[b.dueno] : null;
    return d && d.eq !== j.eq ? d : null;
}

/** ¿Se puede usar la jugada `k` (0..2) de `j` ahora? Regresa '' si sí o el motivo si no. */
export function motivoJugada(partido, j, k) {
    const g = partido.gacha;
    if (!g || !j) return 'sin gacha';
    const jug = jugadasActuales(partido, j)[k];
    if (!jug) return 'sin jugada';
    if (jug.costo === 3 && !desbloqueado(g.nivel, 'jugada3')) return 'bloqueada';
    if (partido.fase !== 'juego') return 'espera';
    if (j.fuera > 0 || j.rol === 'portero') return 'fuera';
    if (tiene(j.ef, 'silencio')) return 'silencio';
    if (g.energia[j.eq].valor < jug.costo) return 'energia';
    if (j.aturdido > 0 && jug.tipo !== 'impulso') return 'aturdido';
    const dueno = duenoRival(partido, j);
    if (jug.tipo === 'robo' && (!dueno || dist(j, dueno) > jug.alcance || (dueno.rol === 'portero' && enArea(dueno.eq, dueno)))) return 'lejos';
    if (jug.tipo === 'barrida' && j.enfriamientoEntrada > 0) return 'espera';
    return '';
}

/** Usa la jugada `k` (0..2) de `j`: gasta la energía, suma furia y la hace. Regresa si se hizo. */
export function usarJugada(partido, j, k) {
    if (motivoJugada(partido, j, k)) return false;
    const g = partido.gacha;
    const jug = jugadasActuales(partido, j)[k];
    gastarEnergia(g.energia[j.eq], jug.costo);
    g.usadas[j.eq]++;
    if (sumarFuria(j, { costo: jug.costo }) && (j.eq === 0 || partido.humanos[j.eq])) emitir(partido, { tipo: 'superListo', eq: j.eq });
    emitir(partido, { tipo: 'jugadaGacha', nombre: jug.nombre, costo: jug.costo, eq: j.eq, jugador: j.nombre, x: j.x, y: j.y });
    if (j.eq === 0) emitir(partido, { tipo: 'vibrar', ms: 15 + jug.costo * 10 });
    hacerJugada(partido, j, jug, j.kit?.jugadas?.[k] || 1);
    return true;
}

/** Hace la jugada. `f` = factor del kit (nivel de la habilidad y potencial): alarga efectos y da fuerza. */
function hacerJugada(partido, j, jug, f = 1) {
    const g = partido.gacha;
    const b = partido.balon;
    const rivales = enCancha(partido).filter(o => o.eq !== j.eq && o.rol !== 'portero');
    const dueno = duenoRival(partido, j);
    const abierto = (n) => estadoAbierto(g.nivel, n);
    const bueno = (o, n, segundos = null) => { if (abierto(n)) ponerEstado(o.ef, n, { segundos: (segundos ?? ESTADOS[n].segundos) * f }); };
    const buenos = (lista, nombres, segundos = null) => {
        for (const o of lista) for (const n of nombres || []) bueno(o, n, segundos);
    };
    switch (jug.tipo) {
        case 'tiro': {
            if (b.dueno !== j.i) return;
            g.tiro = { vel: 1 + ((jug.vel || 1) - 1) * f, seguro: !!jug.seguro };
            ejecutarTiro(partido, j, apuntarTiro(partido, j), jug.potencia || 0.9);
            g.tiro = null;
            if (jug.estadoPortero) {
                const portero = partido.jugadores.find(o => o.eq !== j.eq && o.rol === 'portero');
                if (portero && estadoMalo(partido, j, portero, jug.estadoPortero, f) === 'puesto') portero.reaccion += jug.estadoPortero === 'mareo' ? 0.22 : 0.12;
            }
            emitir(partido, { tipo: 'sonido', nombre: 'tiroFuego' });
            return;
        }
        case 'pase': {
            if (b.dueno !== j.i) return;
            const companeros = enCancha(partido).filter(o => o.eq === j.eq && o !== j && o.rol !== 'portero' && !(o.electrocutado > 0));
            if (!companeros.length) return;
            const adelante = (o) => avance(j.eq, j, o);
            const c = jug.largo
                ? companeros.reduce((m, o) => (adelante(o) > adelante(m) ? o : m))
                : mejorPase(partido, j, j.dir) || companeros.reduce((m, o) => (presionEn(partido, o.eq, o) > presionEn(partido, m.eq, m) ? o : m));
            g.seguro = true;
            if (jug.hueco) ejecutarPaseHueco(partido, j, c, { x: 0, y: sentido(j.eq) });
            else ejecutarPase(partido, j, c);
            g.seguro = false;
            if (jug.acelera) bueno(c, 'acelerado', jug.acelera);
            return;
        }
        case 'impulso': {
            const lista = jug.equipo ? enCancha(partido).filter(o => o.eq === j.eq && o.rol !== 'portero') : [j];
            if (jug.limpiar && desbloqueado(g.nivel, 'limpiar')) for (const o of lista) limpiarEstados(o.ef);
            buenos(lista, jug.estados, jug.segundos ?? null);
            if (jug.escudo) bueno(j, 'escudo');
            j.energia = 1;
            // (sobre él ya sale el nombre de la jugada; el aviso es para los compañeros)
            for (const o of lista) if (o !== j) avisoEstado(partido, o, ESTADOS[jug.estados?.[0]]?.nombre || jug.nombre, 1);
            return;
        }
        case 'regate': {
            const cerca = rivales.filter(o => dist(o, j) <= jug.radio).sort((p, q) => dist(p, j) - dist(q, j));
            for (const o of jug.uno ? cerca.slice(0, 1) : cerca) estadoMalo(partido, j, o, jug.estado, f);
            buenos([j], jug.estados);
            bueno(j, 'acelerado', 1.2);
            return;
        }
        case 'presion': {
            bueno(j, 'acelerado', 2);
            j.energia = 1;
            if (dueno && dist(dueno, j) <= jug.radio) estadoMalo(partido, j, dueno, jug.estado, f);
            return;
        }
        case 'barrida': {
            const meta = dueno || b;
            barrerse(partido, j, { x: meta.x - j.x || 0.01, y: meta.y - j.y });
            j.barridaLimpia = partido.tiempo + 0.7;
            return;
        }
        case 'robo': {
            if (!dueno) return;
            // Se pega al que trae el balón (entre él y su portería) y se lo quita si no lo protege nada
            const haciaMiArco = normalizar(centroArcoRival(j.eq ? 0 : 1).x - dueno.x, centroArcoRival(j.eq ? 0 : 1).y - dueno.y);
            const p = dentro({ x: dueno.x + haciaMiArco.x * 0.9, y: dueno.y + haciaMiArco.y * 0.9 });
            j.x = p.x; j.y = p.y; j.vx = j.vy = 0; j.aturdido = 0;
            emitir(partido, { tipo: 'polvo', x: j.x, y: j.y });
            if (blindado(partido, dueno) || aguantaEntrada(dueno.ef)) {
                avisoEstado(partido, dueno, '¡Escudo!', 1);
                j.aturdido = Math.max(j.aturdido, 0.4);
                return;
            }
            darBalon(partido, j);
            estadoMalo(partido, j, dueno, 'aturdido', f);
            dueno.enfriamiento = 0.8;
            anotarEq(partido, j.eq, 'robo', j);
            registrar(partido, j, 'robos');
            emitir(partido, { tipo: 'sonido', nombre: 'robo' });
            jugada(partido, 'robo', j);
            return;
        }
        case 'area': {
            for (const o of rivales.filter(o => dist(o, j) <= jug.radio)) for (const n of jug.estados) estadoMalo(partido, j, o, n, f);
            if (dueno && jug.dueno && dist(dueno, j) <= jug.radioDueno) estadoMalo(partido, j, dueno, jug.dueno, f);
            emitir(partido, { tipo: 'polvo', x: j.x, y: j.y });
            return;
        }
        case 'portero': {
            const portero = partido.jugadores.find(o => o.eq === j.eq && o.rol === 'portero');
            if (portero && abierto('atento')) { bueno(portero, 'atento'); avisoEstado(partido, portero, 'Atento', 1); }
            else if (portero) { portero.reaccion = Math.max(0, portero.reaccion - 0.1); avisoEstado(partido, portero, 'Concentrado', 1); }
            return;
        }
        default:
    }
}

/** Cada paso del gacha: energía, estados, furia, la jugada que pidió la persona y las de la máquina. */
function tickGacha(partido, dt, entrada = {}) {
    const g = partido.gacha;
    g.energia.forEach(e => tickEnergia(e, dt));
    // Furia por gol (nivel 6): +30 a los del equipo que anotó
    for (const eq of [0, 1]) {
        if (partido.goles[eq] > g.goles[eq] && desbloqueado(g.nivel, 'furiaEvento')) {
            for (const j of partido.jugadores) if (j.eq === eq && j.rol !== 'portero') sumarFuria(j, { segundos: 30 / 1.6 });
        }
        g.goles[eq] = partido.goles[eq];
    }
    // Energía por acción (nivel 8): +1 por robo limpio o atajada
    if (partido.eventos.length < g.visto) g.visto = 0;
    if (desbloqueado(g.nivel, 'energiaAccion')) {
        for (let i = g.visto; i < partido.eventos.length; i++) {
            const e = partido.eventos[i];
            if (e.tipo === 'jugada' && (e.clave === 'robo' || e.clave === 'atajada') && e.eq !== null) {
                const en = g.energia[e.eq];
                en.valor = Math.min(10, en.valor + 1);
            }
        }
    }
    g.visto = partido.eventos.length;
    tickTurnos(partido, dt);
    for (const j of partido.jugadores) {
        tickEstados(j.ef, dt);
        if (j.fuera > 0 || j.rol === 'portero') continue;
        if (j.aguante < LESION.aguante && !j.lesionado) j.aguante = Math.min(LESION.aguante, j.aguante + LESION.recupera * dt);
        if (sumarFuria(j, { segundos: dt * (MVP[j.mvp?.categoria]?.furia || 1) }) && j.eq === 0) emitir(partido, { tipo: 'superListo', eq: 0 });
    }
    if (entrada.jugada && !partido.autopiloto) usarJugada(partido, partido.jugadores[partido.controlado], entrada.jugada - 1);
    partido.humanos.forEach((h, eq) => { if (!h) jugadasMaquina(partido, eq, dt); });
}

/** La máquina usa sus jugadas: el que trae el balón (o el más cercano a él) elige una que le convenga. */
function jugadasMaquina(partido, eq, dt) {
    const g = partido.gacha;
    if ((g.ia[eq] -= dt) > 0 || partido.fase !== 'juego') return;
    const dif = partido.dif[eq];
    g.ia[eq] = 0.7 + partido.rnd() * (1.6 - dif.lectura);
    const b = partido.balon;
    const campo = enCancha(partido).filter(o => o.eq === eq && o.rol !== 'portero');
    if (!campo.length) return;
    const dueno = b.dueno !== null ? partido.jugadores[b.dueno] : null;
    const j = dueno && dueno.eq === eq && dueno.rol !== 'portero' ? dueno : campo.reduce((m, o) => (dist(o, b) < dist(m, b) ? o : m));
    const rival = duenoRival(partido, j);
    const sit = {
        dGol: dist(j, centroArcoRival(eq)),
        dDueno: rival ? dist(j, rival) : null,
        dMiArco: dist(b, centroArcoRival(eq ? 0 : 1)),
        rivalesCerca: enCancha(partido).filter(o => o.eq !== eq && dist(o, j) < 3).length,
    };
    const jugadas = jugadasActuales(partido, j);
    for (let k = 2; k >= 0; k--) {
        if (motivoJugada(partido, j, k) || !convieneJugada(jugadas[k], sit)) continue;
        if (partido.rnd() < 0.35 + 0.45 * dif.lectura) { usarJugada(partido, j, k); return; }
    }
}

export { PUNTOS };
