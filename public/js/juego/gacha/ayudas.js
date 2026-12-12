// Juego gacha: ayudas para jugar más rápido (reglas puras, con pruebas en scripts/gacha-ayudas.test.mjs).
// Historial de sobres, favoritos y filtros de Equipo, subir al máximo, vista previa del poder, comparar,
// recomendación y acomodo de formación, química que falta, almas en lote, compras en lote, récords y el
// resumen del día. Nada de esto da recursos nuevos: solo junta en un toque lo que ya se podía hacer.
import { nivelMaximoJugador, costoEntrenar, BONO_FORMACION, BONO_ESTILO, desbloqueado } from './progreso.js';
import { sumarXpJugador, xpParaSubir, poderJugador } from './reglas.js';
import { misAlmas, motivoFusion, fusionarAlmas, motivoEquipar, equiparAlmaLeyenda, ESPACIOS_ALMA, efectosAlma } from './almas.js';
import { LISTA_FORMACIONES } from './formacion.js';
import { TIENDAS, articulosDe, articuloVigente, motivoCompra, comprar } from './economia.js';

// ---------------------------------------------------------------- Historial de sobres

export const HISTORIAL_MAX = 100;
/** Agrega lo que salió en un sobre al inicio del historial (máximo 100). `recibio`: [{ id, rareza, cantidad }]. */
export function agregarHistorial(lista, recibio, tipo, ahora) {
    const nuevas = (recibio || []).filter(r => r?.id).map(r => ({ id: r.id, r: r.rareza, n: r.cantidad, s: tipo, t: ahora }));
    return [...nuevas.reverse(), ...(Array.isArray(lista) ? lista : [])].slice(0, HISTORIAL_MAX);
}
/** Cuántas de cada rareza hay en el historial: { normal, epico, leyenda }. */
export function resumenHistorial(lista) {
    const out = { normal: 0, epico: 0, leyenda: 0 };
    for (const x of lista || []) if (x.r in out) out[x.r]++;
    return out;
}

// ---------------------------------------------------------------- Equipo: favoritos y filtros

/** Ordena con los favoritos primero (sin cambiar el orden dentro de cada grupo). */
export const conFavoritos = (ids, favoritos) => {
    const f = new Set(favoritos || []);
    return [...ids.filter(id => f.has(id)), ...ids.filter(id => !f.has(id))];
};
/** Pone o quita un favorito. */
export const alternarFavorito = (favoritos, id) => ((favoritos || []).includes(id) ? favoritos.filter(x => x !== id) : [...(favoritos || []), id]);

/**
 * Filtra y ordena jugadores. `info(id)` → { categoria, estilo, posicion, nivel, estrellas, poder }.
 * `filtro`: { categoria, estilo, posicion } ('' = todos) y `orden`: 'poder' | 'nivel' | 'estrellas'.
 */
export function filtrarJugadores(ids, info, { categoria = '', estilo = '', posicion = '' } = {}, orden = 'poder') {
    const lista = ids.map(id => ({ id, ...info(id) }))
        .filter(x => (!categoria || x.categoria === categoria) && (!estilo || x.estilo === estilo) && (!posicion || x.posicion === posicion));
    const campo = { nivel: 'nivel', estrellas: 'estrellas' }[orden] || 'poder';
    return lista.sort((a, b) => b[campo] - a[campo] || b.poder - a.poder || a.id.localeCompare(b.id)).map(x => x.id);
}

// ---------------------------------------------------------------- Nivel: vista previa y subir al máximo

/** Poder que gana un jugador con un cambio (p. ej. { nivel: +1 }): { antes, despues, sube }. */
export function vistaPoder(media, j, cambio) {
    const antes = poderJugador(media, j), despues = poderJugador(media, { ...j, ...cambio });
    return { antes, despues, sube: despues - antes };
}

/**
 * Entrena al jugador nivel por nivel mientras alcancen las monedas y no llegue a su tope (sin diamantes).
 * Regresa { usuario, niveles, costo } (niveles 0 = no se pudo ni uno).
 */
export function subirAlMaximo(u, id) {
    let j = u.jugadores[id], monedas = u.recursos.monedas || 0, costo = 0, niveles = 0;
    const max = nivelMaximoJugador(j);
    for (let n = 0; n < 500 && j.nivel < max; n++) {
        const c = costoEntrenar(j.nivel, j.mvp, j.categoria);
        if (monedas < c) break;
        monedas -= c; costo += c; niveles++;
        j = sumarXpJugador(j, xpParaSubir(j.nivel) - j.xp).jugador;
    }
    if (!niveles) return { usuario: u, niveles: 0, costo: 0 };
    return { usuario: { ...u, recursos: { ...u.recursos, monedas }, jugadores: { ...u.jugadores, [id]: j } }, niveles, costo };
}
/** Costo y niveles que daría subirAlMaximo, sin cambiar nada (para mostrarlo en el botón). */
export const previaMaximo = (u, id) => { const r = subirAlMaximo(u, id); return { niveles: r.niveles, costo: r.costo, nivel: r.usuario.jugadores[id].nivel }; };

