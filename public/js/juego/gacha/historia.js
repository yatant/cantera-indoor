// Juego gacha: modo historia. 100 niveles en 10 capítulos que se van desbloqueando (ganas uno y se
// abre el siguiente). Cada 10 hay un jefe. Reglas puras: las usan la pantalla y la validación del Worker.
import { ORDEN_CATEGORIAS } from './progreso.js';

export const HISTORIA = Object.freeze({ niveles: 100, porCapitulo: 10, porDia: 15, premioRepetir: { monedas: 150 } });

/** Los 10 capítulos (nombre del lugar y del equipo jefe). */
export const CAPITULOS = Object.freeze([
    { nombre: 'Canchita del barrio', jefe: 'Los Reyes del Barrio', icono: 'fa-house' },
    { nombre: 'Torneo de la escuela', jefe: 'Prefectos FC', icono: 'fa-school' },
    { nombre: 'Liga juvenil', jefe: 'Cachorros Dorados', icono: 'fa-medal' },
    { nombre: 'Copa de la ciudad', jefe: 'Atlético Metrópoli', icono: 'fa-city' },
    { nombre: 'Campeonato regional', jefe: 'Tormenta del Norte', icono: 'fa-mountain' },
    { nombre: 'Nacional indoor', jefe: 'Selección Relámpago', icono: 'fa-flag' },
    { nombre: 'Copa del Mar', jefe: 'Tiburones de Acero', icono: 'fa-water' },
    { nombre: 'Continental', jefe: 'Imperio Volcán', icono: 'fa-earth-americas' },
    { nombre: 'Mundial de cantera', jefe: 'Galácticos Juveniles', icono: 'fa-globe' },
    { nombre: 'Salón de las leyendas', jefe: 'Las Leyendas Eternas', icono: 'fa-crown' },
]);
const RIVALES = ['Halcones', 'Vaqueros', 'Pumas', 'Cometas', 'Lobos', 'Dragones', 'Toros', 'Rayos', 'Búhos'];

/**
 * Poder del rival del nivel `n`: 20,000 en el 1 y 10 millones en el 100. Sube poco al principio y muy
 * rápido al final (los últimos niveles son casi imposibles sin un equipo de varios millones); los jefes
 * traen 12 % más. Se redondea para que se lea fácil.
 */
export function poderHistoria(n) {
    const k = Math.max(1, Math.min(HISTORIA.niveles, Math.floor(n)));
    const t = ((k - 1) / (HISTORIA.niveles - 1)) ** 1.6;
    const jefe = k % HISTORIA.porCapitulo === 0 && k < HISTORIA.niveles ? 1.12 : 1;
    const v = 20000 * 500 ** t * jefe;
    const paso = v >= 1e6 ? 10000 : v >= 1e5 ? 1000 : 100;
    return Math.round(v / paso) * paso;
}

/**
 * Ventaja por poder en el partido: con tu poder / el del rival = 0.5 tus tiros pegan ~40 % menos y los
 * suyos ~70 % más (casi imposible ganar); con más poder que el rival, al revés. Regresa [tuyo, rival].
 */
export function ventajaPoder(mio, rival) {
    if (!(mio > 0) || !(rival > 0)) return [1, 1];
    const m = Math.max(0.25, Math.min(4, mio / rival)) ** 0.75;
    return [Math.round(m * 1000) / 1000, Math.round(1000 / m) / 1000];
}

