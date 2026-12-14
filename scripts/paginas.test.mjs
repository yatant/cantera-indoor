// Pruebas de public/js/admin/comun/paginas.js. Espejo de PaginasTest.kt: mismos casos.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { unirPaginas, hayMas } from '../public/js/admin/comun/paginas.js';

const ids = (l) => l.map(id => ({ id }));
const nombres = (l) => l.map(e => e.id);

test('primero las vivas y luego las cargadas sin repetir', () => {
    assert.deepEqual(nombres(unirPaginas(ids(['n', 'a', 'b']), ids(['a', 'b', 'c', 'c', 'd']))), ['n', 'a', 'b', 'c', 'd']);
});

test('una entrada empujada fuera de la página en vivo no se pierde', () => {
    assert.deepEqual(nombres(unirPaginas(ids(['n', 'a']), ids(['a', 'b', 'c']))), ['n', 'a', 'b', 'c']);
});

test('hay más solo si la página llegó llena', () => {
    assert.ok(hayMas(100));
    assert.ok(!hayMas(99));
    assert.ok(hayMas(3, 3));
});
