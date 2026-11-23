// Copa Cantera: reto del día. Todos juegan el mismo partido cada día (mismos dos equipos, armados con
// la fecha como semilla) y hay una tabla de los 10 mejores del día. Lógica pura (pruebas en juego.test.mjs).
import { azar, ordenarConPortero, mediaEquipo, POR_EQUIPO } from './estadisticas.js';

/** Día del reto como número AAAAMMDD en hora UTC (igual que lo revisan las reglas de Firestore). */
export function diaReto(fecha = new Date()) {
    return fecha.getUTCFullYear() * 10000 + (fecha.getUTCMonth() + 1) * 100 + fecha.getUTCDate();
}

/** "22 de noviembre" para mostrar el día del reto. */
export function textoDia(dia) {
    const meses = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
    return `${dia % 100} de ${meses[Math.floor(dia / 100) % 100 - 1]}`;
}

/** Nivel de dificultad del rival del reto (cambia con el día: 2 a 4). */
export const nivelReto = (dia) => 2 + (dia % 3);

/**
 * Los dos equipos del día: se barajan todos los jugadores con la semilla del día y se reparten en
 * zigzag por media (para que queden parejos). Con pocos jugadores se repiten entre equipos.
 */
export function equiposDelDia(jugadores, dia) {
    const rnd = azar(dia * 2654435761 >>> 0);
    const barajados = [...jugadores].sort((a, b) => a.id.localeCompare(b.id))
        .map(j => ({ j, r: rnd() })).sort((a, b) => a.r - b.r).map(x => x.j);
    const pool = barajados.slice(0, Math.max(POR_EQUIPO * 2, Math.min(barajados.length, 16))).sort((a, b) => b.media - a.media);
    const mio = [], suyo = [];
    pool.forEach((j, i) => {
        const vuelta = Math.floor(i / 2) % 2;
        ((i % 2) ^ vuelta ? suyo : mio).push(j);
    });
    // Con pocos jugadores registrados se completan con los del otro equipo (nunca repetidos en el mismo)
    const completar = (lista) => { for (const j of pool) { if (lista.length >= POR_EQUIPO) break; if (!lista.includes(j)) lista.push(j); } };
    completar(mio); completar(suyo);
    const equipo = ordenarConPortero(mio.slice(0, POR_EQUIPO));
    const rival = ordenarConPortero(suyo.slice(0, POR_EQUIPO));
    return {
        equipo,
        rival: { nombre: 'Rival del día', lema: 'El mismo para todos hoy', jugadores: rival, media: mediaEquipo(rival), nivel: nivelReto(dia) },
        semilla: dia,
    };
}
