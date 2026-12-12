// Espejo de SugerenciaMvpTest.kt (app): mismos casos.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sugerirMvp, ladoGanador } from '../public/js/admin/partidos/mvp.js';

const j = (goles, extra = {}) => ({ nombre: 'x', goles, faltas: 0, rojas: 0, asistencia: true, ...extra });

test('sugerencia de MVP', () => {
    assert.deepEqual(sugerirMvp([j(1), j(3)], [j(2)], 'local'), { lado: 'local', i: 1 });
    // Empate en goles: gana el del equipo ganador
    assert.deepEqual(sugerirMvp([j(2)], [j(2)], 'visitor'), { lado: 'visitor', i: 0 });
    // Empate en goles sin ganador: el de menos faltas
    assert.deepEqual(sugerirMvp([j(2, { faltas: 3 })], [j(2, { faltas: 1 })], null), { lado: 'visitor', i: 0 });
    // Los ausentes no cuentan
    assert.deepEqual(sugerirMvp([j(5, { asistencia: false }), j(1)], [], 'local'), { lado: 'local', i: 1 });
    // Sin goles no sugiere
    assert.equal(sugerirMvp([j(0)], [j(0)], 'local'), null);
    assert.equal(sugerirMvp([], [], null), null);
});

test('lado ganador', () => {
    assert.equal(ladoGanador(3, 1, null, 'A'), 'local');
    assert.equal(ladoGanador(0, 2, null, 'A'), 'visitor');
    assert.equal(ladoGanador(1, 1, 'A', 'A'), 'local');
    assert.equal(ladoGanador(1, 1, 'B', 'A'), 'visitor');
    assert.equal(ladoGanador(1, 1, null, 'A'), null);
});
