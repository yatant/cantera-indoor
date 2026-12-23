// Juego gacha: energía de juego. Cada partido del modo historia gasta 1 y empezar la Copa gasta 3 (la Copa
// da el triple de premios). Se recupera 1 cada 20 minutos hasta 30; con diamantes se compra más (puede
// pasar de 30, hasta 99), pero solo 50 de energía comprada por día (5 compras). Reglas puras: las usan las pantallas y la validación del Worker (reglas.js).
// Se guarda en usuario.progreso.energiaJuego = { valor, t, compradas }: `t` es desde cuándo cuenta la
// siguiente recarga, `compradas` cuántas compras se han hecho (solo sube) y `dia`/`hoy` el día local AAAA-MM-DD
// y cuántas compras van ese día.

export const ENERGIA_JUEGO = Object.freeze({
    maxima: 30,                 // hasta aquí se recupera sola
    minutos: 20,                // 1 punto cada 20 minutos
    tope: 99,                   // con compras se puede tener más que la máxima
    compra: Object.freeze({ diamantes: 100, da: 10 }),
    compraDia: 50,              // lo más que se compra con diamantes por día
    costo: Object.freeze({ historia: 1, copa: 3 }),
    premioCopa: 3,              // la Copa da el triple de recursos
});
export const MS_ENERGIA = ENERGIA_JUEGO.minutos * 60 * 1000;
export const COMPRAS_DIA = ENERGIA_JUEGO.compraDia / ENERGIA_JUEGO.compra.da;
const entero = (v) => Math.max(0, Math.floor(Number(v) || 0));
/** Día local AAAA-MM-DD (igual que reglas.js → diaDe; aquí para no importar en círculo). */
function diaLocal(ms) {
    const d = new Date(ms);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/**
 * Energía al momento `ahora`: { valor, t, compradas, dia, hoy, siguiente } (`siguiente` = ms para el próximo
 * punto, 0 si está llena; `hoy` = compras de hoy). Una cuenta que nunca la ha usado empieza llena.
 */
export function energiaJuego(u, ahora) {
    const e = u?.progreso?.energiaJuego;
    const dia = diaLocal(ahora);
    if (!e) return { valor: ENERGIA_JUEGO.maxima, t: ahora, compradas: 0, dia, hoy: 0, siguiente: 0 };
    const compradas = entero(e.compradas);
    const hoy = e.dia === dia ? entero(e.hoy) : 0;
    let valor = Math.min(ENERGIA_JUEGO.tope, entero(e.valor));
    let t = Math.min(Number(e.t) || ahora, ahora);
    if (valor >= ENERGIA_JUEGO.maxima) return { valor, t: ahora, compradas, dia, hoy, siguiente: 0 };
    const n = Math.floor((ahora - t) / MS_ENERGIA);
    valor = Math.min(ENERGIA_JUEGO.maxima, valor + n);
    t = valor >= ENERGIA_JUEGO.maxima ? ahora : t + n * MS_ENERGIA;
    return { valor, t, compradas, dia, hoy, siguiente: valor >= ENERGIA_JUEGO.maxima ? 0 : MS_ENERGIA - (ahora - t) };
}

/** Texto «12:34» para lo que falta del siguiente punto. */
export function textoSiguiente(ms) {
    const s = Math.ceil(Math.max(0, ms) / 1000);
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** '' si alcanza para gastar `n`, o el motivo. */
export function motivoEnergia(u, n, ahora) {
    const e = energiaJuego(u, ahora);
    if (e.valor >= n) return '';
    return `Falta energía: necesitas ${n} y tienes ${e.valor}. Se recupera 1 cada ${ENERGIA_JUEGO.minutos} min (o cómprala con diamantes)`;
}

const conEnergia = (u, e) => ({ ...u, progreso: { ...(u.progreso || {}), energiaJuego: { valor: e.valor, t: e.t, compradas: e.compradas, dia: e.dia, hoy: e.hoy } } });

/** Gasta `n` de energía (si estaba llena, la recarga empieza a contar desde ahora). */
export function gastarEnergia(u, n, ahora) {
    const e = energiaJuego(u, ahora);
    const valor = Math.max(0, e.valor - n);
    const t = e.valor >= ENERGIA_JUEGO.maxima ? ahora : e.t;
    return conEnergia(u, { ...e, valor, t });
}

/** '' si puede comprar energía con diamantes, o el motivo. */
export function motivoCompraEnergia(u, ahora) {
    const e = energiaJuego(u, ahora);
    if (e.hoy >= COMPRAS_DIA) return `Hoy ya compraste ${ENERGIA_JUEGO.compraDia} de energía (el máximo por día). Mañana puedes comprar más`;
    if (e.valor + ENERGIA_JUEGO.compra.da > ENERGIA_JUEGO.tope) return `Ya tienes mucha energía (máximo ${ENERGIA_JUEGO.tope})`;
    if (entero(u?.recursos?.diamantes) < ENERGIA_JUEGO.compra.diamantes) return 'Faltan diamantes';
    return '';
}

/** Compra +10 de energía por 100 diamantes. */
export function comprarEnergia(u, ahora) {
    const e = energiaJuego(u, ahora);
    const n = conEnergia(u, { ...e, valor: e.valor + ENERGIA_JUEGO.compra.da, compradas: e.compradas + 1, hoy: e.hoy + 1 });
    return { ...n, recursos: { ...n.recursos, diamantes: entero(n.recursos?.diamantes) - ENERGIA_JUEGO.compra.diamantes } };
}

/**
 * Validación del Worker: '' si la energía del usuario nuevo es posible a partir del anterior, o el motivo.
 * No puede tener más de lo que recuperó sola más lo que compró, ni bajar las compras o el reloj, ni comprar
 * más de 5 veces (50 de energía) por cada día del periodo (`dias`, como los demás topes por día).
 */
export function motivoEnergiaSync(previo, nuevo, ahora, dias = 1) {
    const e = nuevo?.progreso?.energiaJuego;
    if (e === undefined) return '';
    if (!e || typeof e !== 'object') return 'Energía inválida';
    const valor = Number(e.valor), compradas = Number(e.compradas || 0), t = Number(e.t);
    if (!Number.isInteger(valor) || valor < 0 || valor > ENERGIA_JUEGO.tope) return 'Energía inválida';
    if (!Number.isInteger(compradas) || compradas < 0 || !Number.isFinite(t) || t > ahora + 60000) return 'Energía inválida';
    const antes = energiaJuego(previo, ahora);
    const previa = previo?.progreso?.energiaJuego;
    if (compradas < antes.compradas) return 'Las compras de energía no pueden bajar';
    if (compradas - antes.compradas > COMPRAS_DIA * Math.max(1, dias)) return `Solo se compran ${ENERGIA_JUEGO.compraDia} de energía por día`;
    if (e.hoy !== undefined && (!Number.isInteger(Number(e.hoy)) || Number(e.hoy) < 0 || Number(e.hoy) > COMPRAS_DIA)) return `Solo se compran ${ENERGIA_JUEGO.compraDia} de energía por día`;
    if (previa && t < Number(previa.t || 0) && valor < ENERGIA_JUEGO.maxima) return 'El reloj de la energía no puede ir atrás';
    if (valor > antes.valor + (compradas - antes.compradas) * ENERGIA_JUEGO.compra.da) return 'Demasiada energía';
    return '';
}
