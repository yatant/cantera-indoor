// Compras y cuentas por pagar (public/js/admin/tienda/compras-calc.js). Mismos casos que ComprasCalcTest.kt de la app.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    totalCompra, saldoCompra, sumarDiasIso, diasParaVencer, venceSugerido, errorCompra, errorAbono,
    estadoConPagado, cuentasPorPagar, resumenCompras, pagosDelCajon, rfcValido, folioFiscalValido,
} from '../public/js/admin/tienda/compras-calc.js';

const items = [{ productoId: 'coca', cantidad: 24, costoCent: 1200 }, { productoId: 'papas', cantidad: 10, costoCent: 850 }];
const base = { proveedor: { id: 'pv1' }, dia: '2026-11-06', hoy: '2026-11-10', items, credito: false, pago: 'transferencia' };

test('total y saldo de una compra', () => {
    assert.equal(totalCompra(items), 24 * 1200 + 10 * 850);
    assert.equal(saldoCompra({ totalCent: 37300, pagadoCent: 10000, estado: 'pendiente' }), 27300);
    assert.equal(saldoCompra({ totalCent: 37300, pagadoCent: 0, estado: 'cancelada' }), 0);
});

test('fechas: sumar días cruza meses y años; días para vencer', () => {
    assert.equal(sumarDiasIso('2026-11-25', 15), '2026-12-10');
    assert.equal(sumarDiasIso('2026-12-31', 1), '2027-01-01');
    assert.equal(diasParaVencer('2026-11-21', '2026-11-06'), 15);
    assert.equal(diasParaVencer('2026-11-05', '2026-11-06'), -1);
    assert.equal(venceSugerido('2026-11-06', 0), '2026-11-13'); // sin días de crédito: 7
    assert.equal(venceSugerido('2026-11-06', 30), '2026-12-06');
});

test('compra válida de contado y a crédito', () => {
    assert.equal(errorCompra(base), '');
    assert.equal(errorCompra({ ...base, credito: true, vence: '2026-11-21', pago: undefined }), '');
});

test('compra inválida: cada caso con su mensaje', () => {
    assert.match(errorCompra({ ...base, proveedor: null }), /proveedor/);
    assert.match(errorCompra({ ...base, dia: '2026-11-11' }), /futura/);
    assert.match(errorCompra({ ...base, items: [] }), /al menos un producto/);
    assert.match(errorCompra({ ...base, items: [{ productoId: 'a', cantidad: 1.5, costoCent: 100 }] }), /cantidad entera/);
    assert.match(errorCompra({ ...base, items: [{ productoId: 'a', cantidad: 1, costoCent: NaN }] }), /costo/);
    assert.match(errorCompra({ ...base, items: [items[0], items[0]] }), /repetido/);
    assert.match(errorCompra({ ...base, items: [{ productoId: 'a', cantidad: 3, costoCent: 0 }] }), /\$0/);
    assert.match(errorCompra({ ...base, credito: true, vence: '2026-11-01' }), /antes de la compra/);
    assert.match(errorCompra({ ...base, pago: 'caja', turno: null }), /turno abierto/);
});

test('abonos', () => {
    const c = { estado: 'pendiente', totalCent: 30000, pagadoCent: 10000 };
    assert.equal(errorAbono(c, 20000, 'efectivo'), '');
    assert.match(errorAbono(c, 20001, 'efectivo'), /mayor/);
    assert.match(errorAbono(c, 0, 'efectivo'), /monto/);
    assert.match(errorAbono({ ...c, estado: 'pagada' }, 100, 'efectivo'), /ya no tiene saldo/);
    assert.match(errorAbono(c, 100, 'caja', null), /turno/);
    assert.equal(estadoConPagado(30000, 30000), 'pagada');
    assert.equal(estadoConPagado(30000, 29999), 'pendiente');
});

test('cuentas por pagar: vencido, próximos 7 días y saldo por proveedor', () => {
    const hoy = '2026-11-10';
    const compras = [
        { id: '1', proveedorId: 'a', proveedorNombre: 'A', estado: 'pendiente', totalCent: 10000, pagadoCent: 0, vence: '2026-11-08', dia: '2026-11-01' },
        { id: '2', proveedorId: 'a', proveedorNombre: 'A', estado: 'pendiente', totalCent: 5000, pagadoCent: 1000, vence: '2026-11-15', dia: '2026-11-05' },
        { id: '3', proveedorId: 'b', proveedorNombre: 'B', estado: 'pendiente', totalCent: 20000, pagadoCent: 0, vence: '2026-12-01', dia: '2026-11-09' },
        { id: '4', proveedorId: 'b', proveedorNombre: 'B', estado: 'pagada', totalCent: 9999, pagadoCent: 9999, vence: '2026-11-01', dia: '2026-10-20' },
    ];
    const r = cuentasPorPagar(compras, hoy);
    assert.equal(r.totalCent, 10000 + 4000 + 20000);
    assert.equal(r.vencidoCent, 10000);
    assert.equal(r.semanaCent, 4000);
    assert.deepEqual(r.compras.map(c => c.id), ['1', '2', '3']); // la que vence primero arriba
    assert.deepEqual(r.porProveedor.map(p => [p.proveedorId, p.saldoCent, p.vencidoCent]), [['b', 20000, 0], ['a', 14000, 10000]]);
});

test('resumen del mes sin canceladas, y pagos del cajón para el corte', () => {
    const r = resumenCompras([
        { estado: 'pagada', credito: false, totalCent: 1000, items: [{ cantidad: 2 }] },
        { estado: 'pendiente', credito: true, totalCent: 3000, items: [{ cantidad: 5 }, { cantidad: 1 }] },
        { estado: 'cancelada', credito: true, totalCent: 9000, items: [{ cantidad: 9 }] },
    ]);
    assert.deepEqual(r, { compras: 2, totalCent: 4000, creditoCent: 3000, piezas: 8 });
    const pagos = [{ estado: 'ok', pago: 'caja', montoCent: 1 }, { estado: 'cancelado', pago: 'caja', montoCent: 2 }, { estado: 'ok', pago: 'efectivo', montoCent: 4 }];
    assert.deepEqual(pagosDelCajon(pagos).map(p => p.montoCent), [1]);
});

test('RFC: persona moral, física o vacío', () => {
    assert.ok(rfcValido('RBA010101AB1'));
    assert.ok(rfcValido('GOMJ800101AB1'));
    assert.ok(rfcValido(''));
    assert.ok(!rfcValido('RBA01'));
    assert.ok(!rfcValido('rba010101ab1'));
});

test('folio fiscal: UUID del CFDI en mayúsculas o vacío', () => {
    assert.ok(folioFiscalValido('6F9619FF-8B86-D011-B42D-00C04FC964FF'));
    assert.ok(folioFiscalValido(''));
    assert.ok(!folioFiscalValido('6F9619FF8B86D011B42D00C04FC964FF'));
    assert.ok(!folioFiscalValido('6f9619ff-8b86-d011-b42d-00c04fc964ff'));
    assert.ok(!folioFiscalValido('12345'));
});
