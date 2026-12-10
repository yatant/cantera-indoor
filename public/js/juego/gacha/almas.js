// Juego gacha: almas de leyenda (reglas puras, sin DOM; pruebas en scripts/gacha-almas.test.mjs).
//
// - 50 almas, cada una con el nombre de una leyenda del fútbol y su propio poder (efectos).
// - Estrellas 1–7: dos almas iguales de las mismas estrellas se fusionan en una de una estrella más.
// - Mejora 1–100 con fragmentos de alma (y monedas): sube sus efectos.
// - En tu cuenta solo hay una de cada alma por estrellas: las repetidas (copias de más) solo sirven para
//   fusionar o para volverse fragmentos de alma. Sí puedes tener la misma alma con distintas estrellas.
// - Cada jugador tiene 4 espacios de alma; un alma (id y estrellas) va en un solo jugador y un jugador no
//   lleva dos veces la misma alma.
// - Tienda con diamantes (una 7★ desde ★1 sale en ~100,000) y evento de almas cada semana con dos almas
//   destacadas que se venden ya en 5★ por 10,000 diamantes.
//
// Se guardan en `usuario.almas = { [id]: { [estrellas]: { mejora, copias } } }`, en cada jugador
// `almas: ['id:estrellas' | null × 4]` y las compras del evento en `usuario.tiendaAlmas = { clave, compras }`.

