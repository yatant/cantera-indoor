// Tablero del dueño (public/js/admin/tienda/tablero-calc.js). Mismos casos que TableroTest.kt de la app.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { diasDelMes, diaDeCorte, ingresosHastaDia, variacionPct, topProductosPorGanancia, tablero } from '../public/js/admin/tienda/tablero-calc.js';

const cobro = (concepto, montoCent, dia, estado = 'ok') => ({
    id: `c${concepto}${montoCent}${dia}${estado}`, tipo: ['renta', 'padel'].includes(concepto) ? concepto : 'equipo', concepto, montoCent, metodo: 'efectivo', dia, estado,
});

test('días del mes y día de corte', () => {
    assert.equal(diasDelMes('2026-11'), 30);
    assert.equal(diasDelMes('2026-02'), 28);
    assert.equal(diasDelMes('2028-02'), 29);
    assert.equal(diaDeCorte('2026-11', '2026-11-19'), 19);
    assert.equal(diaDeCorte('2026-10', '2026-11-19'), 31);
    assert.equal(diaDeCorte('2026-12', '2026-11-19'), 0);
});

test('ingresos hasta un día: tienda por día, cobros por su día y escuelita por fecha de pago', () => {
    const ing = ingresosHastaDia({
        mes: '2026-11', dia: 10,
        ventasPorDia: { '01': 1000, '10': 2000, '11': 4000 },
        cobros: [cobro('inscripcion', 300, '2026-11-05'), cobro('renta', 500, '2026-11-11'), cobro('padel', 700, '2026-11-10'), cobro('abono', 99, '2026-11-02', 'cancelado')],
        pagosEscuela: [{ montoCent: 600, fecha: '2026-10-28T10:00:00' }, { montoCent: 600, fecha: '2026-11-15T10:00:00' }],
    });
    const por = Object.fromEntries(ing.map(i => [i.etiqueta, i.cent]));
    assert.equal(por['Tienda'], 3000);
    assert.equal(por['Inscripciones'], 300);
    assert.equal(por['Rentas de cancha'], 0);
    assert.equal(por['Rentas de pádel'], 700);
    assert.equal(por['Arbitrajes y abonos'], 0);
    assert.equal(por['Escuelita'], 600);
});

test('variación en porcentaje, sin dividir entre cero', () => {
    assert.equal(variacionPct(150, 100), 50);
    assert.equal(variacionPct(50, 100), -50);
    assert.equal(variacionPct(10, 0), null);
});

test('productos con más ganancia, sin los que no se vendieron', () => {
    const top = topProductosPorGanancia({
        a: { nombre: 'Agua', unidades: 10, cent: 2000, costoCent: 800 },
        b: { nombre: 'Gatorade', unidades: 5, cent: 5000, costoCent: 3000 },
        c: { nombre: 'Papas', unidades: 0, cent: 0, costoCent: 0 },
        d: { nombre: 'Café', unidades: 3, cent: 1200, costoCent: 0 },
    }, 2);
    assert.deepEqual(top.map(p => [p.nombre, p.gananciaCent]), [['Gatorade', 2000], ['Agua', 1200]]);
    assert.equal(top[0].margenPct, 40);
    assert.deepEqual(topProductosPorGanancia(null), []);
});

test('tablero del mes en curso: contra el mes anterior al mismo día, proyección y lo de hoy', () => {
    const t = tablero({
        hoy: '2026-11-10',
        actual: {
            mes: '2026-11', ventasCent: 5000, costoCent: 2000, ventasPorDia: { '02': 1000, '10': 4000 },
            productos: { a: { nombre: 'Agua', unidades: 10, cent: 5000, costoCent: 2000 } },
            cobros: [cobro('arbitraje', 3000, '2026-11-10'), cobro('renta', 2000, '2026-11-03')],
            pagosEscuela: [], gastos: [{ id: 'g', dia: '2026-11-05', montoCent: 1000, categoria: 'luz', pago: 'transferencia', estado: 'ok' }],
        },
        anterior: {
            mes: '2026-10', ventasCent: 9000, ventasPorDia: { '05': 4000, '20': 5000 },
            cobros: [cobro('arbitraje', 1000, '2026-10-09'), cobro('renta', 6000, '2026-10-25')], pagosEscuela: [],
        },
    });
    assert.equal(t.enCurso, true);
    assert.equal(t.diaCorte, 10);
    assert.equal(t.ingresosCent, 10000);
    assert.equal(t.utilidadCent, 10000 - 2000 - 1000);
    assert.equal(t.mismoDiaCent, 10000);
    assert.equal(t.anteriorMismoDiaCent, 5000);
    assert.equal(t.variacionPct, 100);
    assert.equal(t.anteriorCompletoCent, 16000);
    assert.equal(t.promedioDiarioCent, 1000);
    assert.equal(t.proyeccionCent, 30000);
    assert.equal(t.hoyCent, 7000);
    assert.deepEqual(t.hoyPorFuente.map(f => [f.etiqueta, f.cent]), [['Tienda', 4000], ['Arbitrajes y abonos', 3000]]);
    const tienda = t.fuentes.find(f => f.etiqueta === 'Tienda');
    assert.deepEqual([tienda.cent, tienda.mismoDiaCent, tienda.anteriorMismoDiaCent, tienda.variacionPct], [5000, 5000, 4000, 25]);
    assert.equal(t.topProductos[0].nombre, 'Agua');
});

test('tablero de un mes que ya terminó: sin proyección ni lo de hoy; el anterior más corto se corta en su último día', () => {
    const t = tablero({
        hoy: '2026-11-19',
        actual: { mes: '2026-03', ventasCent: 3100, ventasPorDia: { '31': 3100 }, cobros: [], pagosEscuela: [], gastos: [] },
        anterior: { mes: '2026-02', ventasCent: 2800, ventasPorDia: { '28': 2800 }, cobros: [], pagosEscuela: [] },
    });
    assert.equal(t.enCurso, false);
    assert.equal(t.diaCorte, 31);
    assert.equal(t.proyeccionCent, null);
    assert.equal(t.hoyCent, null);
    assert.equal(t.anteriorMismoDiaCent, 2800);
    assert.equal(t.promedioDiarioCent, 100);
});
