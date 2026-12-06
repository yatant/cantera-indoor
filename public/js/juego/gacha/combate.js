// Juego gacha, fase 2: reglas del combate en el partido (solo en la Copa del gacha; el torneo no cambia).
// - Energía del equipo: empieza en 3, +1 cada 4 s, máximo 10. Las jugadas de 1, 2 y 3 puntos la gastan.
// - Jugadas: cada jugador trae las 3 de su estilo (catálogo); las que no sirven en ese momento (con o sin
//   balón) se cambian por las de siempre. Los 3 botones de arriba cambian solos.
// - Furia: cada jugador tiene la suya (reemplaza la barra de súper del equipo). Se llena con el tiempo y
//   con sus jugadas; llena, se puede usar su súper.
// - Estados: aturdimiento, congelamiento, mareo, parálisis, lentitud, silencio, escudo, inmunidad e
//   invencibilidad (duraciones de la hoja de mecánicas), más «acelerado» y «atento» (portero).
// - Stats de combate: ataque, defensa, estamina, crítico, precisión de efecto y resistencia.
// Lógica pura: el motor (motor.js, sección «Juego gacha») la aplica. Pruebas en scripts/gacha.test.mjs.

export const ENERGIA = { inicial: 3, cadaSegundos: 4, maxima: 10 };

/** Energía nueva de un equipo. */
export const nuevaEnergia = (inicial = ENERGIA.inicial) => ({ valor: Math.max(0, Math.min(ENERGIA.maxima, inicial)), t: 0 });

/** Avanza la energía `dt` segundos: +1 cada 4 s hasta el máximo. Regresa si subió un punto. */
export function tickEnergia(e, dt) {
    if (e.valor >= ENERGIA.maxima) { e.t = 0; return false; }
    e.t += dt;
    if (e.t < ENERGIA.cadaSegundos) return false;
    e.t -= ENERGIA.cadaSegundos;
    e.valor = Math.min(ENERGIA.maxima, e.valor + 1);
    return true;
}

/** Gasta `costo` si alcanza. Regresa si se pudo. */
export function gastarEnergia(e, costo) {
    if (!e || e.valor < costo) return false;
    e.valor -= costo;
    return true;
}

// ---------------------------------------------------------------- Estados

/**
 * Duración en segundos (hoja de mecánicas). `malo`: lo quita «limpiar» y lo frenan la inmunidad y la
 * invencibilidad. `freno`: multiplica la velocidad.
 */
export const ESTADOS = {
    aturdido: { nombre: 'Aturdido', segundos: 1.5, malo: true, icono: 'fa-star' },
    congelado: { nombre: 'Congelado', segundos: 2, malo: true, icono: 'fa-snowflake' },
    mareo: { nombre: 'Mareado', segundos: 2, malo: true, icono: 'fa-spinner', freno: 0.75 },
    paralisis: { nombre: 'Paralizado', segundos: 2, malo: true, icono: 'fa-bolt' },
    lentitud: { nombre: 'Lento', segundos: 3, malo: true, icono: 'fa-hourglass-half', freno: 0.7 },
    silencio: { nombre: 'Silenciado', segundos: 3, malo: true, icono: 'fa-volume-xmark' },
    escudo: { nombre: 'Escudo', segundos: 8, malo: false, icono: 'fa-shield' },          // aguanta 1 entrada o efecto
    inmunidad: { nombre: 'Inmune', segundos: 3, malo: false, icono: 'fa-heart-circle-check' },
    invencible: { nombre: 'Invencible', segundos: 2, malo: false, icono: 'fa-crown' },
    acelerado: { nombre: 'Acelerado', segundos: 2.5, malo: false, icono: 'fa-forward', freno: 1.35 },
    atento: { nombre: 'Atento', segundos: 5, malo: false, icono: 'fa-eye' },            // el portero reacciona al instante
};

/** Estados de un jugador al empezar: { nombre: segundos que le quedan }. */
export const nuevosEstados = () => ({});

/** ¿Tiene el estado? */
export const tiene = (ef, nombre) => !!ef && ef[nombre] > 0;

/** Corre el tiempo de los estados. */
export function tickEstados(ef, dt) {
    for (const k of Object.keys(ef)) {
        ef[k] -= dt;
        if (ef[k] <= 0) delete ef[k];
    }
}

/** Quita los estados malos (efecto «quitar efectos»). */
export function limpiarEstados(ef) {
    for (const k of Object.keys(ef)) if (ESTADOS[k]?.malo) delete ef[k];
}

