// Estado de resultados del mes: cálculos puros (sin Firebase), para la web y sus pruebas
// (scripts/resultados.test.mjs). Los mismos cálculos están en domain/EstadoResultados.kt de la app:
// si cambias uno, cambia el otro. Ver COBROS.md → «Estado de resultados».

import { METODOS, CATEGORIAS_GASTO, PAGOS_GASTO } from './resumen.js';

const CONCEPTOS = { inscripcion: 'Inscripción', arbitraje: 'Arbitraje', abono: 'Abono', renta: 'Renta de cancha' };
const etiquetaMetodo = (m) => METODOS[m] || m;
const deMayorAMenor = (mapa) => Object.entries(mapa).sort((a, b) => b[1] - a[1]);

/**
 * [ventasCent], [costoCent] y [ventasPorMetodo] ({ efectivo: cent, … }): del resumen mensual del POS (ya sin canceladas).
 * [cobros]: los del mes (`cobros` con `mes`). [pagosEscuela]: lista de pagos de `escuela_pagos/{mes}`. [gastos]: los del mes.
 */
export function estadoResultados({ ventasCent = 0, costoCent = 0, cobros = [], pagosEscuela = [], gastos = [], ventasPorMetodo = {} }) {
    const ok = cobros.filter(c => c.estado === 'ok');
    const suma = (...conceptos) => ok.filter(c => conceptos.includes(c.concepto)).reduce((t, c) => t + c.montoCent, 0);
    const ingresos = [
        { etiqueta: 'Tienda', cent: ventasCent },
        { etiqueta: 'Inscripciones', cent: suma('inscripcion') },
        { etiqueta: 'Arbitrajes y abonos', cent: suma('arbitraje', 'abono') },
        { etiqueta: 'Rentas de cancha', cent: suma('renta') },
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
    const utilidadCent = ingresosCent - costoCent - gastosCent;
    return {
        ingresos,
        costoVentasCent: costoCent,
        gastos: deMayorAMenor(porCat).map(([id, cent]) => ({ id, etiqueta: CATEGORIAS_GASTO[id] || id, cent })),
        entradasPorMetodo: deMayorAMenor(entradas).map(([etiqueta, cent]) => ({ etiqueta, cent })),
        salidasPorMetodo: deMayorAMenor(salidas).map(([etiqueta, cent]) => ({ etiqueta, cent })),
        ingresosCent,
        gastosCent,
        utilidadBrutaCent: ingresosCent - costoCent,
        utilidadCent,
        /** Margen sobre los ingresos, en porcentaje; null si no hubo ingresos. */
        margenPct: ingresosCent > 0 ? utilidadCent * 100 / ingresosCent : null,
    };
}

/**
 * Libro del mes en CSV para el contador o una hoja de cálculo: una fila por cobro, pago de la escuelita
 * y gasto (sin cancelados), más la tienda resumida por forma de pago y su costo. Igual que
 * EstadoResultados.libroCsv en la app: pesos con punto decimal, separador coma, UTF-8 con BOM.
 * [pagosEscuela]: { alumnoId: pago }. [alumnos]: { alumnoId: nombre } (si se conoce).
 */
export function libroCsv({ mes, ventasPorMetodo = {}, costoCent = 0, cobros = [], pagosEscuela = {}, gastos = [], alumnos = {} }) {
    const filas = [];
    const fila = (fecha, tipo, concepto, detalle, metodo, ingreso, egreso, folio) => filas.push({ fecha, tipo, concepto, detalle, metodo, ingreso, egreso, folio });
    Object.keys(ventasPorMetodo).sort().forEach(m => {
        if (ventasPorMetodo[m]) fila(mes, 'Ingreso', 'Tienda', 'Ventas del mes (resumen)', etiquetaMetodo(m), ventasPorMetodo[m], 0, '');
    });
    if (costoCent) fila(mes, 'Costo', 'Costo de lo vendido', 'Tienda', '', 0, costoCent, '');
    cobros.filter(c => c.estado === 'ok').forEach(c => {
        const detalle = c.tipo === 'renta' ? `${c.cliente || ''} · renta ${c.rentaFecha || ''}`.trim() : `${c.equipo || ''} · ${c.torneoNombre || ''}`;
        fila(c.dia, 'Ingreso', CONCEPTOS[c.concepto] || c.concepto, detalle, etiquetaMetodo(c.metodo), c.montoCent, 0, (c.id || '').slice(0, 8).toUpperCase());
    });
    Object.entries(pagosEscuela).forEach(([alumnoId, p]) => {
        fila((p.fecha || '').slice(0, 10), 'Ingreso', 'Escuelita', `Cuota ${mes} · ${alumnos[alumnoId] || alumnoId.slice(0, 8)}`, etiquetaMetodo(p.metodo), p.montoCent, 0, '');
    });
    gastos.filter(g => g.estado === 'ok').forEach(g => {
        const detalle = [g.descripcion, g.personalNombre, g.periodo].filter(x => x && x.trim()).join(' · ');
        fila(g.dia, 'Egreso', CATEGORIAS_GASTO[g.categoria] || g.categoria, detalle, PAGOS_GASTO[g.pago] || g.pago, 0, g.montoCent, (g.id || '').slice(0, 8).toUpperCase());
    });
    const pesos = (c) => (c ? (c / 100).toFixed(2) : '');
    const celda = (s) => (/[,"\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s);
    // Orden estable por fecha, como sortedBy en Kotlin
    filas.sort((a, b) => (a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : 0));
    return '﻿' + 'Fecha,Tipo,Concepto,Detalle,Forma de pago,Ingreso,Egreso,Folio\n'
        + filas.map(f => [f.fecha, f.tipo, f.concepto, f.detalle, f.metodo, pesos(f.ingreso), pesos(f.egreso), f.folio].map(celda).join(',') + '\n').join('');
}
