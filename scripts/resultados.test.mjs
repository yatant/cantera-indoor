// Estado de resultados (public/js/admin/tienda/resultados-calc.js). Mismos casos que EstadoResultadosTest.kt de la app.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { estadoResultados, libroCsv, ventasPorDia } from '../public/js/admin/tienda/resultados-calc.js';

const cobro = (concepto, montoCent, estado = 'ok') => ({
    id: `c${concepto}${montoCent}${estado}`, tipo: concepto === 'renta' || concepto === 'padel' ? concepto : 'equipo', concepto, montoCent, metodo: 'efectivo', dia: '2026-11-06', estado,
});
const gasto = (categoria, montoCent, estado = 'ok') => ({ id: `g${categoria}${montoCent}${estado}`, dia: '2026-11-06', montoCent, categoria, descripcion: '', pago: 'transferencia', estado });

test('suma todos los ingresos y resta costo y gastos, sin cancelados', () => {
    const r = estadoResultados({
        ventasCent: 1_000_000, costoCent: 400_000,
        cobros: [cobro('inscripcion', 300_000), cobro('arbitraje', 90_000), cobro('abono', 10_000), cobro('renta', 120_000), cobro('renta', 50_000, 'cancelado'), cobro('padel', 30_000), cobro('padel', 9_000, 'cancelado')],
        pagosEscuela: [{ montoCent: 60_000, metodo: 'efectivo', fecha: '2026-11-03' }, { montoCent: 60_000, metodo: 'transferencia', fecha: '2026-11-05' }],
        gastos: [gasto('renta', 500_000), gasto('sueldos', 200_000), gasto('otros', 1, 'cancelado')],
    });
    const por = Object.fromEntries(r.ingresos.map(i => [i.etiqueta, i.cent]));
    assert.equal(por['Tienda'], 1_000_000);
    assert.equal(por['Inscripciones'], 300_000);
    assert.equal(por['Arbitrajes y abonos'], 100_000);
    assert.equal(por['Rentas de cancha'], 120_000);
    assert.equal(por['Rentas de pádel'], 30_000);
    assert.equal(por['Escuelita'], 120_000);
    assert.equal(r.ingresosCent, 1_670_000);
    assert.equal(r.gastosCent, 700_000);
    assert.equal(r.utilidadCent, 1_670_000 - 400_000 - 700_000);
    assert.ok(Math.abs(r.margenPct - 570_000 * 100 / 1_670_000) < 0.0001);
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
    assert.equal(lineas[0], 'Fecha,Tipo,Concepto,Detalle,Forma de pago,Ingreso,Egreso,Folio,RFC,Folio fiscal');
    assert.equal(lineas.length, 6); // encabezado + tienda + costo + cobro + escuelita + gasto
    assert.ok(lineas.some(l => l.startsWith('2026-11,Ingreso,Tienda,') && l.includes(',123.45,')));
    assert.ok(lineas.some(l => l.includes('Cuota 2026-11 · ANA') && l.includes(',600.00,')));
    assert.ok(lineas.some(l => l.includes('"Cal, pintura"') && l.endsWith(',20.00,G1,,')));
});

test('ventas por día salen de los resúmenes diarios, sin métodos en cero, por día y método', () => {
    const dias = ventasPorDia([
        { id: '2026-11-07', metodos: { tarjeta: { cent: 5_000, tickets: 2 }, efectivo: { cent: 0, tickets: 0 } } },
        { id: '2026-11-06', metodos: { transferencia: { cent: 1_000, tickets: 1 }, efectivo: { cent: 3_000, tickets: 3 } } },
        { id: '2026-11-08' },
    ]);
    assert.deepEqual(dias, [
        { dia: '2026-11-06', metodo: 'efectivo', cent: 3_000, tickets: 3 },
        { dia: '2026-11-06', metodo: 'transferencia', cent: 1_000, tickets: 1 },
        { dia: '2026-11-07', metodo: 'tarjeta', cent: 5_000, tickets: 2 },
    ]);
});

