// Pruebas de public/js/admin/tienda/pedido-calc.js: pedido sugerido al proveedor.
// Mismos casos que CanteraAndroid · PedidoSugeridoTest.kt (data/PedidoSugerido.kt). Si cambias uno, cambia el otro.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    mesAnterior, diasDelMes, mesesPedido, ventasParaPedido, ultimoProveedorPorProducto, pedidoSugerido, totalPedido,
} from '../public/js/admin/tienda/pedido-calc.js';

test('meses que se leen: el anterior y el actual, también en enero', () => {
    assert.equal(mesAnterior('2026-11'), '2026-10');
    assert.equal(mesAnterior('2027-01'), '2026-12');
    assert.deepEqual(mesesPedido('2026-11-13'), ['2026-10', '2026-11']);
    assert.equal(diasDelMes('2028-02'), 29);
    assert.equal(diasDelMes('2026-02'), 28);
});

test('ventas y días: el mes actual cuenta hasta hoy y un mes sin resumen no cuenta', () => {
    const r = ventasParaPedido([
        { id: '2026-10', productos: { coca: { unidades: 62 }, papas: { unidades: 10 } } },
        { id: '2026-11', productos: { coca: { unidades: 26 }, agua: { unidades: 0 } } },
    ], '2026-11-13');
    assert.deepEqual(r, { unidades: { coca: 88, papas: 10 }, dias: 44 });
    assert.deepEqual(ventasParaPedido([{ id: '2026-11', productos: { coca: { unidades: 5 } } }], '2026-11-05'), { unidades: { coca: 5 }, dias: 5 });
    assert.deepEqual(ventasParaPedido([], '2026-11-05'), { unidades: {}, dias: 0 });
});

test('último proveedor de cada producto, sin compras canceladas', () => {
    const compras = [
        { proveedorId: 'b', fechaLocal: '2026-11-10T10:00', estado: 'pagada', items: [{ productoId: 'coca' }] },
        { proveedorId: 'a', fechaLocal: '2026-11-01T10:00', estado: 'pendiente', items: [{ productoId: 'coca' }, { productoId: 'papas' }] },
        { proveedorId: 'c', fechaLocal: '2026-11-12T10:00', estado: 'cancelada', items: [{ productoId: 'papas' }] },
    ];
    assert.deepEqual(ultimoProveedorPorProducto(compras), { coca: 'b', papas: 'a' });
});

const productos = [
    // 88 en 44 días = 2 al día; 14 días = 28, + mínimo 6 = 34; hay 10 → 24
    { id: 'coca', nombre: 'Coca', costoCent: 1200, stockMinimo: 6, existencias: { principal: 10 } },
    // 10 en 44 días; 14 días = 3.18 → 4, + mínimo 0; hay 4 → nada
    { id: 'papas', nombre: 'Papas', costoCent: 900, stockMinimo: 0, existencias: { principal: 4 } },
    // No se vende, pero está bajo el mínimo (2 puntos × 3 = 6; hay 1 entre los dos) → 5
    { id: 'agua', nombre: 'Agua', costoCent: 500, stockMinimo: 3, existencias: { principal: 1, cancha: 0 } },
    // Inactivo: nunca se sugiere
    { id: 'vieja', nombre: 'Vieja', costoCent: 100, stockMinimo: 10, activo: false, stock: 0 },
    // De antes de los puntos (solo stock) y con stock negativo: 2 al día × 14 = 28 − (−2) = 30
    { id: 'chicle', nombre: 'Chicle', costoCent: 200, stockMinimo: 0, stock: -2 },
];
const unidades = { coca: 88, papas: 10, chicle: 88 };

test('sugiere lo que falta para cubrir los días más el mínimo de cada punto', () => {
    const l = pedidoSugerido({ productos, unidades, dias: 44, diasCobertura: 14, numPuntos: 2 });
    const porId = Object.fromEntries(l.map(x => [x.productoId, x]));
    // Con 2 puntos el mínimo de la coca es 12: 28 + 12 − 10 = 30
    assert.equal(porId.coca.cantidad, 30);
    assert.equal(porId.coca.minimo, 12);
    assert.equal(porId.coca.porDiaDecimas, 20);
    assert.equal(porId.coca.alcanzaDias, 5);
    assert.equal(porId.coca.subtotalCent, 36000);
    assert.equal(porId.agua.cantidad, 5);
    assert.equal(porId.agua.alcanzaDias, null);
    assert.equal(porId.chicle.cantidad, 30);
    assert.equal(porId.chicle.alcanzaDias, 0);
    assert.equal(porId.papas, undefined);
    assert.equal(porId.vieja, undefined);
    // Orden: lo que se acaba antes primero; lo que no se vende al final
    assert.deepEqual(l.map(x => x.productoId), ['chicle', 'coca', 'agua']);
    assert.equal(totalPedido(l), 30 * 1200 + 5 * 500 + 30 * 200);
});

test('con un punto y cobertura de 7 días', () => {
    const l = pedidoSugerido({ productos, unidades, dias: 44, diasCobertura: 7, numPuntos: 1 });
    const porId = Object.fromEntries(l.map(x => [x.productoId, x]));
    // 88 × 7 / 44 = 14 exacto; + 6 − 10 = 10
    assert.equal(porId.coca.cantidad, 10);
    assert.equal(porId.agua.cantidad, 2);
});

test('los del proveedor elegido van primero', () => {
    const l = pedidoSugerido({ productos, unidades, dias: 44, ultimoProveedor: { agua: 'p1', coca: 'p2' }, proveedorId: 'p1' });
    assert.deepEqual(l.map(x => x.productoId), ['agua', 'chicle', 'coca']);
    assert.equal(l[0].delProveedor, true);
    assert.equal(l[2].proveedorId, 'p2');
    assert.equal(l[2].delProveedor, false);
});

test('sin ventas registradas solo cuenta el mínimo; la cobertura se limita a 1–90 días', () => {
    const l = pedidoSugerido({ productos, unidades: {}, dias: 0 });
    // Ninguno se vende: van por nombre
    assert.deepEqual(l.map(x => [x.productoId, x.cantidad]), [['agua', 2], ['chicle', 2]]);
    const mucho = pedidoSugerido({ productos: [productos[0]], unidades, dias: 44, diasCobertura: 500 });
    assert.equal(mucho[0].cantidad, 180 + 6 - 10);
    const cero = pedidoSugerido({ productos: [productos[0]], unidades, dias: 44, diasCobertura: 0 });
    assert.equal(cero[0].cantidad, 24);
});

import { DIAS_URGENTE, esUrgente, cuantosUrgentes } from '../public/js/admin/tienda/pedido-calc.js';

test('urgentes: lo que no llega a una semana con lo que hay', () => {
    assert.equal(DIAS_URGENTE, 7);
    const r = (alcanzaDias) => ({ alcanzaDias });
    assert.equal(esUrgente(r(0)), true);
    assert.equal(esUrgente(r(6)), true);
    assert.equal(esUrgente(r(7)), false);
    assert.equal(esUrgente(r(null)), false); // no se vende
    assert.equal(cuantosUrgentes([r(2), r(10), r(null), r(6)]), 2);
    assert.equal(cuantosUrgentes([]), 0);
});
