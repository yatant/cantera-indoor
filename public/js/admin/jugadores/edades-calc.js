// Jugadores · Por edad: resumen por año de nacimiento y por rango de edad. Lógica pura, sin Firebase.
// Sale de la lista que ya se descargó (resumen/jugadores): no cuesta lecturas extra.
// Espejo de domain/EdadesJugadores.kt (mismos casos en scripts/jugadores.test.mjs y EdadesJugadoresTest.kt).
import { normalizarNombre } from '../comun/nombres.js';

/** Rangos de edad (la edad es la que cumple este año: año actual − año de nacimiento). */
export const RANGOS_EDAD = [
    { id: 'infantil', nombre: 'Hasta 12', desde: 0, hasta: 12 },
    { id: 'juvenil', nombre: '13 a 17', desde: 13, hasta: 17 },
    { id: 'libre', nombre: '18 a 29', desde: 18, hasta: 29 },
    { id: 'adulto', nombre: '30 a 39', desde: 30, hasta: 39 },
    { id: 'veterano', nombre: '40 o más', desde: 40, hasta: 200 },
];

/** Goles por partido con 2 decimales (0 sin partidos). */
export const golesPorPartido = (goles, partidos) => (partidos > 0 ? Math.round((goles * 100) / partidos) / 100 : 0);

const vacio = () => ({ jugadores: 0, conPartidos: 0, partidos: 0, goles: 0, faltas: 0, mvp: 0, campeonatos: 0, goleador: null });

function sumar(g, j) {
    g.jugadores++;
    if ((j.partidos || 0) > 0) g.conPartidos++;
    g.partidos += j.partidos || 0;
    g.goles += j.goles || 0;
    g.faltas += j.faltas || 0;
    g.mvp += j.mvp || 0;
    g.campeonatos += j.campeonatos || 0;
    const goles = j.goles || 0;
    // El que más goles tiene; si empatan, el primero por nombre
    if (goles > 0 && (!g.goleador || goles > g.goleador.goles
        || (goles === g.goleador.goles && normalizarNombre(j.nombre) < normalizarNombre(g.goleador.nombre)))) {
        g.goleador = { id: j.id, nombre: j.nombre, goles };
    }
}

const cerrar = (g) => ({ ...g, golesPorPartido: golesPorPartido(g.goles, g.partidos) });

/**
 * Resumen de los jugadores por año de nacimiento (del más joven al más grande) y por rango de edad.
 * Los años fuera de 1930…[anioActual] cuentan como «sin año».
 */
export function resumenPorEdad(jugadores, anioActual) {
    const porAnio = new Map();
    const rangos = RANGOS_EDAD.map(r => ({ ...r, ...vacio() }));
    let sinAnio = 0, sumaEdades = 0, conAnio = 0;
    for (const j of jugadores) {
        const anio = j.anioNacimiento;
        if (!Number.isInteger(anio) || anio < 1930 || anio > anioActual) { sinAnio++; continue; }
        const edad = anioActual - anio;
        if (!porAnio.has(anio)) porAnio.set(anio, { anio, edad, ...vacio() });
        sumar(porAnio.get(anio), j);
        const r = rangos.find(x => edad >= x.desde && edad <= x.hasta);
        if (r) sumar(r, j);
        sumaEdades += edad;
        conAnio++;
    }
    return {
        anios: [...porAnio.values()].sort((a, b) => b.anio - a.anio).map(cerrar),
        rangos: rangos.map(cerrar),
        sinAnio,
        conAnio,
        edadPromedio: conAnio ? Math.round((sumaEdades * 10) / conAnio) / 10 : null,
    };
}
