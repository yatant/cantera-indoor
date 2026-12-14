// Pruebas de public/js/public-index/resumenes-torneo.js. Espejo de ResumenesTorneoTest.kt (mismos casos
// para entradaSalon e historialesDeTorneo). La prueba clave: armar el Salón, la ficha y el frente a frente
// desde los resúmenes da lo mismo que calcularlos desde los torneos completos.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    entradaSalon, historialesDeTorneo, salonDesdeResumen, historialDesdeResumen, frenteDesdeHistoriales,
    torneosDelResumen, tamanoAprox, AVISO_SALON_BYTES,
} from '../public/js/public-index/resumenes-torneo.js';
import { salonDeLaFama } from '../public/js/public-index/salon.js';
import { historialJugador } from '../public/js/public-index/stats-engine.js';
import { frenteAFrente } from '../public/js/public-index/comparar.js';

const j = (nombre, goles = 0, extra = {}) => ({ nombre, goles, faltas: 0, ...extra });
const partido = (ts, local, jl, visitor, jv, extra = {}) => ({ timestamp: ts, local: { nombre: local, jugadores: jl }, visitor: { nombre: visitor, jugadores: jv }, ...extra });

/** Torneo cerrado (mismo de web-publica.test.mjs, con campeón). */
export const CERRADO = {
    id: 'liga1', nombre: 'Liga Libre', status: 'inactivo', cancha: 'rapido',
    equipos: [
        { nombre: 'Tigres', jugadores: [{ nombre: 'Ana Ruiz', jugadorId: 'a' }, 'BETO'] },
        { nombre: 'Pumas', jugadores: [{ nombre: 'Carlos', jugadorId: 'c' }] },
        { nombre: 'Leones', jugadores: [{ nombre: 'Dani', jugadorId: 'd' }] },
    ],
    games: [
        partido('2026-11-02T20:00:00.000Z', 'Tigres', [j('Ana Ruiz', 3, { jugadorId: 'a', faltas: 2 }), j('BETO', 1)], 'Pumas', [j('Carlos', 1, { jugadorId: 'c' })], { mvp: { nombre: 'Ana Ruiz', equipo: 'Tigres', jugadorId: 'a' } }),
        partido('2026-11-09T20:00:00.000Z', 'Leones', [j('X', 2)], 'Tigres', [j('ana ruiz', 1)]),
        partido('2026-11-16T20:00:00.000Z', 'Pumas', [j('Carlos', 2, { jugadorId: 'c' })], 'Leones', [j('X', 2)], { ganadorShootouts: 'Pumas' }),
    ],
    configLiguilla: { campeon: 'Tigres', rondas: { Final: [{ local: 'Pumas', visitante: 'Tigres' }] } },
};

test('entrada del salón: campeón, subcampeón, goleadores, equipos y récords', () => {
    assert.deepEqual(entradaSalon(CERRADO), {
        n: 'Liga Libre', c: 'rapido', camp: 'Tigres', sub: 'Pumas', f: '2026-11-16T20:00:00.000Z',
        gol: [{ n: 'Ana Ruiz', id: 'a', g: 4 }, { n: 'X', id: null, g: 4 }],
        eqs: ['Tigres', 'Pumas', 'Leones'],
        mg: { ts: '2026-11-02T20:00:00.000Z', l: 4, v: 1, ln: 'Tigres', vn: 'Pumas' },
        mt: { ts: '2026-11-02T20:00:00.000Z', l: 4, v: 1, ln: 'Tigres', vn: 'Pumas' },
        mj: { ts: '2026-11-02T20:00:00.000Z', l: 4, v: 1, ln: 'Tigres', vn: 'Pumas', n: 'Ana Ruiz', id: 'a', eq: 'Tigres', rv: 'Pumas', g: 3 },
        ht: [{ k: 'a', id: 'a', n: 'Ana Ruiz', x: 1 }],
    });
    assert.equal(entradaSalon({ ...CERRADO, configLiguilla: null }), null, 'sin campeón no hay entrada');
});