// ---------------------------------------------------------------- Comparar

/** Filas para comparar dos jugadores ya listos para partido: [{ stat, a, b, gana: 'a'|'b'|'' }]. */
export function compararJugadores(a, b, stats = ['tiro', 'velocidad', 'pase', 'defensa', 'control', 'porteria']) {
    return stats.map(s => {
        const x = Math.round(a[s] || 0), y = Math.round(b[s] || 0);
        return { stat: s, a: x, b: y, gana: x > y ? 'a' : y > x ? 'b' : '' };
    });
}

// ---------------------------------------------------------------- Formación: recomendación, acomodo y química

/** Puntos de una formación para unos titulares: su bono pesa más si sube la estadística de sus estilos. */
export function puntosFormacion(f, bases) {
    const bono = BONO_FORMACION[f]?.bono || {};
    return bases.reduce((t, b) => t + (bono[BONO_ESTILO[b.estilo]] || 0) * 100, 0) + Object.values(bono).reduce((t, v) => t + v * 10, 0);
}
/** La formación que más química da con tus titulares (en empate, la que ya usas). */
export function recomendarFormacion(bases, actual) {
    return [...LISTA_FORMACIONES].sort((x, y) => puntosFormacion(y, bases) - puntosFormacion(x, bases) || (y === actual) - (x === actual))[0];
}

/**
 * Acomoda a los titulares: el mejor portero (estadística de portería) primero y los demás del más
 * poderoso al menos. `datos(id)` → { porteria, poder }. Regresa la alineación nueva (mismos jugadores).
 */
export function autoAcomodar(alineacion, datos) {
    if (!alineacion?.length) return alineacion || [];
    const portero = [...alineacion].sort((a, b) => datos(b).porteria - datos(a).porteria || datos(b).poder - datos(a).poder)[0];
    const resto = alineacion.filter(id => id !== portero).sort((a, b) => datos(b).poder - datos(a).poder);
    return [portero, ...resto];
}

/**
 * Qué falta para el siguiente bono de química, con quién de la banca lo daría:
 * [{ texto, id }] (id = un jugador de la banca que lo activa, o null).
 */
export function sugerenciasQuimica(titulares, banca, nivelCuenta) {
    const out = [];
    const cuenta = (lista, campo) => lista.reduce((m, b) => (b[campo] ? { ...m, [b[campo]]: (m[b[campo]] || 0) + 1 } : m), {});
    if (desbloqueado(nivelCuenta, 'estilos')) {
        for (const [estilo, n] of Object.entries(cuenta(titulares, 'estilo'))) {
            if (n !== 2 && n !== 3) continue;
            const quien = banca.find(b => b.estilo === estilo && !titulares.some(t => t.id === b.id));
            out.push({ texto: `Con 1 de estilo ${estilo} más: ${BONO_ESTILO[estilo] || 'control'} +${n === 2 ? 5 : 8} %`, id: quien?.id || null });
        }
    }
    if (desbloqueado(nivelCuenta, 'vinculos')) {
        for (const [vinculo, n] of Object.entries(cuenta(titulares, 'vinculo'))) {
            if (n < 1 || n > 3) continue;
            const quien = banca.find(b => b.vinculo === vinculo && !titulares.some(t => t.id === b.id));
            if (quien) out.push({ texto: `Con 1 de ${vinculo} más: todo +${[2, 4, 6][n - 1]} % a ellos`, id: quien.id });
        }
    }
    return out.slice(0, 4);
}

// ---------------------------------------------------------------- Almas en lote

