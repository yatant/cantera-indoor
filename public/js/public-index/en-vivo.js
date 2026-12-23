/**
 * Marcador en vivo de la web pública (Realtime Database `en_vivo/{partido|mini6|f7}`).
 * La web escucha las tres canchas (no cobra por lectura) para marcar «En vivo» en cada una.
 * Misma caducidad que la TV (tv.js → estadoDe).
 */

/** Un marcador en vivo sin actualizarse en tantas horas se considera abandonado. */
export const VIVO_CADUCA_MS = 3 * 60 * 60 * 1000;

/** El marcador [v] si hay un partido en vivo que no ha caducado a la hora [ahora]; si no, null. */
export function vivoVigente(v, ahora) {
    if (!v || v.status !== 'live') return null;
    if (v.actualizado && ahora - new Date(v.actualizado) > VIVO_CADUCA_MS) return null;
    return v;
}

/** { [cancha]: true } de las canchas con partido en vivo, a partir de { [cancha]: marcador }. */
export function canchasEnVivo(vivos, ahora) {
    const r = {};
    Object.entries(vivos || {}).forEach(([cancha, v]) => { if (vivoVigente(v, ahora)) r[cancha] = true; });
    return r;
}
