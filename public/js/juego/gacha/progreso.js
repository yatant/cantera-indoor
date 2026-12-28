// Juego gacha, fase 3: progreso (pestañas Desbloqueos, Categorias y Mecanicas → Progreso, Habilidades,
// Química y Tablero del Excel).
// - Candados por nivel de cuenta: qué mecánicas, modos y tiendas se pueden usar (no se guarda: sale del nivel).
// - Estrellas con fragmentos (1★ a 7★), nivel máximo por estrellas y categoría, ascensos C → SP, entrenar
//   con monedas, mejorar habilidades (1 a 10), potencial de 7 puertas (esencia de la torre) y química (formación, estilos, vínculos).
// - Lo que todo eso suma a las estadísticas del partido (multiplicadores y kit).
// Lógica pura, compartida con el Worker (validación). Pruebas en scripts/gacha.test.mjs.

// ---------------------------------------------------------------- Candados (pestaña Desbloqueos)

import { MVP } from './mvp.js';

/** Nivel de cuenta en que se abre cada cosa. Lo que no está aquí está abierto desde el nivel 1. */
export const DESBLOQUEOS = {
    // Fase 2 (partido)
    jugada3: 3, estamina: 2, aturdido: 3, lentitud: 3, escudo: 4, congelado: 5, critico: 6, acelerado: 6, furiaEvento: 6,
    mareo: 7, energiaAccion: 8, precisionEfectos: 9, inmunidad: 10, atento: 10, paralisis: 11, limpiar: 11, silencio: 13, invencible: 14,
    // Fase 3 (progreso)
    fragmentos: 2, estrellas: 3, bonoFormacion: 4, ascenso: 4, habilidades: 5, estilos: 6, vinculos: 7, reto: 8,
    potencial: 15, talento: 18, seisPuertas: 40,
    // Fase 4 (economía)
    diamantes: 2, sobres: 2, misiones: 2, equipo: 8, torre: 12, eventos: 14, almas: 18, arma: 20, artefactos: 25, despertarArma: 30,
    // Fase 5 (con otros usuarios)
    duelo: 3, ranking: 5, ayuda: 9, arena: 15, liga: 16, copaGamers: 17, rey: 19, club: 20, guerraRecursos: 21, jefeClub: 24, partidoDoble: 28, guerra: 32,
};
export const nivelPara = (clave) => DESBLOQUEOS[clave] || 1;
export const desbloqueado = (nivelCuenta, clave) => (nivelCuenta || 1) >= nivelPara(clave);
/** Texto del candado. */
export const textoCandado = (clave) => `Se desbloquea en nivel ${nivelPara(clave)}`;

/** Estado del partido → clave de desbloqueo (el estado no entra si la cuenta no lo tiene). */
export const DESBLOQUEO_ESTADO = {
    aturdido: 'aturdido', lentitud: 'lentitud', escudo: 'escudo', congelado: 'congelado', mareo: 'mareo', paralisis: 'paralisis',
    silencio: 'silencio', inmunidad: 'inmunidad', invencible: 'invencible', acelerado: 'acelerado', atento: 'atento',
};
export const estadoAbierto = (nivelCuenta, estado) => !DESBLOQUEO_ESTADO[estado] || desbloqueado(nivelCuenta, DESBLOQUEO_ESTADO[estado]);

// ---------------------------------------------------------------- Estrellas y nivel máximo

/**
 * Estrellas: después de las 7 normales vienen 7 amarillas, 7 rojas y 7 doradas (28 en total; se guardan
 * como un solo número, `estrellas` de 1 a 28). Las normales suben el nivel máximo; las de color suben
 * todas las estadísticas: cada amarilla +1 %, cada roja +2 % y cada dorada +3 % (+42 % con las 28).
 */