/** Los nombres son solo texto (sin caras ni logos); si hace falta cambiarlos, se cambian aquí. */
const LISTA = [
    ['pele', 'Pelé', 'fa-crown', 'tiro:2,control:1.2,critico:0.8'],
    ['maradona', 'Diego Maradona', 'fa-wand-magic-sparkles', 'control:2,tiro:1.2'],
    ['messi', 'Lionel Messi', 'fa-star', 'control:2,pase:1.2,precision:3'],
    ['cristiano', 'Cristiano Ronaldo', 'fa-bolt', 'tiro:2,velocidad:1.2,critico:0.8'],
    ['ronaldo', 'Ronaldo Nazário', 'fa-person-running', 'velocidad:2,tiro:1.2'],
    ['zidane', 'Zinedine Zidane', 'fa-chess-queen', 'control:2,pase:1.2'],
    ['ronaldinho', 'Ronaldinho', 'fa-face-grin-stars', 'control:1.2,pase:1.2,critico:0.8'],
    ['cruyff', 'Johan Cruyff', 'fa-brain', 'pase:2,control:1.2'],
    ['beckenbauer', 'Franz Beckenbauer', 'fa-shield-halved', 'defensa:2,pase:1.2'],
    ['distefano', 'Alfredo Di Stéfano', 'fa-medal', 'tiro:1.2,pase:1.2,resistencia:3'],
    ['puskas', 'Ferenc Puskás', 'fa-meteor', 'tiro:2,precision:3'],
    ['eusebio', 'Eusébio', 'fa-paw', 'velocidad:1.2,tiro:1.2,critico:0.8'],
    ['yashin', 'Lev Yashin', 'fa-spider', 'porteria:2,resistencia:3'],
    ['buffon', 'Gianluigi Buffon', 'fa-hand', 'porteria:2,defensa:1.2'],
    ['casillas', 'Iker Casillas', 'fa-hand-back-fist', 'porteria:2,velocidad:1.2'],
    ['neuer', 'Manuel Neuer', 'fa-hands', 'porteria:1.2,pase:1.2,control:1.2'],
    ['campos', 'Jorge Campos', 'fa-palette', 'porteria:1.2,control:1.2,estamina:4'],
    ['kahn', 'Oliver Kahn', 'fa-dragon', 'porteria:2,estamina:4'],
    ['maldini', 'Paolo Maldini', 'fa-shield', 'defensa:2,control:1.2'],
    ['baresi', 'Franco Baresi', 'fa-chess-rook', 'defensa:2,resistencia:3'],
    ['cannavaro', 'Fabio Cannavaro', 'fa-hand-fist', 'defensa:2,velocidad:1.2'],
    ['ramos', 'Sergio Ramos', 'fa-fire', 'defensa:1.2,tiro:1.2,resistencia:3'],
    ['robertocarlos', 'Roberto Carlos', 'fa-rocket', 'tiro:1.2,velocidad:1.2,defensa:1.2'],
    ['cafu', 'Cafu', 'fa-wind', 'velocidad:1.2,defensa:1.2,estamina:4'],
    ['xavi', 'Xavi Hernández', 'fa-diagram-project', 'pase:2,precision:3'],
    ['iniesta', 'Andrés Iniesta', 'fa-feather', 'control:1.2,pase:1.2,precision:3'],
    ['pirlo', 'Andrea Pirlo', 'fa-compass-drafting', 'pase:2,critico:0.8'],
    ['modric', 'Luka Modrić', 'fa-gear', 'pase:1.2,control:1.2,estamina:4'],
    ['kaka', 'Kaká', 'fa-forward', 'velocidad:1.2,tiro:1.2,pase:1.2'],
    ['henry', 'Thierry Henry', 'fa-gauge-high', 'velocidad:2,critico:0.8'],
    ['vanbasten', 'Marco van Basten', 'fa-crosshairs', 'tiro:1.2,control:1.2,critico:0.8'],
    ['gullit', 'Ruud Gullit', 'fa-dumbbell', 'tiro:1.2,defensa:1.2,resistencia:3'],
    ['platini', 'Michel Platini', 'fa-bullseye', 'pase:1.2,tiro:1.2,precision:3'],
    ['baggio', 'Roberto Baggio', 'fa-feather-pointed', 'control:2,critico:0.8'],
    ['totti', 'Francesco Totti', 'fa-landmark', 'pase:1.2,tiro:1.2,control:1.2'],
    ['delpiero', 'Alessandro Del Piero', 'fa-location-crosshairs', 'tiro:1.2,precision:3,critico:0.8'],
    ['ibrahimovic', 'Zlatan Ibrahimović', 'fa-shield-cat', 'tiro:1.2,resistencia:3,critico:0.8'],
    ['lewandowski', 'Robert Lewandowski', 'fa-bullseye', 'tiro:2,resistencia:3'],
    ['gerdmuller', 'Gerd Müller', 'fa-futbol', 'tiro:2,estamina:4'],
    ['etoo', "Samuel Eto'o", 'fa-bolt-lightning', 'velocidad:1.2,tiro:1.2,estamina:4'],
    ['drogba', 'Didier Drogba', 'fa-mountain', 'tiro:1.2,resistencia:3,estamina:4'],
    ['weah', 'George Weah', 'fa-earth-africa', 'velocidad:2,control:1.2'],
    ['hugosanchez', 'Hugo Sánchez', 'fa-arrows-spin', 'tiro:1.2,critico:0.8,precision:3'],
    ['rafamarquez', 'Rafael Márquez', 'fa-shield-heart', 'defensa:1.2,pase:1.2,precision:3'],
    ['cuauhtemoc', 'Cuauhtémoc Blanco', 'fa-frog', 'control:1.2,tiro:1.2,critico:0.8'],
    ['chicharito', 'Javier Hernández', 'fa-pepper-hot', 'velocidad:1.2,tiro:1.2,precision:3'],
    ['batistuta', 'Gabriel Batistuta', 'fa-explosion', 'tiro:2,critico:0.8'],
    ['romario', 'Romário', 'fa-shoe-prints', 'control:1.2,tiro:1.2,velocidad:1.2'],
    ['garrincha', 'Garrincha', 'fa-dove', 'control:2,velocidad:1.2'],
    ['zico', 'Zico', 'fa-wand-sparkles', 'pase:1.2,tiro:1.2,critico:0.8'],
];

export const STATS_ALMA = ['tiro', 'velocidad', 'pase', 'defensa', 'control', 'porteria'];
const PORCIENTO = new Set([...STATS_ALMA, 'critico']);