test('libro csv con ventas por día, compras a proveedor y datos de la factura de los gastos', () => {
    const csv = libroCsv({
        mes: '2026-11',
        ventasPorMetodo: { efectivo: 4_000 },
        dias: [{ dia: '2026-11-06', metodo: 'efectivo', cent: 3_000, tickets: 3 }, { dia: '2026-11-07', metodo: 'efectivo', cent: 1_000, tickets: 1 }],
        gastos: [{ id: 'g2', dia: '2026-11-05', montoCent: 50_000, categoria: 'servicios', descripcion: 'Luz', pago: 'transferencia', estado: 'ok', rfc: 'CFE370814QI0', folioFiscal: '6F9619FF-8B86-D011-B42D-00C04FC964FF' }],
        compras: [
            { id: 'compra01x', dia: '2026-11-04', proveedorNombre: 'Refrescos SA', proveedorRfc: 'RBA010101AB1', folio: 'A-123', items: [{ cantidad: 24 }, { cantidad: 1 }], totalCent: 30_000, pagadoCent: 10_000, credito: true, vence: '2026-11-11', estado: 'pendiente' },
            { id: 'compra02x', dia: '2026-11-05', proveedorNombre: 'Botanas', items: [{ cantidad: 1 }], totalCent: 5_000, pagadoCent: 5_000, credito: false, estado: 'pagada' },
            { id: 'compra03x', dia: '2026-11-05', proveedorNombre: 'Cancelada', items: [], totalCent: 9_900, pagadoCent: 0, credito: false, estado: 'cancelada' },
        ],
    });
    const lineas = csv.slice(1).trim().split('\n');
    assert.equal(lineas.length, 6); // encabezado + 2 días de tienda (no el resumen del mes) + gasto + 2 compras
    assert.ok(!lineas.some(l => l.includes('Ventas del mes')));
    assert.equal(lineas[1], '2026-11-04,Compra,Mercancía,"Refrescos SA · 25 piezas · debe $200.00, vence 2026-11-11",Crédito,,300.00,COMPRA01,RBA010101AB1,A-123');
    assert.equal(lineas[2], '2026-11-05,Egreso,"Luz, agua e internet",Luz,Transferencia,,500.00,G2,CFE370814QI0,6F9619FF-8B86-D011-B42D-00C04FC964FF');
    assert.equal(lineas[3], '2026-11-05,Compra,Mercancía,Botanas · 1 pieza · pagada,Contado,,50.00,COMPRA02,,');
    assert.equal(lineas[4], '2026-11-06,Ingreso,Tienda,Ventas del día · 3 tickets,Efectivo,30.00,,,,');
    assert.equal(lineas[5], '2026-11-07,Ingreso,Tienda,Ventas del día · 1 ticket,Efectivo,10.00,,,,');
});

test('las cortesías se restan a costo en la utilidad y salen en el libro', () => {
    const r = estadoResultados({ ventasCent: 100_000, costoCent: 40_000, cortesiasCostoCent: 5_000, gastos: [gasto('otros', 10_000)] });
    assert.equal(r.cortesiasCostoCent, 5_000);
    assert.equal(r.utilidadBrutaCent, 55_000);
    assert.equal(r.utilidadCent, 45_000);
    assert.equal(r.ingresosCent, 100_000); // una cortesía no es ingreso
    const sin = estadoResultados({ ventasCent: 100_000, costoCent: 40_000 });
    assert.equal(sin.cortesiasCostoCent, 0);
    const csv = libroCsv({ mes: '2026-11', ventasPorMetodo: { efectivo: 100_000 }, costoCent: 40_000, cortesiasCostoCent: 5_000 });
    assert.ok(csv.includes('2026-11,Costo,Cortesías,Tienda · regalado a costo,,,50.00,'));
    assert.ok(!libroCsv({ mes: '2026-11', costoCent: 1 }).includes('Cortesías'));
});