export const ESTRELLAS_MAX = 28;
export const COLORES_ESTRELLA = [
    { id: 'normal', uno: 'normal', varias: 'normales', desde: 1, bono: 0 },
    { id: 'amarilla', uno: 'amarilla', varias: 'amarillas', desde: 8, bono: 0.01 },
    { id: 'roja', uno: 'roja', varias: 'rojas', desde: 15, bono: 0.02 },
    { id: 'dorada', uno: 'dorada', varias: 'doradas', desde: 22, bono: 0.03 },
];
/** Fragmentos del jugador para llegar a cada estrella: normales 10→160, amarillas 200→380, rojas 450→750 y doradas 900→1,500. */
export const COSTO_ESTRELLA = [
    0, 0, 10, 20, 40, 80, 120, 160,
    200, 230, 260, 290, 320, 350, 380,
    450, 500, 550, 600, 650, 700, 750,
    900, 1000, 1100, 1200, 1300, 1400, 1500,
];
const estrellasDe = (e) => Math.max(1, Math.min(ESTRELLAS_MAX, Math.floor(e) || 1));
/** Color de la estrella `e` y cuántas lleva de ese color (1 a 7). */
export function filaEstrella(e) {
    e = estrellasDe(e);
    const k = e <= 7 ? 0 : Math.floor((e - 8) / 7) + 1;
    return { color: COLORES_ESTRELLA[k], n: e - COLORES_ESTRELLA[k].desde + 1 };
}
/** Lo que suben las estadísticas por las estrellas de color (0.42 con las 28). */
export function bonoEstrellas(e) {
    e = estrellasDe(e);
    return Math.round(COLORES_ESTRELLA.reduce((t, c) => t + Math.max(0, Math.min(7, e - c.desde + 1)) * c.bono, 0) * 1000) / 1000;
}
/** Nombre corto: «5★», «1★ amarilla», «3★ rojas». */
export function nombreEstrella(e) {
    const { color, n } = filaEstrella(e);
    return color.id === 'normal' ? `${n}★` : `${n}★ ${n === 1 ? color.uno : color.varias}`;
}
/**
 * Las 7 estrellas como se ven en la carta: las del color actual y el resto del color anterior (con
 * `vacias` las normales que faltan salen como ☆). HTML con clases est-normal, est-amarilla…
 */
export function estrellasHtml(e, vacias = false) {
    const { color, n } = filaEstrella(e);
    const k = COLORES_ESTRELLA.indexOf(color);
    const resto = 7 - n;
    const atras = k === 0 ? (vacias && resto ? `<i class="est-vacia">${'☆'.repeat(resto)}</i>` : '') : resto ? `<i class="est-${COLORES_ESTRELLA[k - 1].id}">${'★'.repeat(resto)}</i>` : '';
    return `<span class="estrellas" title="${nombreEstrella(e)}"><i class="est-${color.id}">${'★'.repeat(n)}</i>${atras}</span>`;
}
/** Nivel máximo por estrellas: 1★ = 20 … 7★ = 100. */
export const NIVEL_POR_ESTRELLAS = [0, 20, 33, 47, 60, 73, 87, 100];
/** Fragmentos para conseguir a un jugador que no tienes. */
export const FRAGMENTOS_RECLUTAR = 10;
/** Jugadores que caben en la plantilla: para reclutar a otro hay que despedir a uno (plantilla.js). */
export const MAX_JUGADORES = 30;
export const plantillaLlena = (u) => Object.keys(u?.jugadores || {}).length >= MAX_JUGADORES;
/** De quién salen los fragmentos al azar: con la plantilla llena, solo de los que ya tienes. */
export function repartibles(u, catalogo) {
    if (!plantillaLlena(u)) return catalogo;
    const mios = catalogo.filter(j => u.jugadores[j.id]);
    return mios.length ? mios : catalogo;
}

const NIVEL_CATEGORIA = { C: 20, B: 30, A: 40, S: 50, SR: 60, SSR: 70, UR: 80, SP: 90, SS: 100, SSS: 110 };
export const ORDEN_CATEGORIAS = ['C', 'B', 'A', 'S', 'SR', 'SSR', 'UR', 'SP', 'SS', 'SSS'];
const ordenCat = (c) => ORDEN_CATEGORIAS.indexOf(c);

// ---------------------------------------------------------------- Categoría base (la pone el administrador)

/**
 * Categoría base de cada jugador del catálogo: la pone el administrador en /juego/admin/ → Catálogo
 * (sin base = C). Todos empiezan en C, pero la base marca hasta dónde pueden ascender con artefacto:
 * base C a SSR → hasta UR; base UR → hasta SSS.
 */
