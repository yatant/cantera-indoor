// Promociones y descuentos de la caja: funciones puras, sin Firebase. Espejo de data/Promociones.kt en la app
// (mismos casos en scripts/promociones.test.mjs y PromocionesTest.kt): si cambias uno, cambia el otro.
// Ver POS.md → «Promociones y descuentos».
//
// - Promoción (la crea el admin en Catálogo): se aplica sola en la caja, por renglón. Si a un producto le tocan
//   varias, se usa la que más descuenta; no se suman.
// - Descuento manual (lo autoriza un admin con su PIN): sobre lo que queda después de las promociones. Se reparte
//   entre los renglones para que cuadren los totales por producto y categoría.
// El precio de lista no cambia: lo que se descuenta va aparte en `descuentoCent` de cada renglón de la venta.

export const MAX_PROMOCIONES = 50;
export const TIPOS_PROMOCION = { nxm: 'Lleva y paga', porcentaje: 'Porcentaje' };
export const APLICA_PROMOCION = { todo: 'Todo', categoria: 'Categoría', producto: 'Producto' };
const DIAS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];

const entero = (v) => (typeof v === 'number' && Number.isInteger(v) ? v : /^\s*\d+\s*$/.test(String(v ?? '')) ? Number(v) : null);

/** Documento de `pos_config/promociones.lista` → promoción completa (lo que falte toma su valor normal). */
export const promocionDe = (d) => ({
    id: String(d?.id || ''), nombre: String(d?.nombre || ''), tipo: d?.tipo === 'porcentaje' ? 'porcentaje' : 'nxm',
    lleva: entero(d?.lleva) ?? 0, paga: entero(d?.paga) ?? 0, porcentaje: entero(d?.porcentaje) ?? 0,
    aplica: APLICA_PROMOCION[d?.aplica] ? d.aplica : 'todo', valor: String(d?.valor || ''),
    dias: (Array.isArray(d?.dias) ? d.dias : []).filter(x => Number.isInteger(x) && x >= 0 && x <= 6), activo: d?.activo !== false,
});

/** Error de la promoción; '' si está bien. Una promoción con error nunca se aplica en la caja. */
export function errorPromocion(p) {
    const lleva = entero(p.lleva), paga = entero(p.paga), pct = entero(p.porcentaje);
    if (!String(p.nombre || '').trim()) return 'Escribe el nombre de la promoción.';
    if (p.tipo === 'porcentaje') {
        if (pct == null || pct < 1 || pct > 100) return 'El porcentaje va de 1 a 100.';
    } else {
        if (lleva == null || lleva < 2 || lleva > 20) return 'Las piezas que lleva van de 2 a 20.';
        if (paga == null || paga < 1 || paga >= lleva) return 'Las piezas que paga deben ser menos que las que lleva.';
    }
    if (p.aplica === 'categoria' && !p.valor) return 'Elige la categoría.';
    if (p.aplica === 'producto' && !p.valor) return 'Elige el producto.';
    return '';
}

/** "2×1 · Bebidas · Vie, Sáb". [nombreProducto] cuando aplica a un producto. */
export function describirPromocion(p, nombreProducto = '') {
    const que = p.tipo === 'porcentaje' ? `${p.porcentaje} %` : `${p.lleva}×${p.paga}`;
    const donde = p.aplica === 'categoria' ? p.valor : p.aplica === 'producto' ? (nombreProducto || 'Un producto') : 'Toda la tienda';
    const dias = !p.dias.length || p.dias.length === 7 ? 'Todos los días' : [...p.dias].sort((a, b) => a - b).map(d => DIAS[d]).join(', ');
    return `${que} · ${donde} · ${dias}`;
}

/** Porcentaje de [cent], al medio peso más cercano (en la caja no hay monedas de 10 ni 20 centavos). Nunca más que [cent]. */
export const porcentajeDe = (cent, pct) => Math.min(cent, Math.floor((cent * pct + 2500) / 5000) * 50);

/** true si [p] vale para [producto] el día [diaSemana] (0 = domingo). */
export const promocionAplica = (p, producto, diaSemana) => p.activo && !errorPromocion(p) && (!p.dias.length || p.dias.includes(diaSemana))
    && (p.aplica === 'todo' || (p.aplica === 'categoria' ? p.valor === producto.categoria : p.valor === producto.id));

