// Copa Cantera · Arcade del complejo: catálogo de minijuegos, estrellas, niveles, récords y misiones del día.
// Se guarda dentro de tu cuenta (progreso.arcade) y sus premios suben el mismo nivel que todo lo demás: experiencia de
// cuenta, monedas y experiencia de tus titulares. Lógica pura (pruebas en scripts/arcade.test.mjs).
import { azar } from '../estadisticas.js';

/** `metas` = puntos para 1, 2 y 3 estrellas. `como` = lo que se lee antes de jugar (celular, computadora). */
export const JUEGOS = Object.freeze({
    tiro: { nombre: 'Tiro maestro', lugar: 'roja', color: '#ff4757', metas: [1200, 3000, 6000], como: ['Desliza hacia donde quieras tirar', 'Haz una curva con el dedo para darle efecto', 'El centro del blanco regala 2 segundos'], teclas: 'Arrastra con el ratón' },
    guantes: { nombre: 'Guantes de acero', lugar: 'verde', color: '#2fd65b', metas: [1500, 4000, 8000], como: ['Mueve los guantes con el dedo', 'Llega antes de que se cierre el aro', 'Las bombas déjalas pasar'], teclas: 'Mueve el ratón' },
    corcholatas: { nombre: 'Corcholatas', lugar: 'azul', color: '#2f8bff', metas: [600, 1600, 2300], como: ['Jala una de tus corcholatas rojas hacia atrás', 'Suelta para tirar', 'Gana quien meta 3 goles'], teclas: 'Arrastra con el ratón' },
    padel: { nombre: 'Pádel', lugar: 'padelAzul', color: '#38bdf8', metas: [700, 1700, 2600], como: ['Arrastra para moverte: le pegas solo', 'La bola sale hacia donde te vas moviendo', 'Con la barra llena, toca Remate'], teclas: 'Flechas para moverte y Espacio para rematar' },
    muro: { nombre: 'Muro de cristal', lugar: 'padelNegra', color: '#d9f24b', metas: [2000, 6000, 12000], como: ['Mueve la raqueta con el dedo', 'Rompe muchos bloques sin que la bola regrese', 'Atrapa las cápsulas'], teclas: 'Mueve el ratón o usa las flechas' },
    tochito: { nombre: 'Tochito', lugar: 'azul', color: '#ffc21f', metas: [1800, 5000, 10000], como: ['Desliza a los lados para cambiar de carril', 'Arriba para saltar, abajo para barrerte', 'Tienes 3 banderas'], teclas: 'Flechas' },
    bateo: { nombre: 'Jonrón', lugar: 'bateo', color: '#ff5a3f', metas: [1500, 3500, 6500], como: ['Toca cuando la pelota llegue al aro', 'Temprano sale a la izquierda y tarde a la derecha', 'Mándala a la zona que brilla: vale doble'], teclas: 'Espacio o clic' },
});
export const IDS = Object.keys(JUEGOS);

/** Estrellas (0 a 3) de una puntuación. */
export const estrellasDe = (juego, puntos) => JUEGOS[juego].metas.filter(m => puntos >= m).length;
/**
 * Lo que paga una partida a tu cuenta, según las estrellas. Es menos que un partido porque no gasta energía. Las
 * primeras PARTIDAS_PREMIADAS del día pagan completo y las demás la quinta parte.
 */
export const PARTIDAS_PREMIADAS = 12;
export function premioDe(juego, puntos, jugadasHoy = 0) {
    const e = estrellasDe(juego, puntos), k = jugadasHoy < PARTIDAS_PREMIADAS ? 1 : 0.2;
    return { xp: Math.round((15 + e * 15) * k), monedas: Math.round((60 + e * 120) * k), xpJugador: Math.round((10 + e * 10) * k) };
}
/** Puntos del vestidor (uniformes y balones) que deja una partida. */
export const puntosVestidor = (juego, puntos) => 200 + estrellasDe(juego, puntos) * 400;

export const nuevoArcade = () => ({ v: 1, records: {}, estrellas: {}, jugadas: {}, dia: 0, hoy: 0, avance: {}, cobradas: [] });
/** Revisa lo guardado en la cuenta; si falta o es de otra forma, empieza de cero. */
export function leerArcade(g) {
    const n = nuevoArcade();
    if (!g || typeof g !== 'object' || g.v !== 1) return n;
    const mapa = (m) => Object.fromEntries(IDS.filter(id => Number(m?.[id]) > 0).map(id => [id, Number(m[id])]));
    return {
        v: 1, records: mapa(g.records), estrellas: mapa(g.estrellas), jugadas: mapa(g.jugadas),
        dia: Number(g.dia) || 0, hoy: Math.max(0, Number(g.hoy) || 0), avance: g.avance && typeof g.avance === 'object' ? g.avance : {}, cobradas: Array.isArray(g.cobradas) ? g.cobradas : [],
    };
}
export const totalEstrellas = (a) => IDS.reduce((t, id) => t + (a.estrellas[id] || 0), 0);
export const ESTRELLAS_MAXIMAS = IDS.length * 3;