export const BASES = ['C', 'B', 'A', 'S', 'SR', 'SSR', 'UR'];
export const baseValida = (b) => BASES.includes(b);
export const baseDe = (b) => (baseValida(b) ? b : 'C');
export const topeDeBase = (b) => (ordenCat(baseDe(b)) >= ordenCat('UR') ? 'SSS' : 'UR');
/** ¿La categoría `cat` está dentro de lo que permite la base? */
export const dentroDeBase = (cat, b) => ordenCat(cat) <= ordenCat(topeDeBase(b));

/** Nivel máximo de un jugador: lo que permitan su categoría y sus estrellas (el menor). */
export function nivelMaximoJugador(j) {
    // MVP de evento (mvp.js): su tope es el de su categoría SP/SS/SSS, sin depender de estrellas
    if (j?.mvp && MVP[j.mvp]) return MVP[j.mvp].nivelMaximo;
    // Con 7★ un SSS llega a 110 (las demás categorías se quedan en su propio tope)
    const e = Math.max(1, Math.min(7, j?.estrellas || 1));
    return Math.min(NIVEL_CATEGORIA[j?.categoria] || 20, e === 7 ? 110 : NIVEL_POR_ESTRELLAS[e]);
}

// ---------------------------------------------------------------- Niveles 100 → 200 con diamantes

/**
 * Del nivel 100 al 200 ya no se sube con XP ni monedas: cada nivel se compra con diamantes. Se abre cuando el
 * jugador llega a su tope normal y ese tope es 100 o más (SS, SSS y MVP SS/SSS con sus estrellas).
 */
export const NIVEL_DIAMANTE = { desde: 100, hasta: 200 };
/** Tope absoluto del jugador: el normal, o 200 si su tope normal llega a 100. */
export const nivelTopeTotal = (j) => (nivelMaximoJugador(j) >= NIVEL_DIAMANTE.desde ? NIVEL_DIAMANTE.hasta : nivelMaximoJugador(j));
/** Diamantes para pasar del nivel `n` al siguiente: 500 en el 100 y cada nivel 3.5 % más (unos 15,000 en el 199). */
export const costoNivelDiamante = (n) => Math.round((500 * 1.035 ** Math.max(0, n - NIVEL_DIAMANTE.desde)) / 10) * 10;
/**
 * Lo que suman al factor de estadísticas los niveles arriba del 100, además del 1 % de siempre: el nivel 101 da
 * +0.02 %, el 150 +1 % y el 200 +2 % extra (cada nivel rinde más que el anterior; en el 200 el extra total es +101 %).
 */
export const bonoNivelAlto = (nivel) => { const k = Math.max(0, Math.min(NIVEL_DIAMANTE.hasta - NIVEL_DIAMANTE.desde, nivel - NIVEL_DIAMANTE.desde)); return 0.0002 * k * (k + 1) / 2; };
export function motivoNivelDiamante(u, id) {
    const j = u.jugadores?.[id];
    if (!j) return 'Jugador inválido';
    const normal = nivelMaximoJugador(j);
    if (normal < NIVEL_DIAMANTE.desde) return `Con diamantes se sube desde el nivel ${NIVEL_DIAMANTE.desde} (SS o SSS)`;
    if (j.nivel < normal) return `Primero llega a su nivel ${normal} entrenando`;
    if (j.nivel >= NIVEL_DIAMANTE.hasta) return `Llegó al nivel ${NIVEL_DIAMANTE.hasta}: el máximo`;
    if ((u.recursos?.diamantes || 0) < costoNivelDiamante(j.nivel)) return 'Faltan diamantes';
    return '';
}
export function subirNivelDiamante(u, id) {
    if (motivoNivelDiamante(u, id)) return u;
    const j = u.jugadores[id];
    return { ...u, recursos: { ...u.recursos, diamantes: u.recursos.diamantes - costoNivelDiamante(j.nivel) }, jugadores: { ...u.jugadores, [id]: { ...j, nivel: j.nivel + 1, xp: 0 } } };
}

