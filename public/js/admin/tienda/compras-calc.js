// Compras a proveedores y cuentas por pagar: cálculos puros (sin Firebase), para la web y sus pruebas
// (scripts/compras.test.mjs). Los mismos cálculos están en data/Compras.kt de la app (ComprasCalc):
// si cambias uno, cambia el otro. Colecciones y flujo en POS.md → «Compras y proveedores».

export const PAGOS_PROVEEDOR = { transferencia: 'Transferencia', efectivo: 'Efectivo aparte', tarjeta: 'Tarjeta', caja: 'Del cajón' };

/** Días de crédito que se sugieren si el proveedor no tiene. */
export const DIAS_CREDITO_DEFAULT = 7;

/** RFC de México: 12 caracteres (empresa) o 13 (persona física). Vacío también se acepta. */
export const rfcValido = (rfc) => !rfc || /^[A-ZÑ&]{3,4}[0-9]{6}[A-Z0-9]{3}$/.test(rfc);

/** Pasos del formulario de proveedor (más de 5 campos): lo que se revisa va en el primero. Espejo: ComprasCalc.PASOS_PROVEEDOR. */
export const PASOS_PROVEEDOR = ['Proveedor', 'Contacto'];

/** Primer error del proveedor ('' si está bien); [dias] es el texto de días de crédito (vacío = contado). Espejo: ComprasCalc.errorProveedor. */
export function errorProveedor(nombre, rfc, dias) {
    const d = String(dias ?? '').trim() ? Number(String(dias).trim()) : 0;
    return !String(nombre ?? '').trim() ? 'Escribe el nombre del proveedor.'
        : !rfcValido(String(rfc ?? '').trim().toUpperCase()) ? 'El RFC no tiene el formato correcto (12 o 13 caracteres).'
        : !Number.isInteger(d) || d < 0 || d > 365 ? 'Los días de crédito deben ser un número entero entre 0 y 365.'
        : '';
}

/** Folio fiscal (UUID del CFDI): 36 caracteres, p. ej. 6F9619FF-8B86-D011-B42D-00C04FC964FF. Vacío también se acepta. */
export const folioFiscalValido = (uuid) => !uuid || /^[0-9A-F]{8}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{12}$/.test(uuid);

/** Pasos del formulario de gasto (más de 5 campos). Espejo: ComprasCalc.PASOS_GASTO. */
export const PASOS_GASTO = ['Gasto', 'Pago', 'Factura'];
/** En qué paso está cada campo del gasto. Espejo: ComprasCalc.pasoDeCampoGasto. */
export const pasoDeCampoGasto = (c) => (c === 'turno' ? 2 : c === 'rfc' || c === 'folioFiscal' ? 3 : 1);

/**
 * Primer error del gasto y el campo al que va ({ error: '', campo: '' } si está bien). Espejo: ComprasCalc.errorGasto.
 * Campos: monto, dia, persona, descripcion, turno, rfc, folioFiscal.
 */
export function errorGasto({ montoCent, fechaFutura, sueldo, hayPersona, descripcion, pagoCaja, hayTurno, rfc, folioFiscal }) {
    const r = (error, campo) => ({ error, campo });
    if (!(montoCent > 0)) return r('Escribe el monto.', 'monto');
    if (fechaFutura) return r('Elige una fecha que no sea futura.', 'dia');
    if (sueldo && !hayPersona) return r('Elige a quién se le paga el sueldo.', 'persona');
    if (!sueldo && !String(descripcion ?? '').trim()) return r('Escribe en qué se gastó.', 'descripcion');
    if (pagoCaja && !hayTurno) return r('Elige de qué caja (turno abierto) salió el dinero.', 'turno');
    if (!rfcValido(String(rfc ?? '').trim().toUpperCase())) return r('El RFC no tiene el formato correcto (12 o 13 caracteres).', 'rfc');
    if (!folioFiscalValido(String(folioFiscal ?? '').trim().toUpperCase())) return r('El folio fiscal debe tener 36 caracteres con guiones (está en la factura).', 'folioFiscal');
    return r('', '');
}

/** Total de los renglones [{ cantidad, costoCent }] en centavos. */
export const totalCompra = (items) => (items || []).reduce((t, i) => t + i.cantidad * i.costoCent, 0);

/** Piezas de la compra. */
export const piezasCompra = (items) => (items || []).reduce((t, i) => t + i.cantidad, 0);

/** Lo que falta pagar de una compra (0 si está cancelada). */
export const saldoCompra = (c) => (c.estado === 'cancelada' ? 0 : Math.max(0, (c.totalCent || 0) - (c.pagadoCent || 0)));

/** "2026-11-06" + n días → "2026-11-13" (sin depender de la zona horaria). */
export function sumarDiasIso(dia, n) {
    const [a, m, d] = dia.split('-').map(Number);
    const f = new Date(Date.UTC(a, m - 1, d + n));
    return f.toISOString().slice(0, 10);
}

/** Días que faltan para [vence] desde [hoy] (negativo = ya venció). */
export function diasParaVencer(vence, hoy) {
    const ms = (s) => { const [a, m, d] = s.split('-').map(Number); return Date.UTC(a, m - 1, d); };
    return Math.round((ms(vence) - ms(hoy)) / 86400000);
}

