// Copa Cantera: inteligencia de los jugadores que no controla el participante (compañeros y rivales).
// Cada jugador "piensa" cada `reaccion` segundos (según el nivel, estadisticas.js → DIFICULTAD) y
// regresa una intención; el motor (motor.js) la ejecuta. Sin DOM: se prueba en scripts/juego.test.mjs.
import {
    ANCHO, LARGO, ARCO, RADIO_AREA, aMetros, formacionDe, avance, centroArcoPropio, centroArcoRival,
    dist, distSegmento, dentro, limitar, normalizar, sentido,
} from './cancha.js';

/**
 * Posición de formación de un jugador según quién tiene el balón y dónde está:
 * al atacar el bloque sube, al defender baja, y siempre se corre un poco hacia el lado del balón.
 */
export function posicionFormacion(partido, j) {
    const f = formacionDe(partido, j);
    const b = partido.balon;
    const conBalon = equipoConBalon(partido);
    const ataca = conBalon === j.eq;
    // Qué tan adelantado está el balón para este equipo (0 = en su portería, 1 = en la rival).
    const progreso = j.eq === 0 ? 1 - b.y / LARGO : b.y / LARGO;
    let fy = f.y + (ataca ? 0.2 : conBalon === null ? 0.06 : -0.04) + (progreso - 0.5) * 0.3;
    let fx = f.x + ((j.eq === 0 ? b.x : ANCHO - b.x) / ANCHO - 0.5) * 0.35;
    if (j.rol === 'portero') return porteroEnArco(j.eq, b);
    fy = limitar(fy, 0.08, ataca ? 0.9 : 0.7);
    fx = limitar(fx, 0.08, 0.92);
    return aMetros(j.eq, fx, fy);
}

/** El portero se para entre el balón y el centro de su portería, sin salir del área. */
export function porteroEnArco(eq, b) {
    const c = centroArcoPropio(eq);
    const d = dist(b, c);
    const dir = normalizar(b.x - c.x, b.y - c.y);
    const salida = limitar(d * 0.18, 0.6, 2.6);
    const p = { x: c.x + dir.x * salida, y: c.y + dir.y * salida };
    p.x = limitar(p.x, ANCHO / 2 - ARCO / 2 - 0.6, ANCHO / 2 + ARCO / 2 + 0.6);
    // Que no se meta en la portería
    p.y = eq === 0 ? Math.min(p.y, LARGO - 0.6) : Math.max(p.y, 0.6);
    return p;
}

export function equipoConBalon(partido) {
    const d = partido.balon.dueno;
    return d === null ? null : partido.jugadores[d].eq;
}

/** Jugadores en la cancha (sin los expulsados que esperan en la banca). */
export const enCancha = (partido) => partido.jugadores.filter(o => !(o.fuera > 0));
const rivalesDe = (partido, eq) => enCancha(partido).filter(o => o.eq !== eq);
const companerosDe = (partido, j) => enCancha(partido).filter(o => o.eq === j.eq && o !== j);

/** Distancia al rival más cercano de un punto. */
export function presionEn(partido, eq, p) {
    let min = Infinity;
    for (const o of partido.jugadores) if (o.eq !== eq && !(o.fuera > 0)) min = Math.min(min, dist(o, p));
    return min;
}

/**
 * Qué tan buena es la opción de pasarle a `c` desde `j` (más es mejor): que esté libre, que la línea
 * del pase no la corte nadie, que avance hacia la portería rival y que no esté demasiado lejos.
 * `direccion` (opcional, la del joystick) premia a quien esté hacia donde apunta el participante.
 */
export function valorPase(partido, j, c, direccion = null) {
    const d = dist(j, c);
    if (d < 2.5 || d > 30) return -Infinity;
    const libre = Math.min(presionEn(partido, j.eq, c), 6);
    let linea = 6;
    for (const o of rivalesDe(partido, j.eq)) {
        const s = distSegmento(o, j, c);
        if (s.t > 0.05 && s.t < 0.98) linea = Math.min(linea, s.d);
    }
    const adelante = avance(j.eq, j, c);
    let v = libre * 1.2 + Math.min(linea, 4) * 1.6 + adelante * 0.18 - d * 0.06;
    if (linea < 1.1) v -= 6;
    if (c.rol === 'portero') v -= 5;
    if (direccion && (direccion.x || direccion.y)) {
        const a = normalizar(c.x - j.x, c.y - j.y);
        v += (a.x * direccion.x + a.y * direccion.y) * 9;
    }
    return v;
}

function opcionesPase(partido, j, direccion) {
    return companerosDe(partido, j)
        .map(c => ({ c, v: valorPase(partido, j, c, direccion) }))
        .filter(o => o.v > -Infinity)
        .sort((a, b) => b.v - a.v);
}

/** El mejor compañero para el pase, sin azar (también se usa para la flecha del pase en pantalla). */
export function mejorPase(partido, j, direccion = null) {
    return opcionesPase(partido, j, direccion)[0]?.c || null;
}