/** ¿Puede subir de estrella? Regresa '' si sí o el motivo. */
export function motivoEstrella(j, nivelCuenta) {
    if (!desbloqueado(nivelCuenta, 'estrellas')) return textoCandado('estrellas');
    if (j.estrellas >= ESTRELLAS_MAX) return 'Ya tiene las 7★ doradas';
    const costo = COSTO_ESTRELLA[j.estrellas + 1];
    if ((j.fragmentos || 0) < costo) return `Faltan ${costo - (j.fragmentos || 0)} fragmentos`;
    return '';
}
export function subirEstrella(j) {
    return { ...j, estrellas: j.estrellas + 1, fragmentos: j.fragmentos - COSTO_ESTRELLA[j.estrellas + 1] };
}

// ---------------------------------------------------------------- Ascensos (pestaña Categorias)

/**
 * Lo que pide subir A esa categoría: nivel actual, fragmentos, monedas, material de ascenso y nivel del
 * mejor artefacto de ese jugador (SSR 5, UR 25, SP 50, SS 75, SSS 100). SP, SS y SSS solo con base UR.
 */
export const ASCENSOS = {
    B: { nivel: 20, fragmentos: 20, monedas: 2000, material: 0, artefacto: 0 },
    A: { nivel: 30, fragmentos: 40, monedas: 5000, material: 0, artefacto: 0 },
    S: { nivel: 40, fragmentos: 60, monedas: 10000, material: 5, artefacto: 0 },
    SR: { nivel: 50, fragmentos: 80, monedas: 20000, material: 10, artefacto: 0 },
    SSR: { nivel: 60, fragmentos: 100, monedas: 40000, material: 15, artefacto: 5 },
    UR: { nivel: 70, fragmentos: 120, monedas: 70000, material: 20, artefacto: 25 },
    SP: { nivel: 80, fragmentos: 150, monedas: 120000, material: 30, artefacto: 50 },
    SS: { nivel: 90, fragmentos: 220, monedas: 250000, material: 45, artefacto: 75 },
    SSS: { nivel: 100, fragmentos: 320, monedas: 450000, material: 70, artefacto: 100 },
};
export const siguienteCategoria = (c) => ORDEN_CATEGORIAS[ordenCat(c) + 1] || null;
/** Mejor artefacto de ese jugador (cada jugador sube los suyos). */
export const mejorArtefacto = (j) => Math.max(0, ...Object.values(j?.artefactos || {}).map(n => n || 0));

/** ¿Puede ascender? `base` = su categoría base del catálogo (máx. 1 ascenso por día). Regresa '' o el motivo. */
export function motivoAscenso(u, id, base = 'C') {
    const j = u.jugadores[id];
    if (!desbloqueado(u.nivelCuenta, 'ascenso')) return textoCandado('ascenso');
    if (j.mvp) return 'Un MVP no asciende: ya nació en su categoría';
    const sig = siguienteCategoria(j.categoria);
    if (!sig) return 'Ya está en la categoría más alta';
    if (!dentroDeBase(sig, base)) return `Base ${baseDe(base)}: llega hasta ${topeDeBase(base)}`;
    const r = ASCENSOS[sig];
    if (j.nivel < r.nivel) return `Necesita nivel ${r.nivel}`;
    if ((j.fragmentos || 0) < r.fragmentos) return `Faltan ${r.fragmentos - (j.fragmentos || 0)} fragmentos`;
    if ((u.recursos.monedas || 0) < r.monedas) return 'Faltan monedas';
    if ((u.recursos.materialAscenso || 0) < r.material) return 'Falta material de ascenso';
    if (mejorArtefacto(j) < r.artefacto) return `Necesita un artefacto nivel ${r.artefacto} (en su Equipo)`;
    if (j.ascensoDia && j.ascensoDia === u.diario?.fecha) return 'Solo 1 ascenso por día';
    return '';
}
export function ascender(u, id) {
    const j = u.jugadores[id], sig = siguienteCategoria(j.categoria), r = ASCENSOS[sig];
    return {
        ...u,
        recursos: { ...u.recursos, monedas: u.recursos.monedas - r.monedas, materialAscenso: u.recursos.materialAscenso - r.material },
        jugadores: { ...u.jugadores, [id]: { ...j, categoria: sig, fragmentos: j.fragmentos - r.fragmentos, ascensoDia: u.diario?.fecha || null } },
    };
}

// ---------------------------------------------------------------- Fragmentos globales

