// Resumen de jugadores repartido en partes: resumen/jugadores_0 … resumen/jugadores_3.
//
// Un solo documento de Firestore admite 1 MiB (unos 5,000 jugadores de ~190 bytes). Para que quepan
// muchos más, cada jugador vive en la parte que dicta la primera letra de su id (los ids automáticos de
// Firestore usan 0-9, A-Z y a-z, repartidos al azar), así:
// - nadie tiene que guardar ni buscar en qué parte quedó un jugador: se calcula con su id;
// - las partes crecen parejo;
// - las reglas de Firestore pueden calcular la misma parte con expresiones regulares (firestore.rules ·
//   parteResumen). Si cambias las letras de cada parte, cambia también las reglas.
//
// Espejo de PartesJugadores.kt (app Android). Pruebas en scripts/partes-jugadores.test.mjs.

/** Cuántas partes hay. Cambiarlo obliga a repartir de nuevo (la revisión semanal de la app lo hace sola). */
export const PARTES_JUGADORES = 4;

/** Letras con que empiezan los ids, en orden: cada parte toma un tramo seguido. */
const ALFABETO = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';

/** Jugadores que caben con holgura en una parte (~190 bytes c/u → ~850 KB de 1 MiB). */
export const JUGADORES_POR_PARTE = 4500;

/** Jugadores que caben en total. */
export const CAPACIDAD_JUGADORES = PARTES_JUGADORES * JUGADORES_POR_PARTE;

/**
 * Parte (0 a PARTES_JUGADORES - 1) del jugador [id]: 0-9 y A-F → 0, G-U → 1, V-Z y a-k → 2, l-z → 3.
 * Un id que empieza con otro carácter va a la 0.
 */
export function parteJugador(id) {
    const i = ALFABETO.indexOf(String(id ?? '').charAt(0));
    return i < 0 ? 0 : Math.floor((i * PARTES_JUGADORES) / ALFABETO.length);
}

/** Id del documento de una parte dentro de la colección `resumen`: "jugadores_2". */
export const idParte = (n) => `jugadores_${n}`;

/** Ids de los documentos de todas las partes. */
export const idsPartes = () => Array.from({ length: PARTES_JUGADORES }, (_, n) => idParte(n));

/** Id del documento donde vive el jugador [id]. */
export const idParteDe = (id) => idParte(parteJugador(id));

/** Reparte { id: datos } en una lista con un mapa por parte (siempre PARTES_JUGADORES mapas). */
export function repartir(mapa) {
    const partes = Array.from({ length: PARTES_JUGADORES }, () => ({}));
    Object.entries(mapa || {}).forEach(([id, datos]) => { partes[parteJugador(id)][id] = datos; });
    return partes;
}

/** Junta los mapas `jugadores` de las partes en uno solo ({ id: datos }). Las partes que faltan cuentan vacías. */
export function unir(mapas) {
    return Object.assign({}, ...(mapas || []).map(m => (m && typeof m === 'object' ? m : {})));
}

/**
 * Cuántos jugadores hay y qué tan llena está la parte más llena (en %, 0 a 100 o más),
 * para el contador del panel y de la app.
 */
export function ocupacion(ids) {
    const porParte = new Array(PARTES_JUGADORES).fill(0);
    (ids || []).forEach(id => { porParte[parteJugador(id)]++; });
    const total = porParte.reduce((a, b) => a + b, 0);
    const porcentaje = Math.round((Math.max(...porParte) * 100) / JUGADORES_POR_PARTE);
    return { total, porParte, porcentaje, capacidad: CAPACIDAD_JUGADORES };
}

/** Desde qué % de la parte más llena se avisa que hay que agregar partes. */
export const AVISO_OCUPACION = 80;

/** "Espacio usado: 7 % · caben ~18,000" (o el aviso si ya está casi lleno). */
export function textoOcupacion({ porcentaje, capacidad }) {
    const cap = Number(capacidad).toLocaleString('en-US');
    return porcentaje >= AVISO_OCUPACION
        ? `Espacio casi lleno (${porcentaje} %): hay que agregar partes al resumen`
        : `Espacio usado: ${porcentaje} % · caben ~${cap}`;
}
