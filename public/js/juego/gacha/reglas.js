// Juego gacha de la Copa Cantera: reglas puras compartidas por el juego (public/js/juego/gacha/) y el
// Worker de Cloudflare (gacha-worker/), para que los dos calculen y validen igual. Sin DOM, sin
// Firebase y sin IndexedDB: se prueba en scripts/gacha.test.mjs. Diseño completo en el Excel
// «SNK All-Star a futbol de 6 - mecanicas» (pestañas Categorias, Desbloqueos, Esquema usuario y
// Guardado y sync). Solo existe en la web pública (sin espejo en la app Android).
import { revisarGiraSync } from './gira.js';
import { revisarTemporadaSync, renovarPase } from './temporada.js';
import { curvaMotor, statsCombate } from './combate.js';
import { TOPES_SOCIALES, ARENA, escaleraValida } from './social.js';
import { HISTORIA } from './historia.js';
import { limpiarApariencia } from './apariencia.js';
import { MVP, esIdMvp } from './mvp.js';
import { MAX_JUGADORES, estimarInvertido, motivoInvertido, revisarDespidos } from './plantilla.js';
import { migrarAlmasViejas, motivoAlmasSync, ESPACIOS_ALMA } from './almas.js';
import { motivoEnergiaSync, energiaJuego, ENERGIA_JUEGO } from './energia.js';
import {
    nivelMaximoJugador, nivelTopeTotal, bonoNivelAlto, desbloqueado, PUERTAS_MAX, puntosPuerta, bonoPuntosPotencial, ORDEN_CATEGORIAS, kitJugador, dentroDeBase, baseDe,
    bonoEstrellas, ESTRELLAS_MAX,
} from './progreso.js';
import { TIENDAS, comprasVigentes, articulosDe, PISOS_POR_DIA, eventoDe, fichasPartido, NIVEL_MAX_ARTEFACTO } from './economia.js';

// ---------------------------------------------------------------- Categorías (pestaña Categorias)

/** Categorías de un jugador, de la más baja a la más alta. SP, SS y SSS: solo base UR (o MVP de evento). */
export const CATEGORIAS = [
    { id: 'C', multiplicador: 1, nivelMaximo: 20, activa: true },
    { id: 'B', multiplicador: 1.15, nivelMaximo: 30, activa: true },
    { id: 'A', multiplicador: 1.3, nivelMaximo: 40, activa: true },
    { id: 'S', multiplicador: 1.5, nivelMaximo: 50, activa: true },
    { id: 'SR', multiplicador: 1.75, nivelMaximo: 60, activa: true },
    { id: 'SSR', multiplicador: 2.05, nivelMaximo: 70, activa: true },
    { id: 'UR', multiplicador: 2.4, nivelMaximo: 80, activa: true },
    { id: 'SP', multiplicador: 2.8, nivelMaximo: 90, activa: true },
    { id: 'SS', multiplicador: 3.3, nivelMaximo: 100, activa: true },
    { id: 'SSS', multiplicador: 3.9, nivelMaximo: 110, activa: true },
];
const POR_CATEGORIA = new Map(CATEGORIAS.map((c, i) => [c.id, { ...c, orden: i }]));
export const categoriaDe = (id) => POR_CATEGORIA.get(id) || null;
/** Nivel máximo de la categoría (el del jugador también depende de sus estrellas: progreso.js → nivelMaximoJugador). */
export const nivelMaximoDe = (categoria) => categoriaDe(categoria)?.nivelMaximo || 1;

// ---------------------------------------------------------------- Nivel de cuenta (pestaña Desbloqueos)

/** XP total para llegar a cada nivel de cuenta que trae desbloqueos (los que faltan se interpolan). */
const XP_DESBLOQUEOS = {
    1: 0, 2: 280, 3: 520, 4: 800, 5: 1120, 6: 1470, 7: 1850, 8: 2260, 9: 2700, 10: 3160, 11: 3650, 12: 4160,
    13: 4690, 14: 5240, 15: 5810, 16: 6400, 17: 7010, 18: 7640, 19: 8280, 20: 8940, 21: 9620, 22: 10320,
    24: 11760, 25: 12500, 26: 13260, 27: 14030, 28: 14820, 30: 16430, 32: 18100, 35: 20710, 40: 25300,
};
export const NIVEL_CUENTA_MAXIMO = 150;
/**
 * Del 41 al 150: cada nivel cuesta 30 % más que el anterior hasta que un nivel cuesta `techo` XP; de ahí,
 * `despues` XP más por nivel. Cuentas: un jugador constante (~50 de energía al día entre historia y Copa,
 * ~10,800 XP al día) llega al 110 en un año y al 150 en el segundo año. Del 1 al 40 sigue la tabla de
 * desbloqueos (nadie baja de nivel).
 */
export const CURVA_CUENTA = Object.freeze({ desde: 40, paso40: 920, crece: 1.3, techo: 49500, despues: 660 });

/** XP_CUENTA[n] = XP total para estar en el nivel n (índice 0 sin usar). */
export const XP_CUENTA = (() => {
    const tabla = [0];
    const conocidos = Object.keys(XP_DESBLOQUEOS).map(Number).sort((a, b) => a - b);
    let paso = CURVA_CUENTA.paso40;
    for (let n = 1; n <= NIVEL_CUENTA_MAXIMO; n++) {
        if (n > CURVA_CUENTA.desde) {
            paso = paso < CURVA_CUENTA.techo ? Math.min(paso * CURVA_CUENTA.crece, CURVA_CUENTA.techo) : paso + CURVA_CUENTA.despues;
            tabla[n] = tabla[n - 1] + Math.round(paso / 100) * 100;
            continue;
        }
        if (XP_DESBLOQUEOS[n] !== undefined) { tabla[n] = XP_DESBLOQUEOS[n]; continue; }
        const antes = conocidos.filter(k => k < n).pop(), despues = conocidos.find(k => k > n);
        const f = (n - antes) / (despues - antes);
        tabla[n] = Math.round((XP_DESBLOQUEOS[antes] + f * (XP_DESBLOQUEOS[despues] - XP_DESBLOQUEOS[antes])) / 10) * 10;
    }
    return tabla;
})();

/** Nivel de cuenta (1..150) que corresponde a una XP total. */
export function nivelCuentaDeXp(xp) {
    const v = entero(xp);
    let nivel = 1;
    for (let n = 1; n <= NIVEL_CUENTA_MAXIMO; n++) if (v >= XP_CUENTA[n]) nivel = n;
    return nivel;
}