/** Los fragmentos globales sirven para cualquier jugador de base C a SSR (no UR ni MVP). */
export const BASES_GLOBALES = ['C', 'B', 'A', 'S', 'SR', 'SSR'];
export const aceptaGlobales = (j, base) => !!j && !j.mvp && BASES_GLOBALES.includes(baseDe(base));
export function motivoGlobales(u, id, base, n) {
    const j = u.jugadores[id];
    if (!desbloqueado(u.nivelCuenta, 'fragmentos')) return textoCandado('fragmentos');
    if (!aceptaGlobales(j, base)) return 'Los fragmentos globales son para jugadores de base C a SSR';
    if (!Number.isInteger(n) || n < 1) return 'Cantidad inválida';
    if ((u.recursos.fragmentosGlobales || 0) < n) return 'Faltan fragmentos globales';
    return '';
}
/** Pasa `n` fragmentos globales a los fragmentos del jugador. */
export function usarGlobales(u, id, n) {
    const j = u.jugadores[id];
    return {
        ...u,
        recursos: { ...u.recursos, fragmentosGlobales: u.recursos.fragmentosGlobales - n },
        jugadores: { ...u.jugadores, [id]: { ...j, fragmentos: (j.fragmentos || 0) + n } },
    };
}

// ---------------------------------------------------------------- Entrenar (monedas → un nivel)

/** Monedas para entrenar +1 nivel; un rango más alto pide más (FACTOR_RANGO) y un MVP, su multiplicador. */
export const costoEntrenar = (nivel, mvp = null, categoria = 'C') => Math.round((100 + 40 * nivel) * (MVP[mvp]?.costoEntrenar || 1) * (mvp ? 1 : factorRango(categoria)));

// ---------------------------------------------------------------- Habilidades (1 a 10)

/** Mejorar la habilidad k (0..2 jugadas, 3 súper) de nivel n a n+1: libros = n y monedas = 500 × n, por el rango. */
export const costoHabilidad = (n, categoria = 'C') => ({ libros: Math.ceil(n * Math.sqrt(factorRango(categoria))), monedas: Math.round(500 * n * factorRango(categoria)) });
export function motivoHabilidad(u, id, k) {
    if (!desbloqueado(u.nivelCuenta, 'habilidades')) return textoCandado('habilidades');
    const n = u.jugadores[id].habilidades[k];
    if (n >= 10) return 'Nivel máximo';
    const c = costoHabilidad(n, u.jugadores[id].categoria);
    if ((u.recursos.libroHabilidad || 0) < c.libros) return 'Faltan libros de habilidad';
    if ((u.recursos.monedas || 0) < c.monedas) return 'Faltan monedas';
    return '';
}
export function mejorarHabilidad(u, id, k) {
    const j = u.jugadores[id], n = j.habilidades[k], c = costoHabilidad(n, j.categoria);
    const habilidades = j.habilidades.slice(); habilidades[k] = n + 1;
    return {
        ...u,
        recursos: { ...u.recursos, libroHabilidad: u.recursos.libroHabilidad - c.libros, monedas: u.recursos.monedas - c.monedas },
        jugadores: { ...u.jugadores, [id]: { ...j, habilidades } },
    };
}

// ---------------------------------------------------------------- Potencial (7 puertas con esencia de la torre)

/**
 * El potencial ya no se abre con monedas: se llena con **esencia de potencial** (recurso `materialPotencial`), que
 * sale de la torre. Cada esencia es un punto: la puerta 1 pide 100 puntos en C, cada puerta un 20 % más que la
 * anterior y todo se multiplica por el rango del jugador (FACTOR_RANGO): un C llena las 7 con ~1,290 y un SSS con
 * ~10,000. Cada punto sube un poco sus estadísticas (hasta +20 % con todo lleno) y cada puerta da su premio.
 */
export const PUERTAS_MAX = 7;
/** Cuánto más pide un jugador según su rango (también encarece entrenar y habilidades). */
export const FACTOR_RANGO = { C: 1, B: 1.25, A: 1.5, S: 1.9, SR: 2.4, SSR: 3, UR: 3.8, SP: 4.8, SS: 6.1, SSS: 7.75 };
export const factorRango = (categoria) => FACTOR_RANGO[categoria] || 1;
/** Puntos que pide la puerta n (1..7) para un jugador de esa categoría. */
/**
 * Lo que pide la primera puerta de un C (cada una 20 % más y ×factorRango). Las 7 de un C suman ~12,700:
 * con el tope de 420 esencias al día (TOPES_RECURSOS_DIA en reglas.js) tardan al menos 30 días (unos 38 jugando
 * la torre al máximo) y un SSS unos 10 meses.
 */
