// Juego limpio del torneo en el panel (public/js/admin/torneos/juego-limpio.js). Mismos casos que JuegoLimpioTest.kt.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { juegoLimpioEquipos, juegoLimpioJugadores } from '../public/js/admin/torneos/juego-limpio.js';

const j = (nombre, faltas = 0, rojas = 0, jugadorId) => ({ nombre, faltas, rojas, ...(jugadorId ? { jugadorId } : {}) });
const g = (local, jl, visitor, jv) => ({ local: { nombre: local, jugadores: jl }, visitor: { nombre: visitor, jugadores: jv } });
const torneo = {
    equipos: ['Tigres', 'Pumas', 'Leones', 'Halcones'].map(nombre => ({ nombre })),
    games: [
        // Tigres: 4 faltas (1 amarilla). Pumas: una roja guardada con 1 falta.
        g('Tigres', [j('Ana', 4)], 'Pumas', [j('Beto', 1, 1, 'b1')]),
        // Tigres: 2 faltas. Leones: 6 faltas de un jugador = roja.
        g('TIGRES ', [j('Ana', 2)], 'Leones', [j('Ciro', 6), j('Dani', 1)]),
        // Pumas: amarilla de Beto (3 faltas)
        g('Pumas', [j('Beto', 3, 0, 'b1')], 'Leones', []),
    ],
};

test('equipos de mejor a peor por puntos por partido; sin los que no han jugado', () => {
    const r = juegoLimpioEquipos(torneo);
    assert.deepEqual(r.map(e => e.nombre), ['Tigres', 'Leones', 'Pumas']);
    assert.deepEqual(r[0], { nombre: 'Tigres', pj: 2, faltas: 6, amarillas: 1, rojas: 0, puntos: 1 });
    assert.deepEqual(r[1], { nombre: 'Leones', pj: 2, faltas: 7, amarillas: 0, rojas: 1, puntos: 3 });
    assert.deepEqual(r[2], { nombre: 'Pumas', pj: 2, faltas: 4, amarillas: 1, rojas: 1, puntos: 4 });
});

test('empate en puntos por partido: menos faltas por partido, luego nombre', () => {
    const t = { equipos: [{ nombre: 'B' }, { nombre: 'A' }], games: [g('B', [j('x', 2)], 'A', [j('y', 2)])] };
    assert.deepEqual(juegoLimpioEquipos(t).map(e => e.nombre), ['A', 'B']);
    assert.deepEqual(juegoLimpioEquipos({ equipos: [], games: [] }), []);
});

test('jugadores con más castigo, juntando por id o por nombre y equipo', () => {
    const r = juegoLimpioJugadores(torneo);
    assert.deepEqual(r, [
        { nombre: 'Beto', equipo: 'Pumas', faltas: 4, amarillas: 1, rojas: 1, puntos: 4 },
        { nombre: 'Ciro', equipo: 'Leones', faltas: 6, amarillas: 0, rojas: 1, puntos: 3 },
        { nombre: 'Ana', equipo: 'Tigres', faltas: 6, amarillas: 1, rojas: 0, puntos: 1 },
    ]);
    assert.equal(juegoLimpioJugadores(torneo, 1).length, 1);
});