/** Avance al siguiente nivel de cuenta: { nivel, siguiente, faltan, avance 0..1 } (siguiente null en el tope). */
export function avanceCuenta(xp) {
    const v = entero(xp), nivel = nivelCuentaDeXp(v);
    if (nivel >= NIVEL_CUENTA_MAXIMO) return { nivel, siguiente: null, faltan: 0, avance: 1 };
    const desde = XP_CUENTA[nivel], hasta = XP_CUENTA[nivel + 1];
    return { nivel, siguiente: nivel + 1, faltan: hasta - v, avance: (v - desde) / (hasta - desde) };
}

// ---------------------------------------------------------------- Nivel de cada jugador

/** XP que necesita un jugador para pasar del nivel `n` al siguiente (su `xp` es lo juntado en el nivel actual). */
export const xpParaSubir = (n) => 100 + 30 * (Math.max(1, n) - 1);

/**
 * Suma XP a un jugador respetando su nivel máximo (categoría y estrellas). Regresa un jugador nuevo y
 * cuántos niveles subió. En el tope, la XP se queda llena (no se pierde lo que ya tenía, pero no junta más).
 */
export function sumarXpJugador(jugador, xp) {
    const tope = nivelMaximoJugador(jugador);
    let nivel = jugador.nivel, resto = jugador.xp + Math.max(0, Math.round(xp));
    while (nivel < tope && resto >= xpParaSubir(nivel)) { resto -= xpParaSubir(nivel); nivel++; }
    if (nivel >= tope) resto = Math.min(resto, xpParaSubir(nivel) - 1);
    return { jugador: { ...jugador, nivel, xp: resto }, subio: nivel - jugador.nivel };
}

// ---------------------------------------------------------------- Estadísticas en el partido

const STATS = ['tiro', 'velocidad', 'pase', 'defensa', 'control', 'porteria'];

/**
 * Factor de las estadísticas según categoría y nivel: multiplicador de la categoría × (+1 % por nivel
 * arriba del 1, más el extra de los niveles 101–200: progreso.js → bonoNivelAlto). Un C nivel 1 juega con sus
 * estadísticas base; un C nivel 20, ×1.19.
 */
export const factorStats = (categoria, nivel, porNivel = 0.01) => (categoriaDe(categoria)?.multiplicador || 1) * (1 + porNivel * (Math.max(1, nivel) - 1) + bonoNivelAlto(nivel));
/** Lo que sube por nivel: 1 %, o más si es MVP de evento (mvp.js). */
const porNivelDe = (progreso) => MVP[progreso?.mvp]?.porNivel ?? 0.01;

/**
 * Jugador listo para el motor del partido a partir del catálogo (estadísticas base 1..99) y de su
 * progreso en la cuenta. El motor trabaja con 1..99: las estadísticas pasan por una curva que se aplana
 * hacia 99 (combate.js → curvaMotor) y lo que pasa de 99 se aprovecha en `combate` (statsCombate).
 */
export function jugadorParaPartido(base, progreso, mediaDe, extras = {}) {
    // Fases 3 y 4: puertas 4 y 5 (+5 % c/u), química, arma, artefactos, equipo y almas se suman al factor;
    // también las estrellas de color (amarillas +1 %, rojas +2 % y doradas +3 % cada una)
    const f = factorStats(progreso.categoria, progreso.nivel, porNivelDe(progreso));
    // Potencial: puertas 4 y 5 (+5 % c/u), la 7.ª (+10 %) y los puntos metidos (hasta +20 %; progreso.js)
    const puertas = Math.max(0, Math.min(2, (progreso.potencial || 0) - 3)) * 0.05 + ((progreso.potencial || 0) >= 7 ? 0.1 : 0)
        + bonoPuntosPotencial(progreso) + bonoEstrellas(progreso.estrellas);
    const mult = extras.mult || {};
    const crudo = Object.fromEntries(STATS.map(k => [k, (base[k] || 1) * f * (1 + puertas + (mult[k] || 0))]));
    const s = Object.fromEntries(STATS.map(k => [k, curvaMotor(crudo[k])]));
    const combate = statsCombate({ ...crudo, estamina: ((base.estamina || 60) + (extras.estamina || 0)) * f });
    for (const [k, v] of Object.entries(extras.combate || {})) combate[k] = Math.round(((combate[k] || 0) + v) * 1000) / 1000;
    if (combate.critico > 0.4) combate.critico = 0.4;
    return {
        ...base, ...s, media: mediaDe(s), poder: base.poder, nivelGacha: progreso.nivel, categoria: progreso.categoria, combate,
        kit: kitJugador(progreso, extras.nivelCuenta || 1),
    };
}

/**
 * «Poder» de un jugador como se ve en su carta: (media base × factor × estrellas de color)², sin tope.
 * Al cuadrado para que crezca mucho al subir: un equipo nuevo ronda 25,000 y uno SSS al tope, millones
 * (el modo historia pide hasta 10 millones: historia.js → poderHistoria).
 */
export const poderJugador = (mediaBase, progreso) => {
    const v = mediaBase * factorStats(progreso.categoria, progreso.nivel, porNivelDe(progreso)) * (1 + bonoEstrellas(progreso.estrellas));
    return Math.round(v * v);
};

// ---------------------------------------------------------------- Cuenta nueva y llave de acceso

/** Letras de la llave: sin I ni O para no confundirlas con 1 y 0. */
export const LETRAS_LLAVE = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
export const FORMATO_LLAVE = /^[A-HJ-NP-Z]{5}[0-9]{5}$/;
/** Pasa a mayúsculas y quita espacios y guiones de lo que se teclea. */
export const limpiarLlave = (t) => String(t || '').toUpperCase().replace(/[\s-]/g, '');
export const llaveValida = (t) => FORMATO_LLAVE.test(limpiarLlave(t));

/** Llave nueva de 5 letras + 5 números. `aleatorio(n)` da un entero 0..n-1 (crypto en el Worker). */
export function generarLlave(aleatorio) {
    let llave = '';
    for (let i = 0; i < 5; i++) llave += LETRAS_LLAVE[aleatorio(LETRAS_LLAVE.length)];
    for (let i = 0; i < 5; i++) llave += String(aleatorio(10));
    return llave;
}

