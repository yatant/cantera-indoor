// Ticket de venta (public/js/admin/tienda/ticket-calc.js). Mismos casos que TicketTest.kt.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { columnas, folio, fecha, renglon, envolver, lineasTicket, lineasPrueba, ticketDeVenta } from '../public/js/admin/tienda/ticket-calc.js';

const venta = {
    ventaId: 'abcXYZ12q9k3', fechaLocal: '2026-11-16T18:05:00', cajero: 'Juan', punto: '',
    items: [
        { nombre: 'Coca-Cola 600 ml', cantidad: 2, precioCent: 2500 },
        { nombre: 'Papas Sabritas Adobadas Extra Grandes Familiares', cantidad: 1, precioCent: 1800 },
    ],
    metodo: 'efectivo', pagoConCent: 10000,
};
const sp = (n) => ' '.repeat(n);

test('columnas según el papel', () => {
    assert.equal(columnas(80), 48);
    assert.equal(columnas(58), 32);
});

test('folio y fecha', () => {
    assert.equal(folio('abcXYZ12q9k3'), '12Q9K3');
    assert.equal(fecha('2026-11-16T18:05:00'), '16/11/2026 18:05');
    assert.equal(fecha('2026-11-16T18:05'), '16/11/2026 18:05');
});

test('renglon pone el importe a la derecha y parte lo que no cabe', () => {
    assert.deepEqual(renglon('TOTAL', '$68.00', 16), ['TOTAL     $68.00']);
    assert.deepEqual(renglon('1 x Papas Sabritas Adobadas Extra Grandes Familiares', '$18.00', 32),
        ['1 x Papas Sabritas' + sp(8) + '$18.00', 'Adobadas Extra Grandes', 'Familiares']);
});

test('envolver corta palabras más largas que el renglón', () => {
    assert.deepEqual(envolver('abcdefghijk lm', 5), ['abcde', 'fghij', 'k lm']);
    assert.deepEqual(envolver('', 5), ['']);
});

test('ticket de 58 mm con efectivo y cambio', () => {
    const l = lineasTicket(venta, 32), sep = '-'.repeat(32);
    assert.deepEqual(l.map(x => x.texto), [
        'LA CANTERA INDOOR',
        sep,
        'Folio: 12Q9K3' + sp(3) + '16/11/2026 18:05',
        'Cajero: Juan',
        sep,
        '2 x Coca-Cola 600 ml' + sp(6) + '$50.00',
        '    $25.00 c/u',
        '1 x Papas Sabritas' + sp(8) + '$18.00',
        'Adobadas Extra Grandes',
        'Familiares',
        sep,
        'TOTAL     $68.00',
        '3 piezas' + sp(16) + 'Efectivo',
        'Pagó con' + sp(17) + '$100.00',
        'Cambio' + sp(20) + '$32.00',
        sep,
        '¡Gracias por tu compra!',
    ]);
    assert.ok(!l[0].grande && l[0].centrado && l[0].negrita); // en 58 mm no cabe en grande
    assert.ok(lineasTicket(venta, 48)[0].grande);
    assert.ok(l.find(x => x.texto.startsWith('TOTAL')).grande);
    assert.ok(l.find(x => x.texto.startsWith('Cambio')).negrita);
    assert.ok(l.at(-1).centrado);
    for (const x of l) assert.ok(x.texto.length * (x.grande ? 2 : 1) <= 32, x.texto);
});

test('con tarjeta no hay pago ni cambio y el punto va arriba', () => {
    const l = lineasTicket({ ...venta, metodo: 'tarjeta', pagoConCent: null, punto: 'Barra' }, 48).map(x => x.texto);
    assert.equal(l[1], 'Barra');
    assert.ok(l.some(x => x.startsWith('3 piezas') && x.endsWith('Tarjeta') && x.length === 48));
    assert.ok(!l.some(x => x.startsWith('Pagó con') || x.startsWith('Cambio')));
});

test('la promoción va debajo de su producto y el descuento con PIN antes del total', () => {
    const items = [
        { nombre: 'Coca-Cola 600 ml', cantidad: 2, precioCent: 2500, descuentoCent: 2700, promoCent: 2500, promo: '2x1 en bebidas' },
        { nombre: 'Papas', cantidad: 1, precioCent: 1800, descuentoCent: 100 },
    ];
    const l = lineasTicket({ ...venta, items, pagoConCent: 5000 }, 32).map(x => x.texto), sep = '-'.repeat(32);
    assert.deepEqual(l.slice(5, -2), [
        '2 x Coca-Cola 600 ml' + sp(6) + '$50.00',
        '    $25.00 c/u',
        '  2x1 en bebidas' + sp(9) + '-$25.00',
        '1 x Papas' + sp(17) + '$18.00',
        sep,
        'Subtotal' + sp(18) + '$43.00',
        'Descuento' + sp(17) + '-$3.00',
        'TOTAL     $40.00',
        '3 piezas' + sp(16) + 'Efectivo',
        'Pagó con' + sp(18) + '$50.00',
        'Cambio' + sp(20) + '$10.00',
    ]);
});

test('prueba de impresora', () => {
    const l = lineasPrueba(48, '2026-11-16T18:05:00').map(x => x.texto);
    assert.equal(l[1], 'Prueba de impresora');
    assert.ok(l.some(x => x.endsWith('80 mm')));
    assert.equal(l[6].length, 48);
});

test('ticketDeVenta toma los datos que devuelve registrarVenta', () => {
    const v = { id: 'zz123456', fechaLocal: '2026-11-16T18:05:00', cajeroNombre: 'Ana', items: venta.items, metodo: 'tarjeta' };
    assert.deepEqual(ticketDeVenta(v, 'Barra'), { ventaId: 'zz123456', fechaLocal: '2026-11-16T18:05:00', cajero: 'Ana', punto: 'Barra', items: venta.items, metodo: 'tarjeta', pagoConCent: null });
});
