// Partidos compactos de un torneo (torneos/{id}.games). Espejo de domain/PartidosCompactos.kt
// (mismos casos en scripts/partidos-compactos.test.mjs y PartidosCompactosTest.kt).
//
// Para que el documento del torneo pese menos sin gastar lecturas: un jugador con jugadorId que está en la
// plantilla del mismo torneo con el mismo nombre se guarda como el texto "id:goles:faltas:rojas" (sin los
// ceros del final) en `j` de su lado, y su nombre sale de esa plantilla. Los demás (sin id, fuera de la
// plantilla o con otros campos) siguen completos en `jugadores`. El MVP que se puede deducir queda como su
// jugadorId (texto). Los partidos viejos no cambian: expandirPartido acepta los dos formatos.
//
// Regla: se lee con expandir (todo el código trabaja con el formato completo) y se escribe con compactar.
// Si cambian las plantillas, los partidos se reescriben con recompactar (expandir con las de antes y
// compactar con las nuevas): así quien sale de una plantilla vuelve a guardarse con su nombre.

import { conLlave } from './torneo-corto.js';

const SEP = ':';
/** Ids de Firestore: letras y números (sin «:»). */
const ID_VALIDO = /^[A-Za-z0-9_-]+$/;
const CAMPOS_JUGADOR = new Set(['nombre', 'goles', 'faltas', 'rojas', 'jugadorId']);
const CAMPOS_MVP = new Set(['nombre', 'equipo', 'jugadorId']);
const LADOS = ['local', 'visitor'];
/** Nombre de un jugador compacto que ya no está en ninguna plantilla (no debería pasar, ver recompactar). */
export const SIN_NOMBRE = '(sin nombre)';

const esObjeto = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const conteo = (v) => v === undefined || (Number.isInteger(v) && v >= 0);

/** jugadorId → nombre de todas las plantillas del torneo (equipos[].jugadores[]). */
export function nombresPlantilla(equipos) {
    if (equipos instanceof Map) return equipos;
    const m = new Map();
    for (const e of Array.isArray(equipos) ? equipos : []) {
        for (const j of Array.isArray(e?.jugadores) ? e.jugadores : []) {
            if (esObjeto(j) && typeof j.jugadorId === 'string' && typeof j.nombre === 'string' && !m.has(j.jugadorId)) m.set(j.jugadorId, j.nombre);
        }
    }
    return m;
}

const sePuedeCompactar = (j, nombres) => esObjeto(j)
    && Object.keys(j).every(k => CAMPOS_JUGADOR.has(k))
    && typeof j.jugadorId === 'string' && ID_VALIDO.test(j.jugadorId)
    && nombres.get(j.jugadorId) === j.nombre
    && conteo(j.goles) && conteo(j.faltas) && conteo(j.rojas);

/** { nombre, goles: 2, jugadorId: 'abc' } → "abc:2". */
export function codificarJugador(j) {
    const p = [j.jugadorId, j.goles || '', j.faltas || '', j.rojas || ''];
    while (p.length > 1 && p[p.length - 1] === '') p.pop();
    return p.join(SEP);
}

/** "abc:2::1" → { nombre, goles: 2, rojas: 1, jugadorId: 'abc' } (mismo orden de campos que al guardar). */
export function decodificarJugador(texto, nombres) {
    const [id, g, f, r] = String(texto).split(SEP);
    const n = (v) => Number.parseInt(v, 10) || 0;
    return {
        nombre: nombres.get(id) ?? SIN_NOMBRE,
        ...(n(g) ? { goles: n(g) } : {}), ...(n(f) ? { faltas: n(f) } : {}), ...(n(r) ? { rojas: n(r) } : {}),
        jugadorId: id,
    };
}