/** Catálogo: id → { id, nombre, icono, efectos } (efectos en 1★ y mejora 1; stats y crítico en fracción). */
export const ALMAS_LEYENDA = Object.fromEntries(LISTA.map(([id, nombre, icono, txt]) => [id, {
    id, nombre: `Alma de ${nombre}`, leyenda: nombre, icono,
    efectos: Object.fromEntries(txt.split(',').map(p => { const [k, v] = p.split(':'); return [k, PORCIENTO.has(k) ? Number(v) / 100 : Number(v)]; })),
}]));
export const LISTA_ALMAS_LEYENDA = Object.keys(ALMAS_LEYENDA);

export const ESTRELLAS_ALMA = 7;
export const MEJORA_MAX = 100;
export const ESPACIOS_ALMA = 4;
/** Multiplicador de los efectos por estrellas (1★ … 7★). */
export const FACTOR_ESTRELLAS = [1, 1.5, 2.2, 3, 4, 5.5, 7.5];
/** Fragmentos de alma que da una copia repetida al convertirla, por estrellas. */
export const FRAGMENTOS_CONVERTIR = [20, 45, 100, 220, 480, 1000, 2100];

/** Efectos de un alma con sus estrellas y su mejora: la mejora 100 duplica los de su estrella. */
export function efectosAlma(id, estrellas = 1, mejora = 1) {
    const a = ALMAS_LEYENDA[id];
    if (!a) return {};
    const f = FACTOR_ESTRELLAS[Math.max(1, Math.min(ESTRELLAS_ALMA, estrellas)) - 1] * (1 + (Math.max(1, Math.min(MEJORA_MAX, mejora)) - 1) / (MEJORA_MAX - 1));
    return Object.fromEntries(Object.entries(a.efectos).map(([k, v]) => [k, Math.round(v * f * 10000) / 10000]));
}

const NOMBRE_EFECTO = { tiro: 'Tiro', velocidad: 'Velocidad', pase: 'Pase', defensa: 'Defensa', control: 'Control', porteria: 'Portería', critico: 'Crítico', precision: 'Precisión', resistencia: 'Resistencia', estamina: 'Estamina' };
/** «Tiro +4 % · Precisión +6» */
export function textoEfectos(efectos) {
    return Object.entries(efectos).map(([k, v]) => `${NOMBRE_EFECTO[k] || k} +${PORCIENTO.has(k) ? `${Math.round(v * 1000) / 10} %` : Math.round(v * 10) / 10}`).join(' · ');
}

// ---------------------------------------------------------------- Colección

export const claveAlma = (id, estrellas) => `${id}:${estrellas}`;
export function leerClave(clave) {
    const [id, e] = String(clave || '').split(':');
    const estrellas = Number(e);
    return ALMAS_LEYENDA[id] && Number.isInteger(estrellas) && estrellas >= 1 && estrellas <= ESTRELLAS_ALMA ? { id, estrellas } : null;
}
export const almaDe = (u, id, estrellas) => u.almas?.[id]?.[estrellas] || null;

/** Lista plana de tus almas: [{ id, estrellas, mejora, copias, clave, puesta (id de jugador o null) }]. */
export function misAlmas(u) {
    const puestas = new Map();
    for (const [jid, j] of Object.entries(u.jugadores || {})) for (const c of j.almas || []) if (c) puestas.set(c, jid);
    const lista = [];
    for (const [id, porEstrella] of Object.entries(u.almas || {})) {
        for (const [e, v] of Object.entries(porEstrella || {})) {
            const clave = claveAlma(id, Number(e));
            lista.push({ id, estrellas: Number(e), mejora: v.mejora, copias: v.copias, clave, puesta: puestas.get(clave) || null });
        }
    }
    return lista.sort((a, b) => b.estrellas - a.estrellas || b.mejora - a.mejora || a.id.localeCompare(b.id));
}

/** Suma `cantidad` almas de `id` con `estrellas`: la primera es la tuya; las demás, copias repetidas. */
export function agregarAlma(u, id, estrellas = 1, cantidad = 1) {
    if (!ALMAS_LEYENDA[id] || cantidad <= 0) return u;
    const actual = almaDe(u, id, estrellas);
    const nueva = actual ? { ...actual, copias: actual.copias + cantidad } : { mejora: 1, copias: cantidad };
    return { ...u, almas: { ...(u.almas || {}), [id]: { ...(u.almas?.[id] || {}), [estrellas]: nueva } } };
}

