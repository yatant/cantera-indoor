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
export function crearPartidoTurnos({ mios, rivales, formacion = '2-1-2', semilla = 1, energiaInicial = ENERGIA.inicial, nivelCuenta = 40, posesiones = TURNOS.posesiones, nivel = 3, ventaja = [1, 1], formacionRival = '2-1-2' }) {
    const rnd = azarTurnos(semilla);
    const armar = (lista, eq) => {
        const lugares = posiciones(lista.length, eq === 0 ? formacion : formacionRival, eq);
        return lista.map((s, i) => ({
            i, eq, id: s.id, nombre: s.nombre, s, portero: i === 0, ...lugares[i],
            estilo: s.estilo || estiloDe(s), cb: { ...(s.combate || statsCombate(s)) },
            kit: s.kit || { jugadas: [1, 1, 1], super: 1 }, mvp: s.mvp || null,
            furia: 0, supers: 0, aguante: s.lesionado ? LESION.lesionado : LESION.aguante, lesionado: false,
        }));
    };
    const p = {
        turnos: true, rnd, nivelCuenta, nivelIa: limitar(nivel, 1, 5), posesionesPorEquipo: posesiones, ventaja: [...ventaja],
        equipos: [armar(mios, 0), armar(rivales, 1)],
        goles: [0, 0], golesPor: {}, goleadores: [], posesiones: [0, 0], extra: 0, tirosPuerta: [0, 0],
        energia: [limitar(energiaInicial, 0, ENERGIA.maxima), ENERGIA.inicial],
        usadas: [0, 0], lesiones: [], puntos: nuevoMarcadorPuntos(), eventos: [],
        eq: 0, portador: 0, pases: 0, combo: 0, ultimoPase: null, bono: null,
        defensa: null, defensaPendiente: true, fin: false, ganador: null,
    };
    p.portador = saque(p, 0);
    return p;
}

/** El que saca: el de campo sano más cerca del centro de su mitad. */
function saque(p, eq) {
    const sanos = p.equipos[eq].filter(j => !j.portero && !j.lesionado);
    const centro = { x: eq === 0 ? 12 : CANCHA.largo - 12, y: CANCHA.ancho / 2 };
    return (sanos.sort((a, b) => dist(a, centro) - dist(b, centro))[0] || p.equipos[eq][0]).i;
}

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
    const sinPases = p.pases >= TURNOS.pasesMaximos ? 'Ya diste 3 pases: toca tirar' : '';
    for (const o of p.equipos[eq]) {
        if (o.i === j.i || o.portero) continue;
        lista.push({ tipo: 'pase', a: o.i, nombre: o.nombre, motivo: sinPases || (o.lesionado ? 'Lesionado' : '') });
    }
    lista.push({ tipo: 'tiro', motivo: j.portero ? 'El portero no tira: pásala' : '' });
    jugadasDe(j.estilo, true).forEach((ju, k) => {
        const costo = k + 1;
        let motivo = '';
        if (j.portero) motivo = 'El portero no hace jugadas';
        else if (p.bono) motivo = 'Ya usaste una jugada en esta posesión';
        else if (k === 2 && eq === 0 && !desbloqueado(p.nivelCuenta, 'jugada3')) motivo = 'Se desbloquea en nivel 3';
        else if (p.energia[eq] < costo) motivo = 'Falta energía';
        lista.push({ tipo: 'jugada', k, nombre: ju.nombre, costo, motivo });
    });
    lista.push({ tipo: 'super', nombre: nombreSuper(j), motivo: j.portero ? 'El portero no usa súper' : j.furia < FURIA.llena ? 'Furia sin llenar' : '' });
    return lista;
}

