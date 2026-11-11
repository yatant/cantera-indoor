// Estado de resultados (public/js/admin/tienda/resultados-calc.js). Mismos casos que EstadoResultadosTest.kt de la app.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { estadoResultados, libroCsv } from '../public/js/admin/tienda/resultados-calc.js';

const cobro = (concepto, montoCent, estado = 'ok') => ({
    id: `c${concepto}${montoCent}${estado}`, tipo: concepto === 'renta' ? 'renta' : 'equipo', concepto, montoCent, metodo: 'efectivo', dia: '2026-11-06', estado,
});
const gasto = (categoria, montoCent, estado = 'ok') => ({ id: `g${categoria}${montoCent}${estado}`, dia: '2026-11-06', montoCent, categoria, descripcion: '', pago: 'transferencia', estado });

test('suma todos los ingresos y resta costo y gastos, sin cancelados', () => {
    const r = estadoResultados({
        ventasCent: 1_000_000, costoCent: 400_000,
        cobros: [cobro('inscripcion', 300_000), cobro('arbitraje', 90_000), cobro('abono', 10_000), cobro('renta', 120_000), cobro('renta', 50_000, 'cancelado')],
        pagosEscuela: [{ montoCent: 60_000, metodo: 'efectivo', fecha: '2026-11-03' }, { montoCent: 60_000, metodo: 'transferencia', fecha: '2026-11-05' }],
        gastos: [gasto('renta', 500_000), gasto('sueldos', 200_000), gasto('otros', 1, 'cancelado')],
    });
    const por = Object.fromEntries(r.ingresos.map(i => [i.etiqueta, i.cent]));
    assert.equal(por['Tienda'], 1_000_000);
    assert.equal(por['Inscripciones'], 300_000);
    assert.equal(por['Arbitrajes y abonos'], 100_000);
    assert.equal(por['Rentas de cancha'], 120_000);
    assert.equal(por['Escuelita'], 120_000);
    assert.equal(r.ingresosCent, 1_640_000);
    assert.equal(r.gastosCent, 700_000);
    assert.equal(r.utilidadCent, 1_640_000 - 400_000 - 700_000);
    assert.ok(Math.abs(r.margenPct - 540_000 * 100 / 1_640_000) < 0.0001);
});

test('mes sin ingresos no tiene margen y la pérdida es negativa', () => {
    const r = estadoResultados({ gastos: [gasto('servicios', 80_000)] });
    assert.equal(r.margenPct, null);
    assert.equal(r.utilidadCent, -80_000);
});

test('entradas por forma de pago juntan tienda, cobros y escuelita', () => {
    const r = estadoResultados({
        ventasCent: 50_000, costoCent: 0,
        cobros: [cobro('renta', 30_000), cobro('renta', 9_000, 'cancelado')],
        pagosEscuela: [{ montoCent: 20_000, metodo: 'transferencia', fecha: '2026-11-03' }],
        gastos: [gasto('renta', 10_000)],
        ventasPorMetodo: { efectivo: 40_000, tarjeta: 10_000 },
    });
    const entradas = Object.fromEntries(r.entradasPorMetodo.map(e => [e.etiqueta, e.cent]));
    assert.equal(entradas['Efectivo'], 70_000);
    assert.equal(entradas['Tarjeta'], 10_000);
    assert.equal(entradas['Transferencia'], 20_000);
    assert.equal(r.entradasPorMetodo.reduce((t, e) => t + e.cent, 0), r.ingresosCent);
    assert.deepEqual(r.salidasPorMetodo, [{ etiqueta: 'Transferencia', cent: 10_000 }]);
});

test('libro csv trae una fila por movimiento, sin cancelados y con comillas cuando hace falta', () => {
    const csv = libroCsv({
        mes: '2026-11',
        ventasPorMetodo: { efectivo: 12_345 },
        costoCent: 5_000,
        cobros: [cobro('inscripcion', 100_000), cobro('arbitraje', 1, 'cancelado')],
        pagosEscuela: { alumno1234567: { montoCent: 60_000, metodo: 'efectivo', fecha: '2026-11-03' } },
        gastos: [{ id: 'g1', dia: '2026-11-04', montoCent: 2_000, categoria: 'otros', descripcion: 'Cal, pintura', pago: 'caja', estado: 'ok' }],
        alumnos: { alumno1234567: 'ANA' },
    });
    assert.ok(csv.startsWith('﻿'));
    const lineas = csv.slice(1).trim().split('\n');
    assert.equal(lineas[0], 'Fecha,Tipo,Concepto,Detalle,Forma de pago,Ingreso,Egreso,Folio');
    assert.equal(lineas.length, 6); // encabezado + tienda + costo + cobro + escuelita + gasto
    assert.ok(lineas.some(l => l.startsWith('2026-11,Ingreso,Tienda,') && l.includes(',123.45,')));
    assert.ok(lineas.some(l => l.includes('Cuota 2026-11 · ANA') && l.includes(',600.00,')));
    assert.ok(lineas.some(l => l.includes('"Cal, pintura"') && l.endsWith(',20.00,G1')));
});