export const FORMACIONES_VALIDAS = ['2-1-2', '3-1-1', '1-3-1', '1-2-2'];
export const POR_EQUIPO = 6;
export const RECURSOS = ['monedas', 'diamantes', 'tokensGuerra', 'materialAscenso', 'materialPotencial', 'libroHabilidad', 'medallasTorre', 'puntosArena', 'monedasClub', 'fichasEvento', 'fragmentosGlobales', 'diamantesArtefacto', 'fragmentosAlma'];
/** Lo más que puede subir por día cada recurso nuevo (sin contar regalos del administrador). */
export const TOPES_RECURSOS_DIA = { fragmentosGlobales: 60, diamantesArtefacto: 400, materialPotencial: 420 };

/** Día local AAAA-MM-DD (para las misiones y los topes por día del teléfono). */
export function diaDe(ms) {
    const d = new Date(ms);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Regalo de inicio para todos los jugadores (una sola vez por cuenta, también las que ya existían). */
export const REGALO_INICIO = { diamantes: 10000, monedas: 100000 };

/** Datos de una cuenta recién creada (pestaña Esquema usuario). `ahora` en ms. */
export function nuevoUsuario(uid, llave, ahora) {
    return {
        uid, version: 0, ultimaSync: null, creado: ahora, nombre: '',
        nivelCuenta: 1, xpCuenta: 0,
        recursos: Object.fromEntries(RECURSOS.map(r => [r, 0])),
        energiaInicial: 3,
        jugadores: {}, artefactos: {}, inventario: { almas: {}, equipo: {}, fragmentos: {} },
        alineacion: [], alineacionB: [], formacion: '2-1-2',
        progreso: { torrePiso: 0, torreDia: null, torreHoy: 0, historiaCapitulo: 0, logros: {}, evento: null, retoDia: null },
        gacha: { contadorGarantia: 0, gastado: 0, gratisDia: null }, club: { id: null },
        diario: nuevoDiario(ahora, 1), ajustes: {}, tiendas: {},
        claveAcceso: llave, jugadoresIniciales: [],
    };
}
// (el regalo lo pone normalizarUsuario al abrir la cuenta en el teléfono, igual para nuevas y viejas)

/** Regalo de cada día: el primer ingreso después de las 12:00 a. m. (regalos.js → cobrarRegaloDiario). */
export const REGALO_DIARIO = { monedas: 10000, diamantes: 3000 };
/** Racha de ingreso: al 7.º día seguido con regalo diario llega un premio mayor (y la racha vuelve a empezar). */
export const RACHA_INGRESO = { dias: 7, premio: { monedas: 20000, diamantes: 2000 } };

/** Lo del día: misiones y lo ganado hoy (para no pasar los topes que revisa el Worker). */
export const nuevoDiario = (ahora, nivelCuenta) => ({ fecha: diaDe(ahora), misiones: {}, cobradas: {}, monedas: 0, diamantes: 0, nivelInicio: nivelCuenta });

/**
 * Completa una cuenta de una fase anterior con los campos nuevos (fases 3 y 4) y renueva lo del día.
 * Se usa al cargar del teléfono o de la nube.
 */
export function normalizarUsuario(u, ahora = Date.now()) {
    if (!u) return u;
    const n = { ...u };
    n.recursos = { ...Object.fromEntries(RECURSOS.map(r => [r, 0])), ...(u.recursos || {}) };
    n.artefactos = { ...(u.artefactos || {}) };
    n.inventario = { almas: {}, equipo: {}, fragmentos: {}, ...(u.inventario || {}) };
    n.progreso = { torrePiso: 0, torreDia: null, torreHoy: 0, historiaCapitulo: 0, logros: {}, evento: null, retoDia: null, ...(u.progreso || {}) };
    n.gacha = { contadorGarantia: 0, gastado: 0, gratisDia: null, ...(u.gacha || {}) };
    n.tiendas = { ...(u.tiendas || {}) };
    n.jugadores = Object.fromEntries(Object.entries(u.jugadores || {}).map(([id, j]) => [id, { ...nuevoJugador(), ...j }]));
    // Lo invertido en cada jugador (plantilla.js): a los de antes de esta regla se les estima una sola vez
    for (const j of Object.values(n.jugadores)) j.invertido ||= estimarInvertido(j);
    // Regalo de inicio: 10,000 diamantes y 100,000 monedas, una sola vez
    if (!n.regaloInicio && n.uid) {
        n.recursos = { ...n.recursos, diamantes: n.recursos.diamantes + REGALO_INICIO.diamantes, monedas: n.recursos.monedas + REGALO_INICIO.monedas };
        n.regaloInicio = true;
    }
    if (n.diario?.fecha !== diaDe(ahora)) n.diario = nuevoDiario(ahora, n.nivelCuenta || 1);
    else n.diario = { misiones: {}, cobradas: {}, monedas: 0, diamantes: 0, ...n.diario };
    // Almas de leyenda (almas.js): las del sistema anterior se vuelven fragmentos de alma y quedan 4 espacios
    // Pase de temporada (temporada.js): si cambió la temporada, entrega lo que faltó cobrar
    return renovarPase(migrarEquipoPorJugador(migrarAlmasViejas(n)), ahora);
}

/**
 * Equipo (nivel 10) y artefactos (nivel 20) eran de toda la cuenta; ahora cada jugador tiene los suyos
 * hasta el nivel 100 y solo le suman a él. Lo que ya tenías pasa a cada uno de tus jugadores con la misma
 * fuerza: equipo ×10 (los guantes pasan a tacos) y artefacto ×5.
 */
export function migrarEquipoPorJugador(u) {
    const art = u?.artefactos || {}, eq = u?.inventario?.equipo || {};
    if (!Object.values(art).some(n => n > 0) && !Object.values(eq).some(v => v?.nivel > 0)) {
        return Object.keys(art).length || Object.keys(eq).length ? { ...u, artefactos: {}, inventario: { ...u.inventario, equipo: {} } } : u;
    }
    const tope = (n) => Math.max(0, Math.min(100, Math.floor(n) || 0));
    const piezas = Object.fromEntries([['uniforme', eq.uniforme?.nivel], ['espinilleras', eq.espinilleras?.nivel], ['tacos', eq.guantes?.nivel]]
        .map(([k, n]) => [k, tope((n || 0) * 10)]).filter(([, n]) => n > 0));
    const arts = Object.fromEntries(Object.entries(art).map(([k, n]) => [k, tope((n || 0) * 5)]).filter(([, n]) => n > 0));
    const mayor = (a = {}, b) => { const r = { ...a }; for (const [k, n] of Object.entries(b)) r[k] = Math.max(r[k] || 0, n); return r; };
    const jugadores = Object.fromEntries(Object.entries(u.jugadores || {}).map(([id, j]) => [id, { ...j, equipamiento: mayor(j.equipamiento, piezas), artefactos: mayor(j.artefactos, arts) }]));
    return { ...u, jugadores, artefactos: {}, inventario: { ...u.inventario, equipo: {} } };
}
const PIEZAS_EQUIPO = new Set(['uniforme', 'espinilleras', 'tacos']);
const PIEZAS_ARTEFACTO = new Set(['copa', 'silbato', 'guante']);

/** Un jugador recién conseguido: categoría C, nivel 1 y 1★ (pestaña Esquema usuario). */
export const nuevoJugador = () => ({
    nivel: 1, xp: 0, estrellas: 1, categoria: 'C', fragmentos: 0, potencial: 0, potencialPuntos: 0,
    habilidades: [1, 1, 1, 1], arma: { nivel: 0, despertar: 0 }, almas: Array(ESPACIOS_ALMA).fill(null), talentoHeredado: null,
});

/**
 * Pone el equipo inicial (solo una vez por cuenta): 6 ids distintos, el primero es el portero.
 * Regresa el usuario nuevo o lanza un error con el motivo.
 */
export function ponerEquipoInicial(usuario, ids) {
    if (usuario.jugadoresIniciales?.length) throw new Error('El equipo inicial ya se eligió');
    if (!Array.isArray(ids) || ids.length !== POR_EQUIPO || new Set(ids).size !== POR_EQUIPO || ids.some(id => typeof id !== 'string' || !id)) {
        throw new Error('Se necesitan 6 jugadores distintos');
    }
    return {
        ...usuario,
        jugadoresIniciales: [...ids],
        alineacion: [...ids],
        jugadores: { ...usuario.jugadores, ...Object.fromEntries(ids.map(id => [id, { ...nuevoJugador(), invertido: {} }])) },
    };
}

// ---------------------------------------------------------------- Premios de la Copa

export const PREMIOS = {
    xpCuenta: { victoria: 80, derrota: 40, campeon: 200 },
    monedas: { victoria: 300, derrota: 100, porGol: 50, campeon: 1000 },
    xpJugador: { victoria: 60, derrota: 30, porGol: 20 },
    fragmentos: { victoria: 4, campeon: 10 },
};
/** Topes por día que revisa el Worker (pestaña Esquema usuario). */
export const LIMITES_DIA = { monedas: 150000, diamantes: 500, nivelesCuenta: 50 };

/**
 * Premios de un partido de la Copa: { xpCuenta, monedas, xpJugadores: { id: xp } }.
 * `nivel` = ronda 1..5 (las monedas suben ×0.25 por ronda); `golesPor` = { idJugador: goles }.
 */
export function premiosPartido({ gano, nivel, golesFavor = 0, golesPor = {}, equipoIds = [], campeon = false, azar = Math.random, nivelCuenta = 1, multiplicador = 1 }) {
    const r = gano ? 'victoria' : 'derrota';
    // Fase 3: fragmentos (desde el nivel 2) para un jugador al azar de tu equipo: 4 por victoria, +10 de campeón
    const fragmentos = {};
    if (desbloqueado(nivelCuenta, 'fragmentos') && equipoIds.length) {
        const dar = (n) => { const id = equipoIds[Math.floor(azar() * equipoIds.length)]; fragmentos[id] = (fragmentos[id] || 0) + n; };
        if (gano) dar(PREMIOS.fragmentos.victoria);
        if (campeon) dar(PREMIOS.fragmentos.campeon);
    }
    const xpCuenta = PREMIOS.xpCuenta[r] + (campeon ? PREMIOS.xpCuenta.campeon : 0);
    const ronda = 1 + 0.25 * (Math.max(1, Math.min(5, nivel)) - 1);
    const monedas = Math.round((PREMIOS.monedas[r] + PREMIOS.monedas.porGol * entero(golesFavor)) * ronda) + (campeon ? PREMIOS.monedas.campeon : 0);
    const xpJugadores = Object.fromEntries(equipoIds.map(id => [id, PREMIOS.xpJugador[r] + PREMIOS.xpJugador.porGol * entero(golesPor[id])]));
    // La Copa (gasta 3 de energía) da el triple: `multiplicador` = 3 (energia.js → ENERGIA_JUEGO.premioCopa)
    const m = Math.max(1, Math.floor(multiplicador) || 1);
    if (m === 1) return { xpCuenta, monedas, xpJugadores, fragmentos };
    const por = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v * m]));
    return { xpCuenta: xpCuenta * m, monedas: monedas * m, xpJugadores: por(xpJugadores), fragmentos: por(fragmentos) };
}

