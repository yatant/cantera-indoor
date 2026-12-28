// Juego gacha: partido por turnos en la cancha completa (solo el gacha; el torneo sigue con motor.js).
// Cada equipo se queda en su mitad: el tuyo a la izquierda, el rival a la derecha. El balón va de un lado a
// otro por turnos: el equipo que lo tiene elige una acción (pase, tiro, jugada de 1/2/3 o súper) y el que
// defiende elige cómo defender (presión, bloque o portero). Cada equipo tiene N posesiones; si empatan,
// prórroga por rondas. Lógica pura y con azar fijo por semilla (pruebas en scripts/gacha.test.mjs); la pantalla es
// gacha/vistaTurnos.js.
import { jugadasDe, ENERGIA, FURIA, LESION, danoBalonazo, statsCombate } from './combate.js';
import { desbloqueado } from './progreso.js';
import { PODERES_MVP, poderEnTurno } from './mvp.js';
import { estiloDe } from './catalogo.js';
import { nuevoMarcadorPuntos, anotar } from '../puntos.js';
import { SUPER } from '../superpoderes.js';
import { JUGADAS_BEISBOL } from './deportes.js';

/** Medidas de la cancha (m): x de 0 (tu portería) a 40 (la del rival), y de 0 a 20. */
export const CANCHA = { largo: 40, ancho: 20, mitad: 20 };
/** Reglas del partido por turnos. */
export const TURNOS = {
    posesiones: 7,        // por equipo
    pasesMaximos: 3,      // por posesión; después hay que tirar
    extraMaxima: 6,       // rondas de prórroga antes de decidir por tiros a puerta
    furiaAccion: 14,      // furia al que hace la acción
    furiaEquipo: 5,       // furia al resto del equipo en cada acción propia
    furiaGolRecibido: 15,
};
/** Cómo defiende el equipo sin balón en esa posesión. */
export const DEFENSAS = {
    presion: { nombre: 'Presión', icono: 'fa-person-running', detalle: 'Más pases cortados' },
    bloque: { nombre: 'Bloque', icono: 'fa-shield-halved', detalle: 'Más tiros bloqueados' },
    portero: { nombre: 'Portero', icono: 'fa-hand', detalle: 'El portero ataja más' },
};

/**
 * Partido jugado por una persona (`manual`): el tiro y la atajada se deciden con pulso y lectura, no solo con dados.
 * - Tu tiro: eliges esquina (0 izquierda, 1 centro, 2 derecha) mientras corre un medidor; en el centro sale perfecto.
 *   El portero rival se carga hacia un lado y una pista lo delata (casi siempre dice la verdad).
 * - El tiro del rival: eliges a qué lado se lanza tu portero, también con pista.
 * - Cada posesión del rival trae un plan (tocar, tirar pronto o buscar la jugada) y cada defensa le gana a uno.
 * La máquina (AUTO y «Simular») no usa nada de esto: juega con los números de siempre.
 */
export const DUELO = Object.freeze({
    perfecto: 0.1, mal: -0.14, fueraMal: 0.1,       // potencia según el pulso y lo que se va afuera si sale mal
    adivino: 0.12, engano: -0.06,                    // el portero va al lado del tiro / al lado contrario
    pista: 0.72, pistaMenos: 0.05,                  // qué tan seguido la pista dice la verdad (menos con más inteligencia)
    anchoPerfecto: 0.13, anchoBien: 0.34,           // mitades del medidor (0 = centro, 1 = orilla)
});
/** Planes del rival en su posesión y la defensa que le gana a cada uno. */
export const PLANES = Object.freeze({
    toque: { nombre: 'Quiere tocar', icono: 'fa-arrows-spin', gana: 'presion', detalle: 'Va a dar 3 pases: la presión se los corta' },
    directo: { nombre: 'Busca el tiro', icono: 'fa-bullseye', gana: 'bloque', detalle: 'Va a tirar pronto: el bloque se le atraviesa' },
    jugada: { nombre: 'Prepara jugada', icono: 'fa-bolt', gana: 'portero', detalle: 'Trae jugada o súper: solo el portero la para' },
});
/** Lo que gana leer bien el plan: pases cortados, bloqueos, atajadas y energía. */
export const LECTURA = Object.freeze({ corte: 0.05, bloqueo: 0.14, ataja: 0.06, energia: 1 });
/** El tiro pronto del rival (plan «directo») sorprende: pega más fuerte si no le leíste el plan. */
export const SORPRESA = 0.22;
/** Contra una persona, el rival tira más fuerte con cada punto de inteligencia (compensa que se le puede leer el plan). */
export const ASTUCIA = 0.11;

