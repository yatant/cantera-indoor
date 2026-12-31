// Códigos de barras de la cámara (public/js/admin/tienda/codigos-calc.js). Mismos casos que CodigosTest.kt.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { codigoLeido, productoPorCodigo } from '../public/js/admin/tienda/codigos-calc.js';

test('un UPC-A leído como EAN-13 pierde el 0 de más', () => {
    assert.equal(codigoLeido('0012345678905'), '012345678905');
    assert.equal(codigoLeido(' 7501055300075 '), '7501055300075');
    assert.equal(codigoLeido('ABC-1'), 'ABC-1');
    assert.equal(codigoLeido(null), '');
});

test('encuentra el producto con o sin el 0 inicial', () => {
    const l = [{ id: 'a', codigo: '' }, { id: 'b', codigo: '012345678905' }, { id: 'c', codigo: '0099999999999' }];
    assert.equal(productoPorCodigo(l, '0012345678905').id, 'b');
    assert.equal(productoPorCodigo(l, '012345678905').id, 'b');
    assert.equal(productoPorCodigo(l, '099999999999').id, 'c');
    assert.equal(productoPorCodigo(l, '7501055300075'), null);
    assert.equal(productoPorCodigo(l, ''), null);
});