/** Quita `n` copias; si no queda ninguna, desaparece y se quita del jugador que la llevaba. */
function quitar(u, id, estrellas, n) {
    const a = almaDe(u, id, estrellas);
    const copias = a.copias - n;
    const porEstrella = { ...u.almas[id] };
    if (copias > 0) porEstrella[estrellas] = { ...a, copias };
    else delete porEstrella[estrellas];
    const almas = { ...u.almas };
    if (Object.keys(porEstrella).length) almas[id] = porEstrella; else delete almas[id];
    let jugadores = u.jugadores;
    if (copias <= 0) {
        const clave = claveAlma(id, estrellas);
        jugadores = Object.fromEntries(Object.entries(u.jugadores || {}).map(([jid, j]) => [jid, (j.almas || []).includes(clave) ? { ...j, almas: j.almas.map(c => (c === clave ? null : c)) } : j]));
    }
    return { ...u, almas, jugadores };
}

export function motivoFusion(u, id, estrellas) {
    const a = almaDe(u, id, estrellas);
    if (!a) return 'No tienes esta alma';
    if (estrellas >= ESTRELLAS_ALMA) return 'Ya tiene 7★: el máximo';
    if (a.copias < 2) return 'Necesitas 2 iguales de las mismas estrellas';
    return '';
}
/**
 * Fusiona 2 de `id` con `estrellas` en una de estrellas + 1. Si te quedas sin ella, la nueva hereda su mejora
 * y, si la llevaba un jugador, pasa a él en el mismo espacio.
 */
export function fusionarAlmas(u, id, estrellas) {
    if (motivoFusion(u, id, estrellas)) return u;
    const a = almaDe(u, id, estrellas), clave = claveAlma(id, estrellas), sube = estrellas + 1;
    const sinCopias = a.copias === 2;
    const portador = sinCopias ? Object.entries(u.jugadores || {}).find(([, j]) => (j.almas || []).includes(clave))?.[0] : null;
    let n = quitar(u, id, estrellas, 2);
    const yaTenia = almaDe(n, id, sube);
    n = agregarAlma(n, id, sube, 1);
    if (!yaTenia && sinCopias) n = { ...n, almas: { ...n.almas, [id]: { ...n.almas[id], [sube]: { ...n.almas[id][sube], mejora: a.mejora } } } };
    if (portador && !yaTenia) {
        const j = n.jugadores[portador], k = u.jugadores[portador].almas.indexOf(clave);
        n = { ...n, jugadores: { ...n.jugadores, [portador]: { ...j, almas: j.almas.map((c, i) => (i === k ? claveAlma(id, sube) : c)) } } };
    }
    return n;
}

export function motivoConvertir(u, id, estrellas, n = 1) {
    const a = almaDe(u, id, estrellas);
    if (!a) return 'No tienes esta alma';
    if (a.copias - 1 < n) return 'Solo las repetidas se vuelven fragmentos';
    return '';
}
/** Vuelve `n` copias repetidas en fragmentos de alma (la tuya no se toca). */
export function convertirAlmas(u, id, estrellas, n = 1) {
    if (motivoConvertir(u, id, estrellas, n)) return u;
    const r = quitar(u, id, estrellas, n);
    return { ...r, recursos: { ...r.recursos, fragmentosAlma: (r.recursos?.fragmentosAlma || 0) + FRAGMENTOS_CONVERTIR[estrellas - 1] * n } };
}

