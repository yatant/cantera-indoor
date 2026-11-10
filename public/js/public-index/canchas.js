/**
 * CANCHAS - CANTERA INDOOR
 * Cada cancha tiene sus propios torneos, jornada semanal y marcador en vivo.
 * Debe coincidir con Canchas.kt de la app Android.
 *
 * Fútbol rápido conserva las rutas de siempre (torneos sin campo `cancha`,
 * `jornadas_semanales/{semana}` y `en_vivo/partido`), así lo guardado no se migra.
 */

export const RAPIDO = 'rapido';

export const CANCHAS = [
    { id: RAPIDO, nombre: 'Fútbol rápido', corto: 'Rápido', desempate: 'shootouts' },
    { id: 'mini6', nombre: 'Minifútbol 6vs6 (SOCCA)', corto: '6vs6 (SOCCA)', desempate: 'penales' },
    { id: 'f7', nombre: 'Fútbol 7vs7', corto: '7 vs 7', desempate: 'penales' },
];

/** La cancha con ese id; los torneos sin cancha (o con una desconocida) son de fútbol rápido. */
export const canchaDe = (id) => CANCHAS.find(c => c.id === id) || CANCHAS[0];

/** Id de la cancha de un torneo. */
export const canchaDeTorneo = (torneo) => canchaDe(torneo?.cancha).id;

/** Documento de `jornadas_semanales` de esa cancha y semana. */
export const jornadaId = (semana, canchaId) => canchaDe(canchaId).id === RAPIDO ? semana : `${semana}_${canchaDe(canchaId).id}`;

/** Documento de `en_vivo` que lee la TV de esa cancha. */
export const enVivoId = (canchaId) => canchaDe(canchaId).id === RAPIDO ? 'partido' : canchaDe(canchaId).id;
