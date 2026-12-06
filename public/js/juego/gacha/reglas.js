// Juego gacha de la Copa Cantera: reglas puras compartidas por el juego (public/js/juego/gacha/) y el
// Worker de Cloudflare (gacha-worker/), para que los dos calculen y validen igual. Sin DOM, sin
// Firebase y sin IndexedDB: se prueba en scripts/gacha.test.mjs. Diseño completo en el Excel
// «SNK All-Star a futbol de 6 - mecanicas» (pestañas Categorias, Desbloqueos, Esquema usuario y
// Guardado y sync). Solo existe en la web pública (sin espejo en la app Android).
import { curvaMotor, statsCombate } from './combate.js';

// ---------------------------------------------------------------- Categorías (pestaña Categorias)

/** Categorías de un jugador, de la más baja a la más alta. SS y SSS quedan reservadas a futuro. */
export const CATEGORIAS = [
    { id: 'C', multiplicador: 1, nivelMaximo: 20, activa: true },
    { id: 'B', multiplicador: 1.15, nivelMaximo: 30, activa: true },
    { id: 'A', multiplicador: 1.3, nivelMaximo: 40, activa: true },
    { id: 'S', multiplicador: 1.5, nivelMaximo: 50, activa: true },
    { id: 'SR', multiplicador: 1.75, nivelMaximo: 60, activa: true },
    { id: 'SSR', multiplicador: 2.05, nivelMaximo: 70, activa: true },
    { id: 'UR', multiplicador: 2.4, nivelMaximo: 80, activa: true },
    { id: 'SP', multiplicador: 2.8, nivelMaximo: 90, activa: true },
    { id: 'SS', multiplicador: 3.3, nivelMaximo: 100, activa: false },
    { id: 'SSS', multiplicador: 3.9, nivelMaximo: 110, activa: false },
];
const POR_CATEGORIA = new Map(CATEGORIAS.map((c, i) => [c.id, { ...c, orden: i }]));
export const categoriaDe = (id) => POR_CATEGORIA.get(id) || null;
/** El nivel máximo lo pone la categoría (decidido sobre las estrellas: pestaña Categorias). */
export const nivelMaximoDe = (categoria) => categoriaDe(categoria)?.nivelMaximo || 1;

// ---------------------------------------------------------------- Nivel de cuenta (pestaña Desbloqueos)

/** XP total para llegar a cada nivel de cuenta que trae desbloqueos (los que faltan se interpolan). */
const XP_DESBLOQUEOS = {
    1: 0, 2: 280, 3: 520, 4: 800, 5: 1120, 6: 1470, 7: 1850, 8: 2260, 9: 2700, 10: 3160, 11: 3650, 12: 4160,
    13: 4690, 14: 5240, 15: 5810, 16: 6400, 17: 7010, 18: 7640, 19: 8280, 20: 8940, 21: 9620, 22: 10320,
    24: 11760, 25: 12500, 26: 13260, 27: 14030, 28: 14820, 30: 16430, 32: 18100, 35: 20710, 40: 25300,
};
export const NIVEL_CUENTA_MAXIMO = 40;

/** XP_CUENTA[n] = XP total para estar en el nivel n (índice 0 sin usar). */
export const XP_CUENTA = (() => {
    const tabla = [0];
    const conocidos = Object.keys(XP_DESBLOQUEOS).map(Number).sort((a, b) => a - b);
    for (let n = 1; n <= NIVEL_CUENTA_MAXIMO; n++) {
        if (XP_DESBLOQUEOS[n] !== undefined) { tabla[n] = XP_DESBLOQUEOS[n]; continue; }
        const antes = conocidos.filter(k => k < n).pop(), despues = conocidos.find(k => k > n);
        const f = (n - antes) / (despues - antes);
        tabla[n] = Math.round((XP_DESBLOQUEOS[antes] + f * (XP_DESBLOQUEOS[despues] - XP_DESBLOQUEOS[antes])) / 10) * 10;
    }
    return tabla;
})();

