// Copa Cantera: inteligencia de los jugadores que no controla el participante (compañeros y rivales).
// Cada jugador "piensa" cada `reaccion` segundos (según el nivel, estadisticas.js → DIFICULTAD) y
// regresa una intención; el motor (motor.js) la ejecuta. Sin DOM: se prueba en scripts/juego.test.mjs.
import {
    ANCHO, LARGO, ARCO, RADIO_AREA, POSTE_IZQ, POSTE_DER, aMetros, formacionDe, avance, centroArcoPropio, centroArcoRival,
    dist, distSegmento, dentro, limitar, normalizar, sentido,
} from './cancha.js';

/** Velocidades aproximadas para calcular quién llega primero (m/s). */
const VEL_PASE = 17, VEL_RIVAL = 7.5, REACCION_RIVAL = 0.15;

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

/**
 * Dónde se para el portero: sobre la bisectriz del ángulo que ve el balón hacia los dos postes (así
 * tapa lo mismo de cada lado), un poco adelante de su línea. `achique` (0..1) lo hace salir a cerrar
 * el ángulo cuando un rival viene solo de frente.
 */
export function porteroEnArco(eq, b, achique = 0) {
    const c = centroArcoPropio(eq);
    const adentro = eq === 0 ? -1 : 1;
    const d = dist(b, c);
    const salida = limitar(d * 0.16, 0.7, 2.4) + achique * limitar(d - 2.5, 0, 4.2);
    const a1 = normalizar(POSTE_IZQ - b.x, c.y - b.y), a2 = normalizar(POSTE_DER - b.x, c.y - b.y);
    const bis = normalizar(a1.x + a2.x, a1.y + a2.y);
    const yObj = c.y + adentro * salida;
    let p = { x: c.x, y: yObj };
    if (Math.abs(bis.y) > 0.05) {
        const t = (yObj - b.y) / bis.y;
        if (t > 0) p = { x: b.x + bis.x * t, y: yObj };
    }
    // Nunca más adelante que el balón (si el balón está pegado a la línea, se queda en el poste)
    if ((p.y - b.y) * adentro > -0.4) p.y = b.y - adentro * 0.4;
    p.x = limitar(p.x, POSTE_IZQ - 0.6, POSTE_DER + 0.6);
    p.y = eq === 0 ? limitar(p.y, LARGO - RADIO_AREA + 1, LARGO - 0.6) : limitar(p.y, 0.6, RADIO_AREA - 1);
    return p;
}

/** Distancia del rival más cercano a la línea de `a` a `b` (sin contar porteros si `sinPortero`). */
export function lineaLibre(partido, eq, a, b, sinPortero = false) {
    let min = 9;
    for (const o of partido.jugadores) {
        if (o.eq === eq || o.fuera > 0 || (sinPortero && o.rol === 'portero')) continue;
        const s = distSegmento(o, a, b);
        if (s.t > 0.05 && s.t < 0.98) min = Math.min(min, s.d);
    }
    return min;
}

/**
 * ¿Algún rival llega a cortar el pase de `j` a `c` antes que el balón? Compara el tiempo del balón
 * hasta el punto más cercano de la línea con lo que tarda cada rival en llegar ahí. Regresa el
 * margen más chico (s): negativo = lo corta.
 */
export function margenPase(partido, j, c) {
    const d = dist(j, c);
    let margen = 9;
    for (const o of partido.jugadores) {
        if (o.eq === j.eq || o.fuera > 0) continue;
        const s = distSegmento(o, j, c);
        if (s.t <= 0.04 || s.t >= 0.99) continue;
        const tBalon = (s.t * d) / VEL_PASE;
        const tRival = REACCION_RIVAL + s.d / VEL_RIVAL;
        margen = Math.min(margen, tRival - tBalon);
    }
    return margen;
}