// ---------------------------------------------------------------- Misiones del día
// Cada misión mide un «hecho» que reporta el minijuego al terminar. `maximo`: cuenta el mejor de una partida; si no, se suman.
const POSIBLES = [
    { id: 'tiro-centros', juego: 'tiro', hecho: 'centros', meta: 8, texto: 'Pega 8 centros en Tiro maestro' },
    { id: 'tiro-racha', juego: 'tiro', hecho: 'racha', meta: 6, maximo: true, texto: 'Racha de 6 blancos en Tiro maestro' },
    { id: 'guantes-atajadas', juego: 'guantes', hecho: 'atajadas', meta: 40, texto: 'Ataja 40 balones en Guantes de acero' },
    { id: 'guantes-racha', juego: 'guantes', hecho: 'racha', meta: 15, maximo: true, texto: 'Racha de 15 atajadas en Guantes de acero' },
    { id: 'corcholatas-goles', juego: 'corcholatas', hecho: 'goles', meta: 5, texto: 'Mete 5 goles en Corcholatas' },
    { id: 'corcholatas-gana', juego: 'corcholatas', hecho: 'ganados', meta: 1, texto: 'Gana un partido de Corcholatas' },
    { id: 'padel-puntos', juego: 'padel', hecho: 'ganados', meta: 10, texto: 'Gana 10 puntos en Pádel' },
    { id: 'padel-peloteo', juego: 'padel', hecho: 'peloteo', meta: 12, maximo: true, texto: 'Peloteo de 12 golpes en Pádel' },
    { id: 'muro-bloques', juego: 'muro', hecho: 'bloques', meta: 60, texto: 'Rompe 60 bloques en Muro de cristal' },
    { id: 'muro-racha', juego: 'muro', hecho: 'racha', meta: 8, maximo: true, texto: 'Rompe 8 bloques de un solo raquetazo' },
    { id: 'tochito-yardas', juego: 'tochito', hecho: 'yardas', meta: 600, texto: 'Corre 600 yardas en Tochito' },
    { id: 'tochito-anotacion', juego: 'tochito', hecho: 'anotaciones', meta: 3, maximo: true, texto: '3 anotaciones en una carrera de Tochito' },
    { id: 'bateo-jonrones', juego: 'bateo', hecho: 'jonrones', meta: 6, texto: 'Batea 6 jonrones' },
    { id: 'bateo-lejos', juego: 'bateo', hecho: 'lejos', meta: 130, maximo: true, texto: 'Manda una pelota a 130 metros' },
];
export const PREMIO_MISION = Object.freeze({ xp: 40, monedas: 1000, xpJugador: 20, vestidor: 1500 });

/** Las 3 misiones de un día (AAAAMMDD), de 3 minijuegos distintos y las mismas para todos. */
export function misionesDe(dia) {
    const rnd = azar(dia * 31 + 7), quedan = [...POSIBLES], salen = [];
    while (salen.length < 3) {
        const m = quedan.splice(Math.floor(rnd() * quedan.length), 1)[0];
        if (!salen.some(x => x.juego === m.juego)) salen.push(m);
    }
    return salen;
}
/** El estado con el día puesto: si cambió, el avance de las misiones empieza de cero. */
export const alDia = (a, dia) => (a.dia === dia ? a : { ...a, dia, hoy: 0, avance: {}, cobradas: [] });

/**
 * Guarda una partida. `hechos` = { centros, racha, … } del minijuego. Regresa { arcade, estrellas, record,
 * mejor, xp, monedas, xpJugador, vestidor, cumplidas } con lo que hay que celebrar.
 */
export function registrarPartida(antes, juego, puntos, hechos, dia) {
    const a = alDia(antes, dia), n = structuredClone(a);
    puntos = Math.max(0, Math.round(puntos));
    const estrellas = estrellasDe(juego, puntos), mejor = a.records[juego] || 0;
    n.jugadas[juego] = (a.jugadas[juego] || 0) + 1;
    n.records[juego] = Math.max(mejor, puntos);
    n.estrellas[juego] = Math.max(a.estrellas[juego] || 0, estrellas);
    n.hoy = a.hoy + 1;
    const premio = premioDe(juego, puntos, a.hoy);
    let vestidor = puntosVestidor(juego, puntos);
    const cumplidas = [];
    for (const m of misionesDe(dia)) {
        if (m.juego !== juego || n.cobradas.includes(m.id)) continue;
        const v = Math.max(0, Math.round(hechos?.[m.hecho] || 0)), lleva = Number(n.avance[m.id]) || 0;
        n.avance[m.id] = m.maximo ? Math.max(lleva, v) : lleva + v;
        if (n.avance[m.id] >= m.meta) { n.cobradas.push(m.id); cumplidas.push(m); for (const k of ['xp', 'monedas', 'xpJugador']) premio[k] += PREMIO_MISION[k]; vestidor += PREMIO_MISION.vestidor; }
    }
    return { arcade: n, estrellas, record: puntos > mejor && puntos > 0, mejor, ...premio, vestidor, cumplidas };
}

/** Minijuego sorpresa: de preferencia uno que falte de jugar o con menos estrellas, y no el último. */
export function sorpresa(a, ultimo, rnd = Math.random) {
    const otros = IDS.filter(id => id !== ultimo), minimo = Math.min(...otros.map(id => a.estrellas[id] || 0));
    const buenos = otros.filter(id => (a.estrellas[id] || 0) === minimo);
    return buenos[Math.floor(rnd() * buenos.length)];
}