/**
 * Suma los premios a la cuenta: XP y nivel de cuenta, monedas y XP de cada jugador. Respeta los topes
 * del día (monedas y niveles de cuenta) para que el Worker nunca rechace la subida.
 * Regresa { usuario, real: { xpCuenta, monedas }, subioCuenta, subieron: [{ id, de, a }], tope }.
 */
export function aplicarPremios(usuario, premios, ahora) {
    let u = { ...usuario, recursos: { ...usuario.recursos }, jugadores: { ...usuario.jugadores } };
    if (u.diario?.fecha !== diaDe(ahora)) u.diario = nuevoDiario(ahora, u.nivelCuenta);
    else u.diario = { ...u.diario };
    let tope = false;
    // Monedas: no más de LIMITES_DIA.monedas en el día
    const monedas = Math.max(0, Math.min(premios.monedas, LIMITES_DIA.monedas - entero(u.diario.monedas)));
    if (monedas < premios.monedas) tope = true;
    u.recursos.monedas = entero(u.recursos.monedas) + monedas;
    u.diario.monedas = entero(u.diario.monedas) + monedas;
    // XP de cuenta: no más de 50 niveles arriba del nivel con que empezó el día
    const nivelTope = Math.min(NIVEL_CUENTA_MAXIMO, entero(u.diario.nivelInicio || u.nivelCuenta) + LIMITES_DIA.nivelesCuenta);
    const xpTope = nivelTope >= NIVEL_CUENTA_MAXIMO ? Infinity : XP_CUENTA[nivelTope + 1] - 1;
    const xpAntes = entero(u.xpCuenta);
    const xpDespues = Math.max(xpAntes, Math.min(xpAntes + premios.xpCuenta, xpTope));
    if (xpDespues < xpAntes + premios.xpCuenta) tope = true;
    const nivelAntes = u.nivelCuenta;
    u.xpCuenta = xpDespues;
    u.nivelCuenta = nivelCuentaDeXp(xpDespues);
    // XP de cada jugador
    const subieron = [];
    for (const [id, xp] of Object.entries(premios.xpJugadores || {})) {
        if (!u.jugadores[id]) continue;
        const { jugador, subio } = sumarXpJugador(u.jugadores[id], xp);
        if (subio) subieron.push({ id, de: u.jugadores[id].nivel, a: jugador.nivel });
        u.jugadores[id] = jugador;
    }
    // Fragmentos (fase 3)
    for (const [id, n] of Object.entries(premios.fragmentos || {})) {
        if (u.jugadores[id]) u.jugadores[id] = { ...u.jugadores[id], fragmentos: (u.jugadores[id].fragmentos || 0) + n };
    }
    return { usuario: u, real: { xpCuenta: xpDespues - xpAntes, monedas }, subioCuenta: u.nivelCuenta > nivelAntes, subieron, tope };
}