test('historiales del torneo por jugador vinculado', () => {
    const h = historialesDeTorneo(CERRADO);
    assert.deepEqual(Object.keys(h).sort(), ['a', 'c', 'd']);
    assert.deepEqual(h.a, {
        n: 'Liga Libre', c: 'rapido', eq: 'Tigres', camp: true, gol: true,
        p: [
            { ts: '2026-11-02T20:00:00.000Z', eq: 'Tigres', rv: 'Pumas', pro: 4, con: 1, r: 'G', g: 3, f: 2, mvp: true },
            { ts: '2026-11-09T20:00:00.000Z', eq: 'Tigres', rv: 'Leones', pro: 1, con: 2, r: 'P', g: 1, f: 0, mvp: false },
        ],
    });
    assert.equal(h.c.camp, false);
    assert.equal(h.c.gol, false);
    assert.deepEqual(h.c.p.map(p => p.r), ['P', 'GS']);
    assert.deepEqual(h.d.p, [], 'inscrito sin jugar: cuenta el torneo sin partidos');
    assert.deepEqual(historialesDeTorneo({ ...CERRADO, configLiguilla: null }), {});
});

test('el salón desde el resumen es igual al calculado con los torneos completos', () => {
    const resumen = { torneos: { liga1: entradaSalon(CERRADO) } };
    assert.deepEqual(salonDesdeResumen(resumen, []), salonDeLaFama([CERRADO]));
});

test('un torneo activo con campeón se toma de los datos en vivo, no del resumen', () => {
    const activo = { ...CERRADO, status: 'liguilla' };
    const resumen = { torneos: { liga1: { ...entradaSalon(CERRADO), camp: 'OTRO' } } };
    assert.equal(salonDesdeResumen(resumen, [activo]).campeones[0].campeon, 'Tigres');
    assert.equal(salonDesdeResumen(resumen, [activo]).campeones.length, 1);
    assert.deepEqual(torneosDelResumen(resumen, [activo]), []);
    assert.deepEqual(torneosDelResumen(resumen, []), [{ id: 'liga1', nombre: 'Liga Libre', cancha: 'rapido', status: 'inactivo', equipos: [{ nombre: 'Tigres' }, { nombre: 'Pumas' }, { nombre: 'Leones' }] }]);
});

test('la ficha desde el historial guardado es igual a la calculada con el torneo completo', () => {
    const vacio = { porTorneo: [], partidos: [] };
    for (const id of ['a', 'c', 'd']) {
        const doc = { torneos: { liga1: historialesDeTorneo(CERRADO)[id] } };
        assert.deepEqual(historialDesdeResumen(doc, [], vacio), historialJugador(id, [CERRADO]), `jugador ${id}`);
    }
    assert.deepEqual(historialDesdeResumen(null, [], vacio), vacio, 'sin historial guardado');
});

test('el frente a frente desde dos historiales es igual al calculado con el torneo completo', () => {
    const h = historialesDeTorneo(CERRADO);
    const doc = (id) => ({ torneos: { liga1: h[id] } });
    assert.deepEqual(frenteDesdeHistoriales(doc('a'), doc('c')), frenteAFrente('a', 'c', [CERRADO]).partidos);
    assert.deepEqual(frenteDesdeHistoriales(doc('c'), doc('d')), frenteAFrente('c', 'd', [CERRADO]).partidos);
});

test('cuántos torneos caben en resumen/salon', () => {
    // Torneo grande: 16 equipos de nombre largo y 5 campeones goleadores empatados
    const grande = {
        ...CERRADO,
        nombre: 'Liga Libre Varonil Temporada Primavera 2026',
        equipos: Array.from({ length: 16 }, (_, i) => ({ nombre: `Deportivo Equipo Número ${i}`, jugadores: [] })),
    };
    const e = entradaSalon(grande);
    e.gol = Array.from({ length: 5 }, (_, i) => ({ n: `JUGADOR CON NOMBRE LARGO ${i}`, id: 'abcdefghijklmnopqrst', g: 12 }));
    const porTorneo = tamanoAprox({ ['abcdefghijklmnopqrst']: e });
    const caben = Math.floor(AVISO_SALON_BYTES / porTorneo);
    assert.ok(porTorneo < 1400, `una entrada grande pesa ${porTorneo} B`);
    assert.ok(caben >= 650, `caben ${caben} torneos grandes antes del aviso`);
    const tipico = tamanoAprox({ ['abcdefghijklmnopqrst']: entradaSalon(CERRADO) });
    assert.ok(Math.floor(AVISO_SALON_BYTES / tipico) >= 1400, `caben ${Math.floor(AVISO_SALON_BYTES / tipico)} torneos típicos`);
});
