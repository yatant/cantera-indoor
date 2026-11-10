#!/usr/bin/env node
// Revisa que los resúmenes del POS (pos_resumen_diario y pos_resumen_mensual) cuadren con las
// ventas (pos_ventas), que son la fuente de verdad. Sin --corregir solo avisa; no escribe nada.
//
// Uso (desde scripts/):
//   node recalcular-resumenes.mjs --mes 2026-11                 # revisa noviembre
//   node recalcular-resumenes.mjs --desde 2026-09-01 --hasta 2026-11-30
//   node recalcular-resumenes.mjs --mes 2026-11 --corregir      # reescribe los que no cuadran
//
// Producción: necesita credenciales de administrador de Google Cloud
//   (gcloud auth application-default login, o GOOGLE_APPLICATION_CREDENTIALS con una cuenta de servicio).
// Emulador:   FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 node recalcular-resumenes.mjs --proyecto demo-cantera --mes 2026-11
//
// Costo: 1 lectura por venta del periodo (siempre meses completos) + 1 por resumen.
// Corrige mejor con la caja cerrada: si entra una venta mientras corre, ese resumen se salta y se avisa.
import { parseArgs } from 'node:util';
import { initializeApp } from 'firebase-admin/app';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { resumenesEsperados, diferencias, resumenCorregido, rangoMesesCompletos } from './resumenes.mjs';

const dinero = (cent) => (cent / 100).toLocaleString('es-MX', { style: 'currency', currency: 'MXN' });

export async function recalcular(db, { desde, hasta, corregir = false, log = console.log }) {
    ({ desde, hasta } = rangoMesesCompletos(desde, hasta));
    log(`Revisando ventas del ${desde} al ${hasta}${corregir ? ' (con --corregir)' : ''}`);

    const snap = await db.collection('pos_ventas').where('dia', '>=', desde).where('dia', '<=', hasta).get();
    const ventas = snap.docs.map(d => d.data());
    log(`  ${ventas.length} ventas leídas`);

    const resultado = { revisados: 0, descuadrados: [], corregidos: [], saltados: [] };
    for (const [coleccion, mensual, ini, fin] of [
        ['pos_resumen_diario', false, desde, hasta],
        ['pos_resumen_mensual', true, desde.slice(0, 7), hasta.slice(0, 7)],
    ]) {
        const esperados = resumenesEsperados(ventas, mensual);
        // También los resúmenes que existen sin ventas (deberían estar en cero).
        const guardados = await db.collection(coleccion)
            .where('__name__', '>=', db.doc(`${coleccion}/${ini}`))
            .where('__name__', '<=', db.doc(`${coleccion}/${fin}`)).get();
        const porId = new Map(guardados.docs.map(d => [d.id, d.data()]));
        const ids = [...new Set([...porId.keys(), ...esperados.keys()])].sort();

        for (const id of ids) {
            resultado.revisados++;
            const guardado = porId.get(id) ?? {}, esperado = esperados.get(id) ?? {};
            const difs = diferencias(guardado, esperado);
            if (!difs.length) continue;
            const ruta = `${coleccion}/${id}`;
            resultado.descuadrados.push({ ruta, difs });
            log(`  ✗ ${ruta}: ${difs.length} contadores no cuadran`);
            for (const d of difs.slice(0, 8)) log(`      ${d.campo}: guardado ${d.guardado}, debería ser ${d.esperado}`);
            if (difs.length > 8) log(`      … y ${difs.length - 8} más`);
            if (!corregir) continue;

            const ref = db.doc(ruta);
            const ok = await db.runTransaction(async (tx) => {
                const actual = (await tx.get(ref)).data() ?? {};
                // Si entró una venta mientras corría el script, lo calculado ya no vale.
                if ((actual.numTickets ?? 0) !== (guardado.numTickets ?? 0) || actual.ultimaVenta !== guardado.ultimaVenta) return false;
                tx.set(ref, resumenCorregido(guardado, esperado));
                const antes = guardado.ventasCent ?? 0, despues = esperado.ventasCent ?? 0;
                tx.create(db.collection('bitacora').doc(), {
                    fecha: FieldValue.serverTimestamp(), uid: 'script', nombre: 'Recalculo de resúmenes',
                    accion: 'resumen_recalculado',
                    detalle: `${ruta}: ${difs.length} contadores corregidos (ventas ${dinero(antes)} → ${dinero(despues)})`.slice(0, 500),
                    ref: ruta,
                });
                return true;
            });
            if (ok) { resultado.corregidos.push(ruta); log(`    → corregido`); }
            else { resultado.saltados.push(ruta); log(`    → saltado: entró una venta mientras corría; vuelve a correrlo`); }
        }
    }

    log(resultado.descuadrados.length
        ? `${resultado.descuadrados.length} de ${resultado.revisados} resúmenes no cuadraban` +
          (corregir ? ` (${resultado.corregidos.length} corregidos, ${resultado.saltados.length} saltados)` : '. Usa --corregir para arreglarlos.')
        : `Todo cuadra (${resultado.revisados} resúmenes).`);
    return resultado;
}

// ---------- Línea de comandos ----------
if (import.meta.url === `file://${process.argv[1]}`) {
    const { values } = parseArgs({
        options: {
            mes: { type: 'string' }, desde: { type: 'string' }, hasta: { type: 'string' },
            corregir: { type: 'boolean', default: false }, proyecto: { type: 'string', default: 'cantera-indoor' },
        },
    });
    const dia = /^\d{4}-\d{2}-\d{2}$/, mes = /^\d{4}-\d{2}$/;
    let { desde, hasta } = values;
    if (values.mes) {
        if (!mes.test(values.mes)) { console.error('--mes debe ser YYYY-MM'); process.exit(2); }
        desde = hasta = `${values.mes}-01`;
    }
    if (!dia.test(desde ?? '') || !dia.test(hasta ?? '')) {
        console.error('Indica --mes YYYY-MM, o --desde YYYY-MM-DD y --hasta YYYY-MM-DD');
        process.exit(2);
    }
    initializeApp({ projectId: values.proyecto });
    const r = await recalcular(getFirestore(), { desde, hasta, corregir: values.corregir });
    // Código 1 si algo no cuadra y no se corrigió (útil para avisos automáticos).
    process.exit(r.descuadrados.length > r.corregidos.length ? 1 : 0);
}