// ---------------------------------------------------------------- Sincronización (pestaña Guardado y sync)

export const HORA_MS = 60 * 60 * 1000;
export const DIA_MS = 24 * HORA_MS;
/** Entre dos subidas a la nube deben pasar al menos 2 h (regla 7 y 11). */
export const ESPERA_SYNC_MS = 2 * HORA_MS;
/** Si pasó un día desde la última, se sube sola al abrir (regla 6). */
export const SYNC_DIARIA_MS = DIA_MS;

/**
 * ¿Toca subir a la nube? 'subir' | 'esperar' (hay algo pendiente pero faltan las 2 h) | 'nada'.
 * - Nunca subida (cuenta nueva): sube.
 * - Menos de 2 h desde la última: espera si hay algo pendiente o la pidió el usuario.
 * - Con algo pendiente (evento) o pedida a mano: sube. Si pasó un día: sube.
 */
export function decidirSync({ ultimaSync, pendiente = false, manual = false, ahora }) {
    if (!ultimaSync) return 'subir';
    const pasado = ahora - ultimaSync;
    if (pasado < ESPERA_SYNC_MS) return pendiente || manual ? 'esperar' : 'nada';
    if (pendiente || manual || pasado >= SYNC_DIARIA_MS) return 'subir';
    return 'nada';
}

/** Cuánto falta (ms) para poder volver a subir. */
export const faltaParaSync = (ultimaSync, ahora) => (ultimaSync ? Math.max(0, ultimaSync + ESPERA_SYNC_MS - ahora) : 0);

/** Tamaño máximo del JSON del usuario (D1 aguanta 2 MB por fila; esto deja mucho margen). */
export const TAMANO_MAXIMO = 300 * 1024;
const CAMPOS_SERVIDOR = ['uid', 'version', 'ultimaSync', 'creado', 'claveAcceso', 'club'];

/**
 * Validación del Worker en POST /sync (regla 12, «Validación en el Worker» de Esquema usuario): compara
 * los datos nuevos contra los guardados. `referencia` = ms de la última subida (o de la creación) para
 * los topes por día; se da un día de margen porque el teléfono cuenta por día del calendario.
 * Regresa { ok: true, datos } con los campos del servidor puestos desde lo guardado, o { ok: false, motivo }.
 */