/** Multiplicador de velocidad por los estados (lentitud, mareo, acelerado). */
export function frenoEstados(ef) {
    let f = 1;
    for (const k of Object.keys(ef || {})) if (ef[k] > 0 && ESTADOS[k]?.freno) f *= ESTADOS[k].freno;
    return f;
}

/** Probabilidad de que un efecto malo le entre: precisión del que lo lanza contra resistencia del otro. */
export const probEfecto = (precision, resistencia) => Math.max(0.25, Math.min(1, 0.8 + (precision - resistencia) / 120));

/**
 * Intenta ponerle el estado `nombre` a un jugador (`ef` = sus estados).
 * - Los buenos siempre entran. Los malos: los frena la invencibilidad o la inmunidad; el escudo se rompe
 *   y lo aguanta; si no, entran según `prob` (0..1) contra `azar` (0..1).
 * - `critico`: dura ×1.5.
 * Regresa 'puesto', 'escudo' (rompió el escudo), 'inmune' o 'resistio'.
 */
export function ponerEstado(ef, nombre, { prob = 1, azar = 0, critico = false, segundos = null } = {}) {
    const datos = ESTADOS[nombre];
    if (!datos) return 'resistio';
    const dura = (segundos ?? datos.segundos) * (critico ? 1.5 : 1);
    if (datos.malo) {
        if (tiene(ef, 'invencible') || tiene(ef, 'inmunidad')) return 'inmune';
        if (tiene(ef, 'escudo')) { delete ef.escudo; return 'escudo'; }
        if (azar >= prob) return 'resistio';
    }
    ef[nombre] = Math.max(ef[nombre] || 0, dura);
    return 'puesto';
}

/** ¿El jugador aguanta una entrada? (invencible siempre; el escudo se rompe y la aguanta una vez) */
export function aguantaEntrada(ef) {
    if (tiene(ef, 'invencible')) return true;
    if (tiene(ef, 'escudo')) { delete ef.escudo; return true; }
    return false;
}

// ---------------------------------------------------------------- Furia (súper de cada jugador)

export const FURIA = { llena: 100, porSegundo: 1.6, porPunto: 9 };

/** Suma furia por tiempo (`segundos`) o por una jugada de `costo` puntos. Regresa si se acaba de llenar. */
export function sumarFuria(j, { segundos = 0, costo = 0 } = {}) {
    const antes = j.furia || 0;
    j.furia = Math.min(FURIA.llena, antes + segundos * FURIA.porSegundo + costo * FURIA.porPunto);
    return antes < FURIA.llena && j.furia >= FURIA.llena;
}
export const furiaLista = (j) => (j?.furia || 0) >= FURIA.llena;

// ---------------------------------------------------------------- Jugadas

/**
 * Cada jugada: { nombre, costo (1..3), cuando ('balon' = la trae él; 'sin' = no la trae), tipo, ...datos }.
 * Tipos (los hace el motor):
 * - tiro: { potencia, vel (×), seguro, estadoPortero }   (potencia ≥ 0.97 suelta el poder de tiro del jugador)
 * - pase: { hueco, largo, acelera (s al que recibe) }       (sin error)
 * - impulso: { segundos, estados: [...], equipo }          (estados buenos para él o todo su equipo)
 * - regate: { radio, estado, uno, estados }                (estado malo a los rivales cerca; uno = solo al más cercano)
 * - presion: { radio, estado, extra }                      (acelerado él; estado (y extra) al que trae el balón si está cerca)
 * - barrida: { }                                           (barrida limpia: no es falta y sale más; aturde si roba)
 * - robo: { alcance }                                      (se pega al que trae el balón y se lo quita)
 * - area: { radio, estados, dueno, radioDueno }           (estados a los rivales cerca; `dueno` al que trae el balón si está a radioDueno)
 * - portero: { }                                           (su portero «atento»: reacciona al instante)
 */
const J = (nombre, costo, cuando, tipo, datos = {}) => ({ nombre, costo, cuando, tipo, ...datos });

/** Jugadas de siempre (si las del estilo no sirven en ese momento). */
export const JUGADAS_BASE = {
    balon: [
        J('Pase seguro', 1, 'balon', 'pase', {}),
        J('Arranque', 2, 'balon', 'impulso', { estados: ['acelerado', 'escudo'] }),
        J('Tiro potente', 3, 'balon', 'tiro', { potencia: 1, vel: 1.15, seguro: true }),
    ],
    sin: [
        J('Presión', 1, 'sin', 'presion', { radio: 4, estado: 'lentitud' }),
        J('Barrida limpia', 2, 'sin', 'barrida', {}),
        J('Robo seguro', 3, 'sin', 'robo', { alcance: 5 }),
    ],
};

