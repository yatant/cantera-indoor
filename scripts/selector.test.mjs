// Lógica del menú que reemplaza a los <select> (public/js/selector.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { plano, filtrarOpciones, siguienteHabilitada } from '../public/js/selector.js';

const ops = ['Elige…', 'Liga Prueba', 'Copa Ñandú', 'Liga Árbitros', 'Libre'].map((texto, i) => ({ i, texto, valor: String(i), deshabilitada: i === 0 || i === 3, elegida: i === 1 }));

test('busca sin acentos ni mayúsculas', () => {
    assert.equal(plano('  Árbitros Ñandú '), 'arbitros nandu');
    assert.deepEqual(filtrarOpciones(ops, 'arbi'), [3]);
    assert.deepEqual(filtrarOpciones(ops, 'LIGA'), [1, 3]);
    assert.deepEqual(filtrarOpciones(ops, 'nandu'), [2]);
    assert.deepEqual(filtrarOpciones(ops, ''), [0, 1, 2, 3, 4]);
    assert.deepEqual(filtrarOpciones(ops, 'zzz'), []);
});

test('las flechas saltan las opciones deshabilitadas y se quedan en las orillas', () => {
    const todas = [0, 1, 2, 3, 4];
    assert.equal(siguienteHabilitada(ops, todas, 2, 1), 4);
    assert.equal(siguienteHabilitada(ops, todas, 4, -1), 2);
    assert.equal(siguienteHabilitada(ops, todas, 1, -1), 1);
    assert.equal(siguienteHabilitada(ops, todas, 4, 1), 4);
    assert.equal(siguienteHabilitada(ops, [1, 3], 1, 1), 1);
});
