// Estado de resultados del mes: cálculos puros (sin Firebase), para la web y sus pruebas
// (scripts/resultados.test.mjs). Los mismos cálculos están en domain/EstadoResultados.kt de la app:
// si cambias uno, cambia el otro. Ver COBROS.md → «Estado de resultados».

import { METODOS, CATEGORIAS_GASTO, PAGOS_GASTO } from './resumen.js';

import { horaYCanchaPadel } from '../cobros/padel-calc.js';

const CONCEPTOS = { inscripcion: 'Inscripción', arbitraje: 'Arbitraje', abono: 'Abono', renta: 'Renta de cancha', padel: 'Renta de pádel' };
const etiquetaMetodo = (m) => METODOS[m] || m;
const deMayorAMenor = (mapa) => Object.entries(mapa).sort((a, b) => b[1] - a[1]);

/**
 * [ventasCent], [costoCent] y [ventasPorMetodo] ({ efectivo: cent, … }): del resumen mensual del POS (ya sin canceladas).
 * [cobros]: los del mes (`cobros` con `mes`). [pagosEscuela]: lista de pagos de `escuela_pagos/{mes}`. [gastos]: los del mes.
 * [cortesiasCostoCent]: lo regalado a costo (`pos_resumen_mensual.cortesias.costoCent`); se resta como costo, igual
 * que la «ganancia real» de Estadísticas.
 */
export function estadoResultados({ ventasCent = 0, costoCent = 0, cortesiasCostoCent = 0, cobros = [], pagosEscuela = [], gastos = [], ventasPorMetodo = {} }) {
    const ok = cobros.filter(c => c.estado === 'ok');
    const suma = (...conceptos) => ok.filter(c => conceptos.includes(c.concepto)).reduce((t, c) => t + c.montoCent, 0);
    const ingresos = [
        { etiqueta: 'Tienda', cent: ventasCent },
        { etiqueta: 'Inscripciones', cent: suma('inscripcion') },
        { etiqueta: 'Arbitrajes y abonos', cent: suma('arbitraje', 'abono') },
        { etiqueta: 'Rentas de cancha', cent: suma('renta') },
        { etiqueta: 'Rentas de pádel', cent: suma('padel') },
        { etiqueta: 'Escuelita', cent: pagosEscuela.reduce((t, p) => t + (p.montoCent || 0), 0) },
    ];
    const entradas = {};
    const entra = (metodo, cent) => { if (cent) entradas[etiquetaMetodo(metodo)] = (entradas[etiquetaMetodo(metodo)] || 0) + cent; };
    Object.entries(ventasPorMetodo).forEach(([m, c]) => entra(m, c));
    ok.forEach(c => entra(c.metodo, c.montoCent));
    pagosEscuela.forEach(p => entra(p.metodo, p.montoCent));

    const gastosOk = gastos.filter(g => g.estado === 'ok');
    const porCat = {}, salidas = {};
    for (const g of gastosOk) {
        porCat[g.categoria] = (porCat[g.categoria] || 0) + g.montoCent;
        const pago = PAGOS_GASTO[g.pago] || g.pago;
        salidas[pago] = (salidas[pago] || 0) + g.montoCent;
    }
    const ingresosCent = ingresos.reduce((t, i) => t + i.cent, 0);
    const gastosCent = gastosOk.reduce((t, g) => t + g.montoCent, 0);
    const cortesias = Math.max(0, cortesiasCostoCent || 0);
    const utilidadCent = ingresosCent - costoCent - cortesias - gastosCent;
    return {
        ingresos,
        costoVentasCent: costoCent,
        /** Costo de lo regalado en cortesías (no es venta, pero sí salió del inventario). */
        cortesiasCostoCent: cortesias,
        gastos: deMayorAMenor(porCat).map(([id, cent]) => ({ id, etiqueta: CATEGORIAS_GASTO[id] || id, cent })),
        entradasPorMetodo: deMayorAMenor(entradas).map(([etiqueta, cent]) => ({ etiqueta, cent })),
        salidasPorMetodo: deMayorAMenor(salidas).map(([etiqueta, cent]) => ({ etiqueta, cent })),
        ingresosCent,
        gastosCent,
        utilidadBrutaCent: ingresosCent - costoCent - cortesias,
        utilidadCent,
        /** Margen sobre los ingresos, en porcentaje; null si no hubo ingresos. */
        margenPct: ingresosCent > 0 ? utilidadCent * 100 / ingresosCent : null,
    };
}

/**
 * Ventas de la tienda por día y forma de pago, de los resúmenes diarios del mes (`pos_resumen_diario`,
 * ya sin canceladas): para la factura global a público en general. Igual que EstadoResultados.ventasPorDia.
 * [resumenes]: [{ id: '2026-11-06', metodos: { efectivo: { cent, tickets } } }].
 */
export function ventasPorDia(resumenes) {
    const filas = [];
    for (const r of resumenes || []) {
        for (const [metodo, v] of Object.entries(r.metodos || {})) {
            if (typeof v?.cent === 'number' && v.cent !== 0) filas.push({ dia: r.id, metodo, cent: v.cent, tickets: v.tickets || 0 });
        }
    }
    const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
    return filas.sort((a, b) => cmp(a.dia, b.dia) || cmp(a.metodo, b.metodo));
}

