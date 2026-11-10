// Recalculo de los resúmenes del POS a partir de las ventas (funciones puras, sin Firebase).
// Usa `deltasVenta` de la web (public/js/admin/tienda/resumen.js), que es el mismo cálculo que hace
// la app al cobrar y al cancelar (data/Pos.kt · ResumenPos). Así hay una sola fórmula en JS.
import { deltasVenta, sumarResumenes } from '../public/js/admin/tienda/resumen.js';

/** Campos de un resumen que no son contadores y no se comparan. */
const NO_CONTADORES = new Set(['ultimaVenta']);

/**
 * Lo que deberían tener los resúmenes de las ventas dadas, agrupados por `dia` (diario) o por `mes`
 * (mensual). Una venta cancelada sumó y luego restó lo mismo (queda en cero) y además contó en
 * `cancelaciones`, igual que hace `cancelarVenta`.
 * @returns {Map<string, object>} id del resumen → contadores esperados
 */
export function resumenesEsperados(ventas, mensual) {
    const grupos = new Map();
    for (const v of ventas) {
        const id = mensual ? v.mes : v.dia;
        const partes = grupos.get(id) ?? [];
        partes.push(deltasVenta(v, 1, mensual));
        if (v.estado === 'cancelada') {
            partes.push(deltasVenta(v, -1, mensual));
            partes.push({ cancelaciones: { tickets: 1, cent: v.totalCent } });
        }
        grupos.set(id, partes);
    }
    const res = new Map();
    for (const [id, partes] of grupos) res.set(id, sumarResumenes(partes));
    return res;
}

/** Aplana los contadores numéricos: { metodos: { efectivo: { cent: 5 } } } → { 'metodos.efectivo.cent': 5 }. */
export function contadores(obj, prefijo = '', out = {}) {
    for (const [k, v] of Object.entries(obj || {})) {
        if (!prefijo && NO_CONTADORES.has(k)) continue;
        const ruta = prefijo ? `${prefijo}.${k}` : k;
        if (typeof v === 'number') out[ruta] = v;
        else if (v && typeof v === 'object' && !Array.isArray(v) && typeof v.toDate !== 'function') contadores(v, ruta, out);
    }
    return out;
}

/**
 * Contadores que no cuadran entre lo guardado y lo esperado. Un contador que falta vale 0.
 * @returns {{ campo: string, guardado: number, esperado: number }[]}
 */
export function diferencias(guardado, esperado) {
    const a = contadores(guardado), b = contadores(esperado);
    const campos = new Set([...Object.keys(a), ...Object.keys(b)]);
    return [...campos].sort()
        .map(campo => ({ campo, guardado: a[campo] ?? 0, esperado: b[campo] ?? 0 }))
        .filter(d => d.guardado !== d.esperado);
}

/**
 * Documento corregido: los contadores esperados más los campos que no son contadores del guardado
 * (`ultimaVenta`), para que la caja pueda seguir sumando tickets.
 */
export function resumenCorregido(guardado, esperado) {
    const doc = structuredClone(esperado);
    for (const k of NO_CONTADORES) if (guardado && k in guardado) doc[k] = guardado[k];
    if (doc.numTickets === undefined) doc.numTickets = 0;
    return doc;
}

const dos = (n) => String(n).padStart(2, '0');

/** Amplía [desde, hasta] (días "YYYY-MM-DD") a meses completos, para poder revisar los resúmenes mensuales. */
export function rangoMesesCompletos(desde, hasta) {
    const [y, m] = hasta.split('-').map(Number);
    const ultimo = new Date(Date.UTC(y, m, 0)).getUTCDate();
    return { desde: `${desde.slice(0, 7)}-01`, hasta: `${hasta.slice(0, 7)}-${dos(ultimo)}` };
}
