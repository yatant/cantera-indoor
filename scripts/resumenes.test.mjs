// Pruebas de las funciones puras del recalculo (no necesitan emulador).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resumenesEsperados, diferencias, resumenCorregido, rangoMesesCompletos, contadores } from './resumenes.mjs';

const venta = (extra = {}) => ({
    dia: '2026-11-06', mes: '2026-11', hora: 18, diaSemana: 5, metodo: 'efectivo',
    cajeroId: 'caja1', cajeroNombre: 'Caja', estado: 'ok', totalCent: 5000, costoCent: 2000, unidades: 2,
    items: [{ productoId: 'agua', nombre: 'Agua', categoria: 'Bebidas', cantidad: 2, precioCent: 2500, costoCent: 1000 }],
    ...extra,
});

test('suma las ventas de cada día', () => {
    const r = resumenesEsperados([venta(), venta({ metodo: 'tarjeta' }), venta({ dia: '2026-11-07', diaSemana: 6 })], false);
    assert.deepEqual([...r.keys()], ['2026-11-06', '2026-11-07']);
    const d = r.get('2026-11-06');
    assert.equal(d.numTickets, 2);
    assert.equal(d.ventasCent, 10000);
    assert.equal(d.metodos.efectivo.cent, 5000);
    assert.equal(d.metodos.tarjeta.tickets, 1);
    assert.equal(d.productos.agua.unidades, 4);
    assert.equal(d.dias, undefined, 'el diario no lleva días del mes');
});

test('el mensual junta los días y lleva dias, diasSemana y diaHora', () => {
    const r = resumenesEsperados([venta(), venta({ dia: '2026-11-07', diaSemana: 6 })], true);
    const m = r.get('2026-11');
    assert.equal(m.numTickets, 2);
    assert.equal(m.dias['06'].cent, 5000);
    assert.equal(m.diasSemana['6'].tickets, 1);
    assert.equal(m.diaHora['5_18'].tickets, 1);
});

test('una venta cancelada queda en cero y cuenta en cancelaciones', () => {
    const r = resumenesEsperados([venta(), venta({ estado: 'cancelada', totalCent: 3000 })], false).get('2026-11-06');
    assert.equal(r.numTickets, 1);
    assert.equal(r.ventasCent, 5000);
    assert.deepEqual(r.cancelaciones, { tickets: 1, cent: 3000 });
});

test('diferencias: lo que falta vale cero y se ignora ultimaVenta', () => {
    const esperado = { numTickets: 1, ventasCent: 5000, metodos: { efectivo: { cent: 5000, tickets: 1 } } };
    assert.deepEqual(diferencias({ ...esperado, ultimaVenta: 'x', metodos: { ...esperado.metodos, tarjeta: { cent: 0, tickets: 0 } } }, esperado), []);
    assert.deepEqual(diferencias({ numTickets: 2, ventasCent: 5000 }, esperado), [
        { campo: 'metodos.efectivo.cent', guardado: 0, esperado: 5000 },
        { campo: 'metodos.efectivo.tickets', guardado: 0, esperado: 1 },
        { campo: 'numTickets', guardado: 2, esperado: 1 },
    ]);
});

test('el corregido conserva ultimaVenta y siempre lleva numTickets', () => {
    assert.deepEqual(resumenCorregido({ ultimaVenta: 'v9', numTickets: 7 }, { ventasCent: 1 }), { ventasCent: 1, ultimaVenta: 'v9', numTickets: 0 });
});

test('las ventas con punto de venta suman a su punto; las de antes no', () => {
    const d = resumenesEsperados([venta({ puntoId: 'cancha', puntoNombre: 'Barra cancha' }), venta({ puntoId: 'cancha', puntoNombre: 'Barra cancha' }), venta()], false).get('2026-11-06');
    assert.deepEqual(d.puntos, { cancha: { nombre: 'Barra cancha', cent: 10000, tickets: 2 } });
    assert.equal(d.numTickets, 3);
});

test('contadores ignora textos', () => {
    assert.deepEqual(contadores({ cajeros: { c1: { nombre: 'Ana', cent: 5 } } }), { 'cajeros.c1.cent': 5 });
});

test('el rango se amplía a meses completos', () => {
    assert.deepEqual(rangoMesesCompletos('2026-11-06', '2026-11-06'), { desde: '2026-11-01', hasta: '2026-11-30' });
    assert.deepEqual(rangoMesesCompletos('2026-01-15', '2026-02-03'), { desde: '2026-01-01', hasta: '2026-02-28' });
    assert.deepEqual(rangoMesesCompletos('2028-02-01', '2028-02-01').hasta, '2028-02-29');
});
