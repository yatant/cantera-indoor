// Juego gacha: reglas puras de las secciones «Formación» (cancha con los titulares y la banca para
// arrastrar) y «Equipo» (lista por poder y menú de mejoras). Sin DOM: se prueban en
// scripts/gacha-formacion.test.mjs.
import { FORMACIONES, NOMBRES_FORMACION } from '../cancha.js';

export const LISTA_FORMACIONES = ['2-1-2', '3-1-1', '1-3-1', '1-2-2'];
export { NOMBRES_FORMACION };

export const CORTO_PAPEL = { portero: 'POR', defensa: 'DEF', medio: 'MED', delantero: 'DEL' };

/**
 * Papel de cada lugar según las filas de la formación (el orden de lugares de cancha.js va de atrás hacia
 * adelante): «1-2-2» → portero, 1 defensa, 2 medios y 2 delanteros. Con 2 filas no hay medios.
 */
export function papelesFormacion(formacion) {
    const filas = String(LISTA_FORMACIONES.includes(formacion) ? formacion : '2-1-2').split('-').map(Number);
    const nombres = filas.length === 3 ? ['defensa', 'medio', 'delantero'] : ['defensa', 'delantero'];
    return ['portero', ...filas.flatMap((n, k) => Array(n).fill(nombres[k] || 'delantero'))];
}

/**
 * Dónde se pinta cada titular en la cancha vertical (tu portería abajo), en % del ancho y del alto.
 * El portero va fijo abajo; los de campo (y de 0.17 a 0.6 en cancha.js) se estiran del 68 % al 14 %
 * para que no se encimen los avatares.
 */
export function lugaresFormacion(formacion) {
    const lugares = FORMACIONES[formacion] || FORMACIONES['2-1-2'];
    const redondo = (v) => Math.round(v * 10) / 10;
    return lugares.map(({ x, y }, i) => ({
        left: redondo(x * 100),
        top: i === 0 ? 89 : redondo(Math.min(70, Math.max(14, 68 - (y - 0.17) / 0.43 * 54))),
    }));
}

/**
 * Cambia a dos jugadores. Si uno es titular y el otro de la banca, el de la banca entra en el lugar
 * del titular (y si estaba en la segunda alineación, el que sale toma su lugar ahí, para que nadie
 * quede en las dos). Si los dos son titulares, cambian de lugar. Regresa el usuario nuevo o el mismo
 * si el cambio no aplica (dos de la banca, el mismo jugador o un id que no tienes).
 */
export function cambiarJugadores(usuario, a, b) {
    const al = usuario.alineacion || [];
    if (!a || !b || a === b || !usuario.jugadores?.[a] || !usuario.jugadores?.[b]) return usuario;
    const ia = al.indexOf(a), ib = al.indexOf(b);
    if (ia < 0 && ib < 0) return usuario;
    if (ia >= 0 && ib >= 0) {
        const nueva = [...al];
        nueva[ia] = b; nueva[ib] = a;
        return { ...usuario, alineacion: nueva };
    }
    const [entra, sale] = ia < 0 ? [a, b] : [b, a];
    const alineacion = al.map(x => (x === sale ? entra : x));
    const alB = usuario.alineacionB || [];
    const alineacionB = alB.includes(entra) ? alB.map(x => (x === entra ? sale : x)) : alB;
    return { ...usuario, alineacion, alineacionB };
}

/** Ids ordenados del más poderoso al más débil (empate: por id, para que no brinquen). */
export function ordenarPorPoder(ids, poderDe) {
    return [...ids].sort((x, y) => poderDe(y) - poderDe(x) || (x < y ? -1 : x > y ? 1 : 0));
}

/** Menú de mejoras de la sección Equipo; `clave`: lo que pide desbloquear (progreso.js → desbloqueado).
 *  Estrellas y categoría no llevan candado aquí: sus botones ya dicen el motivo (motivoEstrella, motivoAscenso). */
export const MENU_MEJORAS = [
    { id: 'nivel', icono: 'fa-arrow-trend-up', nombre: 'Nivel', clave: null },
    { id: 'estrellas', icono: 'fa-star', nombre: 'Estrellas', clave: null },
    { id: 'categoria', icono: 'fa-layer-group', nombre: 'Categoría', clave: null },
    { id: 'habilidades', icono: 'fa-book', nombre: 'Habilidades', clave: 'habilidades' },
    { id: 'potencial', icono: 'fa-dharmachakra', nombre: 'Potencial', clave: 'potencial' },
    { id: 'botin', icono: 'fa-shield-halved', nombre: 'Botín', clave: 'arma' },
    { id: 'almas', icono: 'fa-wand-sparkles', nombre: 'Almas', clave: 'almas' },
];