export const BASE_PUERTA = 980;
export const puntosPuerta = (n, categoria) => Math.round(BASE_PUERTA * 1.2 ** (n - 1) * factorRango(categoria));
/** Puntos de las 7 puertas juntas. */
export const puntosPotencialTotal = (categoria) => Array.from({ length: PUERTAS_MAX }, (_, k) => puntosPuerta(k + 1, categoria)).reduce((a, b) => a + b, 0);
/** Puntos metidos hasta ahora (puertas abiertas + lo que lleva en la siguiente). */
export function puntosPotencial(j) {
    let t = j.potencialPuntos || 0;
    for (let n = 1; n <= Math.min(PUERTAS_MAX, j.potencial || 0); n++) t += puntosPuerta(n, j.categoria);
    return t;
}
/** Lo que suben sus estadísticas los puntos de potencial: proporcional, hasta +20 % con las 7 llenas. */
export const BONO_POTENCIAL_MAX = 0.2;
export const bonoPuntosPotencial = (j) => BONO_POTENCIAL_MAX * Math.min(1, puntosPotencial(j) / puntosPotencialTotal(j.categoria));
/** Qué da cada puerta al abrirse. */
export const PUERTAS = [null,
    'Jugada 1 +10 %', 'Jugada 2 +10 %', 'Jugada 3 +10 %', 'Estadísticas +5 %', 'Estadísticas +5 %', 'Sexta puerta: el súper cambia por completo (+50 %)', 'Séptima puerta: estadísticas +10 %'];

export function motivoPotencial(u, id, cuanto = 1) {
    const j = u.jugadores[id], n = (j.potencial || 0) + 1;
    if (!desbloqueado(u.nivelCuenta, 'potencial')) return textoCandado('potencial');
    if (n > PUERTAS_MAX) return 'Las 7 puertas están abiertas';
    if (n >= 6 && !desbloqueado(u.nivelCuenta, 'seisPuertas')) return textoCandado('seisPuertas');
    if ((u.recursos.materialPotencial || 0) < Math.max(1, cuanto)) return 'Falta esencia de potencial (sale en la torre)';
    return '';
}
/**
 * Mete `cuanto` esencias de potencial (o las que alcancen, sin pasar de la última puerta que se puede abrir):
 * cada una es un punto y al llenar una puerta se abre y lo que sobra pasa a la siguiente.
 */
export function usarPotencial(u, id, cuanto = 1) {
    if (motivoPotencial(u, id, 1)) return u;
    const j = u.jugadores[id];
    const tope = desbloqueado(u.nivelCuenta, 'seisPuertas') ? PUERTAS_MAX : 5;
    let puertas = j.potencial || 0, puntos = (j.potencialPuntos || 0), quedan = Math.min(Math.max(1, Math.floor(cuanto)), u.recursos.materialPotencial || 0), usadas = 0;
    while (quedan > 0 && puertas < tope) {
        const falta = puntosPuerta(puertas + 1, j.categoria) - puntos, mete = Math.min(falta, quedan);
        puntos += mete; quedan -= mete; usadas += mete;
        if (puntos >= puntosPuerta(puertas + 1, j.categoria)) { puertas++; puntos = 0; }
    }
    return {
        ...u,
        recursos: { ...u.recursos, materialPotencial: u.recursos.materialPotencial - usadas },
        jugadores: { ...u.jugadores, [id]: { ...j, potencial: puertas, potencialPuntos: puntos } },
    };
}
/** Esencia de potencial que da ganar el piso p de la torre: unos 33 por piso (10 pisos al día ≈ 10,000 al mes). */
export const esenciaPiso = (piso) => 30 + Math.floor(Math.max(1, piso) / 20);

/**
 * Kit del jugador en el partido: factor de efecto de cada jugada y del súper (+5 % por nivel de habilidad,
 * +10 % por las puertas 1-3, súper +50 % con la 6ª, más el despertar del arma: +10 % por nivel).
 */