export function validarSync(previo, nuevo, { ahora, referencia, sobres = null, club = undefined, mvps = new Map(), regalos = {}, bases = new Map() }) {
    const mal = (motivo) => ({ ok: false, motivo });
    // Equipo y artefactos por jugador: lo de la cuenta guardada se compara ya repartido a sus jugadores
    const previoCuenta = previo;
    previo = migrarEquipoPorJugador(previo || {});
    if (!nuevo || typeof nuevo !== 'object' || Array.isArray(nuevo)) return mal('Datos inválidos');
    let texto;
    try { texto = JSON.stringify(nuevo); } catch { return mal('Datos inválidos'); }
    if (texto.length > TAMANO_MAXIMO) return mal('Datos demasiado grandes');
    const dias = Math.ceil(Math.max(0, ahora - referencia) / DIA_MS) + 1;

    if (typeof nuevo.nombre !== 'string' || nuevo.nombre.length > 20) return mal('Nombre: máximo 20 caracteres');
    if (!esEntero(nuevo.xpCuenta) || nuevo.xpCuenta < 0) return mal('XP de cuenta inválida');
    if (!esEntero(nuevo.nivelCuenta) || nuevo.nivelCuenta !== nivelCuentaDeXp(nuevo.xpCuenta)) return mal('Nivel de cuenta no cuadra con su XP');
    if (nuevo.nivelCuenta < previo.nivelCuenta) return mal('El nivel de cuenta no puede bajar');
    if (nuevo.nivelCuenta - previo.nivelCuenta > LIMITES_DIA.nivelesCuenta * dias) return mal('Subió demasiados niveles de cuenta');

    if (!nuevo.recursos || typeof nuevo.recursos !== 'object') return mal('Recursos inválidos');
    // (un recurso que todavía no existía en una versión vieja del juego cuenta como 0)
    const rec = { ...Object.fromEntries(RECURSOS.map(r => [r, 0])), ...nuevo.recursos };
    for (const r of RECURSOS) if (!esEntero(rec[r]) || rec[r] < 0) return mal(`Recurso inválido: ${r}`);
    // El regalo de inicio entra una sola vez y no se puede quitar la marca para pedirlo otra vez
    if (previo.regaloInicio && !nuevo.regaloInicio) return mal('El regalo de inicio ya se entregó');
    const regalo = !previo.regaloInicio && nuevo.regaloInicio ? REGALO_INICIO : { diamantes: 0, monedas: 0 };
    // `regalos`: lo que cobró de regalos del administrador desde la subida anterior (regalos.js); no cuenta contra los topes
    const deAdmin = (k) => entero(regalos[k]);
    // Regalo diario (regalos.js): uno por día, cuenta en progreso.regalosDiarios
    const diariosAntes = entero(previo.progreso?.regalosDiarios), diarios = nuevo.progreso?.regalosDiarios ?? 0;
    if (!esEntero(diarios) || diarios < diariosAntes) return mal('Los regalos diarios no pueden bajar');
    if (diarios - diariosAntes > dias) return mal('Demasiados regalos diarios');
    // Racha de ingreso: cada premio de racha pide 7 regalos diarios, así que nunca hay más rachas que regalos ÷ 7
    const rachasAntes = entero(previo.progreso?.rachasIngreso), rachas = nuevo.progreso?.rachasIngreso ?? 0;
    if (!esEntero(rachas) || rachas < rachasAntes) return mal('Las rachas de ingreso no pueden bajar');
    if (rachas * RACHA_INGRESO.dias > diarios) return mal('Demasiadas rachas de ingreso');
    const deDiario = (k) => (diarios - diariosAntes) * (REGALO_DIARIO[k] || 0) + (rachas - rachasAntes) * (RACHA_INGRESO.premio[k] || 0);
    // Gira de leyendas, pase de temporada y logros: sus premios se calculan aquí y no cuentan para los topes por día
    const gira = revisarGiraSync(previo, nuevo, dias);
    if (gira.motivo) return mal(gira.motivo);
    const metas = revisarTemporadaSync(previo, nuevo, dias, ahora);
    if (metas.motivo) return mal(metas.motivo);
    // Despidos: lo que regresan (90 % de lo invertido) tampoco cuenta para los topes
    const despidos = revisarDespidos(previo, nuevo);
    const deMetas = (k) => entero(gira.extra[k]) + entero(metas.extra[k]) + entero(despidos.extra[k]);
    if (rec.monedas - entero(previo.recursos?.monedas) - regalo.monedas - deAdmin('monedas') - deDiario('monedas') - entero(despidos.extra.monedas) > LIMITES_DIA.monedas * dias) return mal('Demasiadas monedas ganadas');
    // Diamantes: lo ganado (lo que subió + lo que se gastó en sobres del Worker) no pasa del tope por día
    const gastado = entero(nuevo.gacha?.gastado), gastadoAntes = entero(previo.gacha?.gastado);
    if (sobres) {
        if (gastado !== entero(sobres.gastado)) return mal('Los diamantes gastados no cuadran con los sobres');
        if (entero(nuevo.gacha?.contadorGarantia) !== entero(sobres.contador)) return mal('La garantía de sobres no cuadra');
    } else if (gastado < gastadoAntes) return mal('Los diamantes gastados no pueden bajar');
    // Energía de juego (energia.js): lo que recuperó sola más lo que compró; cada compra son 100 diamantes
    const malEnergia = motivoEnergiaSync(previo, nuevo, ahora, dias);
    if (malEnergia) return mal(malEnergia);
    const comprasEnergia = Math.max(0, entero(nuevo.progreso?.energiaJuego?.compradas) - energiaJuego(previo, ahora).compradas);
    if (rec.diamantes - entero(previo.recursos?.diamantes) - regalo.diamantes - deAdmin('diamantes') - deDiario('diamantes') - deMetas('diamantes') + (gastado - gastadoAntes) + comprasEnergia * ENERGIA_JUEGO.compra.diamantes > LIMITES_DIA.diamantes * dias) return mal('Demasiados diamantes ganados');
    for (const [r, tope] of Object.entries(TOPES_RECURSOS_DIA)) {
        if (rec[r] - entero(previo.recursos?.[r]) - deAdmin(r) - deMetas(r) > tope * dias) return mal(`Demasiados ${r} ganados`);
    }
    // Fase 5: monedas de arena, club y guerra (con tope por día) y el puesto de la arena semanal
    for (const r of ['puntosArena', 'monedasClub', 'tokensGuerra']) {
        if (rec[r] - entero(previo.recursos?.[r]) - deAdmin(r) > TOPES_SOCIALES[r] * dias) return mal(`Demasiados ${r} ganados`);
    }
    const malArena = motivoArenaSync(previo, nuevo, dias);
    if (malArena) return mal(malArena);
    if (!esEntero(nuevo.energiaInicial) || nuevo.energiaInicial < 3 || nuevo.energiaInicial > 5) return mal('Energía inicial inválida');

    // Equipo inicial: solo una vez y no se cambia
    const iniPrevio = previo.jugadoresIniciales || [], ini = nuevo.jugadoresIniciales || [];
    if (iniPrevio.length) {
        if (JSON.stringify(ini) !== JSON.stringify(iniPrevio)) return mal('El equipo inicial no se puede cambiar');
    } else if (ini.length) {
        if (ini.length !== POR_EQUIPO || new Set(ini).size !== POR_EQUIPO || ini.some(id => typeof id !== 'string' || !id || id.length > 64)) return mal('Equipo inicial inválido');
    }

    // Jugadores: los que ya tenía, los del equipo inicial y los reclutados con fragmentos (máx. 10 por día)
    const jug = nuevo.jugadores;
    if (!jug || typeof jug !== 'object' || Array.isArray(jug)) return mal('Jugadores inválidos');
    const ids = Object.keys(jug);
    if (ids.length > 200) return mal('Máximo 200 jugadores');
    // Los despedidos (y los que se despidieron y se volvieron a reclutar) cuentan como nuevos
    const permitidos = new Set([...Object.keys(previo.jugadores || {}).filter(id => !despidos.ids.has(id)), ...ini]);
    const nuevos = ids.filter(id => !permitidos.has(id));
    if (nuevos.length && !desbloqueado(nuevo.nivelCuenta, 'fragmentos')) return mal('Todavía no puede reclutar jugadores');
    if (nuevos.length && ids.length > MAX_JUGADORES) return mal(`Máximo ${MAX_JUGADORES} jugadores: despide a uno para reclutar a otro`);
    if (nuevos.length > 10 * dias) return mal('Demasiados jugadores nuevos');
    const nc = nuevo.nivelCuenta;
    // Almas de leyenda (almas.js): forma, estrellas 1–7, mejora 1–100, 4 espacios y una sola por jugador
    const malAlmas = motivoAlmasSync(nuevo, desbloqueado(nc, 'almas'));
    if (malAlmas) return mal(malAlmas);
    for (const id of ids) {
        if (id.length > 64) return mal('Jugador inválido');
        const j = jug[id], a = despidos.ids.has(id) ? undefined : previo.jugadores?.[id];
        const cat = categoriaDe(j?.categoria);
        // MVP de evento (mvp.js): id mvp-<evento>, nace en su categoría SP/SS/SSS y no asciende. `mvps` son los
        // eventos que conoce el Worker (id → categoría); el que ya lo tenía lo conserva aunque el evento se borre.
        const mvp = esIdMvp(id) ? (a?.mvp || mvps.get(id) || null) : null;
        if (esIdMvp(id) && (!mvp || j.mvp !== mvp || j.categoria !== mvp)) return mal(`MVP inválido: ${id}`);
        if (!esIdMvp(id) && j?.mvp) return mal(`MVP inválido: ${id}`);
        if (!cat || (!cat.activa && !mvp)) return mal(`Categoría inválida: ${id}`);
        // Base del catálogo (la pone el administrador): base C a SSR llega hasta UR, base UR hasta SSS.
        // El que ya estaba más arriba (la base cambió después) lo conserva.
        if (!mvp && !dentroDeBase(cat.id, bases.get(id)) && !(a && a.categoria === cat.id)) return mal(`Su base ${baseDe(bases.get(id))} no llega a ${cat.id}: ${id}`);
        if (!esEntero(j.nivel) || j.nivel < 1 || j.nivel > nivelTopeTotal(j)) return mal(`Nivel arriba de su máximo: ${id}`);
        // Candados por nivel de cuenta (fase 3 y 4)
        if (j.estrellas > 1 && !desbloqueado(nc, 'estrellas') && !(a && a.estrellas >= j.estrellas)) return mal(`Estrellas antes de tiempo: ${id}`);
        if (cat.id !== 'C' && !mvp && !desbloqueado(nc, 'ascenso') && !(a && a.categoria === cat.id)) return mal(`Ascenso antes de tiempo: ${id}`);
        const subePotencial = (j.potencial || 0) > (a?.potencial || 0) || ((j.potencial || 0) === (a?.potencial || 0) && (j.potencialPuntos || 0) > (a?.potencialPuntos || 0));
        if (subePotencial && !desbloqueado(nc, 'potencial')) return mal(`Potencial antes de tiempo: ${id}`);
        const pp = j.potencialPuntos ?? 0;
        if (!esEntero(pp) || pp < 0 || ((j.potencial || 0) < PUERTAS_MAX ? pp >= puntosPuerta((j.potencial || 0) + 1, cat.id) : pp !== 0)) return mal(`Puntos de potencial inválidos: ${id}`);
        if (Array.isArray(j.habilidades) && j.habilidades.some((h, k) => h > (a?.habilidades?.[k] || 1)) && !desbloqueado(nc, 'habilidades')) return mal(`Habilidades antes de tiempo: ${id}`);
        const arma = j.arma || { nivel: 0, despertar: 0 };
        if (!esEntero(arma.nivel) || arma.nivel < 0 || arma.nivel > 10 || !esEntero(arma.despertar) || arma.despertar < 0 || arma.despertar > 3) return mal(`Botín inválido: ${id}`);
        if (arma.nivel > (a?.arma?.nivel || 0) && (!desbloqueado(nc, 'arma') || cat.orden < ORDEN_CATEGORIAS.indexOf('SR'))) return mal(`Botín antes de tiempo: ${id}`);
        if (arma.despertar > (a?.arma?.despertar || 0) && (!desbloqueado(nc, 'despertarArma') || cat.orden < ORDEN_CATEGORIAS.indexOf('SSR'))) return mal(`Despertar antes de tiempo: ${id}`);
        for (const [k, n] of Object.entries(j.artefactos || {})) {
            if (!PIEZAS_ARTEFACTO.has(k) || !esEntero(n) || n < 0 || n > NIVEL_MAX_ARTEFACTO) return mal(`Artefacto inválido: ${id}`);
            if (n > (a?.artefactos?.[k] || 0) && nc < 25) return mal('Artefactos antes de tiempo');
        }
        for (const [k, n] of Object.entries(j.equipamiento || {})) {
            if (!PIEZAS_EQUIPO.has(k) || !esEntero(n) || n < 0 || n > 100) return mal(`Equipo inválido: ${id}`);
            if (n > (a?.equipamiento?.[k] || 0) && !desbloqueado(nc, 'equipo')) return mal('Equipo antes de tiempo');
        }
        if (!esEntero(j.xp) || j.xp < 0) return mal(`XP inválida: ${id}`);
        if (!esEntero(j.estrellas) || j.estrellas < 1 || j.estrellas > ESTRELLAS_MAX) return mal(`Estrellas inválidas: ${id}`);
        if (!esEntero(j.fragmentos) || j.fragmentos < 0) return mal(`Fragmentos inválidos: ${id}`);
        if (!esEntero(j.potencial) || j.potencial < 0 || j.potencial > PUERTAS_MAX) return mal(`Potencial inválido: ${id}`);
        if (!Array.isArray(j.habilidades) || j.habilidades.length !== 4 || j.habilidades.some(h => !esEntero(h) || h < 1 || h > 10)) return mal(`Habilidades inválidas: ${id}`);
        const malInvertido = motivoInvertido(j, a);
        if (malInvertido) return mal(`${malInvertido}: ${id}`);
        if (j.fichado !== undefined && (!esEntero(j.fichado) || j.fichado < 0 || j.fichado > ahora + 86400000)) return mal(`Fecha de fichaje inválida: ${id}`);
        if (a) {
            if (j.estrellas < a.estrellas) return mal(`Las estrellas no pueden bajar: ${id}`);
            const antes = categoriaDe(a.categoria)?.orden ?? 0;
            if (cat.orden < antes) return mal(`La categoría no puede bajar: ${id}`);
            if (cat.orden - antes > dias) return mal(`Máximo 1 ascenso por día: ${id}`);
        } else if (mvp) {
            if (j.nivel > 20 || j.estrellas > 2) return mal(`MVP nuevo debe empezar en nivel bajo: ${id}`);
        } else if (cat.id !== 'C' || j.nivel > nivelMaximoDe('C') || j.estrellas > 2) {
            // Nuevo: empieza en C y 1★ (puede haber jugado y subido una estrella con sus fragmentos)
            return mal(`Jugador nuevo debe empezar en C y 1★: ${id}`);
        }
    }

    // Artefactos, equipo, torre y tiendas (fase 4)
    // Los de toda la cuenta ya no suben (una versión vieja del juego puede mandar los que tenía)
    for (const [k, n] of Object.entries(nuevo.artefactos || {})) {
        if (!esEntero(n) || n < 0 || n > (previoCuenta?.artefactos?.[k] || 0)) return mal('Los artefactos ahora son de cada jugador: actualiza el juego');
    }
    for (const [k, v] of Object.entries(nuevo.inventario?.equipo || {})) {
        if (!esEntero(v?.nivel) || v.nivel < 0 || v.nivel > (previoCuenta?.inventario?.equipo?.[k]?.nivel || 0)) return mal('El equipo ahora es de cada jugador: actualiza el juego');
    }
    const piso = entero(nuevo.progreso?.torrePiso), pisoAntes = entero(previo.progreso?.torrePiso);
    if (piso < pisoAntes) return mal('La torre no puede bajar');
    if (piso > pisoAntes && !desbloqueado(nc, 'torre')) return mal('Torre antes de tiempo');
    if (piso - pisoAntes > PISOS_POR_DIA * dias) return mal('Demasiados pisos de la torre');
    // Modo historia: no baja, no pasa de 100 y a lo más HISTORIA.porDia niveles nuevos por día
    const hist = entero(nuevo.progreso?.historiaCapitulo), histAntes = entero(previo.progreso?.historiaCapitulo);
    if (hist < histAntes) return mal('La historia no puede bajar');
    if (hist > HISTORIA.niveles) return mal('Nivel de historia inválido');
    if (hist - histAntes > HISTORIA.porDia * dias) return mal('Demasiados niveles de historia');
    for (const [idT, est] of Object.entries(nuevo.tiendas || {})) {
        const t = TIENDAS[idT];
        if (!t) return mal('Tienda inválida');
        if (!t.reinicio || t.sobres) continue;
        const vig = comprasVigentes(est, t.reinicio, ahora);
        const lim = new Map(articulosDe(idT, previo.uid, ahora).map(x => [x.id, x.limite]));
        for (const [art, n] of Object.entries(vig.compras)) {
            if (!esEntero(n) || n < 0) return mal('Compras inválidas');
            if (lim.has(art) && n > lim.get(art)) return mal(`Pasó el límite de la tienda: ${t.nombre}`);
        }
    }

    // Alineación y formación
    const al = nuevo.alineacion || [];
    if (al.length && (al.length !== POR_EQUIPO || new Set(al).size !== POR_EQUIPO || al.some(id => !jug[id]))) return mal('Alineación inválida');
    const alB = nuevo.alineacionB || [];
    if (alB.length && (alB.length !== POR_EQUIPO || new Set(alB).size !== POR_EQUIPO || alB.some(id => !jug[id] || al.includes(id)))) return mal('Segunda alineación inválida');
    if (!FORMACIONES_VALIDAS.includes(nuevo.formacion)) return mal('Formación inválida');

    // Los campos del servidor no los puede cambiar el teléfono
    const datos = { ...nuevo };
    for (const c of CAMPOS_SERVIDOR) delete datos[c];
    // Apariencia del avatar (Perfil → Avatar): solo opciones conocidas
    const ap = limpiarApariencia(nuevo.apariencia);
    if (ap) datos.apariencia = ap; else delete datos.apariencia;
    datos.creado = previo.creado;
    datos.claveAcceso = previo.claveAcceso;
    datos.uid = previo.uid;
    datos.club = { id: club === undefined ? previo.club?.id ?? null : club };
    return { ok: true, datos };
}

