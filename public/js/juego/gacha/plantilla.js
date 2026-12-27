// Juego gacha: plantilla de máximo 30 jugadores. Con la plantilla llena no se recluta a nadie hasta despedir a uno,
// y al despedirlo regresa el 90 % de todo lo que se le invirtió. Lógica pura (la usan la app y el Worker).
//
// Lo invertido se anota en cada jugador (`invertido`: { recurso: cantidad }) cada vez que se mejora: así se regresa
// lo que de verdad costó, no lo que costaría hoy. Los que ya existían antes de esta regla reciben una estimación.
import {
    ASCENSOS, COSTO_ESTRELLA, FRAGMENTOS_RECLUTAR, MAX_JUGADORES, NIVEL_DIAMANTE, costoEntrenar, costoHabilidad, costoNivelDiamante, plantillaLlena, puntosPotencial,
} from './progreso.js';
import { costoArma, costoArtefacto, costoDespertar, costoEquipo } from './economia.js';
import { MVP } from './mvp.js';

export { MAX_JUGADORES, plantillaLlena };
/** Parte de lo invertido que regresa al despedir. */
export const DEVOLUCION = 0.9;
/** Recursos que se gastan en un jugador (los fragmentos son los suyos). */
export const RECURSOS_INVERTIDOS = ['monedas', 'diamantes', 'fragmentos', 'materialAscenso', 'materialPotencial', 'libroHabilidad', 'diamantesArtefacto'];
const ORDEN = ['C', 'B', 'A', 'S', 'SR', 'SSR', 'UR', 'SP', 'SS', 'SSS'];

/**
 * Lo que cuesta llegar a como está `j`. Los niveles se cobran en la categoría más barata en la que se podían subir;
 * con `techo` se cobran en la de ahora (lo más que pudo gastar: el Worker no acepta un `invertido` mayor).
 */
export function estimarInvertido(j, { techo = false } = {}) {
    const t = Object.fromEntries(RECURSOS_INVERTIDOS.map(r => [r, 0]));
    const cat = Math.max(0, ORDEN.indexOf(j.categoria));
    for (let n = 1; n < (j.nivel || 1); n++) {
        // Del 100 en adelante, con diamantes; en SSS y con estrellas doradas el tope normal pasa de 100 (el techo cuenta los dos)
        if (n >= NIVEL_DIAMANTE.desde) { t.diamantes += costoNivelDiamante(n); if (!techo) continue; }
        const barata = ORDEN[Math.min(cat, Math.max(0, Math.floor(n / 10) - 1))];
        t.monedas += costoEntrenar(n, j.mvp || null, techo ? j.categoria : barata);
    }
    if (!j.mvp) for (let k = 1; k <= cat; k++) {
        const a = ASCENSOS[ORDEN[k]];
        t.fragmentos += a.fragmentos; t.monedas += a.monedas; t.materialAscenso += a.material;
    }
    for (let e = 2; e <= (j.estrellas || 1); e++) t.fragmentos += COSTO_ESTRELLA[e] || 0;
    for (const h of j.habilidades || []) for (let n = 1; n < h; n++) {
        const c = costoHabilidad(n, j.categoria);
        t.libroHabilidad += c.libros; t.monedas += c.monedas;
    }
    t.materialPotencial += puntosPotencial(j);
    for (let n = 0; n < (j.arma?.nivel || 0); n++) { const c = costoArma(n); t.monedas += c.monedas; t.fragmentos += c.fragmentos; }
    for (let d = 1; d <= (j.arma?.despertar || 0); d++) { const c = costoDespertar(d); t.monedas += c.monedas; t.materialAscenso += c.material; }
    for (const nivel of Object.values(j.artefactos || {})) for (let n = 0; n < nivel; n++) { const c = costoArtefacto(n); t.monedas += c.monedas; t.diamantesArtefacto += c.diamantes; }
    for (const nivel of Object.values(j.equipamiento || {})) for (let n = 0; n < nivel; n++) t.monedas += costoEquipo(n);
    return Object.fromEntries(Object.entries(t).filter(([, v]) => v > 0));
}

/** Lo invertido en un jugador (anotado o, si es de antes de esta regla, estimado). */
export const invertidoEn = (j) => j?.invertido || estimarInvertido(j || {});

/**
 * Anota lo que se gastó en un jugador al mejorarlo: compara la cuenta antes y después. Solo cuenta si cambió un
 * jugador y bajaron recursos (o sus fragmentos); los fragmentos globales pasan a ser suyos y se cuentan al usarlos.
 */
