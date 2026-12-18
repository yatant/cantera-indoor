// Pruebas de public/js/admin/tienda/puntos-calc.js: puntos de venta, existencias por punto y categorías.
// Mismos casos que CanteraAndroid · PuntosTest.kt (data/Puntos.kt). Si cambias uno, cambia el otro.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    PUNTO_PRINCIPAL, CATEGORIAS_BASE, errorDesactivar, SIN_CATEGORIA, puntosDisponibles, nombrePunto, errorPunto, esDeAntes, existenciasDe,
    existencia, existenciaTotal, conStockDe, existenciasCon, cambiosVenta, deltaMovimiento, errorTraspaso,
    limpiarCategoria, unirCategorias, categoriaParaGuardar, esCategoriaNueva, usoCategorias, filtrarCategorias,
} from '../public/js/admin/tienda/puntos-calc.js';

const puntos = [
    { id: 'cancha', nombre: 'Barra cancha', activo: true },
    { id: 'alberca', nombre: 'Alberca', activo: false },
];

test('el principal siempre está y va primero; los demás por nombre', () => {
    assert.deepEqual(puntosDisponibles(puntos).map(p => p.id), ['principal', 'cancha']);
    assert.deepEqual(puntosDisponibles(puntos, true).map(p => p.id), ['principal', 'alberca', 'cancha']);
    assert.deepEqual(puntosDisponibles([]).map(p => p.nombre), ['Principal']);
    // Si el principal tiene documento, se usa su nombre (y se respeta si está desactivado)
    const renombrado = [{ id: 'principal', nombre: 'Tienda', activo: true }, ...puntos];
    assert.equal(puntosDisponibles(renombrado)[0].nombre, 'Tienda');
    assert.deepEqual(puntosDisponibles([{ id: 'principal', nombre: 'Tienda', activo: false }]).map(p => p.id), []);
});

test('nombre de un punto, también de uno desactivado o que ya no existe', () => {
    assert.equal(nombrePunto(puntos, 'alberca'), 'Alberca');
    assert.equal(nombrePunto(puntos, null), 'Principal');
    assert.equal(nombrePunto(puntos, 'x'), 'x');
});

test('validar el nombre de un punto', () => {
    assert.equal(errorPunto('  ', puntos), 'Escribe el nombre del punto de venta.');
    assert.equal(errorPunto('barra CANCHA', puntos), 'Ya hay un punto de venta con ese nombre.');
    assert.equal(errorPunto('Barra cancha', puntos, 'cancha'), '', 'renombrar el mismo punto no choca consigo');
    assert.equal(errorPunto('principal', puntos), 'Ya hay un punto de venta con ese nombre.');
    assert.match(errorPunto('x'.repeat(41), puntos), /muy largo/);
    assert.equal(errorPunto('Palapa', puntos), '');
});

test('siempre queda al menos un punto activo', () => {
    assert.equal(errorDesactivar(puntos, 'cancha'), '');
    assert.equal(errorDesactivar([{ id: 'principal', nombre: 'Principal', activo: true }], 'principal'), 'Debe quedar al menos un punto de venta activo.');
    assert.equal(errorDesactivar([{ id: 'principal', nombre: 'P', activo: false }, { id: 'cancha', nombre: 'C', activo: true }], 'cancha'), 'Debe quedar al menos un punto de venta activo.');
});

test('un producto de antes tiene todo su stock en el principal', () => {
    const viejo = { stock: 12 };
    assert.equal(esDeAntes(viejo), true);
    assert.deepEqual(existenciasDe(viejo), { principal: 12 });
    assert.equal(existencia(viejo, PUNTO_PRINCIPAL), 12);
    assert.equal(existencia(viejo, 'cancha'), 0);
    assert.equal(existenciaTotal(viejo), 12);
});

test('con existencias, el stock viejo ya no cuenta', () => {
    const p = { stock: 99, existencias: { principal: 3, cancha: 5 }, stockMinimo: 4 };
    assert.equal(esDeAntes(p), false);
    assert.equal(existencia(p, 'cancha'), 5);
    assert.equal(existencia(p, 'alberca'), 0);
    assert.equal(existenciaTotal(p), 8);
    assert.equal(conStockDe(p, 'principal').stock, 3);
    assert.deepEqual(existenciasCon(p, 'alberca', 2), { principal: 3, cancha: 5, alberca: 2 });
    assert.deepEqual(p.existencias, { principal: 3, cancha: 5 }, 'no cambia el original');
});

test('la caja usa incremento si el producto ya tiene existencias', () => {
    assert.deepEqual(cambiosVenta({ existencias: { cancha: 5 } }, 'cancha', 2), { campos: {}, incrementos: { 'existencias.cancha': -2 } });
});

