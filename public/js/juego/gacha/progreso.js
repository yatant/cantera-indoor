// Juego gacha, fase 3: progreso (pestañas Desbloqueos, Categorias y Mecanicas → Progreso, Habilidades,
// Química y Tablero del Excel).
// - Candados por nivel de cuenta: qué mecánicas, modos y tiendas se pueden usar (no se guarda: sale del nivel).
// - Estrellas con fragmentos (1★ a 7★), nivel máximo por estrellas y categoría, ascensos C → SP, entrenar
//   con monedas, mejorar habilidades (1 a 10), potencial de 6 puertas y química (formación, estilos, vínculos).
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
    duelo: 3, ranking: 5, ayuda: 9, arena: 15, club: 20, jefeClub: 24, partidoDoble: 28, guerra: 32,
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
 * mejor artefacto de la cuenta (SSR 1, UR 5, SP 10, SS 15, SSS 20). SP, SS y SSS solo con base UR.
 */
export const ASCENSOS = {
    B: { nivel: 20, fragmentos: 20, monedas: 2000, material: 0, artefacto: 0 },
    A: { nivel: 30, fragmentos: 40, monedas: 5000, material: 0, artefacto: 0 },
    S: { nivel: 40, fragmentos: 60, monedas: 10000, material: 5, artefacto: 0 },
    SR: { nivel: 50, fragmentos: 80, monedas: 20000, material: 10, artefacto: 0 },
    SSR: { nivel: 60, fragmentos: 100, monedas: 40000, material: 15, artefacto: 1 },
    UR: { nivel: 70, fragmentos: 120, monedas: 70000, material: 20, artefacto: 5 },
    SP: { nivel: 80, fragmentos: 150, monedas: 120000, material: 30, artefacto: 10 },
    SS: { nivel: 90, fragmentos: 220, monedas: 250000, material: 45, artefacto: 15 },
    SSS: { nivel: 100, fragmentos: 320, monedas: 450000, material: 70, artefacto: 20 },
};
export const siguienteCategoria = (c) => ORDEN_CATEGORIAS[ordenCat(c) + 1] || null;
export const mejorArtefacto = (u) => Math.max(0, ...Object.values(u.artefactos || {}).map(n => n || 0));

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
    if (mejorArtefacto(u) < r.artefacto) return `Necesitas un artefacto nivel ${r.artefacto}`;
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

export const costoEntrenar = (nivel, mvp = null) => (100 + 40 * nivel) * (MVP[mvp]?.costoEntrenar || 1);

// ---------------------------------------------------------------- Habilidades (1 a 10)

/** Mejorar la habilidad k (0..2 jugadas, 3 súper) de nivel n a n+1: libros = n, monedas = 500 × n. */
export const costoHabilidad = (n) => ({ libros: n, monedas: 500 * n });
export function motivoHabilidad(u, id, k) {
    if (!desbloqueado(u.nivelCuenta, 'habilidades')) return textoCandado('habilidades');
    const n = u.jugadores[id].habilidades[k];
    if (n >= 10) return 'Nivel máximo';
    const c = costoHabilidad(n);
    if ((u.recursos.libroHabilidad || 0) < c.libros) return 'Faltan libros de habilidad';
    if ((u.recursos.monedas || 0) < c.monedas) return 'Faltan monedas';
    return '';
}
export function mejorarHabilidad(u, id, k) {
    const j = u.jugadores[id], n = j.habilidades[k], c = costoHabilidad(n);
    const habilidades = j.habilidades.slice(); habilidades[k] = n + 1;
    return {
        ...u,
        recursos: { ...u.recursos, libroHabilidad: u.recursos.libroHabilidad - c.libros, monedas: u.recursos.monedas - c.monedas },
        jugadores: { ...u.jugadores, [id]: { ...j, habilidades } },
    };
}

// ---------------------------------------------------------------- Potencial (6 puertas)

/** Puertas que permite cada categoría (A abre la 1ª, SSR la 4ª y 5ª, SP la 6ª). */
export const PUERTAS_CATEGORIA = { C: 0, B: 0, A: 1, S: 2, SR: 3, SSR: 5, UR: 5, SP: 6, SS: 6, SSS: 6 };
/** Costo de abrir la puerta n (1..6). */
export const COSTO_PUERTA = [null,
    { material: 5, monedas: 3000 }, { material: 10, monedas: 6000 }, { material: 15, monedas: 10000 },
    { material: 25, monedas: 15000 }, { material: 40, monedas: 25000 }, { material: 60, monedas: 50000 }];
/** Qué da cada puerta. */
export const PUERTAS = [null,
    'Jugada 1 +10 %', 'Jugada 2 +10 %', 'Jugada 3 +10 %', 'Estadísticas +5 %', 'Estadísticas +5 %', 'Sexta puerta: el súper cambia por completo (+50 %)'];

export function motivoPuerta(u, id) {
    const j = u.jugadores[id], n = (j.potencial || 0) + 1;
    if (!desbloqueado(u.nivelCuenta, 'potencial')) return textoCandado('potencial');
    if (n > 6) return 'Todas las puertas abiertas';
    if (n > PUERTAS_CATEGORIA[j.categoria]) return `Su categoría no permite la puerta ${n}`;
    if (n === 6 && !desbloqueado(u.nivelCuenta, 'seisPuertas')) return textoCandado('seisPuertas');
    const c = COSTO_PUERTA[n];
    if ((u.recursos.materialPotencial || 0) < c.material) return 'Falta material de potencial';
    if ((u.recursos.monedas || 0) < c.monedas) return 'Faltan monedas';
    return '';
}
export function abrirPuerta(u, id) {
    const j = u.jugadores[id], n = (j.potencial || 0) + 1, c = COSTO_PUERTA[n];
    return {
        ...u,
        recursos: { ...u.recursos, materialPotencial: u.recursos.materialPotencial - c.material, monedas: u.recursos.monedas - c.monedas },
        jugadores: { ...u.jugadores, [id]: { ...j, potencial: n } },
    };
}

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
