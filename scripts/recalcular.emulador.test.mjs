// Prueba completa del recalculo contra el emulador de Firestore (no toca la base real).
// Se corre con `npm test`, que levanta el emulador.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { recalcular } from './recalcular-resumenes.mjs';
import { resumenesEsperados } from './resumenes.mjs';

assert.ok(process.env.FIRESTORE_EMULATOR_HOST, 'Esta prueba solo corre contra el emulador');
initializeApp({ projectId: 'demo-cantera' });
const db = getFirestore();
const silencio = () => {};

const venta = (extra = {}) => ({
    dia: '2026-10-06', mes: '2026-10', hora: 12, diaSemana: 2, metodo: 'efectivo',
    cajeroId: 'caja1', cajeroNombre: 'Caja', estado: 'ok', totalCent: 4000, costoCent: 1500, unidades: 1,
    items: [{ productoId: 'torta', nombre: 'Torta', categoria: 'Comida', cantidad: 1, precioCent: 4000, costoCent: 1500 }],
    ...extra,
});

test('detecta y corrige un resumen descuadrado, sin tocar los que cuadran', async () => {
    const ventas = [venta(), venta({ dia: '2026-10-07', diaSemana: 3, estado: 'cancelada' })];
    const b = db.batch();
    ventas.forEach((v, i) => b.set(db.doc(`pos_ventas/v${i}`), v));
    // El 6 cuadra; el 7 tiene la cancelación sin restar; el mensual no existe.
    const bien = resumenesEsperados(ventas, false);
    b.set(db.doc('pos_resumen_diario/2026-10-06'), { ...bien.get('2026-10-06'), ultimaVenta: 'v0' });
    b.set(db.doc('pos_resumen_diario/2026-10-07'), { numTickets: 1, ventasCent: 4000, ultimaVenta: 'v1' });
    // Un resumen sin ventas que se quedó con basura.
    b.set(db.doc('pos_resumen_diario/2026-10-20'), { numTickets: 3, ventasCent: 999 });
    await b.commit();

    const revision = await recalcular(db, { desde: '2026-10-01', hasta: '2026-10-01', log: silencio });
    assert.deepEqual(revision.descuadrados.map(d => d.ruta).sort(),
        ['pos_resumen_diario/2026-10-07', 'pos_resumen_diario/2026-10-20', 'pos_resumen_mensual/2026-10']);
    assert.equal((await db.doc('pos_resumen_diario/2026-10-07').get()).data().numTickets, 1, 'sin --corregir no escribe');

    const corr = await recalcular(db, { desde: '2026-10-01', hasta: '2026-10-31', corregir: true, log: silencio });
    assert.equal(corr.corregidos.length, 3);
    const d7 = (await db.doc('pos_resumen_diario/2026-10-07').get()).data();
    assert.equal(d7.numTickets, 0);
    assert.equal(d7.ventasCent, 0);
    assert.deepEqual(d7.cancelaciones, { tickets: 1, cent: 4000 });
    assert.equal(d7.ultimaVenta, 'v1', 'conserva ultimaVenta para que la caja siga sumando');
    assert.equal((await db.doc('pos_resumen_mensual/2026-10').get()).data().numTickets, 1);
    assert.equal((await db.doc('pos_resumen_diario/2026-10-20').get()).data().numTickets, 0);

    const bitacora = await db.collection('bitacora').where('accion', '==', 'resumen_recalculado').get();
    assert.equal(bitacora.size, 3);

    const otra = await recalcular(db, { desde: '2026-10-01', hasta: '2026-10-31', log: silencio });
    assert.equal(otra.descuadrados.length, 0, 'después de corregir todo cuadra');
});
