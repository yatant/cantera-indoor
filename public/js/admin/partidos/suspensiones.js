// Sanción por tarjeta roja (espejo de domain/Suspensiones.kt): el expulsado no puede jugar el siguiente
// partido de su equipo en el torneo. Basta con el último partido del equipo: si ahí lo expulsaron está
// suspendido; en cuanto el equipo juega otro ya cumplió. Solo rojas, y no pasan de un torneo a otro.
// Los partidos viejos no traen `rojas`: para ellos cuenta como roja llegar a FALTAS_ROJA faltas.
// Funciones puras, sin Firebase.
import { normalizarNombre } from '../comun/nombres.js';

export const FALTAS_ROJA = 6;

export const fueExpulsado = (j) => (j?.rojas || 0) > 0 || (j?.faltas || 0) >= FALTAS_ROJA;

export const motivoSuspension = (e) => `Suspendido: roja contra ${e.rival}`;

/** Jugadores de `equipo` que no pueden jugar su siguiente partido: [{ nombre, jugadorId, rival }]. */
export function suspendidosPendientes(games, equipo) {
    const clave = normalizarNombre(equipo);
    const del = (t) => normalizarNombre(t?.nombre) === clave;
    const ultimo = [...(games || [])].reverse().find(g => del(g.local) || del(g.visitor));
    if (!ultimo) return [];
    const [propio, rival] = del(ultimo.local) ? [ultimo.local, ultimo.visitor] : [ultimo.visitor, ultimo.local];
    return (propio.jugadores || []).filter(fueExpulsado)
        .map(j => ({ nombre: j.nombre, jugadorId: j.jugadorId || null, rival: rival?.nombre || '' }));
}

/** Por id si los dos lo tienen; si no (plantillas viejas), por nombre normalizado. */
export function buscarSuspendido(expulsados, jugadorId, nombre) {
    return expulsados.find(e => (jugadorId && e.jugadorId ? e.jugadorId === jugadorId : normalizarNombre(e.nombre) === normalizarNombre(nombre))) || null;
}