/** Lo que cuesta pasar de la mejora `m` a `m + 1`. */
export const costoMejoraAlma = (m) => ({ fragmentos: 10 + 2 * m, monedas: 100 * m });
export function motivoMejoraAlma(u, id, estrellas) {
    const a = almaDe(u, id, estrellas);
    if (!a) return 'No tienes esta alma';
    if (a.mejora >= MEJORA_MAX) return 'Ya está en 100';
    const c = costoMejoraAlma(a.mejora);
    if ((u.recursos?.fragmentosAlma || 0) < c.fragmentos) return 'Faltan fragmentos de alma';
    if ((u.recursos?.monedas || 0) < c.monedas) return 'Faltan monedas';
    return '';
}
export function mejorarAlma(u, id, estrellas) {
    if (motivoMejoraAlma(u, id, estrellas)) return u;
    const a = almaDe(u, id, estrellas), c = costoMejoraAlma(a.mejora);
    return {
        ...u,
        recursos: { ...u.recursos, fragmentosAlma: u.recursos.fragmentosAlma - c.fragmentos, monedas: u.recursos.monedas - c.monedas },
        almas: { ...u.almas, [id]: { ...u.almas[id], [estrellas]: { ...a, mejora: a.mejora + 1 } } },
    };
}

// ---------------------------------------------------------------- Espacios del jugador

export function motivoEquipar(u, jid, k, clave) {
    const j = u.jugadores?.[jid];
    if (!j || k < 0 || k >= ESPACIOS_ALMA) return 'Espacio inválido';
    if (!clave) return '';
    const a = leerClave(clave);
    if (!a || !almaDe(u, a.id, a.estrellas)) return 'No tienes esta alma';
    const lleva = Object.entries(u.jugadores).find(([otro, x]) => otro !== jid && (x.almas || []).includes(clave));
    if (lleva) return 'La lleva otro jugador';
    if ((j.almas || []).some((c, i) => i !== k && leerClave(c)?.id === a.id)) return 'Ya lleva esta alma';
    return '';
}
/** Pone (o quita con null) un alma en el espacio `k` del jugador. */
export function equiparAlmaLeyenda(u, jid, k, clave) {
    if (motivoEquipar(u, jid, k, clave)) return u;
    const j = u.jugadores[jid];
    const almas = Array.from({ length: ESPACIOS_ALMA }, (_, i) => (j.almas || [])[i] || null);
    almas[k] = clave || null;
    return { ...u, jugadores: { ...u.jugadores, [jid]: { ...j, almas } } };
}

/** Lo que suman las almas de un jugador al partido: { mult: { stat }, combate: { critico, precision, resistencia }, estamina }. */
export function bonosAlmas(u, jid) {
    const mult = {}, combate = {};
    let estamina = 0;
    for (const c of (u.jugadores?.[jid]?.almas || []).slice(0, ESPACIOS_ALMA)) {
        const a = leerClave(c), v = a && almaDe(u, a.id, a.estrellas);
        if (!v) continue;
        for (const [k, x] of Object.entries(efectosAlma(a.id, a.estrellas, v.mejora))) {
            if (STATS_ALMA.includes(k)) mult[k] = (mult[k] || 0) + x;
            else if (k === 'estamina') estamina += x;
            else combate[k] = (combate[k] || 0) + x;
        }
    }
    return { mult, combate, estamina };
}

// ---------------------------------------------------------------- Tienda y evento de almas

const D = 86400000;
const LUNES_BASE = Date.UTC(2026, 0, 5);   // un lunes (el mismo de economia.js)

/** Evento de almas de la semana: dos leyendas destacadas, distintas cada semana. */
export function eventoAlmas(ahora) {
    const semana = Math.floor((ahora - LUNES_BASE) / (7 * D));
    const n = LISTA_ALMAS_LEYENDA.length, i = (((semana * 7) % n) + n) % n;
    const destacadas = [LISTA_ALMAS_LEYENDA[i], LISTA_ALMAS_LEYENDA[(i + 23) % n]];
    return { clave: `almas-${semana}`, semana, destacadas, inicio: LUNES_BASE + semana * 7 * D, fin: LUNES_BASE + (semana + 1) * 7 * D };
}

/**
 * Artículos: { id, nombre, precio (diamantes), limite (por evento o null), da: { alma, estrellas } | { azar: true } | { fragmentosAlma } }.
 * Desde 1★ al azar (1,500) una 7★ pide 64 almas: unos 96,000 diamantes. En el evento la 5★ destacada cuesta
 * 10,000 (4 hacen una 7★: 40,000).
 */
