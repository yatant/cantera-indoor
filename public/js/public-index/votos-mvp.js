// MVP de la afición: el público vota por el jugador del partido desde su teléfono, durante
// VOTO_HORAS después de que termina el partido. Los votos van en Realtime Database (no cobra por
// lectura como Firestore): votos_mvp/{torneoId}/{clave del partido}/{votante} = { j, t }.
// - votante: id al azar guardado en el navegador (sin cuenta); las reglas no dejan cambiar un voto.
// - t: hora del servidor (las reglas exigen que sea `now`), así los votos fuera de tiempo no cuentan.
// Reglas en database.rules.json. Solo existe en la web pública.
import { normalizar } from './utils.js';
import { claveResultado } from './resultados-torneo.js';

export const VOTO_HORAS = 2;
const VENTANA_MS = VOTO_HORAS * 60 * 60 * 1000;
/** Margen por relojes desfasados entre el teléfono del árbitro y el servidor. */
const MARGEN_MS = 10 * 60 * 1000;

export const CLAVE_VOTANTE = 'votante';
export const CLAVE_MIS_VOTOS = 'votosMvp';

/** Formatos que aceptan las reglas (database.rules.json); mantenlos iguales. */
export const FORMATO_TORNEO = /^[A-Za-z0-9_-]{1,60}$/;
export const FORMATO_PARTIDO = /^[a-z0-9]{6,12}$/;
export const FORMATO_VOTANTE = /^[a-z0-9]{16,24}$/;

export const rutaVotos = (torneoId, g) => {
    const clave = claveResultado(g);
    return FORMATO_TORNEO.test(torneoId || '') && FORMATO_PARTIDO.test(clave) ? `votos_mvp/${torneoId}/${clave}` : null;
};

/** Id de votante nuevo (20 letras y números). */
export function nuevoVotante(azar = Math.random) {
    let s = '';
    while (s.length < 20) s += Math.floor(azar() * 36).toString(36);
    return s;
}

/** Clave de un jugador en el voto: por su ficha o, si no tiene, por equipo y nombre. */
export const claveCandidato = (j, equipo) =>
    (j?.jugadorId ? 'id:' + j.jugadorId : 'n:' + normalizar(equipo) + '|' + normalizar(j?.nombre)).slice(0, 90);

/** Los que jugaron el partido [g] (los dos equipos), con su clave para votar. */
export function candidatosDe(g) {
    const vistos = new Set();
    const lista = [];
    [g?.local, g?.visitor].forEach(eq => (eq?.jugadores || []).forEach(j => {
        if (!j?.nombre) return;
        const clave = claveCandidato(j, eq.nombre);
        if (vistos.has(clave)) return;
        vistos.add(clave);
        lista.push({ clave, nombre: j.nombre, equipo: eq.nombre, jugadorId: j.jugadorId || null, goles: j.goles || 0 });
    }));
    return lista;
}

const inicioVotacion = (g) => new Date(g?.timestamp || 0).getTime();

/** Se puede votar: desde que se guardó el resultado y durante VOTO_HORAS. */
export function votacionAbierta(g, ahora = Date.now()) {
    const t = inicioVotacion(g);
    return t > 0 && ahora >= t - MARGEN_MS && ahora < t + VENTANA_MS;
}

/** Minutos que le quedan a la votación (0 si ya cerró). */
export const minutosRestantes = (g, ahora = Date.now()) =>
    Math.max(0, Math.ceil((inicioVotacion(g) + VENTANA_MS - ahora) / 60000));

/**
 * Cuenta los votos válidos ({ votante: { j, t } }): solo de jugadores de ese partido y dentro del
 * tiempo de votación. { total, lista: [{ …candidato, votos, pct }], ganadores: [claves] }.
 * Los ganadores son los empatados con más votos (vacío si nadie ha votado).
 */
export function contarVotos(votos, g) {
    const candidatos = candidatosDe(g);
    const t0 = inicioVotacion(g);
    const cuenta = Object.fromEntries(candidatos.map(c => [c.clave, 0]));
    let total = 0;
    Object.values(votos || {}).forEach(v => {
        if (!v || !(v.j in cuenta)) return;
        const t = Number(v.t);
        if (!(t >= t0 - MARGEN_MS && t < t0 + VENTANA_MS)) return;
        cuenta[v.j]++;
        total++;
    });
    const lista = candidatos
        .map(c => ({ ...c, votos: cuenta[c.clave], pct: total ? Math.round(cuenta[c.clave] * 100 / total) : 0 }))
        .sort((a, b) => b.votos - a.votos || b.goles - a.goles || a.nombre.localeCompare(b.nombre));
    const max = lista[0]?.votos || 0;
    return { total, lista, ganadores: max > 0 ? lista.filter(c => c.votos === max).map(c => c.clave) : [] };
}