export function kitJugador(j, nivelCuenta = 1) {
    const h = desbloqueado(nivelCuenta, 'habilidades') ? (j.habilidades || [1, 1, 1, 1]) : [1, 1, 1, 1];
    const p = j.potencial || 0;
    const jugadas = [0, 1, 2].map(k => 1 + 0.05 * (h[k] - 1) + (p >= k + 1 ? 0.1 : 0));
    const superF = (1 + 0.05 * (h[3] - 1)) * (p >= 6 ? 1.5 : 1) * (1 + 0.1 * (j.arma?.despertar || 0));
    return { jugadas, super: superF };
}

// ---------------------------------------------------------------- Química (pestaña Mecanicas → Química y Tablero)

/** Bono por formación (nivel 4). */
export const BONO_FORMACION = {
    '3-1-1': { nombre: 'Defensiva', bono: { defensa: 0.1 } },
    '1-2-2': { nombre: 'Ofensiva', bono: { tiro: 0.1 } },
    '2-1-2': { nombre: 'Equilibrada', bono: { pase: 0.05, control: 0.05 } },
    '1-3-1': { nombre: 'Rombo', bono: { velocidad: 0.05, pase: 0.05 } },
};
/** Estadística que sube cada estilo cuando hay 3 o más del mismo en el equipo (nivel 6). */
export const BONO_ESTILO = {
    goleador: 'tiro', contragolpe: 'velocidad', posesion: 'pase', muralla: 'defensa', tecnico: 'control',
    presion: 'defensa', aereo: 'tiro', porteria: 'porteria',
};
const STATS = ['tiro', 'velocidad', 'pase', 'defensa', 'control', 'porteria'];

/**
 * Química del equipo: `bases` = los 6 del catálogo (con estilo y vínculo). Regresa
 * { porJugador: { id: { stat: suma } }, lineas: [{ texto, abierto, nivel }] } (los bonos se suman al factor).
 */
export function quimica(bases, formacion, nivelCuenta) {
    const porJugador = Object.fromEntries(bases.map(b => [b.id, {}]));
    const sumar = (ids, stat, v) => { for (const id of ids) porJugador[id][stat] = (porJugador[id][stat] || 0) + v; };
    const lineas = [];
    const f = BONO_FORMACION[formacion];
    if (f) {
        const abierto = desbloqueado(nivelCuenta, 'bonoFormacion');
        if (abierto) for (const [s, v] of Object.entries(f.bono)) sumar(bases.map(b => b.id), s, v);
        lineas.push({ texto: `Formación ${f.nombre}: ${Object.entries(f.bono).map(([s, v]) => `${s} +${Math.round(v * 100)} %`).join(', ')}`, abierto, nivel: nivelPara('bonoFormacion') });
    }
    // Estilos: 3 o más con el mismo estilo → +5 % a su estadística (4+: +8 %)
    const porEstilo = {};
    for (const b of bases) (porEstilo[b.estilo] ||= []).push(b.id);
    for (const [estilo, ids] of Object.entries(porEstilo)) {
        if (ids.length < 3) continue;
        const abierto = desbloqueado(nivelCuenta, 'estilos');
        const v = ids.length >= 4 ? 0.08 : 0.05;
        if (abierto) sumar(ids, BONO_ESTILO[estilo] || 'control', v);
        lineas.push({ texto: `${ids.length} de estilo ${estilo}: ${BONO_ESTILO[estilo]} +${Math.round(v * 100)} %`, abierto, nivel: nivelPara('estilos') });
    }
    // Vínculos (generación): 2 → +2 %, 3 → +4 %, 4 o más → +6 % a todo, solo a ellos
    const porVinculo = {};
    for (const b of bases) if (b.vinculo) (porVinculo[b.vinculo] ||= []).push(b.id);
    for (const [vinculo, ids] of Object.entries(porVinculo)) {
        if (ids.length < 2) continue;
        const abierto = desbloqueado(nivelCuenta, 'vinculos');
        const v = ids.length >= 4 ? 0.06 : ids.length === 3 ? 0.04 : 0.02;
        if (abierto) for (const s of STATS) sumar(ids, s, v);
        lineas.push({ texto: `Vínculo ${vinculo} (${ids.length}): todo +${Math.round(v * 100)} %`, abierto, nivel: nivelPara('vinculos') });
    }
    return { porJugador, lineas };
}