/** Nivel de cuenta (1..40) que corresponde a una XP total. */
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
 * Suma XP a un jugador respetando el nivel máximo de su categoría. Regresa un jugador nuevo y cuántos
 * niveles subió. En el tope, la XP se queda llena (no se pierde lo que ya tenía, pero no junta más).
 */
export function sumarXpJugador(jugador, xp) {
    const tope = nivelMaximoDe(jugador.categoria);
    let nivel = jugador.nivel, resto = jugador.xp + Math.max(0, Math.round(xp));
    while (nivel < tope && resto >= xpParaSubir(nivel)) { resto -= xpParaSubir(nivel); nivel++; }
    if (nivel >= tope) resto = Math.min(resto, xpParaSubir(nivel) - 1);
    return { jugador: { ...jugador, nivel, xp: resto }, subio: nivel - jugador.nivel };
}

// ---------------------------------------------------------------- Estadísticas en el partido

const STATS = ['tiro', 'velocidad', 'pase', 'defensa', 'control', 'porteria'];

/**
 * Factor de las estadísticas según categoría y nivel: multiplicador de la categoría × (+1 % por nivel
 * arriba del 1). Un C nivel 1 juega con sus estadísticas base; un C nivel 20, ×1.19.
 */
export const factorStats = (categoria, nivel) => (categoriaDe(categoria)?.multiplicador || 1) * (1 + 0.01 * (Math.max(1, nivel) - 1));

/**
 * Jugador listo para el motor del partido a partir del catálogo (estadísticas base 1..99) y de su
 * progreso en la cuenta. El motor trabaja con 1..99: las estadísticas pasan por una curva que se aplana
 * hacia 99 (combate.js → curvaMotor) y lo que pasa de 99 se aprovecha en `combate` (statsCombate).
 */
export function jugadorParaPartido(base, progreso, mediaDe) {
    const f = factorStats(progreso.categoria, progreso.nivel);
    const crudo = Object.fromEntries(STATS.map(k => [k, (base[k] || 1) * f]));
    const s = Object.fromEntries(STATS.map(k => [k, curvaMotor(crudo[k])]));
    const combate = statsCombate({ ...crudo, estamina: (base.estamina || 60) * f });
    return { ...base, ...s, media: mediaDe(s), poder: base.poder, nivelGacha: progreso.nivel, categoria: progreso.categoria, combate };
}

/** «Poder» de un jugador como se ve en su carta: su media base × factor, sin tope. */
export const poderJugador = (mediaBase, progreso) => Math.round(mediaBase * factorStats(progreso.categoria, progreso.nivel));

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
export const RECURSOS = ['monedas', 'diamantes', 'tokensGuerra', 'materialAscenso', 'materialPotencial', 'libroHabilidad', 'medallasTorre', 'puntosArena', 'monedasClub'];

