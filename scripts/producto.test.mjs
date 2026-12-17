// Formulario de producto: tienda/producto-calc.js ↔ data/ProductoForm.kt (mismos casos en ProductoFormTest.kt).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    errorProducto, margenProducto, pasoDeCampo, PASOS_PRODUCTO, digitoControl, ean13Valido, esCodigoInterno,
    generarCodigoInterno, barrasEan13,
} from '../public/js/admin/tienda/producto-calc.js';
import { siguientePaso } from '../public/js/admin/comun/formulario.js';

const BIEN = { nombre: 'Agua', precio: '18', costo: '', stock: '0', stockMinimo: '0', codigo: '', imagenUrl: '' };

test('errores del producto en orden', () => {
    assert.equal(errorProducto(BIEN, { nuevo: true }), '');
    assert.equal(errorProducto({ ...BIEN, nombre: ' ' }, { nuevo: true }), 'Escribe el nombre del producto.');
    assert.equal(errorProducto({ ...BIEN, precio: 'abc' }, { nuevo: true }), 'Escribe un precio válido (por ejemplo 25 o 25.50).');
    assert.equal(errorProducto({ ...BIEN, costo: 'x' }, { nuevo: true }), 'El costo no es válido.');
    assert.equal(errorProducto({ ...BIEN, stock: '-1' }, { nuevo: true }), 'El stock inicial debe ser un número entero.');
    assert.equal(errorProducto({ ...BIEN, stock: '-1' }, { nuevo: false }), '');
    assert.equal(errorProducto({ ...BIEN, stockMinimo: '' }, { nuevo: true }), 'El stock mínimo debe ser un número entero.');
    assert.equal(errorProducto({ ...BIEN, codigo: '123' }, { nuevo: true, codigoRepetido: (c) => c === '123' }), 'Ya hay otro producto con ese código de barras.');
    assert.equal(errorProducto({ ...BIEN, imagenUrl: 'http://x' }, { nuevo: true }), 'La foto debe ser un enlace que empiece con https://');
});

test('ganancia por pieza', () => {
    assert.deepEqual(margenProducto('30', '19.50'), { gananciaCent: 1050, porcentaje: 35, tono: 'buena' });
    assert.deepEqual(margenProducto('20', '16'), { gananciaCent: 400, porcentaje: 20, tono: 'baja' });
    assert.deepEqual(margenProducto('10', '12'), { gananciaCent: -200, porcentaje: -20, tono: 'perdida' });
    assert.deepEqual(margenProducto('8', '7'), { gananciaCent: 100, porcentaje: 13, tono: 'baja' });
    assert.equal(margenProducto('30', ''), null);
    assert.equal(margenProducto('', '10'), null);
});

test('pasos del producto', () => {
    assert.deepEqual(PASOS_PRODUCTO, ['Código', 'Producto', 'Precio', 'Inventario']);
    assert.deepEqual(['codigo', 'nombre', 'imagenUrl', 'precio', 'costo', 'stock', 'stockMinimo', ''].map(pasoDeCampo), [1, 2, 2, 3, 3, 4, 4, 1]);
});

test('siguiente paso', () => {
    assert.equal(siguientePaso(1, 4, '', 0), 2);
    assert.equal(siguientePaso(1, 4, 'Escribe el nombre', 2), 2); // error de un paso posterior: avanza
    assert.equal(siguientePaso(2, 4, 'Escribe el nombre', 2), 2); // de este paso: se queda
    assert.equal(siguientePaso(3, 4, 'Escribe el nombre', 2), 2); // de uno anterior: regresa
    assert.equal(siguientePaso(2, 4, 'Sin conexión', 0), 2);      // al pie: se queda
    assert.equal(siguientePaso(4, 4, '', 0), 4);
});

test('código de barras', () => {
    assert.equal(digitoControl('750103047859'), 1);
    assert.equal(ean13Valido('7501030478591'), true);
    assert.equal(ean13Valido('7501030478592'), false);
    assert.equal(esCodigoInterno('2555555555553'), true);
    assert.equal(esCodigoInterno('7501030478591'), false);
    assert.equal(generarCodigoInterno([], () => 0.5), '2555555555553');
    let n = 0;
    const azar = () => (n++ < 11 ? 0.5 : 0.1);
    assert.equal(generarCodigoInterno(['2555555555553'], azar), '2111111111115');
    const b = barrasEan13('7501030478591');
    assert.equal(b.length, 95);
    assert.ok(b.startsWith('101') && b.endsWith('101') && b.slice(45, 50) === '01010');
    assert.equal(barrasEan13('036000291452'), barrasEan13('0036000291452'));
    assert.equal(barrasEan13('123'), '');
});