export function anotarInversion(antes, despues) {
    const cambiados = Object.keys(despues.jugadores || {}).filter(id => antes.jugadores?.[id] && antes.jugadores[id] !== despues.jugadores[id]);
    if (cambiados.length !== 1) return despues;
    const id = cambiados[0], j = despues.jugadores[id], previo = antes.jugadores[id];
    const suma = { ...invertidoEn(previo) };
    let gasto = 0;
    for (const r of RECURSOS_INVERTIDOS) {
        const baja = r === 'fragmentos' ? (previo.fragmentos || 0) - (j.fragmentos || 0) : (antes.recursos?.[r] || 0) - (despues.recursos?.[r] || 0);
        if (baja > 0) { suma[r] = (suma[r] || 0) + baja; gasto += baja; }
    }
    return gasto ? { ...despues, jugadores: { ...despues.jugadores, [id]: { ...j, invertido: suma } } } : despues;
}

/** Lo que regresa al despedirlo: el 90 % de lo invertido, de sus fragmentos guardados y de los que costó reclutarlo. */
export function devolucionDe(j) {
    const t = { ...invertidoEn(j) };
    t.fragmentos = (t.fragmentos || 0) + (j.fragmentos || 0) + (MVP[j.mvp]?.reclutar || FRAGMENTOS_RECLUTAR);
    return Object.fromEntries(RECURSOS_INVERTIDOS.map(r => [r, Math.floor((t[r] || 0) * DEVOLUCION + 1e-9)]).filter(([, v]) => v > 0));
}

/** ¿Se puede despedir? Regresa '' o el motivo (los titulares del equipo A y del B se cambian primero). */
export function motivoDespedir(u, id) {
    if (!u.jugadores?.[id]) return 'Ese jugador no está en tu equipo';
    if ((u.alineacion || []).includes(id)) return 'Es titular: cámbialo por otro en la formación primero';
    if ((u.alineacionB || []).includes(id)) return 'Juega en tu equipo B: cámbialo por otro primero';
    return '';
}

/**
 * Despide a un jugador: sale de la plantilla y regresa el 90 % de lo invertido. Sus fragmentos quedan guardados a su
 * nombre (sirven si lo vuelves a reclutar) y sus almas, enteras, en tu colección. Regresa { usuario, regresa }.
 */
export function despedirJugador(u, id) {
    if (motivoDespedir(u, id)) return { usuario: u, regresa: {} };
    const regresa = devolucionDe(u.jugadores[id]);
    const { [id]: _sale, ...jugadores } = u.jugadores;
    const recursos = { ...u.recursos };
    for (const [r, n] of Object.entries(regresa)) if (r !== 'fragmentos') recursos[r] = (recursos[r] || 0) + n;
    const fragmentos = { ...(u.inventario?.fragmentos || {}) };
    if (regresa.fragmentos) fragmentos[id] = (fragmentos[id] || 0) + regresa.fragmentos;
    return { usuario: { ...u, jugadores, recursos, inventario: { ...(u.inventario || {}), fragmentos } }, regresa };
}

/** ¿Hay lugar para uno más? Regresa '' o el motivo. */
export const motivoReclutar = (u) => (plantillaLlena(u) ? `Tu equipo está lleno (${MAX_JUGADORES}): despide a uno para reclutar a otro` : '');

/**
 * Worker: jugadores de la nube que ya no están (o que se despidieron y se volvieron a reclutar: `fichado` más nuevo).
 * Regresa { ids, extra }: lo que devolvieron, que no cuenta para los topes por día.
 */
export function revisarDespidos(previo, nuevo) {
    const extra = {}, ids = new Set();
    for (const [id, a] of Object.entries(previo.jugadores || {})) {
        const j = nuevo.jugadores?.[id];
        if (j && !((j.fichado || 0) > (a.fichado || 0))) continue;
        ids.add(id);
        for (const [r, n] of Object.entries(devolucionDe(a))) if (r !== 'fragmentos') extra[r] = (extra[r] || 0) + n;
    }
    return { ids, extra };
}

/** Worker: ¿lo anotado como invertido es posible para ese jugador? Regresa '' o el motivo. `a` = como estaba en la nube. */
export function motivoInvertido(j, a = null) {
    if (j.invertido === undefined) return '';
    if (!j.invertido || typeof j.invertido !== 'object' || Array.isArray(j.invertido)) return 'Inversión inválida';
    const techo = estimarInvertido(j, { techo: true }), antes = a ? invertidoEn(a) : {};
    for (const [r, n] of Object.entries(j.invertido)) {
        if (!RECURSOS_INVERTIDOS.includes(r) || !Number.isInteger(n) || n < 0) return 'Inversión inválida';
        if (n > Math.max(techo[r] || 0, antes[r] || 0)) return 'Lo invertido no cuadra';
    }
    return '';
}
