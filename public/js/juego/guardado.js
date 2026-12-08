// Copa Cantera: guardar el torneo a medias en el teléfono (localStorage) para seguirlo después si se
// cierra la pestaña o se apaga la pantalla. Se guarda al empezar el torneo, al ganar cada partido y
// cada pocos segundos durante el partido: si se cierra en el primer minuto, ese partido se vuelve a
// jugar; si se cierra después, cuenta como derrota (para que no se repita un partido que iba perdiendo). Lógica pura (pruebas en
// scripts/juego.test.mjs); juego.js lo lee y escribe.
import { armarRivales, ordenarConPortero, NIVELES, POR_EQUIPO } from './estadisticas.js';

export const CLAVE_TORNEO = 'copaCanteraTorneo';
const VERSION = 1;
/** Un torneo guardado hace más de esto ya no se ofrece. */
export const VIGENCIA_MS = 7 * 24 * 3600 * 1000;
/** Segundos de partido después de los cuales salir cuenta como derrota. */
export const LIMITE_ABANDONO = 60;

/** Lo mínimo para rearmar el torneo: ids del equipo, portero, semilla, nivel y partidos jugados. */
export function serializarTorneo(t, ahora = Date.now(), enJuego = null) {
    return {
        enJuego: enJuego ? { tiempo: enJuego.tiempo, goles: [...enJuego.goles] } : null,
        v: VERSION,
        ids: t.equipo.map(j => j.id),
        porteroId: t.equipo[0].id,
        semilla: t.semilla,
        nivel: t.nivel,
        partidos: t.partidos.map(p => ({ total: p.total, gano: p.gano, marcador: p.marcador })),
        fecha: ahora,
    };
}

/**
 * Rearma el torneo guardado con los jugadores de hoy (los rivales salen otra vez de la semilla).
 * null si no sirve: otra versión, viejo, jugadores que ya no existen o datos raros.
 */
export function restaurarTorneo(g, jugadores, ahora = Date.now()) {
    if (!g || g.v !== VERSION || !Array.isArray(g.ids) || !Array.isArray(g.partidos)) return null;
    if (!(ahora - g.fecha < VIGENCIA_MS)) return null;
    if (g.ids.length !== POR_EQUIPO || new Set(g.ids).size !== POR_EQUIPO) return null;
    if (!Number.isInteger(g.nivel) || g.nivel < 1 || g.nivel > NIVELES) return null;
    if (g.partidos.length !== g.nivel - 1 || !g.partidos.every(p => p && p.gano && Number.isFinite(p.total))) return null;
    const porId = new Map(jugadores.map(j => [j.id, j]));
    const elegidos = g.ids.map(id => porId.get(id));
    if (elegidos.some(j => !j)) return null;
    // Se salió del partido después del primer minuto: cuenta como derrota con el marcador que llevaba
    const e = g.enJuego;
    const abandonado = e && e.tiempo >= LIMITE_ABANDONO && Array.isArray(e.goles)
        ? { marcador: `${e.goles[0]}-${e.goles[1]}` }
        : null;
    return {
        abandonado,
        equipo: ordenarConPortero(elegidos, g.porteroId),
        semilla: g.semilla,
        nivel: g.nivel,
        partidos: g.partidos.map(p => ({ ...p, lineas: [] })),
        rivales: armarRivales(jugadores, g.ids, g.semilla),
    };
}