/** Mejor compañero para el pase (con `lectura` baja a veces elige uno cualquiera). */
export function elegirPase(partido, j, lectura = 1, direccion = null) {
    const opciones = opcionesPase(partido, j, direccion);
    if (!opciones.length) return null;
    if (lectura < 1 && partido.rnd() > lectura && opciones.length > 1) {
        return opciones[Math.floor(partido.rnd() * Math.min(3, opciones.length))].c;
    }
    return opciones[0].c;
}

/**
 * Pase al hueco: el punto adelante de `c` (hacia la portería rival, o hacia donde apunta el
 * joystick si apunta hacia adelante) a donde va el balón para que el compañero llegue corriendo.
 */
export function puntoHueco(j, c, direccion = null, distancia = 4.5) {
    let d = { x: 0, y: sentido(c.eq) };
    if (direccion && (direccion.x || direccion.y) && direccion.y * sentido(c.eq) > 0.2) d = normalizar(direccion.x, direccion.y);
    return dentro({ x: c.x + d.x * distancia, y: c.y + d.y * distancia }, 1);
}

/** ¿El portero rival está tan adelantado que conviene la vaselina? */
export function porteroAdelantado(partido, eq) {
    const g = partido.jugadores.find(o => o.eq !== eq && o.rol === 'portero');
    return !!g && dist(g, centroArcoRival(eq)) > 2.6;
}

/** A qué x de la portería conviene tirar: al lado más lejos del portero. */
export function apuntarTiro(partido, j) {
    const portero = partido.jugadores.find(o => o.eq !== j.eq && o.rol === 'portero');
    const c = centroArcoRival(j.eq);
    const lado = portero ? (portero.x < c.x ? 1 : -1) : (partido.rnd() < 0.5 ? -1 : 1);
    return c.x + lado * (ARCO / 2 - 0.7);
}

/** Probabilidad de que un tiro desde `p` termine en gol (sencilla: distancia y ángulo). */
export function calidadTiro(eq, p) {
    const c = centroArcoRival(eq);
    const d = dist(p, c);
    const angulo = Math.abs(p.y - c.y) / Math.max(d, 0.01);  // 1 = de frente, 0 = sin ángulo
    return limitar((1.25 - d / 16) * (0.35 + 0.65 * angulo), 0, 1);
}

/**
 * Decide qué hace un jugador de la máquina. Regresa { objetivo: {x,y}, correr: 0..1, accion? }
 * donde accion es { tipo: 'pase', a } | { tipo: 'tiro', x, potencia } | { tipo: 'entrada' } | { tipo: 'barrida', dir }.
 */
export function decidir(partido, j, dif) {
    const b = partido.balon;
    const conBalon = equipoConBalon(partido);

    if (j.rol === 'portero') return decidirPortero(partido, j, dif);
    if (b.dueno === j.i) return decidirConBalon(partido, j, dif);

    if (conBalon === j.eq) return apoyar(partido, j);
    // Al portero con el balón en sus manos no se le presiona: todos a marcar.
    if (b.dueno !== null && partido.jugadores[b.dueno].rol === 'portero') return marcar(partido, j);

    // Balón suelto o del rival: van por él los más cercanos (según la presión del nivel).
    const delEquipo = enCancha(partido).filter(o => o.eq === j.eq && o.rol !== 'portero' && !o.controlado)
        .sort((a, c) => dist(a, b) - dist(c, b));
    const lugar = delEquipo.indexOf(j);
    const presion = conBalon === null ? 1 : dif.presion;
    if (lugar >= 0 && lugar < presion) {
        if (lugar === 0 || conBalon === null) {
            const anticipo = conBalon === null ? 0.25 : 0.1;
            const objetivo = dentro({ x: b.x + b.vx * anticipo, y: b.y + b.vy * anticipo });
            const d = dist(j, b);
            const cerca = conBalon !== null && d < 1.5;
            // A media distancia, a veces se barre (más seguido en niveles altos)
            if (conBalon !== null && d > 1.6 && d < 3.4 && partido.rnd() < dif.entrada * 0.22) {
                const meta = { x: b.x + b.vx * 0.2, y: b.y + b.vy * 0.2 };
                return { objetivo, correr: 1, accion: { tipo: 'barrida', dir: normalizar(meta.x - j.x, meta.y - j.y) } };
            }
            return { objetivo, correr: 1, accion: cerca ? { tipo: 'entrada' } : null };
        }
        // El segundo cubre entre el balón y su portería
        const c = centroArcoPropio(j.eq);
        return { objetivo: { x: b.x + (c.x - b.x) * 0.35, y: b.y + (c.y - b.y) * 0.35 }, correr: 0.9 };
    }
    return marcar(partido, j);
}

