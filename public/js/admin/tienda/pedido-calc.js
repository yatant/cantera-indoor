// Pedido sugerido al proveedor (Tienda → Compras): cuánto comprar de cada producto según lo que se vende.
// Funciones puras, espejo de data/PedidoSugerido.kt de la app (pruebas: scripts/pedido.test.mjs ↔ PedidoSugeridoTest.kt).
//
// Cuesta 2 lecturas: los resúmenes mensuales del mes pasado y del actual (`productos.{id}.unidades`).
// Los productos, las compras y los proveedores ya los tiene la pantalla de Compras.
import { existenciaTotal } from './puntos-calc.js';

/** Días de venta que debe aguantar lo que se compra, si el admin no pone otro número. */
export const DIAS_COBERTURA_DEFAULT = 14;
export const MAX_DIAS_COBERTURA = 90;

const dos = (n) => String(n).padStart(2, '0');

/** Mes anterior a "2026-11" → "2026-10". */
export function mesAnterior(mes) {
    const [a, m] = mes.split('-').map(Number);
    return m === 1 ? `${a - 1}-12` : `${a}-${dos(m - 1)}`;
}

/** Días que tiene el mes "2026-02" → 28. */
export const diasDelMes = (mes) => { const [a, m] = mes.split('-').map(Number); return new Date(Date.UTC(a, m, 0)).getUTCDate(); };

/** Meses que se leen para el pedido del día [hoy] ("2026-11-13"): el anterior y el actual. */
export const mesesPedido = (hoy) => [mesAnterior(hoy.slice(0, 7)), hoy.slice(0, 7)];

/**
 * Piezas vendidas por producto y días de venta que cubren los [resumenes] mensuales leídos
 * (`[{ id: '2026-10', productos: { id: { unidades } } }]`). El mes de [hoy] cuenta solo hasta hoy;
 * un mes sin resumen (tienda nueva) no cuenta días.
 */
export function ventasParaPedido(resumenes, hoy) {
    const mesHoy = hoy.slice(0, 7);
    const unidades = {};
    let dias = 0;
    for (const r of resumenes || []) {
        if (!r?.id) continue;
        dias += r.id === mesHoy ? Number(hoy.slice(8, 10)) : diasDelMes(r.id);
        for (const [id, p] of Object.entries(r.productos || {})) {
            const u = Number(p?.unidades) || 0;
            if (u > 0) unidades[id] = (unidades[id] || 0) + u;
        }
    }
    return { unidades, dias };
}

/** Proveedor de la compra más reciente de cada producto (sin canceladas): `{ productoId: proveedorId }`. */
export function ultimoProveedorPorProducto(compras) {
    const r = {};
    [...(compras || [])].filter(c => c.estado !== 'cancelada' && c.proveedorId)
        .sort((a, b) => (a.fechaLocal || a.dia || '').localeCompare(b.fechaLocal || b.dia || ''))
        .forEach(c => (c.items || []).forEach(i => { r[i.productoId] = c.proveedorId; }));
    return r;
}

/**
 * Lo que conviene comprar. Para cada producto activo:
 *   objetivo = piezas que se venden en [diasCobertura] días (redondeado hacia arriba) + stock mínimo de cada punto
 *   sugerido = objetivo − existencias de todos los puntos (si es positivo)
 * [productos]: catálogo; [unidades]/[dias]: de ventasParaPedido; [numPuntos]: puntos de venta activos;
 * [ultimoProveedor]: de ultimoProveedorPorProducto; [proveedorId]: el elegido (sus productos van primero).
 * Orden: los del proveedor elegido, luego los que se acaban antes, luego por nombre.
 */
export function pedidoSugerido({ productos, unidades = {}, dias = 0, diasCobertura = DIAS_COBERTURA_DEFAULT, numPuntos = 1, ultimoProveedor = {}, proveedorId = '' }) {
    const d = Math.floor(Number(diasCobertura)) || 0;
    const cobertura = d <= 0 ? DIAS_COBERTURA_DEFAULT : Math.min(MAX_DIAS_COBERTURA, d);
    const puntos = Math.max(1, numPuntos);
    const lista = [];
    for (const p of productos || []) {
        if (p.activo === false) continue;
        const vendidas = unidades[p.id] || 0;
        const stock = existenciaTotal(p);
        const minimo = (p.stockMinimo || 0) * puntos;
        // Entero hacia arriba sin decimales: igual en Kotlin y en JS
        const paraCobertura = dias > 0 ? Math.floor((vendidas * cobertura + dias - 1) / dias) : 0;
        const cantidad = paraCobertura + minimo - stock;
        if (cantidad <= 0) continue;
        lista.push({
            productoId: p.id, nombre: p.nombre, stock, minimo, vendidas,
            /** Piezas por día en décimas (12 = 1.2 al día). */
            porDiaDecimas: dias > 0 ? Math.round((vendidas * 10) / dias) : 0,
            /** Días que alcanza lo que hay; null si no se vende. */
            alcanzaDias: vendidas > 0 ? Math.floor((Math.max(0, stock) * dias) / vendidas) : null,
            cantidad, costoCent: p.costoCent || 0, subtotalCent: cantidad * (p.costoCent || 0),
            proveedorId: ultimoProveedor[p.id] || '',
            delProveedor: !!proveedorId && ultimoProveedor[p.id] === proveedorId,
        });
    }
    const alcanza = (x) => (x.alcanzaDias == null ? Number.MAX_SAFE_INTEGER : x.alcanzaDias);
    return lista.sort((a, b) => Number(b.delProveedor) - Number(a.delProveedor) || alcanza(a) - alcanza(b) || a.nombre.localeCompare(b.nombre, 'es'));
}

/** Un renglón que no llega a [DIAS_URGENTE] días con lo que hay se marca en rojo (se acaba esta semana). */
export const DIAS_URGENTE = 7;
export const esUrgente = (r) => r?.alcanzaDias != null && r.alcanzaDias < DIAS_URGENTE;
/** Cuántos renglones se acaban antes de una semana. */
export const cuantosUrgentes = (renglones) => (renglones || []).filter(esUrgente).length;

/** Total en centavos de los renglones elegidos. */
export const totalPedido = (renglones) => (renglones || []).reduce((t, r) => t + r.cantidad * r.costoCent, 0);