test('la caja escribe valores fijos en un producto de antes', () => {
    assert.deepEqual(cambiosVenta({ stock: 10 }, 'principal', 3), { campos: { 'existencias.principal': 7 }, incrementos: {} });
    assert.deepEqual(cambiosVenta({ stock: 10 }, 'cancha', 3), { campos: { 'existencias.principal': 10, 'existencias.cancha': -3 }, incrementos: {} });
});

test('la copia con el stock de un punto escribe igual que el producto original', () => {
    const copia = conStockDe({ stock: 10 }, 'cancha');
    assert.equal(copia.stock, 0);
    assert.equal(esDeAntes(copia), true);
    assert.deepEqual(cambiosVenta(copia, 'cancha', 3), { campos: { 'existencias.principal': 10, 'existencias.cancha': -3 }, incrementos: {} });
    assert.equal(existenciaTotal(copia), 10);
    const nuevo = conStockDe({ existencias: { cancha: 4 } }, 'principal');
    assert.equal(esDeAntes(nuevo), false);
    assert.deepEqual(cambiosVenta(nuevo, 'cancha', 1), { campos: {}, incrementos: { 'existencias.cancha': -1 } });
});

test('cambio de stock de cada tipo de movimiento', () => {
    assert.equal(deltaMovimiento('entrada', 5, 2), 5);
    assert.equal(deltaMovimiento('traspaso_entrada', 5, 2), 5);
    assert.equal(deltaMovimiento('merma', 5, 2), -5);
    assert.equal(deltaMovimiento('traspaso_salida', 5, 9), -5);
    assert.equal(deltaMovimiento('ajuste', 5, 2), 3);
});

test('validar un traspaso', () => {
    const base = { origen: 'principal', destino: 'cancha', cantidad: 3, disponible: 5, nombreOrigen: 'Principal' };
    assert.equal(errorTraspaso(base), '');
    assert.equal(errorTraspaso({ ...base, destino: 'principal' }), 'El punto de origen y el de destino deben ser distintos.');
    assert.equal(errorTraspaso({ ...base, cantidad: 0 }), 'Escribe cuántas piezas pasan (un número entero).');
    assert.equal(errorTraspaso({ ...base, cantidad: 6 }), 'En Principal solo hay 5 piezas.');
    assert.equal(errorTraspaso({ ...base, cantidad: 2, disponible: 1 }), 'En Principal solo hay 1 pieza.');
    assert.equal(errorTraspaso({ ...base, destino: '' }), 'Elige de qué punto sale y a cuál entra.');
});

test('limpiar el texto de una categoría', () => {
    assert.equal(limpiarCategoria('  hielo   y  agua '), 'Hielo y agua');
    assert.equal(limpiarCategoria(''), '');
    assert.equal(limpiarCategoria('x'.repeat(50)).length, 40);
});

test('sin lista guardada se usan las categorías base, más las de los productos', () => {
    assert.deepEqual(unirCategorias(null), [...CATEGORIAS_BASE].sort((a, b) => a.localeCompare(b, 'es')));
    const l = unirCategorias(['Bebidas', 'bebidas ', 'Hielo'], [{ categoria: 'Ropa' }, { categoria: SIN_CATEGORIA }, { categoria: 'BEBIDAS' }]);
    assert.deepEqual(l, ['Bebidas', 'Hielo', 'Ropa']);
});

test('al guardar se reutiliza la categoría que ya existe', () => {
    const lista = ['Artículos deportivos', 'Bebidas'];
    assert.equal(categoriaParaGuardar(lista, 'articulos DEPORTIVOS'), 'Artículos deportivos');
    assert.equal(categoriaParaGuardar(lista, ' hielo '), 'Hielo');
    assert.equal(categoriaParaGuardar(lista, '  '), SIN_CATEGORIA);
    assert.equal(esCategoriaNueva(lista, 'Hielo'), true);
    assert.equal(esCategoriaNueva(lista, 'bebidas'), false);
    assert.equal(esCategoriaNueva(lista, SIN_CATEGORIA), false);
});

test('uso de cada categoría y filtro del campo', () => {
    const uso = usoCategorias([{ categoria: 'Bebidas' }, { categoria: 'bebidas' }, { categoria: 'Dulces' }]);
    assert.equal(uso('BEBIDAS'), 2);
    assert.equal(uso('Hielo'), 0);
    assert.deepEqual(filtrarCategorias(['Bebidas', 'Botanas', 'Artículos deportivos'], 'ART'), ['Artículos deportivos']);
});