function decidirConBalon(partido, j, dif) {
    const c = centroArcoRival(j.eq);
    const dGol = dist(j, c);
    const presion = presionEn(partido, j.eq, j);
    const calidad = calidadTiro(j.eq, j);
    const rnd = partido.rnd;

    // Vaselina: el portero salió de más y hay distancia para levantarla
    if (dGol > 7 && dGol < 20 && porteroAdelantado(partido, j.eq) && rnd() < 0.15 + dif.lectura * 0.35) {
        return { objetivo: j, correr: 0.6, accion: { tipo: 'vaselina', x: c.x } };
    }
    // Tirar: buena posición, o desesperado cerca del área
    const umbral = 0.36 - dif.lectura * 0.1;
    if ((calidad > umbral && rnd() < 0.55 + dif.lectura * 0.4) || (dGol < 9 && presion < 1.6 && rnd() < 0.7)) {
        return { objetivo: j, correr: 0.6, accion: { tipo: 'tiro', x: apuntarTiro(partido, j), potencia: rnd() < 0.04 + dif.lectura * 0.16 ? 1 : 0.6 + rnd() * 0.35 } };
    }
    // Pasar: bajo presión o si hay un compañero claramente mejor ubicado
    const opcion = elegirPase(partido, j, dif.lectura);
    if (opcion) {
        const mejor = valorPase(partido, j, opcion) > 4 + (1 - dif.lectura) * 3 && avance(j.eq, j, opcion) > 3;
        if (presion < 1.8 || (mejor && rnd() < 0.2 + dif.lectura * 0.2) || rnd() < 0.05) {
            // Al delantero con espacio por delante, a veces al hueco
            const hueco = opcion.slot >= 4 && presionEn(partido, j.eq, puntoHueco(j, opcion)) > 2.5 && rnd() < dif.lectura * 0.35;
            return { objetivo: j, correr: 0.5, accion: { tipo: hueco ? 'paseHueco' : 'pase', a: opcion.i } };
        }
    }
    // Conducir hacia la portería esquivando al rival más cercano
    const rival = rivalesDe(partido, j.eq).reduce((m, o) => (dist(o, j) < dist(m, j) ? o : m));
    const haciaGol = normalizar(c.x - j.x, c.y - j.y);
    const lejosRival = normalizar(j.x - rival.x, j.y - rival.y);
    const peso = limitar(3 - dist(rival, j), 0, 3) * 0.45;
    const dir = normalizar(haciaGol.x + lejosRival.x * peso, haciaGol.y + lejosRival.y * peso);
    return { objetivo: dentro({ x: j.x + dir.x * 4, y: j.y + dir.y * 4 }), correr: 1 };
}

/** Sin balón y con el balón del equipo: ir a su zona y desmarcarse del rival más cercano. */
function apoyar(partido, j) {
    const base = posicionFormacion(partido, j);
    const dueno = partido.jugadores[partido.balon.dueno];
    // Un delantero a veces pica al espacio
    if (j.slot >= 4 && j.desmarque > 0) {
        return { objetivo: dentro({ x: base.x, y: base.y + sentido(j.eq) * 6 }), correr: 1 };
    }
    let p = { x: base.x + j.ruido.x, y: base.y + j.ruido.y };
    const cercano = rivalesDe(partido, j.eq).reduce((m, o) => (dist(o, p) < dist(m, p) ? o : m));
    if (dist(cercano, p) < 3) {
        const lejos = normalizar(p.x - cercano.x, p.y - cercano.y);
        p = { x: p.x + lejos.x * 2.5, y: p.y + lejos.y * 2.5 };
    }
    if (dueno && dist(dueno, p) < 4) {
        const lejos = normalizar(p.x - dueno.x, p.y - dueno.y);
        p = { x: p.x + lejos.x * 3, y: p.y + lejos.y * 3 };
    }
    return { objetivo: dentro(p), correr: 0.75 };
}

/** Defender sin ir al balón: pegarse al rival más cercano a su zona, del lado de su portería. */
function marcar(partido, j) {
    const base = posicionFormacion(partido, j);
    const c = centroArcoPropio(j.eq);
    const dueno = partido.balon.dueno;
    const rival = rivalesDe(partido, j.eq).filter(o => o.rol !== 'portero' && o.i !== dueno)
        .reduce((m, o) => (!m || dist(o, base) < dist(m, base) ? o : m), null);
    if (!rival || dist(rival, base) > 9) return { objetivo: base, correr: 0.7 };
    const hacia = normalizar(c.x - rival.x, c.y - rival.y);
    const marca = { x: rival.x + hacia.x * 1.6, y: rival.y + hacia.y * 1.6 };
    return { objetivo: dentro({ x: (marca.x * 2 + base.x) / 3, y: (marca.y * 2 + base.y) / 3 }), correr: 0.85 };
}

function decidirPortero(partido, j, dif) {
    const b = partido.balon;
    if (b.dueno === j.i) {
        // Sacar rápido a un compañero libre
        const opcion = elegirPase(partido, j, Math.max(0.6, dif.lectura));
        return { objetivo: j, correr: 0, accion: opcion && j.conBalon > 0.6 ? { tipo: 'pase', a: opcion.i } : null };
    }
    // Balón suelto y lento dentro de su área: salir por él
    const lento = Math.hypot(b.vx, b.vy) < 10;
    if (b.dueno === null && lento && dist(b, centroArcoPropio(j.eq)) < RADIO_AREA) {
        return { objetivo: { x: b.x, y: b.y }, correr: 1 };
    }
    return { objetivo: porteroEnArco(j.eq, b), correr: 1 };
}