/** ¿El rival que trae el balón viene solo hacia la portería (ningún defensor entre él y el arco)? */
export function vieneSolo(partido, dueno) {
    const c = centroArcoRival(dueno.eq);
    if (dist(dueno, c) > 14) return false;
    return !partido.jugadores.some(o => o.eq !== dueno.eq && o.rol !== 'portero' && !(o.fuera > 0) && !(o.aturdido > 0)
        && distSegmento(o, dueno, c).d < 1.6 && dist(o, c) < dist(dueno, c));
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
    // Que nadie alcance a cortarlo en el camino y, mejor, que el que recibe quede para tirar
    const margen = margenPase(partido, j, c);
    if (margen < 0) v -= 5 + Math.min(4, -margen * 8);
    else v += Math.min(margen, 0.6) * 2;
    v += calidadTiro(j.eq, c) * 4;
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
    // Un defensor en la línea del tiro baja mucho la calidad (la máquina lista no tira a lo tonto)
    const tapado = lineaLibre(partido, j.eq, j, { x: apuntarTiro(partido, j), y: c.y }, true) < 1.0;
    const calidad = calidadTiro(j.eq, j) * (tapado ? 1 - 0.55 * dif.lectura : 1);
    const rnd = partido.rnd;

    // Vaselina: el portero salió de más y hay distancia para levantarla
    if (dGol > 7 && dGol < 20 && porteroAdelantado(partido, j.eq) && rnd() < 0.15 + dif.lectura * 0.35) {
        return { objetivo: j, correr: 0.6, accion: { tipo: 'vaselina', x: c.x } };
    }
    // Juego gacha por turnos: se dispara todo el tiempo (casi en cuanto hay distancia de tiro)
    if (partido.gacha?.turnos && dGol < 17 && (dGol < 10 || calidad > 0.12 || rnd() < 0.45)) {
        return { objetivo: j, correr: 0.6, accion: { tipo: 'tiro', x: apuntarTiro(partido, j), potencia: 0.65 + rnd() * 0.35 } };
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
    // Conducir: prueba varias direcciones y elige la que avanza más con menos rivales cerca
    return { objetivo: regate(partido, j, dif), correr: 1 };
}

/**
 * Hacia dónde conducir el balón: entre 9 direcciones (de -100° a +100° respecto a la portería) la que
 * avanza más y deja más lejos a los rivales. Con buena lectura, a veces un quiebre brusco cuando el
 * defensor está encima.
 */
export function regate(partido, j, dif) {
    const c = centroArcoRival(j.eq);
    const base = Math.atan2(c.y - j.y, c.x - j.x);
    const rivales = rivalesDe(partido, j.eq).filter(o => o.rol !== 'portero');
    let mejor = null, mejorV = -Infinity;
    for (let k = -4; k <= 4; k++) {
        const a = base + k * 0.44;
        const p = dentro({ x: j.x + Math.cos(a) * 3.5, y: j.y + Math.sin(a) * 3.5 }, 1.2);
        let peligro = 0;
        for (const o of rivales) peligro += Math.max(0, 3.2 - dist(o, p)) ** 2;
        const v = avance(j.eq, j, p) * 0.9 - peligro * (0.5 + dif.lectura) + calidadTiro(j.eq, p) * 3 - Math.abs(k) * 0.15;
        if (v > mejorV) { mejorV = v; mejor = p; }
    }
    const cerca = rivales.reduce((m, o) => (!m || dist(o, j) < dist(m, j) ? o : m), null);
    if (cerca && dist(cerca, j) < 1.6 && partido.rnd() < dif.lectura * 0.25) {
        // Quiebre: sale de lado, al revés de donde viene el defensor
        const lado = Math.sign((cerca.x - j.x) * sentido(j.eq)) || 1;
        return dentro({ x: j.x - lado * 3, y: j.y + sentido(j.eq) * 1.5 }, 1.2);
    }
    return mejor || dentro({ x: c.x, y: c.y });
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
    if (dueno) p = buscarEspacio(partido, j, p, dueno);
    else {
        const cercano = rivalesDe(partido, j.eq).reduce((m, o) => (dist(o, p) < dist(m, p) ? o : m));
        if (dist(cercano, p) < 3) {
            const lejos = normalizar(p.x - cercano.x, p.y - cercano.y);
            p = { x: p.x + lejos.x * 2.5, y: p.y + lejos.y * 2.5 };
        }
    }
    return { objetivo: dentro(p), correr: 0.8 };
}

/**
 * Desmarque: alrededor de su lugar busca el punto más libre, con línea de pase abierta desde el que
 * trae el balón y (para los de adelante) buena posición de tiro. Sin quedar encima del compañero.
 */
export function buscarEspacio(partido, j, base, dueno) {
    let mejor = base, mejorV = -Infinity;
    for (let k = 0; k < 7; k++) {
        const a = k * Math.PI * 2 / 7, r = k === 0 ? 0 : 3;
        const p = dentro({ x: base.x + Math.cos(a) * r, y: base.y + Math.sin(a) * r }, 1);
        const libre = Math.min(presionEn(partido, j.eq, p), 5);
        const linea = Math.min(lineaLibre(partido, j.eq, dueno, p), 3);
        const cerca = dist(dueno, p);
        let v = libre * 1.1 + linea * 1.4 - Math.abs(r) * 0.25 + (j.slot >= 3 ? calidadTiro(j.eq, p) * 4 : 0);
        if (cerca < 4) v -= (4 - cerca) * 1.5;
        if (cerca > 22) v -= (cerca - 22) * 0.5;
        if (v > mejorV) { mejorV = v; mejor = p; }
    }
    return mejor;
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
    let marca = { x: rival.x + hacia.x * 1.6, y: rival.y + hacia.y * 1.6 };
    // Si el rival que trae el balón puede pasarle a su marca, se mete en la línea del pase
    const conBalon = dueno !== null ? partido.jugadores[dueno] : null;
    if (conBalon && conBalon.eq !== j.eq && dist(conBalon, rival) < 20) {
        const corte = { x: rival.x + (conBalon.x - rival.x) * 0.3, y: rival.y + (conBalon.y - rival.y) * 0.3 };
        marca = { x: (marca.x + corte.x) / 2, y: (marca.y + corte.y) / 2 };
    }
    return { objetivo: dentro({ x: (marca.x * 2 + base.x) / 3, y: (marca.y * 2 + base.y) / 3 }), correr: 0.9 };
}

function decidirPortero(partido, j, dif) {
    const b = partido.balon;
    const arco = centroArcoPropio(j.eq);
    if (b.dueno === j.i) {
        // Saque: si hay un delantero libre con la línea abierta, saque largo; si no, al más libre
        if (j.conBalon < 0.6) return { objetivo: j, correr: 0 };
        const largo = companerosDe(partido, j).filter(c => c.slot >= 4 && presionEn(partido, j.eq, c) > 3.5 && margenPase(partido, j, c) > 0.1)
            .sort((a, c) => avance(j.eq, j, c) - avance(j.eq, j, a))[0];
        const opcion = (largo && partido.rnd() < 0.3 + dif.lectura * 0.5 ? largo : null) || elegirPase(partido, j, Math.max(0.6, dif.lectura));
        return { objetivo: j, correr: 0, accion: opcion ? { tipo: 'pase', a: opcion.i } : null };
    }
    const dueno = b.dueno !== null ? partido.jugadores[b.dueno] : null;
    // Centro al área: sale a cortarlo si llega antes
    if (b.dueno === null && b.tipo === 'pase' && b.centro) {
        const destino = partido.jugadores[b.destino];
        if (destino && dist(destino, arco) < RADIO_AREA && dist(j, destino) < 4.5 && partido.rnd() < 0.4 + dif.reflejos * 0.5) {
            return { objetivo: { x: destino.x, y: destino.y }, correr: 1.4 };
        }
    }
    // Pase al hueco hacia su área: sale como líbero si llega primero
    if (b.dueno === null && b.tipo === 'pase' && b.hueco && b.meta && dist(b.meta, arco) < RADIO_AREA + 2.5) {
        const rival = partido.jugadores[b.destino];
        if (rival && rival.eq !== j.eq && dist(j, b.meta) / 7 < dist(rival, b.meta) / 8 + 0.15 * dif.lectura) {
            return { objetivo: { x: b.meta.x, y: b.meta.y }, correr: 1.5 };
        }
    }
    // Balón suelto y lento dentro de su área: salir por él
    const lento = Math.hypot(b.vx, b.vy) < 10;
    if (b.dueno === null && lento && dist(b, arco) < RADIO_AREA) {
        return { objetivo: { x: b.x, y: b.y }, correr: 1.2 };
    }
    // Mano a mano: sale a achicar y, si ya lo tiene encima dentro del área, se le tira a los pies
    if (dueno && dueno.eq !== j.eq && vieneSolo(partido, dueno)) {
        if (dist(dueno, j) < 1.6 && dist(dueno, arco) < RADIO_AREA && partido.rnd() < 0.3 + dif.reflejos * 0.4) {
            return { objetivo: { x: dueno.x, y: dueno.y }, correr: 1.5, accion: { tipo: 'entrada' } };
        }
        return { objetivo: porteroEnArco(j.eq, b, 0.5 + dif.lectura * 0.5), correr: 1.3 };
    }
    return { objetivo: porteroEnArco(j.eq, b), correr: 1 };
}