/** Elige cómo defiende el equipo sin balón en esta posesión. */
export function elegirDefensa(p, modo) {
    if (!p.defensaPendiente || !DEFENSAS[modo]) return null;
    p.defensa = modo;
    p.defensaPendiente = false;
    return emitir(p, { tipo: 'defensa', eq: rivalDe(p.eq), modo });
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
    for (const o of p.equipos[eq]) o.furia = Math.min(FURIA.llena, o.furia + (o.i === actor ? n : TURNOS.furiaEquipo));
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
        return tiro(p, j, { superNombre: nombre, poder: (0.6 + 0.2 * extra) * (j.kit.super || 1), portero: 0.2 + 0.05 * extra, sinBloqueo: true, mvp: cat || null });
    }
    return tiro(p, j, p.bono || {});
}

function pase(p, de, a) {
    const eq = p.eq, d = dist(de, a);
    const presion = p.defensa === 'presion' ? 0.12 : 0;
    const falla = limitar(0.04 + d / 140 - (de.s.pase - 50) / 400 + presion, 0.02, 0.45);
    p.pases++;
    sumarFuria(p, eq, de.i);
    if (p.rnd() < falla) {
        // Lo corta el rival más cercano al que iba a recibir
        const rivales = p.equipos[rivalDe(eq)].filter(o => !o.portero && !o.lesionado);
        const corta = rivales.sort((x, y) => dist(x, a) - dist(y, a))[0] || p.equipos[rivalDe(eq)][0];
        puntos(p, eq, 'paseCortado');
        puntos(p, rivalDe(eq), 'intercepcion');
        const e = emitir(p, { tipo: 'pase', eq, de: de.i, a: a.i, resultado: 'cortado', por: corta.i });
        cambiarPosesion(p, rivalDe(eq), corta.i);
        return e;
    }
    p.combo = Math.min(TURNOS.pasesMaximos, p.combo + 1);
    p.ultimoPase = de.i;
    p.portador = a.i;
    puntos(p, eq, 'pase');
    return emitir(p, { tipo: 'pase', eq, de: de.i, a: a.i, resultado: 'completo' });
}

/** Potencia del tiro: su tiro, la racha de pases, la jugada o súper, menos la distancia. */
export function potenciaTiro(p, j, bono = {}) {
    const extra = 0.15 * p.extra;
    const d = distanciaArco(j);
    // Ventaja por poder (modo historia: historia.js → ventajaPoder); 1 si no hay
    return (j.s.tiro * (1 + 0.08 * p.combo + (bono.poder || 0) + extra) - Math.max(0, d - 20) * 1.2) * (p.ventaja?.[j.eq] ?? 1);
}

