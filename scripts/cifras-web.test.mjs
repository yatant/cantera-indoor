// Pruebas de cifras-web.js: cifras, disciplina y MVP del torneo, previa de un
// partido, figuras de la semana y récord contra cada rival. Solo existen en la web pública.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    cifrasTorneo, disciplinaTorneo, mvpDelTorneo, frenteEquipos, previaPartido, figurasSemana, recordContraRivales,
} from '../public/js/public-index/cifras-web.js';
import { procesarEstadisticas } from '../public/js/public-index/stats-engine.js';
import { equiposMasGanadores } from '../public/js/public-index/salon.js';

const j = (nombre, goles = 0, extra = {}) => ({ nombre, goles, faltas: 0, ...extra });
const partido = (ts, local, jl, visitor, jv, extra = {}) => ({ timestamp: ts, local: { nombre: local, jugadores: jl }, visitor: { nombre: visitor, jugadores: jv }, ...extra });

// ---------- Torneo ----------

const equipos = [
    { nombre: 'Tigres', jugadores: [{ nombre: 'Ana Ruiz', jugadorId: 'a' }, 'BETO'] },
    { nombre: 'Pumas', jugadores: [{ nombre: 'Carlos', jugadorId: 'c' }] },
    { nombre: 'Leones', jugadores: [] },
];
const games = [
    partido('2026-11-02T20:00:00.000Z', 'Tigres', [j('Ana Ruiz', 3, { jugadorId: 'a', faltas: 6 }), j('BETO', 1, { faltas: 3 })], 'Pumas', [j('Carlos', 1, { jugadorId: 'c', faltas: 2 })],
        { mvp: { nombre: 'Ana Ruiz', equipo: 'Tigres', jugadorId: 'a' } }),
    partido('2026-11-09T20:00:00.000Z', 'Leones', [j('X', 2, { rojas: 1 })], 'Tigres', [j('Ana Ruiz', 1, { jugadorId: 'a', faltas: 4 })], { mvp: { nombre: 'X', equipo: 'Leones' } }),
    partido('2026-11-16T20:00:00.000Z', 'Pumas', [j('Carlos', 2, { jugadorId: 'c' })], 'Leones', [j('X', 2)], { ganadorShootouts: 'Pumas', mvp: { nombre: 'Carlos', equipo: 'Pumas' } }),
    partido('2026-11-23T20:00:00.000Z', 'Tigres', [j('Ana Ruiz', 0, { jugadorId: 'a' })], 'Pumas', [j('Carlos', 0, { jugadorId: 'c' })], { empateDesempate: true, mvp: { nombre: 'Ana Ruiz', equipo: 'Tigres', jugadorId: 'a' } }),
    { timestamp: 'x', local: null, visitor: null },
];

test('torneo: cifras, mejor ataque y mejor defensa', () => {
    const { tabla } = procesarEstadisticas(games.slice(0, 4), equipos);
    const c = cifrasTorneo(games, tabla);
    assert.equal(c.partidos, 4, 'el partido sin equipos no cuenta');
    assert.equal(c.goles, 12);
    assert.equal(c.promedio, 3);
    // Tigres: 5 a favor en 3 (1.67); Leones 4 en 2 (2.0) → mejor ataque Leones
    assert.equal(c.mejorAtaque.nombre, 'Leones');
    assert.equal(c.mejorAtaque.gf, 4);
    assert.equal(c.mejorAtaque.porPartido, 2);
    // En contra: Tigres 3 en 3 (1.0), Pumas 6 en 3 (2), Leones 3 en 2 (1.5) → mejor defensa Tigres
    assert.equal(c.mejorDefensa.nombre, 'Tigres');
    assert.equal(c.mejorDefensa.gc, 3);
    assert.deepEqual(cifrasTorneo([], []), { partidos: 0, goles: 0, promedio: 0, mejorAtaque: null, mejorDefensa: null });
});

test('torneo: en empate gana el que va más arriba en la tabla', () => {
    const tabla = [{ nombre: 'A', pj: 2, gf: 4, gc: 2 }, { nombre: 'B', pj: 1, gf: 2, gc: 1 }, { nombre: 'C', pj: 0, gf: 0, gc: 0 }];
    const c = cifrasTorneo([], tabla);
    assert.equal(c.mejorAtaque.nombre, 'A');
    assert.equal(c.mejorDefensa.nombre, 'A', 'C no jugó: no entra');
});

test('torneo: disciplina por jugador', () => {
    const d = disciplinaTorneo(games, equipos);
    assert.deepEqual(d.map(x => [x.nombre, x.partidos, x.faltas, x.amarillas, x.rojas, x.puntos]), [
        ['Ana Ruiz', 2, 10, 1, 1, 4],   // 6 faltas = roja; 4 faltas = amarilla
        ['X', 1, 0, 0, 1, 3],           // roja guardada sin faltas
        ['BETO', 1, 3, 1, 0, 1],
        ['Carlos', 1, 2, 0, 0, 0],
    ]);
    assert.equal(d[0].jugadorId, 'a');
    assert.equal(d[2].jugadorId, null, 'BETO no tiene ficha');
    assert.equal(d[0].equipo, 'Tigres');
    assert.deepEqual(disciplinaTorneo([], []), []);
});