export const PRECIOS_ALMA = { azar: 1500, elegida: 2500, cienFragmentos: 200, milFragmentos: 1800, eventoCinco: 10000, eventoUna: 1000 };
export const LIMITES_EVENTO_ALMA = { cinco: 4, una: 30 };

export function articulosAlmas(ahora) {
    const ev = eventoAlmas(ahora);
    return [
        ...ev.destacadas.flatMap(id => [
            { id: `ev5-${id}`, evento: true, nombre: `${ALMAS_LEYENDA[id].nombre} ★5`, precio: PRECIOS_ALMA.eventoCinco, limite: LIMITES_EVENTO_ALMA.cinco, da: { alma: id, estrellas: 5 } },
            { id: `ev1-${id}`, evento: true, nombre: `${ALMAS_LEYENDA[id].nombre} ★1`, precio: PRECIOS_ALMA.eventoUna, limite: LIMITES_EVENTO_ALMA.una, da: { alma: id, estrellas: 1 } },
        ]),
        { id: 'azar', nombre: 'Alma al azar ★1', precio: PRECIOS_ALMA.azar, limite: null, da: { azar: true } },
        { id: 'frag100', nombre: '100 fragmentos de alma', precio: PRECIOS_ALMA.cienFragmentos, limite: null, da: { fragmentosAlma: 100 } },
        { id: 'frag1000', nombre: '1,000 fragmentos de alma', precio: PRECIOS_ALMA.milFragmentos, limite: null, da: { fragmentosAlma: 1000 } },
    ];
}

/** Compras de esta semana en el evento (se reinician al cambiar de evento). */
export function comprasEventoAlmas(u, ahora) {
    const t = u.tiendaAlmas;
    return t?.clave === eventoAlmas(ahora).clave ? { ...(t.compras || {}) } : {};
}

export function motivoCompraAlma(u, art, ahora, { elegida = null } = {}) {
    if (!art) return 'Artículo inválido';
    if ((u.recursos?.diamantes || 0) < (art.da.elegir ? PRECIOS_ALMA.elegida : art.precio)) return 'Faltan diamantes';
    if (art.limite && (comprasEventoAlmas(u, ahora)[art.id] || 0) >= art.limite) return 'Ya compraste el máximo de este evento';
    if (art.da.elegir && !ALMAS_LEYENDA[elegida]) return 'Elige un alma';
    return '';
}

/**
 * Compra un artículo de la tienda de almas. `azar()` da un número en [0, 1) para «al azar».
 * `elegida`: id del alma para la compra de un alma del catálogo (1★, PRECIOS_ALMA.elegida).
 * Regresa { usuario, recibio: { alma, estrellas } | { fragmentosAlma } } o null si no se puede.
 */
export function comprarAlma(u, art, ahora, { azar = Math.random, elegida = null } = {}) {
    if (motivoCompraAlma(u, art, ahora, { elegida })) return null;
    const precio = art.da.elegir ? PRECIOS_ALMA.elegida : art.precio;
    let n = { ...u, recursos: { ...u.recursos, diamantes: u.recursos.diamantes - precio } };
    if (art.limite) {
        const compras = comprasEventoAlmas(u, ahora);
        n.tiendaAlmas = { clave: eventoAlmas(ahora).clave, compras: { ...compras, [art.id]: (compras[art.id] || 0) + 1 } };
    }
    if (art.da.fragmentosAlma) {
        n.recursos.fragmentosAlma = (n.recursos.fragmentosAlma || 0) + art.da.fragmentosAlma;
        return { usuario: n, recibio: { fragmentosAlma: art.da.fragmentosAlma } };
    }
    const id = art.da.elegir ? elegida : art.da.azar ? almaAlAzar(azar) : art.da.alma;
    const estrellas = art.da.estrellas || 1;
    return { usuario: agregarAlma(n, id, estrellas, 1), recibio: { alma: id, estrellas } };
}
/** Compra de un alma 1★ del catálogo que tú eliges. */
export const ARTICULO_ELEGIDA = { id: 'elegida', nombre: 'Alma elegida ★1', precio: PRECIOS_ALMA.elegida, limite: null, da: { elegir: true } };