const pesos = (c) => (c ? (c / 100).toFixed(2) : '');
const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;

/**
 * Libro del mes en CSV para el contador o una hoja de cálculo: una fila por cobro, pago de la escuelita,
 * gasto y compra a proveedor (sin cancelados), la tienda por día y forma de pago (o del mes, si no hay
 * resúmenes diarios) y el costo de lo vendido. Las compras son mercancía (Tipo «Compra»): su costo
 * entra en «Costo de lo vendido» cuando se vende, así que no se suman a los egresos.
 * Igual que EstadoResultados.libroCsv en la app: pesos con punto decimal, separador coma, UTF-8 con BOM.
 * [pagosEscuela]: { alumnoId: pago }. [alumnos]: { alumnoId: nombre } (si se conoce).
 * [dias]: lo que regresa ventasPorDia. [compras]: las del mes (`pos_compras` con `mes`).
 * [cortesiasCostoCent]: costo de las cortesías del mes (renglón «Cortesías», tipo Costo).
 */
export function libroCsv({ mes, ventasPorMetodo = {}, dias = [], costoCent = 0, cortesiasCostoCent = 0, cobros = [], pagosEscuela = {}, gastos = [], compras = [], alumnos = {} }) {
    const filas = [];
    const fila = (fecha, tipo, concepto, detalle, metodo, ingreso, egreso, folio, rfc = '', folioFiscal = '') =>
        filas.push({ fecha, tipo, concepto, detalle, metodo, ingreso, egreso, folio, rfc, folioFiscal });
    if (dias.length) {
        dias.forEach(d => fila(d.dia, 'Ingreso', 'Tienda', `Ventas del día · ${plural(d.tickets, 'ticket', 'tickets')}`, etiquetaMetodo(d.metodo), d.cent, 0, ''));
    } else {
        Object.keys(ventasPorMetodo).sort().forEach(m => {
            if (ventasPorMetodo[m]) fila(mes, 'Ingreso', 'Tienda', 'Ventas del mes (resumen)', etiquetaMetodo(m), ventasPorMetodo[m], 0, '');
        });
    }
    if (costoCent) fila(mes, 'Costo', 'Costo de lo vendido', 'Tienda', '', 0, costoCent, '');
    if (cortesiasCostoCent > 0) fila(mes, 'Costo', 'Cortesías', 'Tienda · regalado a costo', '', 0, cortesiasCostoCent, '');
    cobros.filter(c => c.estado === 'ok').forEach(c => {
        const detalle = c.tipo === 'renta' ? `${c.cliente || ''} · renta ${c.rentaFecha || ''}`.trim()
            : c.tipo === 'padel' ? `${c.cliente || ''} · pádel ${c.rentaFecha || ''} ${horaYCanchaPadel(c.padelId)}`.trim()
            : `${c.equipo || ''} · ${c.torneoNombre || ''}`;
        fila(c.dia, 'Ingreso', CONCEPTOS[c.concepto] || c.concepto, detalle, etiquetaMetodo(c.metodo), c.montoCent, 0, (c.id || '').slice(0, 8).toUpperCase());
    });
    Object.entries(pagosEscuela).forEach(([alumnoId, p]) => {
        fila((p.fecha || '').slice(0, 10), 'Ingreso', 'Escuelita', `Cuota ${mes} · ${alumnos[alumnoId] || alumnoId.slice(0, 8)}`, etiquetaMetodo(p.metodo), p.montoCent, 0, '');
    });
    gastos.filter(g => g.estado === 'ok').forEach(g => {
        const detalle = [g.descripcion, g.personalNombre, g.periodo].filter(x => x && x.trim()).join(' · ');
        fila(g.dia, 'Egreso', CATEGORIAS_GASTO[g.categoria] || g.categoria, detalle, PAGOS_GASTO[g.pago] || g.pago, 0, g.montoCent,
            (g.id || '').slice(0, 8).toUpperCase(), g.rfc || '', g.folioFiscal || '');
    });
    compras.filter(c => c.estado !== 'cancelada').forEach(c => {
        const piezas = (c.items || []).reduce((t, i) => t + i.cantidad, 0);
        const saldo = Math.max(0, (c.totalCent || 0) - (c.pagadoCent || 0));
        const estado = saldo > 0 ? `debe $${pesos(saldo)}, vence ${c.vence || ''}`.trim() : 'pagada';
        fila(c.dia, 'Compra', 'Mercancía', `${c.proveedorNombre || ''} · ${plural(piezas, 'pieza', 'piezas')} · ${estado}`,
            c.credito ? 'Crédito' : 'Contado', 0, c.totalCent || 0, (c.id || '').slice(0, 8).toUpperCase(), c.proveedorRfc || '', c.folio || '');
    });
    const celda = (s) => (/[,"\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s);
    // Orden estable por fecha, como sortedBy en Kotlin
    filas.sort((a, b) => (a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : 0));
    return '﻿' + 'Fecha,Tipo,Concepto,Detalle,Forma de pago,Ingreso,Egreso,Folio,RFC,Folio fiscal\n'
        + filas.map(f => [f.fecha, f.tipo, f.concepto, f.detalle, f.metodo, pesos(f.ingreso), pesos(f.egreso), f.folio, f.rfc, f.folioFiscal].map(celda).join(',') + '\n').join('');
}