/** Lo que [p] descuenta de [cantidad] piezas a [precioCent]. */
export const descuentoPromocion = (p, precioCent, cantidad) => (p.tipo === 'porcentaje'
    ? porcentajeDe(precioCent * cantidad, p.porcentaje)
    : Math.floor(cantidad / p.lleva) * (p.lleva - p.paga) * precioCent);

/** Error del descuento manual ({ tipo: 'porcentaje' | 'monto', valor }: % entero o centavos) sobre [baseCent]; '' si está bien. */
export function errorDescuento(tipo, valor, baseCent) {
    if (tipo === 'porcentaje') { if (valor == null || valor < 1 || valor > 99) return 'El descuento va de 1 a 99 %.'; }
    else if (valor == null || valor < 1) return 'Escribe de cuánto es el descuento.';
    const cent = centDescuento({ tipo, valor }, baseCent);
    if (cent < 1) return 'El descuento es muy chico para este ticket.';
    if (cent >= baseCent) return 'El descuento debe ser menor que el total. Para no cobrar nada usa Cortesía.';
    return '';
}
const centDescuento = (d, baseCent) => (d.tipo === 'porcentaje' ? porcentajeDe(baseCent, d.valor) : Math.min(d.valor, baseCent));

/**
 * Cuenta del ticket. [carrito]: [{ producto: { id, categoria, precioCent… }, cantidad }]; [manual]: descuento
 * autorizado ({ tipo, valor }) o null. Regresa los renglones con `promo` (nombre), `promoCent` y `descuentoCent`
 * (promoción + su parte del manual) y los totales: subtotal − promociones − manual = total.
 */
export function calcularCuenta(carrito, promociones, diaSemana, manual = null) {
    const lineas = carrito.map(x => {
        let promo = '', promoCent = 0;
        for (const p of promociones || []) {
            if (!promocionAplica(p, x.producto, diaSemana)) continue;
            const c = descuentoPromocion(p, x.producto.precioCent, x.cantidad);
            if (c > promoCent) { promo = p.nombre.trim(); promoCent = c; }
        }
        return { ...x, promo, promoCent, descuentoCent: promoCent, subtotalCent: x.producto.precioCent * x.cantidad };
    });
    const subtotalCent = lineas.reduce((t, l) => t + l.subtotalCent, 0);
    const promosCent = lineas.reduce((t, l) => t + l.promoCent, 0);
    const base = subtotalCent - promosCent;
    const manualCent = manual && base > 0 ? centDescuento(manual, base) : 0;
    // Reparto proporcional: cada renglón toma la diferencia del acumulado, así la suma da exacta
    let neto = 0, repartido = 0;
    for (const l of lineas) {
        neto += l.subtotalCent - l.promoCent;
        const hasta = manualCent ? Math.floor((manualCent * neto) / base) : 0;
        l.descuentoCent += hasta - repartido;
        repartido = hasta;
    }
    return { lineas, subtotalCent, promosCent, manualCent, totalCent: base - manualCent };
}

/** Renglones de la venta (`pos_ventas.items`). Sin descuento no llevan los campos nuevos. */
export const itemsDeCuenta = (cuenta) => cuenta.lineas.map(l => ({
    productoId: l.producto.id, nombre: l.producto.nombre, categoria: l.producto.categoria, cantidad: l.cantidad,
    precioCent: l.producto.precioCent, costoCent: l.producto.costoCent || 0,
    ...(l.descuentoCent > 0 ? { descuentoCent: l.descuentoCent } : {}),
    ...(l.promoCent > 0 ? { promoCent: l.promoCent, promo: l.promo } : {}),
}));

/** Texto para la bitácora: "-$30.00 (10 %) en un ticket de $300.00 · autorizó Antonio · Motivo: …". */
export function detalleDescuento(manualCent, manual, baseCent, autorizoNombre, motivo, dinero) {
    const m = (motivo || '').trim();
    return `-${dinero(manualCent)}${manual.tipo === 'porcentaje' ? ` (${manual.valor} %)` : ''} en un ticket de ${dinero(baseCent)} · autorizó ${autorizoNombre}${m ? ' · Motivo: ' + m : ''}`;
}