export const almaAlAzar = (azar = Math.random) => LISTA_ALMAS_LEYENDA[Math.floor(azar() * LISTA_ALMAS_LEYENDA.length) % LISTA_ALMAS_LEYENDA.length];

// ---------------------------------------------------------------- Cuentas viejas y revisión del sync

/** Fragmentos de alma por cada alma del sistema anterior (las 6 sin nombre). */
export const FRAGMENTOS_ALMA_VIEJA = 100;

/**
 * Pasa una cuenta del sistema anterior (inventario.almas = { alma_x: n } y jugadores con almas 'alma_x') al de
 * leyendas: cada alma vieja (guardada o puesta) vale FRAGMENTOS_ALMA_VIEJA fragmentos y los espacios quedan vacíos.
 */
export function migrarAlmasViejas(u) {
    let viejas = Object.values(u.inventario?.almas || {}).reduce((t, n) => t + (Number.isInteger(n) && n > 0 ? n : 0), 0);
    const jugadores = {};
    for (const [jid, j] of Object.entries(u.jugadores || {})) {
        const lista = Array.isArray(j.almas) ? j.almas : [];
        viejas += lista.filter(c => c && !leerClave(c)).length;
        jugadores[jid] = { ...j, almas: Array.from({ length: ESPACIOS_ALMA }, (_, i) => (leerClave(lista[i]) ? lista[i] : null)) };
    }
    return {
        ...u, jugadores, almas: u.almas || {},
        inventario: { ...(u.inventario || {}), almas: {} },
        recursos: { ...(u.recursos || {}), fragmentosAlma: (u.recursos?.fragmentosAlma || 0) + viejas * FRAGMENTOS_ALMA_VIEJA },
    };
}

/** Revisa la forma de las almas al subir (validarSync). Regresa el motivo del rechazo o ''. */
export function motivoAlmasSync(nuevo, desbloqueadas) {
    const almas = nuevo.almas || {};
    if (typeof almas !== 'object' || Array.isArray(almas)) return 'Almas inválidas';
    for (const [id, porEstrella] of Object.entries(almas)) {
        if (!ALMAS_LEYENDA[id] || !porEstrella || typeof porEstrella !== 'object') return 'Alma inválida';
        for (const [e, v] of Object.entries(porEstrella)) {
            const es = Number(e);
            if (!Number.isInteger(es) || es < 1 || es > ESTRELLAS_ALMA) return 'Estrellas de alma inválidas';
            if (!Number.isInteger(v?.mejora) || v.mejora < 1 || v.mejora > MEJORA_MAX) return 'Mejora de alma inválida';
            if (!Number.isInteger(v?.copias) || v.copias < 1 || v.copias > 9999) return 'Copias de alma inválidas';
        }
    }
    const usadas = new Set();
    for (const [jid, j] of Object.entries(nuevo.jugadores || {})) {
        const lista = j.almas || [];
        if (!Array.isArray(lista) || lista.length > ESPACIOS_ALMA) return `Almas inválidas: ${jid}`;
        const ids = new Set();
        for (const c of lista.filter(Boolean)) {
            const a = leerClave(c);
            if (!a || !almas[a.id]?.[a.estrellas]) return `Alma inválida: ${jid}`;
            if (usadas.has(c)) return `Un alma en dos jugadores: ${jid}`;
            if (ids.has(a.id)) return `Alma repetida en un jugador: ${jid}`;
            if (!desbloqueadas) return `Almas antes de tiempo: ${jid}`;
            usadas.add(c); ids.add(a.id);
        }
    }
    const t = nuevo.tiendaAlmas;
    if (t !== undefined && t !== null) {
        if (typeof t.clave !== 'string' || typeof t.compras !== 'object') return 'Tienda de almas inválida';
        for (const [art, n] of Object.entries(t.compras || {})) {
            const lim = art.startsWith('ev5-') ? LIMITES_EVENTO_ALMA.cinco : art.startsWith('ev1-') ? LIMITES_EVENTO_ALMA.una : 0;
            if (!Number.isInteger(n) || n < 0 || n > lim) return 'Pasó el límite del evento de almas';
        }
    }
    return '';
}