test('torneo: líderes de MVP', () => {
    const m = mvpDelTorneo(games, equipos);
    assert.deepEqual(m.map(x => [x.nombre, x.veces, x.jugadorId]), [['Ana Ruiz', 2, 'a'], ['Carlos', 1, 'c'], ['X', 1, null]]);
    assert.equal(m[1].equipo, 'Pumas', 'Carlos se liga por nombre con la plantilla');
});

// ---------- Previa ----------

test('previa: frente a frente con desempates', () => {
    const f = frenteEquipos(games, 'pumas', 'TIGRES');
    assert.equal(f.partidos.length, 2);
    assert.equal(f.partidos[0].timestamp, '2026-11-23T20:00:00.000Z', 'el más reciente primero');
    assert.equal(f.ganaA, 0);
    assert.equal(f.ganaB, 1);
    assert.equal(f.empates, 1, 'empate tras el desempate');
    assert.equal(f.golesA, 1);
    assert.equal(f.golesB, 4);
    const s = frenteEquipos(games, 'Pumas', 'Leones');
    assert.equal(s.ganaA, 1, 'ganar en shootouts cuenta como victoria');
    assert.equal(frenteEquipos(games, 'Leones', 'Nadie').partidos.length, 0);
});

test('previa: lugar, puntos, racha y goles de cada equipo', () => {
    const { tabla } = procesarEstadisticas(games.slice(0, 4), equipos);
    const p = previaPartido({ tabla, games, local: 'Tigres', visitor: 'Pumas' });
    assert.equal(p.local.posicion, 1);
    assert.equal(p.local.total, 3);
    assert.equal(p.local.pts, 5);
    assert.equal(p.local.gf, 5);
    assert.equal(p.local.gc, 3);
    assert.deepEqual(p.local.racha.map(r => r.res), ['G', 'P', 'ES']);
    assert.equal(p.visitor.pts, 4);
    assert.equal(p.frente.partidos.length, 2);
    assert.equal(previaPartido({ tabla, games, local: 'Otro', visitor: 'Pumas' }).local, null);
    assert.equal(previaPartido({ tabla: null, games: null, local: 'A', visitor: 'B' }).frente.partidos.length, 0);
});

// ---------- Portada ----------

test('portada: goleador de la semana y partido con más goles', () => {
    const semana = [
        { key: 'Lunes-20:00', resultado: games[0] },
        { key: 'Lunes-21:00', resultado: games[1] },
        { key: 'Martes-20:00', resultado: null },
        { key: 'Martes-21:00', resultado: games[2] },
    ];
    const f = figurasSemana(semana);
    assert.equal(f.goleador.nombre, 'Ana Ruiz');
    assert.equal(f.goleador.goles, 4);
    assert.equal(f.goleador.partidos, 2);
    assert.equal(f.goleador.jugadorId, 'a');
    assert.equal(f.masGoles.partido.key, 'Lunes-20:00', 'con 5 goles; el de 4 no lo supera');
    assert.equal(f.masGoles.total, 5);
    // Empate en goles: gana el de menos partidos
    const e = figurasSemana([{ resultado: partido('t', 'A', [j('Uno', 1), j('Dos', 2)], 'B', []) }, { resultado: partido('t', 'A', [j('Uno', 1)], 'B', []) }]);
    assert.equal(e.goleador.nombre, 'Dos');
    assert.deepEqual(figurasSemana([]), { goleador: null, masGoles: null });
    assert.deepEqual(figurasSemana([{ resultado: games[3] }]), { goleador: null, masGoles: null }, '0-0: sin figuras');
});

// ---------- Página de equipo ----------

test('equipo: récord contra cada rival', () => {
    const r = recordContraRivales([
        { rival: 'Pumas', pro: 4, contra: 1, resultado: 'G' },
        { rival: 'Leones', pro: 1, contra: 2, resultado: 'P' },
        { rival: 'pumas', pro: 0, contra: 0, resultado: 'ES' },
        { rival: 'Pumas', pro: 2, contra: 2, resultado: 'PS' },
        { rival: 'Halcones', pro: 2, contra: 2, resultado: 'GS' },
    ]);
    assert.deepEqual(r.map(x => [x.rival, x.pj, x.g, x.e, x.p, x.gf, x.gc]), [
        ['Pumas', 3, 1, 1, 1, 6, 3],
        ['Halcones', 1, 1, 0, 0, 2, 2],
        ['Leones', 1, 0, 0, 1, 1, 2],
    ]);
    assert.deepEqual(recordContraRivales(null), []);
});

// ---------- Salón ----------

test('salón: equipos con más títulos abren el torneo de su título más reciente', () => {
    const lista = [
        { torneoId: 't3', torneo: 'Liga 3', campeon: 'TIGRES', subcampeon: 'Pumas' },
        { torneoId: 't2', torneo: 'Liga 2', campeon: 'Pumas', subcampeon: 'Tigres' },
        { torneoId: 't1', torneo: 'Liga 1', campeon: 'Tigres', subcampeon: null },
    ];
    const e = equiposMasGanadores(lista);
    assert.deepEqual(e.map(x => [x.equipo, x.titulos, x.finales, x.torneoId]), [['TIGRES', 2, 3, 't3'], ['Pumas', 1, 2, 't2']]);
});