/** Fusiona todas las almas que se puedan (de menos a más estrellas, repitiendo). Regresa { usuario, fusiones: [{ id, estrellas }] }. */
export function fusionarTodas(u) {
    let n = u;
    const fusiones = [];
    for (let vuelta = 0; vuelta < 200; vuelta++) {
        const a = misAlmas(n).sort((x, y) => x.estrellas - y.estrellas).find(x => !motivoFusion(n, x.id, x.estrellas));
        if (!a) break;
        n = fusionarAlmas(n, a.id, a.estrellas);
        fusiones.push({ id: a.id, estrellas: a.estrellas + 1 });
    }
    return { usuario: n, fusiones };
}
/** Valor de un alma para elegir la mejor: estrellas, luego mejora y suma de sus efectos. */
const valorAlma = (a) => a.estrellas * 1000 + a.mejora * 10 + Object.values(efectosAlma(a.id, a.estrellas, a.mejora) || {}).reduce((t, v) => t + (Number(v) || 0), 0);
/** Pone la mejor alma libre en cada espacio vacío del jugador. Regresa { usuario, puestas }. */
export function equiparMejores(u, jid) {
    let n = u, puestas = 0;
    for (let k = 0; k < ESPACIOS_ALMA; k++) {
        if ((n.jugadores[jid].almas || [])[k]) continue;
        const libres = misAlmas(n).filter(a => !a.puesta && !motivoEquipar(n, jid, k, a.clave)).sort((a, b) => valorAlma(b) - valorAlma(a));
        if (!libres.length) continue;
        n = equiparAlmaLeyenda(n, jid, k, libres[0].clave);
        puestas++;
    }
    return { usuario: n, puestas };
}

// ---------------------------------------------------------------- Récords personales

/** Récords: guarda el máximo de cada uno ('menor' = el más bajo, como el lugar). */
export const RECORDS = {
    reyRacha: { nombre: 'Mejor racha del rey', icono: 'fa-crown' },
    ligaLugar: { nombre: 'Mejor lugar en la liga', icono: 'fa-table-list', menor: true, sufijo: '.º' },
    copasGamers: { nombre: 'Copas de gamers ganadas', icono: 'fa-trophy', suma: true },
    conquistas: { nombre: 'Posiciones conquistadas', icono: 'fa-flag' },
    arenaPuesto: { nombre: 'Mejor puesto de arena', icono: 'fa-ranking-star', menor: true, sufijo: '.º' },
    torrePiso: { nombre: 'Piso más alto de la torre', icono: 'fa-chess-rook' },
};
/** Récords nuevos con `datos` ({ reyRacha: 7, copasGamers: 1 (se suma), … }). Regresa { records, nuevos: [clave] }. */
export function actualizarRecords(previos, datos) {
    const records = { ...(previos || {}) }, nuevos = [];
    for (const [k, v] of Object.entries(datos || {})) {
        const def = RECORDS[k];
        if (!def || !Number.isFinite(v) || v <= 0) continue;
        const antes = records[k];
        const valor = def.suma ? (antes || 0) + v : antes === undefined ? v : def.menor ? Math.min(antes, v) : Math.max(antes, v);
        if (valor !== antes) { records[k] = valor; if (!def.suma) nuevos.push(k); }
    }
    return { records, nuevos };
}

// ---------------------------------------------------------------- Tiendas: comprar en lote

/** ¿Se puede comprar en lote? Artículos que dan recursos o fragmentos (al azar); las almas no. */
const enLote = (a) => Object.keys(a.da || {}).every(k => k !== 'alma' && k !== 'escalaMvp');

/**
 * Compra todo lo que alcanza de una tienda (que no se pague con diamantes), del más barato al más caro.
 * Es pura: para ver el total antes de confirmar, se llama y se usa solo `gasto` y `compras`.
 * Regresa { usuario, compras, gasto, recibio }.
 */
export function comprarLoQueAlcanza(u, idTienda, ahora, { mvpCategoria = null, elegir = () => null } = {}) {
    const t = TIENDAS[idTienda];
    if (!t?.articulos || t.moneda === 'diamantes') return { usuario: u, compras: 0, gasto: 0, recibio: [] };
    let n = u, compras = 0, gasto = 0;
    const recibio = [];
    const lista = articulosDe(idTienda, u.uid, ahora).filter(enLote);
    for (let vuelta = 0; vuelta < 200; vuelta++) {
        const a = lista.filter(x => !motivoCompra(n, idTienda, x, ahora, mvpCategoria))
            .sort((x, y) => articuloVigente(n, idTienda, x, ahora, mvpCategoria).precio - articuloVigente(n, idTienda, y, ahora, mvpCategoria).precio)[0];
        if (!a) break;
        const precio = articuloVigente(n, idTienda, a, ahora, mvpCategoria).precio;
        const r = comprar(n, idTienda, a, ahora, { elegir, almaAlAzar: () => null, mvpCategoria });
        n = r.usuario; recibio.push(...(r.recibio || []));
        compras++; gasto += precio;
    }
    return { usuario: n, compras, gasto, recibio };
}