/** Día local AAAA-MM-DD (para las misiones y los topes por día del teléfono). */
export function diaDe(ms) {
    const d = new Date(ms);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Datos de una cuenta recién creada (pestaña Esquema usuario). `ahora` en ms. */
export function nuevoUsuario(uid, llave, ahora) {
    return {
        uid, version: 0, ultimaSync: null, creado: ahora, nombre: '',
        nivelCuenta: 1, xpCuenta: 0,
        recursos: Object.fromEntries(RECURSOS.map(r => [r, 0])),
        energiaInicial: 3,
        jugadores: {}, artefactos: {}, inventario: { almas: {}, equipo: {} },
        alineacion: [], alineacionB: [], formacion: '2-1-2',
        progreso: { torrePiso: 0, historiaCapitulo: 0, logros: {} },
        gacha: { contadorGarantia: 0 }, club: { id: null },
        diario: nuevoDiario(ahora, 1), ajustes: {}, tiendas: {},
        claveAcceso: llave, jugadoresIniciales: [],
    };
}

/** Lo del día: misiones y lo ganado hoy (para no pasar los topes que revisa el Worker). */
export const nuevoDiario = (ahora, nivelCuenta) => ({ fecha: diaDe(ahora), misiones: {}, monedas: 0, nivelInicio: nivelCuenta });

/** Un jugador recién conseguido: categoría C, nivel 1 y 1★ (pestaña Esquema usuario). */
export const nuevoJugador = () => ({
    nivel: 1, xp: 0, estrellas: 1, categoria: 'C', fragmentos: 0, potencial: 0,
    habilidades: [1, 1, 1, 1], arma: { nivel: 0, despertar: 0 }, almas: [null, null, null], talentoHeredado: null,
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
        jugadores: { ...usuario.jugadores, ...Object.fromEntries(ids.map(id => [id, nuevoJugador()])) },
    };
}

// ---------------------------------------------------------------- Premios de la Copa

export const PREMIOS = {
    xpCuenta: { victoria: 80, derrota: 40, campeon: 200 },
    monedas: { victoria: 300, derrota: 100, porGol: 50, campeon: 1000 },
    xpJugador: { victoria: 60, derrota: 30, porGol: 20 },
};
/** Topes por día que revisa el Worker (pestaña Esquema usuario). */
export const LIMITES_DIA = { monedas: 50000, diamantes: 500, nivelesCuenta: 5 };

/**
 * Premios de un partido de la Copa: { xpCuenta, monedas, xpJugadores: { id: xp } }.
 * `nivel` = ronda 1..5 (las monedas suben ×0.25 por ronda); `golesPor` = { idJugador: goles }.
 */
export function premiosPartido({ gano, nivel, golesFavor = 0, golesPor = {}, equipoIds = [], campeon = false }) {
    const r = gano ? 'victoria' : 'derrota';
    const xpCuenta = PREMIOS.xpCuenta[r] + (campeon ? PREMIOS.xpCuenta.campeon : 0);
    const ronda = 1 + 0.25 * (Math.max(1, Math.min(5, nivel)) - 1);
    const monedas = Math.round((PREMIOS.monedas[r] + PREMIOS.monedas.porGol * entero(golesFavor)) * ronda) + (campeon ? PREMIOS.monedas.campeon : 0);
    const xpJugadores = Object.fromEntries(equipoIds.map(id => [id, PREMIOS.xpJugador[r] + PREMIOS.xpJugador.porGol * entero(golesPor[id])]));
    return { xpCuenta, monedas, xpJugadores };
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
    // XP de cuenta: no más de 5 niveles arriba del nivel con que empezó el día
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
const CAMPOS_SERVIDOR = ['uid', 'version', 'ultimaSync', 'creado', 'claveAcceso'];

/**
 * Validación del Worker en POST /sync (regla 12, «Validación en el Worker» de Esquema usuario): compara
 * los datos nuevos contra los guardados. `referencia` = ms de la última subida (o de la creación) para
 * los topes por día; se da un día de margen porque el teléfono cuenta por día del calendario.
 * Regresa { ok: true, datos } con los campos del servidor puestos desde lo guardado, o { ok: false, motivo }.
 */
export function validarSync(previo, nuevo, { ahora, referencia }) {
    const mal = (motivo) => ({ ok: false, motivo });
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

    const rec = nuevo.recursos;
    if (!rec || typeof rec !== 'object') return mal('Recursos inválidos');
    for (const r of RECURSOS) if (!esEntero(rec[r]) || rec[r] < 0) return mal(`Recurso inválido: ${r}`);
    if (rec.monedas - entero(previo.recursos?.monedas) > LIMITES_DIA.monedas * dias) return mal('Demasiadas monedas ganadas');
    if (rec.diamantes - entero(previo.recursos?.diamantes) > LIMITES_DIA.diamantes * dias) return mal('Demasiados diamantes ganados');
    if (!esEntero(nuevo.energiaInicial) || nuevo.energiaInicial < 3 || nuevo.energiaInicial > 5) return mal('Energía inicial inválida');

    // Equipo inicial: solo una vez y no se cambia
    const iniPrevio = previo.jugadoresIniciales || [], ini = nuevo.jugadoresIniciales || [];
    if (iniPrevio.length) {
        if (JSON.stringify(ini) !== JSON.stringify(iniPrevio)) return mal('El equipo inicial no se puede cambiar');
    } else if (ini.length) {
        if (ini.length !== POR_EQUIPO || new Set(ini).size !== POR_EQUIPO || ini.some(id => typeof id !== 'string' || !id || id.length > 64)) return mal('Equipo inicial inválido');
    }

    // Jugadores: solo los que ya tenía o los del equipo inicial (en la fase 1 no hay otra forma de conseguirlos)
    const jug = nuevo.jugadores;
    if (!jug || typeof jug !== 'object' || Array.isArray(jug)) return mal('Jugadores inválidos');
    const ids = Object.keys(jug);
    if (ids.length > 200) return mal('Máximo 200 jugadores');
    const permitidos = new Set([...Object.keys(previo.jugadores || {}), ...ini]);
    for (const id of ids) {
        if (!permitidos.has(id)) return mal(`Jugador que no se consiguió: ${id}`);
        const j = jug[id], a = previo.jugadores?.[id];
        const cat = categoriaDe(j?.categoria);
        if (!cat || !cat.activa) return mal(`Categoría inválida: ${id}`);
        if (!esEntero(j.nivel) || j.nivel < 1 || j.nivel > cat.nivelMaximo) return mal(`Nivel fuera de su categoría: ${id}`);
        if (!esEntero(j.xp) || j.xp < 0) return mal(`XP inválida: ${id}`);
        if (!esEntero(j.estrellas) || j.estrellas < 1 || j.estrellas > 7) return mal(`Estrellas inválidas: ${id}`);
        if (!esEntero(j.fragmentos) || j.fragmentos < 0) return mal(`Fragmentos inválidos: ${id}`);
        if (!esEntero(j.potencial) || j.potencial < 0 || j.potencial > 6) return mal(`Potencial inválido: ${id}`);
        if (!Array.isArray(j.habilidades) || j.habilidades.length !== 4 || j.habilidades.some(h => !esEntero(h) || h < 1 || h > 10)) return mal(`Habilidades inválidas: ${id}`);
        if (a) {
            if (j.estrellas < a.estrellas) return mal(`Las estrellas no pueden bajar: ${id}`);
            const antes = categoriaDe(a.categoria)?.orden ?? 0;
            if (cat.orden < antes) return mal(`La categoría no puede bajar: ${id}`);
            if (cat.orden - antes > dias) return mal(`Máximo 1 ascenso por día: ${id}`);
        } else if (cat.id !== 'C' || j.nivel > nivelMaximoDe('C') || j.estrellas !== 1) {
            // Nuevo: empieza en C y 1★ (el nivel puede haber subido ya jugando)
            return mal(`Jugador nuevo debe empezar en C y 1★: ${id}`);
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
    datos.creado = previo.creado;
    datos.claveAcceso = previo.claveAcceso;
    datos.uid = previo.uid;
    return { ok: true, datos };
}

/**
 * Versión pública del usuario para los demás (regla 17): sin llave, sin recursos ni inventario.
 * `poderTotal` lo calcula el teléfono (necesita el catálogo); aquí solo se acota.
 */
export function perfilPublico(datos, ultimaSync) {
    const alineacion = (datos.alineacion || []).map(id => {
        const j = datos.jugadores?.[id] || {};
        return { id, categoria: j.categoria, nivel: j.nivel, estrellas: j.estrellas, habilidades: j.habilidades };
    });
    return {
        nombre: String(datos.nombre || '').slice(0, 20), nivelCuenta: datos.nivelCuenta, alineacion,
        formacion: datos.formacion, poderTotal: Math.max(0, Math.min(1e7, entero(datos.poderTotal))), ultimaSync,
    };
}

function esEntero(v) { return Number.isInteger(v); }
function entero(v) { return Number.isFinite(v) && v > 0 ? Math.floor(v) : 0; }
