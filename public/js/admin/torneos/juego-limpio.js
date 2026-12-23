// Torneos · Juego limpio: disciplina por equipo y los jugadores con más castigo, con lo que ya guarda cada
// partido del torneo (faltas y rojas). Sin lecturas: usa el documento del torneo abierto. Igual que
// domain/JuegoLimpio.kt de la app (pruebas: scripts/juego-limpio-torneo.test.mjs ↔ JuegoLimpioTest.kt).
//
// Regla por jugador y partido (la del marcador): 6 o más faltas o roja guardada = roja (3 puntos);
// 3 a 5 faltas = amarilla (1 punto).
import { normalizarNombre } from '../comun/nombres.js';

const castigo = (j) => {
    const faltas = j.faltas || 0;
    const roja = (j.rojas || 0) > 0 || faltas >= 6;
    return { faltas, roja, amarilla: !roja && faltas >= 3 };
};

/**
 * Disciplina de cada equipo del torneo que ya jugó, de mejor a peor: menos puntos por partido, luego menos
 * faltas por partido, luego por nombre. → [{ nombre, pj, faltas, amarillas, rojas, puntos }]
 */
export function juegoLimpioEquipos(torneo) {
    const equipos = new Map();
    (torneo?.equipos || []).forEach(e => equipos.set(normalizarNombre(e.nombre), { nombre: e.nombre, pj: 0, faltas: 0, amarillas: 0, rojas: 0, puntos: 0 }));
    (torneo?.games || []).forEach(g => [g.local, g.visitor].forEach(lado => {
        const e = equipos.get(normalizarNombre(lado?.nombre));
        if (!e) return;
        e.pj++;
        (lado.jugadores || []).forEach(j => {
            const c = castigo(j);
            e.faltas += c.faltas;
            if (c.roja) { e.rojas++; e.puntos += 3; } else if (c.amarilla) { e.amarillas++; e.puntos += 1; }
        });
    }));
    // Sin decimales: a.pts/a.pj contra b.pts/b.pj
    const cmp = (a, b) => (a.puntos * b.pj - b.puntos * a.pj) || (a.faltas * b.pj - b.faltas * a.pj)
        || (normalizarNombre(a.nombre) < normalizarNombre(b.nombre) ? -1 : normalizarNombre(a.nombre) > normalizarNombre(b.nombre) ? 1 : 0);
    return [...equipos.values()].filter(e => e.pj > 0).sort(cmp);
}

/**
 * Los [n] jugadores con más puntos de castigo (luego más faltas, luego por nombre); solo los que tienen alguno.
 * Se juntan por jugadorId o, si no tiene, por nombre y equipo. → [{ nombre, equipo, faltas, amarillas, rojas, puntos }]
 */
export function juegoLimpioJugadores(torneo, n = 5) {
    const r = new Map();
    (torneo?.games || []).forEach(g => [g.local, g.visitor].forEach(lado => (lado?.jugadores || []).forEach(j => {
        const c = castigo(j);
        if (!c.faltas && !c.roja) return;
        const k = j.jugadorId || `${normalizarNombre(lado.nombre)}|${normalizarNombre(j.nombre)}`;
        const e = r.get(k) || { nombre: j.nombre, equipo: lado.nombre, faltas: 0, amarillas: 0, rojas: 0, puntos: 0 };
        e.faltas += c.faltas;
        if (c.roja) { e.rojas++; e.puntos += 3; } else if (c.amarilla) { e.amarillas++; e.puntos += 1; }
        r.set(k, e);
    })));
    const nom = (x) => normalizarNombre(x.nombre);
    return [...r.values()].filter(e => e.puntos > 0).sort((a, b) => b.puntos - a.puntos || b.faltas - a.faltas || (nom(a) < nom(b) ? -1 : nom(a) > nom(b) ? 1 : 0)).slice(0, n);
}