/** Datos del nivel `n` (1..100): rival, categoría y nivel de sus jugadores, inteligencia, poder y premio. */
export function nivelHistoria(n) {
    const k = Math.max(1, Math.min(HISTORIA.niveles, Math.floor(n)));
    const cap = Math.floor((k - 1) / HISTORIA.porCapitulo);
    const enCap = (k - 1) % HISTORIA.porCapitulo;
    const jefe = enCap === HISTORIA.porCapitulo - 1;
    const categoria = ORDEN_CATEGORIAS[Math.min(ORDEN_CATEGORIAS.length - 1, Math.floor((k - 1) / 13))];
    return {
        n: k, capitulo: cap + 1, enCapitulo: enCap + 1, jefe,
        nombreCapitulo: CAPITULOS[cap].nombre, icono: CAPITULOS[cap].icono,
        rival: jefe ? CAPITULOS[cap].jefe : `${RIVALES[enCap]} de ${CAPITULOS[cap].nombre.split(' ').pop()}`,
        categoria,
        nivel: Math.min(100, 1 + Math.round((k - 1) * 0.95) + (jefe ? 4 : 0)),
        inteligencia: Math.min(5, 1 + Math.floor((k - 1) / 20) + (jefe ? 1 : 0)),
        poder: poderHistoria(k),
        premio: jefe
            ? { monedas: 1000 + 60 * k, diamantes: 40, materialAscenso: 2 }
            : { monedas: 300 + 40 * k, diamantes: 10 },
    };
}

/** Último nivel ganado (0 si ninguno). */
export const historiaGanada = (u) => Math.max(0, Math.min(HISTORIA.niveles, Math.floor(Number(u?.progreso?.historiaCapitulo) || 0)));

/** ¿Está abierto el nivel `n`? (los ganados y el siguiente). */
export const nivelAbierto = (u, n) => n >= 1 && n <= Math.min(HISTORIA.niveles, historiaGanada(u) + 1);

/** Niveles nuevos ganados hoy (los repetidos no cuentan). */
export const historiaHoy = (u, dia) => (u?.progreso?.historiaDia === dia ? u.progreso.historiaHoy || 0 : 0);

/** Estrellas de un partido: 0 si pierdes, 3 sin goles en contra, 2 ganando por 2+, si no 1. */
export function estrellasDe({ gano, golesFavor = 0, golesContra = 0 }) {
    if (!gano) return 0;
    if (golesContra === 0) return 3;
    return golesFavor - golesContra >= 2 ? 2 : 1;
}

/** Estrellas guardadas del nivel `n`. */
export const estrellasNivel = (u, n) => Number(u?.progreso?.historiaEstrellas?.[n]) || 0;

/** Total de estrellas (para la pantalla). */
export const totalEstrellas = (u) => Object.values(u?.progreso?.historiaEstrellas || {}).reduce((s, v) => s + (Number(v) || 0), 0);

/** '' si puede jugar el nivel `n`, o el motivo. */
export function motivoHistoria(u, n, dia) {
    if (!nivelAbierto(u, n)) return 'Gana el nivel anterior para abrirlo';
    if (n > historiaGanada(u) && historiaHoy(u, dia) >= HISTORIA.porDia) return `Ya ganaste ${HISTORIA.porDia} niveles nuevos hoy: vuelve mañana`;
    return '';
}

/**
 * Guarda el resultado del nivel `n`. Si es nuevo y ganó: avanza y regresa el premio completo; si lo
 * repite y gana: mejora estrellas y un premio chico. Regresa { usuario, premio (o null), nuevo, estrellas }.
 */
export function resultadoHistoria(u, n, resultado, dia) {
    const estrellas = estrellasDe(resultado);
    if (!estrellas || motivoHistoria(u, n, dia)) return { usuario: u, premio: null, nuevo: false, estrellas };
    const nuevo = n === historiaGanada(u) + 1;
    const est = { ...(u.progreso?.historiaEstrellas || {}) };
    est[n] = Math.max(est[n] || 0, estrellas);
    const progreso = { ...u.progreso, historiaEstrellas: est };
    if (nuevo) Object.assign(progreso, { historiaCapitulo: n, historiaDia: dia, historiaHoy: historiaHoy(u, dia) + 1 });
    return { usuario: { ...u, progreso }, premio: nuevo ? nivelHistoria(n).premio : HISTORIA.premioRepetir, nuevo, estrellas };
}