/**
 * Versión pública del usuario para los demás (regla 17): sin llave, sin recursos ni inventario.
 * `poderTotal` lo calcula el teléfono (necesita el catálogo); aquí solo se acota.
 */
export function perfilPublico(datos, ultimaSync) {
    const resumen = (ids) => (ids || []).map(id => {
        const j = datos.jugadores?.[id] || {};
        return { id, categoria: j.categoria, nivel: j.nivel, estrellas: j.estrellas, habilidades: j.habilidades };
    });
    // Fase 5: segunda alineación (partido doble), puesto de la arena semanal y club
    return {
        nombre: String(datos.nombre || '').slice(0, 20), nivelCuenta: datos.nivelCuenta, alineacion: resumen(datos.alineacion),
        alineacionB: resumen(datos.alineacionB), formacion: datos.formacion,
        poderTotal: Math.max(0, Math.min(1e9, entero(datos.poderTotal))),
        arena: Math.max(1, Math.min(ARENA.inicio, entero(datos.progreso?.arena?.puesto) || ARENA.inicio)), arenaSemana: typeof datos.progreso?.arena?.semana === 'string' ? datos.progreso.arena.semana.slice(0, 10) : null,
        club: datos.club?.id || null, ultimaSync, apariencia: limpiarApariencia(datos.apariencia),
    };
}