/**
 * Efectos que cambian un partido (cartas de la Gira, gira.js). Uno por equipo; todos empiezan en cero, así que sin
 * cartas el partido es el de siempre.
 */
export const MODS_CERO = Object.freeze({
    tiro: 0, pase: 0, defensa: 0, porteria: 0, critico: 0, combo: 0, pases: 0, energia: 0, energiaTurno: 0, energiaGol: 0,
    furia: 0, furiaInicial: 0, barata: 0, remontada: 0, primero: 0, ultimo: 0, contra: 0, rebote: 0, muro: 0, pulso: 0, perfecto: 0,
    golazo: 0, golInicial: 0, ojo: 0,
});
/** Suma varios efectos en uno. */
export function sumarMods(...lista) {
    const m = { ...MODS_CERO };
    for (const x of lista) for (const [k, v] of Object.entries(x || {})) if (k in m && Number.isFinite(v)) m[k] = Math.round((m[k] + v) * 1000) / 1000;
    return m;
}

const limitar = (v, a, b) => Math.max(a, Math.min(b, v));
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

/** Azar con semilla (mulberry32): mismo partido con la misma semilla. */
export function azarTurnos(semilla) {
    let s = semilla >>> 0;
    return () => {
        s = (s + 0x6d2b79f5) >>> 0;
        let t = s;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

/** Lugares en su mitad: el portero en su área y los de campo en filas según la formación («2-1-2»). */
export function posiciones(n, formacion = '2-1-2', eq = 0) {
    const campo = n - 1;
    let filas = String(formacion).split('-').map(Number);
    if (filas.reduce((a, b) => a + b, 0) !== campo || filas.some(f => !(f > 0))) filas = campo >= 3 ? [Math.ceil(campo / 2), Math.floor(campo / 2)] : [campo];
    const lugares = [{ x: 1.6, y: CANCHA.ancho / 2 }];
    filas.forEach((cuantos, k) => {
        const x = filas.length === 1 ? 12 : 6 + (k * 11) / (filas.length - 1);
        for (let i = 0; i < cuantos; i++) lugares.push({ x, y: (CANCHA.ancho * (i + 1)) / (cuantos + 1) });
    });
    return eq === 0 ? lugares : lugares.map(p => ({ x: CANCHA.largo - p.x, y: CANCHA.ancho - p.y }));
}

/** Portero gigante de los jefes de la historia: el doble de grande y +10 % de atajar (hasta 93 %). */
export const PORTERO_GIGANTE = Object.freeze({ tamano: 2, ataja: 0.1, tope: 0.93 });

/**
 * Partido nuevo. `mios` y `rivales`: jugadores listos para el partido (el primero es el portero), como los
 * arma jugadorParaPartido. Regresa el estado (se cambia en el lugar con jugar / elegirDefensa).
 */
export function crearPartidoTurnos({ mios, rivales, formacion = '2-1-2', semilla = 1, energiaInicial = ENERGIA.inicial, nivelCuenta = 40, posesiones = TURNOS.posesiones, nivel = 3, ventaja = [1, 1], formacionRival = '2-1-2', manual = false, mods = null, deporte = 'futbol' }) {
    const rnd = azarTurnos(semilla);
    const m = [sumarMods(mods?.[0]), sumarMods(mods?.[1])];
    const armar = (lista, eq) => {
        const lugares = posiciones(lista.length, eq === 0 ? formacion : formacionRival, eq);
        return lista.map((s, i) => ({
            i, eq, id: s.id, nombre: s.nombre, s, portero: i === 0, ...lugares[i],
            estilo: s.estilo || estiloDe(s), cb: { ...(s.combate || statsCombate(s)) },
            kit: s.kit || { jugadas: [1, 1, 1], super: 1 }, mvp: s.mvp || null,
            furia: limitar(m[eq].furiaInicial, 0, FURIA.llena), supers: 0, aguante: s.lesionado ? LESION.lesionado : LESION.aguante, lesionado: false,
        }));
    };
    const p = {
        // Béisbol (deportes.js): los que ya se embasaron (el primero va más adelante), a quién le toca y cuántos batazos anotaron
        deporte, corredores: [], turnoBat: [0, 0], anotaciones: [0, 0],
        turnos: true, semilla: semilla >>> 0, rnd, rndDuelo: azarTurnos((semilla ^ 0x9e3779b9) >>> 0), manual: !!manual, mods: m, plan: null, duelo: null,
        pulso: { perfectos: 0, adivinadas: 0, lecturas: 0 }, tiros: [0, 0], nivelCuenta, nivelIa: limitar(nivel, 1, 5), posesionesPorEquipo: posesiones, ventaja: [...ventaja],
        equipos: [armar(mios, 0), armar(rivales, 1)],
        goles: [m[0].golInicial, m[1].golInicial], golesPor: {}, goleadores: [], posesiones: [0, 0], extra: 0, tirosPuerta: [0, 0],
        energia: [limitar(energiaInicial + m[0].energia, 0, ENERGIA.maxima), limitar(ENERGIA.inicial + m[1].energia, 0, ENERGIA.maxima)],
        usadas: [0, 0], lesiones: [], puntos: nuevoMarcadorPuntos(), eventos: [],
        eq: 0, portador: 0, pases: 0, combo: 0, ultimoPase: null, bono: null,
        defensa: null, defensaPendiente: true, fin: false, ganador: null,
    };
    p.portador = beis(p) ? alBat(p, 0) : saque(p, 0);
    return p;
}

const beis = (p) => p.deporte === 'beisbol';
/** Béisbol: el siguiente al bat (en orden, sin el jardinero central, los lesionados ni los que están en base). */
function alBat(p, eq) {
    const n = p.equipos[eq].length - 1;
    for (let k = 1; k <= n; k++) {
        const i = 1 + (p.turnoBat[eq] + k - 1) % n;
        if (!p.equipos[eq][i].lesionado && !p.corredores.includes(i)) { p.turnoBat[eq] = i; return i; }
    }
    return p.portador;
}

/** El que saca: el de campo sano más cerca del centro de su mitad. */
function saque(p, eq) {
    const sanos = p.equipos[eq].filter(j => !j.portero && !j.lesionado);
    const centro = { x: eq === 0 ? 12 : CANCHA.largo - 12, y: CANCHA.ancho / 2 };
    return (sanos.sort((a, b) => dist(a, centro) - dist(b, centro))[0] || p.equipos[eq][0]).i;
}

/** Pases que puede dar un equipo por posesión. */
export const pasesDe = (p, eq = p.eq) => TURNOS.pasesMaximos + p.mods[eq].pases;
/** Lo que suma cada pase seguido al tiro. */
export const comboDe = (p, eq = p.eq) => 0.08 + p.mods[eq].combo;

const portadorDe = (p) => p.equipos[p.eq][p.portador];
const rivalDe = (eq) => 1 - eq;
/** Distancia del jugador a la portería que ataca. */
const distanciaArco = (j) => (j.eq === 0 ? CANCHA.largo - j.x : j.x);

/** Nombre del súper del jugador (el poder MVP que le toca, si es MVP). */
export function nombreSuper(j) {
    if (j.mvp?.poderes?.length) return PODERES_MVP[poderEnTurno(j.mvp, j.supers)]?.nombre || 'Poder MVP';
    return SUPER[j.s.super]?.nombre || 'Súper';
}

/** Acciones que puede hacer ahora el equipo con balón, con `motivo` si no se puede. */
export function accionesDisponibles(p) {
    if (p.fin || p.defensaPendiente) return [];
    const j = portadorDe(p), eq = p.eq;
    const lista = [];
    const sinPases = p.pases >= pasesDe(p, eq) || (beis(p) && p.corredores.length >= 3) ? (beis(p) ? '¡Casa llena! Toca batazo' : `Ya diste ${pasesDe(p, eq)} pases: toca tirar`) : '';
    for (const o of p.equipos[eq]) {
        if (o.i === j.i || o.portero) continue;
        lista.push({ tipo: 'pase', a: o.i, nombre: o.nombre, motivo: sinPases || (o.lesionado ? 'Lesionado' : p.corredores.includes(o.i) ? 'Ya está en base' : '') });
    }
    lista.push({ tipo: 'tiro', motivo: j.portero ? 'El portero no tira: pásala' : '' });
    jugadasDe(j.estilo, true).forEach((ju, k) => {
        const costo = Math.max(1, k + 1 - p.mods[eq].barata);
        let motivo = '';
        if (j.portero) motivo = 'El portero no hace jugadas';
        else if (p.bono) motivo = `Ya usaste una jugada en esta ${beis(p) ? 'entrada' : 'posesión'}`;
        else if (k === 2 && eq === 0 && !desbloqueado(p.nivelCuenta, 'jugada3')) motivo = 'Se desbloquea en nivel 3';
        else if (p.energia[eq] < costo) motivo = 'Falta energía';
        lista.push({ tipo: 'jugada', k, nombre: beis(p) ? JUGADAS_BEISBOL[k] : ju.nombre, costo, motivo });
    });
    lista.push({ tipo: 'super', nombre: nombreSuper(j), motivo: j.portero ? 'El portero no usa súper' : j.furia < FURIA.llena ? 'Furia sin llenar' : '' });
    return lista;
}

/** Elige cómo defiende el equipo sin balón en esta posesión. */
export function elegirDefensa(p, modo) {
    if (!p.defensaPendiente || !DEFENSAS[modo]) return null;
    p.defensa = modo;
    p.defensaPendiente = false;
    // Leíste el plan del rival: tu defensa rinde más y ganas energía
    const lectura = !!p.plan && p.eq === 1 && PLANES[p.plan].gana === modo;
    if (lectura) { p.pulso.lecturas++; p.energia[0] = Math.min(ENERGIA.maxima, p.energia[0] + LECTURA.energia); }
    p.lectura = lectura;
    return emitir(p, { tipo: 'defensa', eq: rivalDe(p.eq), modo, ...(lectura ? { lectura } : {}) });
}

function emitir(p, e) {
    p.eventos.push(e);
    return e;
}

/** Puntos solo para tu equipo (eq 0). */
function puntos(p, eq, accion) {
    if (eq === 0) anotar(p.puntos, accion);
}

function sumarFuria(p, eq, actor, n = TURNOS.furiaAccion) {
    const f = 1 + p.mods[eq].furia;
    for (const o of p.equipos[eq]) o.furia = Math.min(FURIA.llena, o.furia + (o.i === actor ? n : TURNOS.furiaEquipo) * f);
}

/** Juega la acción del equipo con balón. Regresa el evento (con su resultado) o null si no se podía. */
export function jugar(p, accion) {
    const disp = accionesDisponibles(p).find(a => a.tipo === accion?.tipo && (a.tipo !== 'pase' || a.a === accion.a) && (a.tipo !== 'jugada' || a.k === accion.k));
    if (!disp || disp.motivo) return null;
    const j = portadorDe(p), eq = p.eq;
    if (accion.tipo === 'pase') return pase(p, j, p.equipos[eq][accion.a]);
    if (accion.tipo === 'jugada') {
        p.energia[eq] -= disp.costo;
        p.usadas[eq]++;
        const f = j.kit.jugadas?.[accion.k] || 1;
        // 1: tiro +12 % · 2: +22 % y el portero lento · 3: +35 % y no lo bloquean
        p.bono = { k: accion.k, nombre: disp.nombre, poder: [0.12, 0.22, 0.35][accion.k] * f, portero: accion.k >= 1 ? 0.08 : 0, sinBloqueo: accion.k === 2 };
        sumarFuria(p, eq, j.i, TURNOS.furiaAccion + FURIA.porPunto * disp.costo);
        return emitir(p, { tipo: 'jugada', eq, de: j.i, k: accion.k, nombre: disp.nombre, costo: disp.costo });
    }
    if (accion.tipo === 'super') {
        const cat = j.mvp?.categoria, extra = cat ? ['SP', 'SS', 'SSS'].indexOf(cat) + 1 : 0;
        const nombre = nombreSuper(j);
        j.furia = 0;
        j.supers++;
        return tiro(p, j, { superNombre: nombre, poder: (0.6 + 0.2 * extra) * (j.kit.super || 1), portero: 0.2 + 0.05 * extra, sinBloqueo: true, mvp: cat || null }, accion);
    }
    return tiro(p, j, p.bono || {}, accion);
}

// ---------------------------------------------------------------- Pulso y lectura (solo partidos `manual`)

/**
 * Antes de un tiro (el tuyo o el del rival): a qué lado va el que no controlas y la pista que se ve. Se llama una
 * vez por tiro; si se vuelve a llamar regresa el mismo duelo. { lado (0..2), pista (0..2), perfecto, bien }.
 */
export function prepararDuelo(p) {
    if (p.duelo) return p.duelo;
    const lado = Math.min(2, Math.floor(p.rndDuelo() * 3));
    const verdad = limitar(DUELO.pista - DUELO.pistaMenos * (p.nivelIa - 1) + p.mods[0].ojo, 0.4, 0.97);
    const pista = p.rndDuelo() < verdad ? lado : (lado + 1 + Math.floor(p.rndDuelo() * 2)) % 3;
    const f = 1 + p.mods[0].pulso;
    p.duelo = { lado, pista, perfecto: Math.min(0.45, DUELO.anchoPerfecto * f), bien: Math.min(0.75, DUELO.anchoBien * f) };
    return p.duelo;
}
/** Qué tan bien salió el toque según dónde estaba el medidor (−1 a 1, 0 = centro). */
export function calidadPulso(duelo, x) {
    const d = Math.abs(x);
    return d <= duelo.perfecto ? 'perfecto' : d <= duelo.bien ? 'bien' : 'mal';
}

/** Plan del rival para su posesión: jugada si trae energía o furia; si no, tocar o tirar pronto. */
function planear(p) {
    p.plan = null; p.lectura = false;
    if (!p.manual || p.eq !== 1 || p.fin) return;
    const conFuria = p.equipos[1].some(o => !o.portero && !o.lesionado && o.furia >= FURIA.llena);
    const x = p.rndDuelo();
    const jugada = conFuria ? 0.6 : p.energia[1] >= 3 ? 0.4 : p.energia[1] >= 1 ? 0.2 : 0;
    p.plan = x < jugada ? 'jugada' : x < jugada + (1 - jugada) * 0.55 ? 'toque' : 'directo';
}

/** El plan del rival que se ve en pantalla: los más inteligentes a veces lo esconden (null = «¿?»). */
export function planVisible(p) {
    if (!p.plan) return null;
    const esconde = limitar((p.nivelIa - 2) * 0.12 - p.mods[0].ojo, 0, 0.5);
    const x = azarTurnos(p.semilla + p.posesiones[1] * 101 + p.extra)();
    return x < esconde ? null : p.plan;
}

function pase(p, de, a) {
    const eq = p.eq, d = dist(de, a);
    const presion = p.defensa === 'presion' ? 0.12 + (p.lectura ? LECTURA.corte : 0) : 0;
    const falla = limitar(0.04 + d / 140 - (de.s.pase * (1 + p.mods[eq].pase) - 50) / 400 + presion, 0.02, 0.5);
    p.pases++;
    sumarFuria(p, eq, de.i);
    if (p.rnd() < falla) {
        // Lo corta el rival más cercano al que iba a recibir
        const rivales = p.equipos[rivalDe(eq)].filter(o => !o.portero && !o.lesionado);
        const corta = rivales.sort((x, y) => dist(x, a) - dist(y, a))[0] || p.equipos[rivalDe(eq)][0];
        puntos(p, eq, 'paseCortado');
        puntos(p, rivalDe(eq), 'intercepcion');
        const e = emitir(p, { tipo: 'pase', eq, de: de.i, a: a.i, resultado: 'cortado', por: corta.i });
        cambiarPosesion(p, rivalDe(eq), corta.i, true);
        return e;
    }
    p.combo = Math.min(pasesDe(p, eq), p.combo + 1);
    p.ultimoPase = de.i;
    p.portador = a.i;
    if (beis(p)) { p.corredores.push(de.i); p.turnoBat[eq] = a.i; }
    puntos(p, eq, 'pase');
    return emitir(p, { tipo: 'pase', eq, de: de.i, a: a.i, resultado: 'completo' });
}

/** Potencia del tiro: su tiro, la racha de pases, la jugada o súper, menos la distancia. */
export function potenciaTiro(p, j, bono = {}) {
    const m = p.mods[j.eq];
    let extra = 0.15 * p.extra + m.tiro;
    if (p.goles[j.eq] < p.goles[rivalDe(j.eq)]) extra += m.remontada;
    if (!p.tiros[j.eq]) extra += m.primero;
    if (j.eq === 1 && p.plan === 'directo' && !p.lectura) extra += SORPRESA;
    if (j.eq === 1 && p.manual) extra += ASTUCIA * (p.nivelIa - 1);
    if (p.posesiones[j.eq] + 1 >= posesionesTotales(p)) extra += m.ultimo;
    const d = distanciaArco(j);
    // Ventaja por poder (modo historia: historia.js → ventajaPoder); 1 si no hay
    return (j.s.tiro * (1 + comboDe(p, j.eq) * p.combo + (bono.poder || 0) + extra) - Math.max(0, d - 20) * 1.2) * (p.ventaja?.[j.eq] ?? 1);
}

function tiro(p, j, bono, accion = {}) {
    // Duelo: `zona` = a dónde tiras y `calidad` = tu pulso; `lance` = a dónde se tira tu portero
    const mods = p.mods[p.eq], suyos = p.mods[rivalDe(p.eq)];
    const duelo = p.manual && (Number.isInteger(accion.zona) || Number.isInteger(accion.lance)) ? prepararDuelo(p) : null;
    const zona = duelo ? (p.eq === 0 ? accion.zona : duelo.lado) : null;
    const portero = duelo ? (p.eq === 0 ? duelo.lado : accion.lance) : null;
    const calidad = duelo && p.eq === 0 ? accion.calidad || 'bien' : null;
    p.duelo = null;
    const eq = p.eq, otro = rivalDe(eq), rivales = p.equipos[otro];
    sumarFuria(p, eq, j.i);
    let pot = potenciaTiro(p, j, bono);
    p.tiros[eq]++;
    if (calidad === 'perfecto') { pot *= 1 + DUELO.perfecto + mods.perfecto; p.pulso.perfectos++; }
    if (calidad === 'mal') pot *= 1 + DUELO.mal;
    const critico = p.rnd() < (j.cb.critico || 0) + mods.critico;
    if (critico) pot *= 1.5;
    const azarY = (p.rnd() - 0.5) * 3;
    // Con esquina elegida el balón va hacia ella (la izquierda del que tira)
    const destino = { x: eq === 0 ? CANCHA.largo : 0, y: CANCHA.ancho / 2 + (zona === null ? azarY : (zona - 1) * (eq === 0 ? 1.15 : -1.15) + azarY * 0.12) };
    const base = { tipo: 'tiro', eq, de: j.i, critico, superNombre: bono.superNombre || null, mvp: bono.mvp || null, jugada: bono.nombre || null, destino, potencia: Math.round(pot), ...(duelo ? { zona, lance: portero, calidad, adivino: zona === portero } : {}) };
    p.bono = null;
    // Bloqueo: los de campo rivales cerca de la línea del tiro (salvo jugada 3 o súper)
    if (!bono.sinBloqueo && calidad !== 'perfecto') {
        const enLinea = rivales.filter(o => !o.portero && !o.lesionado && cercaDeLinea(j, destino, o) < 2.6);
        for (const o of enLinea) {
            const prob = limitar(0.2 + (o.s.defensa * (1 + suyos.defensa) - pot * 0.5) / 220 + (p.defensa === 'bloque' ? 0.12 + (p.lectura ? LECTURA.bloqueo : 0) : 0) + suyos.muro, 0.03, 0.6);
            if (p.rnd() >= prob) continue;
            // Balonazo: le quita aguante (la resistencia lo amortigua); en 0 sale lesionado
            const dano = danoBalonazo(12 + pot / 5, o.cb.resistencia, p.rnd());
            const quedan = rivales.filter(x => !x.portero && !x.lesionado).length;
            o.aguante = Math.max(quedan > 2 ? 0 : 1, o.aguante - dano);
            if (o.aguante <= 0 && !o.lesionado) { o.lesionado = true; p.lesiones.push({ eq: otro, id: o.id, nombre: o.nombre }); }
            puntos(p, otro, 'robo');
            const e = emitir(p, { ...base, resultado: 'bloqueado', por: o.i, dano, lesionado: o.lesionado });
            cambiarPosesion(p, otro, o.lesionado ? saque(p, otro) : o.i, true);
            return e;
        }
    }
    // Fuera: más fácil desde lejos
    const fuera = limitar(0.05 + Math.max(0, distanciaArco(j) - 22) * 0.006 - (j.cb.precision || 50) / 2000, 0.02, 0.14) * (calidad === 'perfecto' ? 0 : 1) + (calidad === 'mal' ? DUELO.fueraMal : 0);
    if ((!bono.superNombre || calidad === 'mal') && p.rnd() < fuera) {
        const e = emitir(p, { ...base, resultado: 'fuera' });
        cambiarPosesion(p, otro, 0);
        return e;
    }
    // Portero
    const arquero = rivales[0];
    // Portero gigante (jefes de la historia, `s.tamano` ≥ 2): ataja un poco más
    const gigante = (arquero.s.tamano || 1) >= 2 ? PORTERO_GIGANTE.ataja : 0;
    const ataja = limitar(0.84 * arquero.s.porteria * (1 + suyos.porteria) / Math.max(1, pot) + (p.defensa === 'portero' ? 0.12 + (p.lectura ? LECTURA.ataja : 0) : 0)
        + (duelo ? (zona === portero ? DUELO.adivino : DUELO.engano) : 0) - (bono.portero || 0) + gigante, 0.06, gigante ? PORTERO_GIGANTE.tope : 0.9);
    p.tirosPuerta[eq]++;
    if (p.rnd() < ataja) {
        puntos(p, eq, 'tiroPuerta');
        puntos(p, otro, 'parada');
        if (duelo && otro === 0 && zona === portero) p.pulso.adivinadas++;
        // Rebote (cartas): el balón sigue siendo tuyo, sin pases ni jugada
        if (mods.rebote > 0 && p.rndDuelo() < mods.rebote && !j.lesionado) {
            const e = emitir(p, { ...base, resultado: 'atajada', por: 0, rebote: true });
            p.combo = 0; p.pases = 0; p.ultimoPase = null; p.corredores = [];
            return e;
        }
        const e = emitir(p, { ...base, resultado: 'atajada', por: 0 });
        cambiarPosesion(p, otro, 0, !!duelo && otro === 0 && zona === portero);
        return e;
    }
    // Béisbol: anotan los que están en base; en el jonrón (bases vacías, crítico, súper, jugada 3 o pulso perfecto), también el que batea
    const jonron = beis(p) && (!p.corredores.length || critico || !!bono.superNombre || bono.k === 2 || calidad === 'perfecto');
    // Golazo (cartas): un tiro perfecto con 3 pases o más vale doble
    const vale = beis(p) ? p.corredores.length + (jonron ? 1 : 0) : mods.golazo && calidad === 'perfecto' && p.combo >= 3 ? 2 : 1;
    p.anotaciones[eq]++;
    p.goles[eq] += vale;
    p.energia[eq] = Math.min(ENERGIA.maxima, p.energia[eq] + mods.energiaGol);
    if (eq === 0 && j.id) p.golesPor[j.id] = (p.golesPor[j.id] || 0) + (beis(p) ? 1 : vale);
    // Para el resumen del partido simulado: minuto aproximado según las posesiones ya jugadas
    const jugadas = p.posesiones[0] + p.posesiones[1], total = Math.max(1, p.posesionesPorEquipo * 2);
    p.goleadores.push({ eq, nombre: j.nombre, minuto: Math.max(1, Math.min(90 + p.extra, Math.round(1 + (89 * jugadas) / total))) });
    for (let k = 0; k < (beis(p) ? vale : 1); k++) puntos(p, eq, 'gol');
    if (p.ultimoPase !== null && p.ultimoPase !== j.i) puntos(p, eq, 'asistencia');
    puntos(p, otro, 'golRecibido');
    for (const o of rivales) o.furia = Math.min(FURIA.llena, o.furia + TURNOS.furiaGolRecibido);
    const e = emitir(p, { ...base, resultado: 'gol', asistencia: p.ultimoPase !== j.i ? p.ultimoPase : null, ...(beis(p) ? { jonron, carreras: vale } : vale > 1 ? { golazo: true } : {}) });
    cambiarPosesion(p, otro, saque(p, otro));
    return e;
}

/** Distancia del jugador `o` a la línea del tiro (solo si está entre el que tira y la portería). */
function cercaDeLinea(a, b, o) {
    const dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy;
    const t = ((o.x - a.x) * dx + (o.y - a.y) * dy) / l2;
    if (t <= 0 || t >= 1) return Infinity;
    return Math.hypot(a.x + t * dx - o.x, a.y + t * dy - o.y);
}

/**
 * Pasa el balón al equipo `eq`: se cierra la posesión del que lo tenía (por tiro o pase cortado). `robo`: lo ganó
 * defendiendo (corte, bloqueo o atajada adivinada); en un partido manual sale en contragolpe con la racha empezada.
 */
function cambiarPosesion(p, eq, quien, robo = false) {
    p.posesiones[rivalDe(eq)]++;
    p.eq = eq;
    p.portador = quien;
    p.pases = 0;
    p.combo = robo ? Math.min(pasesDe(p, eq), (p.manual && eq === 0 ? 1 : 0) + p.mods[eq].contra) : 0;
    if (beis(p)) {
        // En béisbol sale el siguiente al bat; el «contragolpe» es una base por bolas (un corredor ya embasado)
        const n = p.combo;
        p.corredores = [];
        for (let k = 0; k < n; k++) { const i = alBat(p, eq); if (!p.corredores.includes(i)) p.corredores.push(i); }
        p.portador = alBat(p, eq);
        p.combo = p.corredores.length;
    }
    p.contra = p.combo > 0;
    p.ultimoPase = null;
    p.bono = null;
    p.duelo = null;
    p.defensa = null;
    p.defensaPendiente = true;
    p.energia[eq] = Math.min(ENERGIA.maxima, p.energia[eq] + 1 + p.mods[eq].energiaTurno);
    revisarFin(p);
    planear(p);
}

/** Posesiones que le tocan a cada equipo (las normales más las de la prórroga). */
export const posesionesTotales = (p) => p.posesionesPorEquipo + p.extra;

function revisarFin(p) {
    const [a, b] = p.posesiones;
    // Béisbol: si el rival ya va ganando, no batea en la última entrada
    if (beis(p) && a === posesionesTotales(p) && b === a - 1 && p.goles[1] > p.goles[0]) return terminar(p, 1);
    if (a !== b || a < posesionesTotales(p)) return;
    if (p.goles[0] !== p.goles[1]) return terminar(p, p.goles[0] > p.goles[1] ? 0 : 1);
    // Empate: prórroga de una posesión más por equipo (cada vez el tiro pega más) hasta que uno gane la ronda
    if (p.extra >= TURNOS.extraMaxima) {
        const g = p.tirosPuerta[0] !== p.tirosPuerta[1] ? (p.tirosPuerta[0] > p.tirosPuerta[1] ? 0 : 1) : (p.rnd() < 0.5 ? 0 : 1);
        p.goles[g]++;
        return terminar(p, g, true);
    }
    p.extra++;
    emitir(p, { tipo: 'prorroga', ronda: p.extra });
}

function terminar(p, ganador, desempate = false) {
    p.fin = true;
    p.ganador = ganador;
    p.defensaPendiente = false;
    emitir(p, { tipo: 'fin', ganador, desempate });
}

// ---------------------------------------------------------------- La máquina (rival y botón AUTO)

/** Cómo defiende la máquina: contra un buen tirador cuida la portería; si no, presiona. */
export function defensaIa(p) {
    const j = portadorDe(p);
    const r = p.rnd();
    if (j.furia >= FURIA.llena || j.s.tiro > 80) return r < 0.6 ? 'portero' : 'bloque';
    return r < 0.45 ? 'presion' : r < 0.75 ? 'bloque' : 'portero';
}

/** Acción de la máquina: busca a su mejor tirador, usa jugadas si tiene energía y súper si está lleno. */
export function accionIa(p) {
    const acc = accionesDisponibles(p).filter(a => !a.motivo);
    const j = portadorDe(p);
    const sup = acc.find(a => a.tipo === 'super');
    if (p.plan && p.eq === 1) return accionPlan(p, acc, j, sup);
    if (sup) return sup;
    const tirar = acc.find(a => a.tipo === 'tiro');
    const pases = acc.filter(a => a.tipo === 'pase');
    // Pasa si hay alguien que tira mejor o si todavía no arma la racha (más con más inteligencia)
    const mejor = pases.map(a => p.equipos[p.eq][a.a]).sort((x, y) => potenciaTiro(p, y) - potenciaTiro(p, x))[0];
    const quierePasar = pases.length && (!tirar || (mejor && potenciaTiro(p, mejor) > potenciaTiro(p, j) + 3) || (p.combo < 1 + Math.floor(p.nivelIa / 3) && p.rnd() < 0.7));
    if (quierePasar && mejor) return pases.find(a => a.a === mejor.i);
    const jugada = acc.filter(a => a.tipo === 'jugada').sort((x, y) => y.k - x.k)[0];
    if (jugada && p.rnd() < 0.35 + 0.1 * p.nivelIa) return jugada;
    return tirar || pases[0] || null;
}

/** El rival sigue su plan (partidos manuales): tocar 3 veces, tirar pronto o armar la jugada. */
function accionPlan(p, acc, j, sup) {
    const tirar = acc.find(a => a.tipo === 'tiro');
    const pases = acc.filter(a => a.tipo === 'pase');
    const mejor = pases.map(a => p.equipos[1][a.a]).sort((x, y) => potenciaTiro(p, y) - potenciaTiro(p, x))[0];
    const pasar = (a) => pases.find(x => x.a === a.i);
    if (p.plan === 'jugada') {
        if (sup) return sup;
        const furioso = pases.map(a => p.equipos[1][a.a]).find(o => o.furia >= FURIA.llena);
        if (furioso) return pasar(furioso);
        const jugada = acc.filter(a => a.tipo === 'jugada').sort((x, y) => y.k - x.k)[0];
        if (mejor && p.pases < 2) return pasar(mejor);
        return jugada || tirar || pases[0] || null;
    }
    if (p.plan === 'toque' && mejor) return pasar(mejor);
    // Directo: a lo más un pase para dársela a quien tira mejor
    if (mejor && (!tirar || (p.pases < 1 && potenciaTiro(p, mejor) > potenciaTiro(p, j)))) return pasar(mejor);
    return tirar || pases[0] || null;
}

/** Corre todo lo que falta con la máquina en los dos equipos (pruebas y simulación). */
export function simular(p, maxPasos = 2000) {
    for (let i = 0; i < maxPasos && !p.fin; i++) {
        if (p.defensaPendiente) elegirDefensa(p, defensaIa(p));
        else { const a = accionIa(p); if (!a || !jugar(p, a)) break; }
    }
    return p;
}

/** Lo que necesita el resultado del torneo (juego.js → cerrarPartido) para dar premios y puntos. */
export function resultadoTurnos(p) {
    return {
        turnos: true, goles: [...p.goles], golesPor: { ...p.golesPor }, goleadores: [...(p.goleadores || [])], puntos: p.puntos,
        resultado: { empate: false, ganador: p.ganador },
        // Quiénes jugaron y sus goles, para las estadísticas del teléfono (historial.js)
        jugadores: p.equipos.flat().map(j => ({ eq: j.eq, nombre: j.nombre, s: { id: j.id } })),
        registro: Object.fromEntries(Object.entries(p.golesPor).map(([id, goles]) => [id, { goles }])),
        // Béisbol: para los premios cuenta cada batazo que anota (no cada carrera), así pagan lo mismo los dos deportes
        deporte: p.deporte, anotaciones: [...p.anotaciones],
        gacha: { usadas: [...p.usadas], lesiones: [...p.lesiones], pulso: { ...p.pulso } },
    };
}