/** Las 3 jugadas de cada estilo (los nombres son los del catálogo: catalogo.js → JUGADAS). */
export const JUGADAS_ESTILO = {
    goleador: [
        J('Remate de primera', 1, 'balon', 'tiro', { potencia: 0.9, vel: 1.08 }),
        J('Tiro cruzado', 2, 'balon', 'tiro', { potencia: 0.92, vel: 1.12, seguro: true, estadoPortero: 'lentitud' }),
        J('Cañonazo', 3, 'balon', 'tiro', { potencia: 1, vel: 1.22, seguro: true }),
    ],
    contragolpe: [
        J('Arranque', 1, 'balon', 'impulso', { estados: ['acelerado'] }),
        J('Pase largo', 2, 'balon', 'pase', { hueco: true, largo: true, acelera: 2.5 }),
        J('Contra letal', 3, 'balon', 'impulso', { estados: ['acelerado', 'invencible'], segundos: 3 }),
    ],
    posesion: [
        J('Pase corto', 1, 'balon', 'pase', {}),
        J('Pared 1-2', 2, 'balon', 'pase', { hueco: true, acelera: 2 }),
        J('Jugada colectiva', 3, 'balon', 'impulso', { estados: ['acelerado'], equipo: true, segundos: 3, escudo: true, limpiar: true }),
    ],
    muralla: [
        J('Despeje', 1, 'sin', 'presion', { radio: 3, estado: 'lentitud' }),
        J('Barrida limpia', 2, 'sin', 'barrida', {}),
        J('Cerrojo', 3, 'sin', 'area', { radio: 5, estados: ['lentitud'], dueno: 'congelado', radioDueno: 3 }),
    ],
    tecnico: [
        J('Regate simple', 1, 'balon', 'regate', { radio: 3, estado: 'mareo', uno: true }),
        J('Recorte', 2, 'balon', 'regate', { radio: 3, estado: 'aturdido' }),
        J('Lujo imparable', 3, 'balon', 'regate', { radio: 4, estado: 'mareo', estados: ['invencible'] }),
    ],
    presion: [
        J('Presión alta', 1, 'sin', 'presion', { radio: 5, estado: 'lentitud' }),
        J('Robo limpio', 2, 'sin', 'robo', { alcance: 4 }),
        J('Asfixia', 3, 'sin', 'area', { radio: 6, estados: ['lentitud', 'silencio'], dueno: 'aturdido', radioDueno: 3 }),
    ],
    aereo: [
        J('Centro', 1, 'balon', 'pase', { largo: true }),
        J('Cabezazo', 2, 'balon', 'tiro', { potencia: 0.9, vel: 1.12, seguro: true }),
        J('Chilena', 3, 'balon', 'tiro', { potencia: 1, vel: 1.2, seguro: true, estadoPortero: 'mareo' }),
    ],
    porteria: [
        J('Saque largo', 1, 'balon', 'pase', { hueco: true, largo: true }),
        J('Achique', 2, 'sin', 'presion', { radio: 4, estado: 'paralisis' }),
        J('Atajada imposible', 3, 'sin', 'portero', {}),
    ],
};

/**
 * Las 3 jugadas que se ven en los botones para `estilo` según si trae el balón: la del estilo si sirve
 * en ese momento; si no, la de siempre del mismo costo.
 */
export function jugadasDe(estilo, conBalon) {
    const cuando = conBalon ? 'balon' : 'sin';
    const propias = JUGADAS_ESTILO[estilo] || [];
    return [0, 1, 2].map(k => (propias[k]?.cuando === cuando ? propias[k] : JUGADAS_BASE[cuando][k]));
}

// ---------------------------------------------------------------- Stats

/**
 * Curva para el motor: el motor trabaja con 1..99 (velocidades, errores y probabilidades salen de ahí).
 * Hasta 92 queda igual; arriba se aplana hacia 99 sin llegar, así SR, SSR, UR y SP siguen siendo
 * distintos sin romper la física. Lo que pasa de 99 se aprovecha en las stats de combate.
 */
export function curvaMotor(v) {
    const x = Number.isFinite(v) ? v : 1;
    if (x <= 92) return Math.max(1, Math.round(x));
    return Math.round((92 + 7 * (1 - Math.exp(-(x - 92) / 45))) * 10) / 10;
}