function tiro(p, j, bono) {
    const eq = p.eq, otro = rivalDe(eq), rivales = p.equipos[otro];
    sumarFuria(p, eq, j.i);
    let pot = potenciaTiro(p, j, bono);
    const critico = p.rnd() < (j.cb.critico || 0);
    if (critico) pot *= 1.5;
    const destino = { x: eq === 0 ? CANCHA.largo : 0, y: CANCHA.ancho / 2 + (p.rnd() - 0.5) * 3 };
    const base = { tipo: 'tiro', eq, de: j.i, critico, superNombre: bono.superNombre || null, mvp: bono.mvp || null, jugada: bono.nombre || null, destino, potencia: Math.round(pot) };
    p.bono = null;
    // Bloqueo: los de campo rivales cerca de la línea del tiro (salvo jugada 3 o súper)
    if (!bono.sinBloqueo) {
        const enLinea = rivales.filter(o => !o.portero && !o.lesionado && cercaDeLinea(j, destino, o) < 2.6);
        for (const o of enLinea) {
            const prob = limitar(0.2 + (o.s.defensa - pot * 0.5) / 220 + (p.defensa === 'bloque' ? 0.12 : 0), 0.03, 0.5);
            if (p.rnd() >= prob) continue;
            // Balonazo: le quita aguante (la resistencia lo amortigua); en 0 sale lesionado
            const dano = danoBalonazo(12 + pot / 5, o.cb.resistencia, p.rnd());
            const quedan = rivales.filter(x => !x.portero && !x.lesionado).length;
            o.aguante = Math.max(quedan > 2 ? 0 : 1, o.aguante - dano);
            if (o.aguante <= 0 && !o.lesionado) { o.lesionado = true; p.lesiones.push({ eq: otro, id: o.id, nombre: o.nombre }); }
            puntos(p, otro, 'robo');
            const e = emitir(p, { ...base, resultado: 'bloqueado', por: o.i, dano, lesionado: o.lesionado });
            cambiarPosesion(p, otro, o.lesionado ? saque(p, otro) : o.i);
            return e;
        }
    }
    // Fuera: más fácil desde lejos
    const fuera = limitar(0.05 + Math.max(0, distanciaArco(j) - 22) * 0.006 - (j.cb.precision || 50) / 2000, 0.02, 0.14);
    if (!bono.superNombre && p.rnd() < fuera) {
        const e = emitir(p, { ...base, resultado: 'fuera' });
        cambiarPosesion(p, otro, 0);
        return e;
    }
    // Portero
    const arquero = rivales[0];
    // Portero gigante (jefes de la historia, `s.tamano` ≥ 2): ataja un poco más
    const gigante = (arquero.s.tamano || 1) >= 2 ? PORTERO_GIGANTE.ataja : 0;
    const ataja = limitar(0.84 * arquero.s.porteria / Math.max(1, pot) + (p.defensa === 'portero' ? 0.12 : 0) - (bono.portero || 0) + gigante, 0.06, gigante ? PORTERO_GIGANTE.tope : 0.9);
    p.tirosPuerta[eq]++;
    if (p.rnd() < ataja) {
        puntos(p, eq, 'tiroPuerta');
        puntos(p, otro, 'parada');
        const e = emitir(p, { ...base, resultado: 'atajada', por: 0 });
        cambiarPosesion(p, otro, 0);
        return e;
    }
    p.goles[eq]++;
    if (eq === 0 && j.id) p.golesPor[j.id] = (p.golesPor[j.id] || 0) + 1;
    // Para el resumen del partido simulado: minuto aproximado según las posesiones ya jugadas
    const jugadas = p.posesiones[0] + p.posesiones[1], total = Math.max(1, p.posesionesPorEquipo * 2);
    p.goleadores.push({ eq, nombre: j.nombre, minuto: Math.max(1, Math.min(90 + p.extra, Math.round(1 + (89 * jugadas) / total))) });
    puntos(p, eq, 'gol');
    if (p.ultimoPase !== null && p.ultimoPase !== j.i) puntos(p, eq, 'asistencia');
    puntos(p, otro, 'golRecibido');
    for (const o of rivales) o.furia = Math.min(FURIA.llena, o.furia + TURNOS.furiaGolRecibido);
    const e = emitir(p, { ...base, resultado: 'gol', asistencia: p.ultimoPase !== j.i ? p.ultimoPase : null });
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

/** Pasa el balón al equipo `eq`: se cierra la posesión del que lo tenía (por tiro o pase cortado). */
function cambiarPosesion(p, eq, quien) {
    p.posesiones[rivalDe(eq)]++;
    p.eq = eq;
    p.portador = quien;
    p.pases = 0;
    p.combo = 0;
    p.ultimoPase = null;
    p.bono = null;
    p.defensa = null;
    p.defensaPendiente = true;
    p.energia[eq] = Math.min(ENERGIA.maxima, p.energia[eq] + 1);
    revisarFin(p);
}

/** Posesiones que le tocan a cada equipo (las normales más las de la prórroga). */
export const posesionesTotales = (p) => p.posesionesPorEquipo + p.extra;

function revisarFin(p) {
    const [a, b] = p.posesiones;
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
        gacha: { usadas: [...p.usadas], lesiones: [...p.lesiones] },
    };
}