/**
 * Arena semanal (social.js): escalera de 101 uids con el tuyo y su puesto. En la misma semana no subes
 * más de 10 lugares por combate (5 al día); en una semana nueva empiezas desde el 101.
 */
function motivoArenaSync(previo, nuevo, dias) {
    const a = nuevo.progreso?.arena, antes = previo.progreso?.arena;
    if (!a || JSON.stringify(a) === JSON.stringify(antes)) return null;
    // Versión vieja del juego (trofeos, sin escalera): ya no cuenta para nada, se deja pasar
    if (!('orden' in a) && !('semana' in a) && !('puesto' in a)) return null;
    if (!desbloqueado(nuevo.nivelCuenta, 'arena')) return 'Arena antes de tiempo';
    if (typeof a.semana !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(a.semana) || !escaleraValida(a.orden, previo.uid)) return 'Arena inválida';
    if (!esEntero(a.puesto) || a.orden[a.puesto - 1] !== previo.uid) return 'Puesto de arena inválido';
    if (!esEntero(a.combates || 0) || (a.combates || 0) < 0 || a.combates > ARENA.combatesDia) return 'Demasiados combates en la arena';
    const desde = antes?.semana === a.semana && esEntero(antes?.puesto) ? antes.puesto : ARENA.inicio;
    if (desde - a.puesto > ARENA.alcance * ARENA.combatesDia * dias) return 'Subiste demasiado en la arena';
    return null;
}

function esEntero(v) { return Number.isInteger(v); }
function entero(v) { return Number.isFinite(v) && v > 0 ? Math.floor(v) : 0; }