/** Partido en formato completo (los compactos se rearman con la plantilla; los demás se regresan tal cual). */
export function expandirPartido(g, equipos) {
    if (!esObjeto(g)) return g;
    const compacto = LADOS.some(l => Array.isArray(g[l]?.j)) || typeof g.mvp === 'string';
    if (!compacto) return g;
    const nombres = nombresPlantilla(equipos);
    const r = { ...g };
    for (const lado of LADOS) {
        const l = g[lado];
        if (!esObjeto(l) || !Array.isArray(l.j)) continue;
        const { j, ...resto } = l;
        resto.jugadores = [
            ...j.filter(x => typeof x === 'string').map(x => decodificarJugador(x, nombres)),
            ...(Array.isArray(l.jugadores) ? l.jugadores : []),
        ];
        r[lado] = resto;
    }
    if (typeof g.mvp === 'string') {
        const id = g.mvp;
        const lado = LADOS.find(ld => (r[ld]?.jugadores || []).some(x => x?.jugadorId === id));
        r.mvp = { nombre: nombres.get(id) ?? SIN_NOMBRE, equipo: lado ? r[lado].nombre ?? '' : '', jugadorId: id };
    }
    return r;
}

/** Partido listo para guardar: lo que se puede deducir de la plantilla [equipos] queda compacto. */
export function compactarPartido(g, equipos) {
    if (!esObjeto(g)) return g;
    const nombres = nombresPlantilla(equipos);
    const completo = expandirPartido(g, nombres);
    const r = { ...completo };
    for (const lado of LADOS) {
        const l = completo[lado];
        if (!esObjeto(l) || !Array.isArray(l.jugadores)) continue;
        const j = [], resto = [];
        for (const x of l.jugadores) (sePuedeCompactar(x, nombres) ? j.push(codificarJugador(x)) : resto.push(x));
        const { jugadores, ...sin } = l;
        if (j.length) sin.j = j;
        if (resto.length || !j.length) sin.jugadores = resto;
        r[lado] = sin;
    }
    const m = completo.mvp;
    if (esObjeto(m) && Object.keys(m).every(k => CAMPOS_MVP.has(k)) && typeof m.jugadorId === 'string'
        && ID_VALIDO.test(m.jugadorId) && nombres.get(m.jugadorId) === m.nombre) {
        // Se puede deducir solo si el jugador está en un solo lado y ese lado es su equipo
        const lados = LADOS.filter(ld => (completo[ld]?.jugadores || []).some(x => x?.jugadorId === m.jugadorId));
        if (lados.length === 1 && completo[lados[0]].nombre === m.equipo) r.mvp = m.jugadorId;
    }
    return r;
}

export const expandirPartidos = (games, equipos) => {
    const nombres = nombresPlantilla(equipos);
    return (Array.isArray(games) ? games : []).map(g => expandirPartido(g, nombres));
};

export const compactarPartidos = (games, equipos) => {
    const nombres = nombresPlantilla(equipos);
    return (Array.isArray(games) ? games : []).map(g => compactarPartido(g, nombres));
};

/**
 * Reescribe los partidos guardados cuando cambian las plantillas: expande con [antes], aplica [cambiar]
 * (renombres, unificar…) sobre el formato completo y compacta con [despues].
 */
export const recompactar = (games, antes, despues, cambiar = (gs) => gs) =>
    compactarPartidos(cambiar(expandirPartidos(games, antes)), despues);

/**
 * El torneo con sus partidos en formato completo (el mismo objeto si no traía ninguno compacto). Los torneos cortos salen
 * además con su llave ya calculada en `configLiguilla` (ver torneo-corto.js).
 */
export function expandirTorneo(t) {
    return esObjeto(t) ? conLlave(conPartidosCompletos(t)) : t;
}
function conPartidosCompletos(t) {
    if (!Array.isArray(t.games)) return t;
    const nombres = nombresPlantilla(t.equipos);
    let cambio = false;
    const games = t.games.map(g => { const e = expandirPartido(g, nombres); if (e !== g) cambio = true; return e; });
    return cambio ? { ...t, games } : t;
}