/** Fecha de vencimiento sugerida para una compra a crédito. */
export const venceSugerido = (dia, diasCredito) => sumarDiasIso(dia, diasCredito > 0 ? diasCredito : DIAS_CREDITO_DEFAULT);

/**
 * Revisa una compra antes de guardarla. Devuelve el mensaje de error o '' si está bien.
 * [c]: { proveedor, dia, hoy, items: [{ productoId, cantidad, costoCent }], credito, vence, pago, turno }
 */
export function errorCompra(c) {
    if (!c.proveedor) return 'Elige el proveedor.';
    if (!c.dia || c.dia > c.hoy) return 'Elige una fecha que no sea futura.';
    if (!c.items?.length) return 'Agrega al menos un producto.';
    for (const i of c.items) {
        if (!Number.isInteger(i.cantidad) || i.cantidad <= 0) return 'Cada producto necesita una cantidad entera mayor que cero.';
        if (!Number.isInteger(i.costoCent) || i.costoCent < 0) return 'Revisa el costo de cada producto.';
    }
    if (new Set(c.items.map(i => i.productoId)).size !== c.items.length) return 'Hay un producto repetido; junta las piezas en un solo renglón.';
    if (totalCompra(c.items) <= 0) return 'La compra no puede ser de $0.';
    if (c.credito) {
        if (!c.vence || c.vence < c.dia) return 'La fecha de pago no puede ser antes de la compra.';
    } else {
        if (!PAGOS_PROVEEDOR[c.pago]) return 'Elige cómo se pagó.';
        if (c.pago === 'caja' && !c.turno) return 'Elige de qué caja (turno abierto) salió el dinero.';
    }
    return '';
}

/** Pasos del formulario de compra (más de 5 campos). Espejo: ComprasCalc.PASOS_COMPRA. */
export const PASOS_COMPRA = ['Proveedor', 'Productos', 'Pago'];
/** Campos de la compra a los que va un error (ver campos.js). */
export const CAMPOS_COMPRA = ['proveedor', 'dia', 'productos', 'vence', 'turno', 'pago'];
/** En qué paso está cada campo de la compra. Espejo: ComprasCalc.pasoDeCampoCompra. */
export const pasoDeCampoCompra = (c) => (c === 'productos' ? 2 : c === 'vence' || c === 'turno' || c === 'pago' ? 3 : 1);

/** Revisa un abono a una compra a crédito. '' si está bien. */
export function errorAbono(compra, montoCent, pago, turno) {
    if (compra.estado !== 'pendiente') return 'Esta compra ya no tiene saldo.';
    if (!Number.isInteger(montoCent) || montoCent <= 0) return 'Escribe el monto.';
    if (montoCent > saldoCompra(compra)) return 'El abono es mayor que lo que se debe.';
    if (!PAGOS_PROVEEDOR[pago]) return 'Elige cómo se pagó.';
    if (pago === 'caja' && !turno) return 'Elige de qué caja (turno abierto) salió el dinero.';
    return '';
}

/** Estado de la compra después de que lo pagado queda en [pagadoCent]. */
export const estadoConPagado = (totalCent, pagadoCent) => (pagadoCent >= totalCent ? 'pagada' : 'pendiente');

/**
 * Cuentas por pagar a partir de las compras pendientes: total, vencido, lo que vence en 7 días
 * y el saldo de cada proveedor (de mayor a menor). Las compras, de la que vence primero a la última.
 */
export function cuentasPorPagar(compras, hoy) {
    const pendientes = (compras || []).filter(c => c.estado === 'pendiente' && saldoCompra(c) > 0)
        .map(c => ({ ...c, saldoCent: saldoCompra(c), dias: c.vence ? diasParaVencer(c.vence, hoy) : 0 }))
        .sort((a, b) => (a.vence || '').localeCompare(b.vence || '') || (a.dia || '').localeCompare(b.dia || ''));
    const porProv = {};
    let total = 0, vencido = 0, semana = 0;
    for (const c of pendientes) {
        total += c.saldoCent;
        if (c.dias < 0) vencido += c.saldoCent;
        else if (c.dias <= 7) semana += c.saldoCent;
        const p = (porProv[c.proveedorId] ??= { proveedorId: c.proveedorId, nombre: c.proveedorNombre, saldoCent: 0, vencidoCent: 0, compras: 0 });
        p.saldoCent += c.saldoCent; p.compras++;
        if (c.dias < 0) p.vencidoCent += c.saldoCent;
    }
    return {
        totalCent: total, vencidoCent: vencido, semanaCent: semana, compras: pendientes,
        porProveedor: Object.values(porProv).sort((a, b) => b.saldoCent - a.saldoCent),
    };
}

/** Totales de las compras de un periodo (sin canceladas): comprado, pagado de contado y a crédito. */
export function resumenCompras(compras) {
    const ok = (compras || []).filter(c => c.estado !== 'cancelada');
    return {
        compras: ok.length,
        totalCent: ok.reduce((t, c) => t + c.totalCent, 0),
        creditoCent: ok.filter(c => c.credito).reduce((t, c) => t + c.totalCent, 0),
        piezas: ok.reduce((t, c) => t + piezasCompra(c.items), 0),
    };
}

/** Pagos a proveedores que salieron del cajón (y siguen válidos): se restan en el corte. */
export const pagosDelCajon = (pagos) => (pagos || []).filter(p => p.estado === 'ok' && p.pago === 'caja');