export const CRITICO_BASE = 0.05;

/**
 * Stats de combate a partir de las estadísticas ya multiplicadas por la categoría y el nivel (sin tope).
 * - ataque / defensa: poder de ataque y defensa (1..∞).
 * - extraTiro / extraEntrada / extraVel: lo que se gana arriba de 99 (topado) en tiro, entradas y velocidad.
 * - estamina: gasta menos al correr (factor de gasto 0.6..1.2).
 * - critico: probabilidad (5 % base, hasta 25 %). Un crítico: tiro más fuerte y efectos que duran ×1.5.
 * - precision / resistencia: de efectos (contra la resistencia del rival).
 */
export function statsCombate(c) {
    const n = (k) => (Number.isFinite(c[k]) ? c[k] : 50);
    const ataque = n('tiro') * 0.6 + n('control') * 0.4;
    const defensa = n('defensa') * 0.7 + n('control') * 0.3;
    const estamina = Number.isFinite(c.estamina) ? c.estamina : 60;
    const sobre = (v) => Math.max(0, v - 99);
    return {
        ataque: Math.round(ataque),
        defensa: Math.round(defensa),
        extraTiro: Math.min(0.15, sobre(n('tiro')) / 500),
        extraEntrada: Math.min(0.2, sobre(n('defensa')) / 400),
        extraVel: Math.min(0.1, sobre(n('velocidad')) / 600),
        gasto: Math.max(0.6, Math.min(1.2, 1.25 - estamina / 200)),
        critico: Math.min(0.25, CRITICO_BASE + Math.max(0, ataque - 60) / 1200),
        precision: Math.round(n('control') * 0.5 + n('pase') * 0.5),
        resistencia: Math.round(defensa * 0.6 + estamina * 0.4),
    };
}

// ---------------------------------------------------------------- La máquina

/**
 * ¿Le conviene a la máquina usar esta jugada ahora? `s` = situación: { dGol (m a la portería rival),
 * dDueno (m al rival que trae el balón, o null), dMiArco (m del balón a su portería), rivalesCerca }.
 */
export function convieneJugada(jugada, s) {
    switch (jugada.tipo) {
        case 'tiro': return s.dGol < (jugada.costo === 3 ? 22 : 17);
        case 'pase': return s.rivalesCerca >= 1 || !!jugada.largo;
        case 'impulso': return s.dGol < 30;
        case 'regate': return s.rivalesCerca >= 1;
        case 'presion': return s.dDueno !== null && s.dDueno < jugada.radio;
        case 'barrida': return s.dDueno !== null && s.dDueno < 4;
        case 'robo': return s.dDueno !== null && s.dDueno < jugada.alcance;
        case 'area': return s.dDueno !== null && s.dDueno < jugada.radio * 0.7;
        case 'portero': return s.dMiArco < 16;
        default: return false;
    }
}

// ---------------------------------------------------------------- Turnos y balonazos

/**
 * Balón por turnos: cuando un tiro termina (gol, atajada, rebote o balonazo) el balón pasa al otro
 * equipo, al siguiente jugador de campo en la rotación. Reloj de tiro: si el equipo no tira en estos
 * segundos, el que trae el balón tira solo (así se dispara todo el tiempo).
 */
export const TURNOS = Object.freeze({ cambio: 0.6, relojMaquina: 3.5, relojPersona: 6 });

/** Siguiente en la rotación: índice dentro de `n` jugadores de campo. */
export const siguienteTurno = (actual, n) => (n > 0 ? (actual + 1) % n : 0);

/**
 * Lesiones: cada jugador trae aguante (100). Un balonazo (tiro rápido que le pega) le quita aguante
 * según la velocidad y su resistencia; en 0 sale lesionado del partido. El que ya venía lesionado
 * (de otro partido) empieza con la mitad.
 */
export const LESION = Object.freeze({ aguante: 100, lesionado: 50, velMinima: 12, factor: 1.3, recupera: 1, horas: 2, costoCurar: 2000 });

/** Aguante que quita un balonazo: más rápido pega más; la resistencia (0..100+) lo amortigua. */
export function danoBalonazo(velocidad, resistencia, azar = 0.5) {
    if (velocidad < LESION.velMinima) return 0;
    const r = Math.max(0, Math.min(120, Number.isFinite(resistencia) ? resistencia : 50));
    return Math.max(1, Math.round(velocidad * LESION.factor * (1.3 - r / 100) * (0.8 + azar * 0.4)));
}
