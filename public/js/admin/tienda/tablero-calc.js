// Tablero del dueño (Tienda → Dinero → Tablero): cálculos puros (sin Firebase). Espejo de domain/Tablero.kt
// en la app; mismos casos de prueba en scripts/tablero.test.mjs y TableroTest.kt. Ver COBROS.md → «Tablero».
//
// Junta en una pantalla lo que está repartido entre Resultados, Estadísticas y Cobros: cuánto entró en el
// mes y de dónde, cómo va contra el mes anterior al mismo día, la proyección al cierre, lo de hoy y los
// productos que más ganancia dejan. Reusa estadoResultados para que las fuentes digan lo mismo que Resultados.

import { estadoResultados } from './resultados-calc.js';

const dosDigitos = (n) => String(n).padStart(2, '0');

/** Días que tiene un mes "2026-11" (30). */
export function diasDelMes(mes) {
    const [a, m] = mes.split('-').map(Number);
    return new Date(Date.UTC(a, m, 0)).getUTCDate();
}

/**
 * Hasta qué día del mes se compara: hoy si es el mes en curso, el último día si ya pasó, 0 si es futuro.
 * [hoy]: "2026-11-19".
 */
export function diaDeCorte(mes, hoy) {
    const mesHoy = hoy.slice(0, 7);
    if (mes < mesHoy) return diasDelMes(mes);
    if (mes > mesHoy) return 0;
    return Number(hoy.slice(8, 10));
}

/**
 * Ingresos por fuente de un mes contando solo hasta el día [dia] (inclusive). Mismas etiquetas que Resultados.
 * [ventasPorDia]: { "06": cent } (`pos_resumen_mensual.dias.{dd}.cent`). [cobros]: los del mes.
 * [pagosEscuela]: lista de pagos de `escuela_pagos/{mes}` (con `fecha`; una cuota pagada antes del mes cuenta).
 */
export function ingresosHastaDia({ mes, dia, ventasPorDia = {}, cobros = [], pagosEscuela = [] }) {
    const tope = `${mes}-${dosDigitos(dia)}`;
    const ventasCent = Object.entries(ventasPorDia).filter(([d]) => Number(d) <= dia).reduce((t, [, c]) => t + (c || 0), 0);
    return estadoResultados({
        ventasCent,
        cobros: cobros.filter(c => (c.dia || '') <= tope),
        pagosEscuela: pagosEscuela.filter(p => (p.fecha || '').slice(0, 10) <= tope),
    }).ingresos;
}

/** Cambio en porcentaje de [antes] a [ahora]; null si antes era 0. */
export const variacionPct = (ahora, antes) => (antes > 0 ? (ahora - antes) * 100 / antes : null);

/**
 * Productos de la tienda que más ganancia dejaron en el mes (venta − costo), de mayor a menor.
 * [productos]: `pos_resumen_mensual.productos` ({ id: { nombre, unidades, cent, costoCent } }).
 */
export function topProductosPorGanancia(productos, n = 5) {
    return Object.entries(productos || {})
        .map(([id, p]) => ({ id, nombre: p?.nombre || id, unidades: p?.unidades || 0, ventaCent: p?.cent || 0, gananciaCent: (p?.cent || 0) - (p?.costoCent || 0) }))
        .filter(p => p.unidades > 0 && p.ventaCent > 0)
        .map(p => ({ ...p, margenPct: p.gananciaCent * 100 / p.ventaCent }))
        .sort((a, b) => b.gananciaCent - a.gananciaCent || a.nombre.localeCompare(b.nombre))
        .slice(0, n);
}

/**
 * Tablero de un mes. [actual] y [anterior]: { mes, ventasCent, costoCent, ventasPorMetodo, ventasPorDia, productos,
 * cobros, pagosEscuela (lista), gastos }. Del mes anterior no hacen falta costo, gastos ni productos.
 * [hoy]: "2026-11-19".
 */
export function tablero({ actual, anterior, hoy }) {
    const res = estadoResultados(actual);
    const dias = diasDelMes(actual.mes);
    const corte = diaDeCorte(actual.mes, hoy);
    const enCurso = actual.mes === hoy.slice(0, 7);
    // El mes anterior se corta en el mismo día (si el anterior es más corto, en su último día)
    const corteAnterior = Math.min(corte, diasDelMes(anterior.mes));
    const ahoraPorFuente = ingresosHastaDia({ ...actual, dia: corte });
    const antesPorFuente = ingresosHastaDia({ ...anterior, dia: corteAnterior });
    const antesMismoDia = antesPorFuente.reduce((t, i) => t + i.cent, 0);
    const ahoraMismoDia = ahoraPorFuente.reduce((t, i) => t + i.cent, 0);
    const anteriorCompleto = estadoResultados({ ...anterior, costoCent: 0, cortesiasCostoCent: 0, gastos: [] }).ingresosCent;
    const hoyDia = enCurso ? corte : null;
    const hoyPorFuente = hoyDia ? ingresosHoy(actual, hoyDia) : null;
    return {
        mes: actual.mes,
        enCurso,
        diaCorte: corte,
        diasDelMes: dias,
        ingresosCent: res.ingresosCent,
        utilidadCent: res.utilidadCent,
        margenPct: res.margenPct,
        gastosCent: res.gastosCent,
        /** Ingresos hasta el día de corte, contra el mes anterior al mismo día. */
        mismoDiaCent: ahoraMismoDia,
        anteriorMismoDiaCent: antesMismoDia,
        variacionPct: variacionPct(ahoraMismoDia, antesMismoDia),
        anteriorCompletoCent: anteriorCompleto,
        /** Promedio por día transcurrido y, en el mes en curso, a cuánto llegaría el mes a ese ritmo. */
        promedioDiarioCent: corte > 0 ? Math.round(ahoraMismoDia / corte) : 0,
        proyeccionCent: enCurso && corte > 0 ? Math.round(ahoraMismoDia / corte * dias) : null,
        fuentes: ahoraPorFuente.map((f, i) => ({
            etiqueta: f.etiqueta, cent: res.ingresos[i].cent, mismoDiaCent: f.cent, anteriorMismoDiaCent: antesPorFuente[i].cent,
            variacionPct: variacionPct(f.cent, antesPorFuente[i].cent),
        })),
        /** Lo que entró hoy (solo en el mes en curso). */
        hoyCent: hoyPorFuente ? hoyPorFuente.reduce((t, i) => t + i.cent, 0) : null,
        hoyPorFuente: hoyPorFuente ? hoyPorFuente.filter(i => i.cent !== 0) : [],
        topProductos: topProductosPorGanancia(actual.productos),
    };
}

/** Ingresos por fuente solo del día [dia] (lo de hoy). */
function ingresosHoy(actual, dia) {
    const hasta = ingresosHastaDia({ ...actual, dia });
    const antes = dia > 1 ? ingresosHastaDia({ ...actual, dia: dia - 1 }) : hasta.map(i => ({ ...i, cent: 0 }));
    return hasta.map((i, k) => ({ etiqueta: i.etiqueta, cent: i.cent - antes[k].cent }));
}
