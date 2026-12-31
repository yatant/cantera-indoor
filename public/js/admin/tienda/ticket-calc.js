// Ticket de venta para la impresora térmica. Lógica espejo de CanteraAndroid/…/data/Ticket.kt
// (mismos casos en scripts/ticket.test.mjs y TicketTest.kt): si cambias uno, cambia el otro.
// La app manda estos renglones en ESC/POS por Bluetooth; la web los imprime como HTML (ticket-imprimir.js).
import { dinero, METODOS } from './resumen.js';

export const NEGOCIO = 'LA CANTERA INDOOR';
export const GRACIAS = '¡Gracias por tu compra!';

/** Papel de 80 mm = 48 columnas; de 58 mm = 32 (letra normal, fuente A). */
export const columnas = (anchoMm) => (anchoMm <= 58 ? 32 : 48);

export const folio = (ventaId) => String(ventaId || '').slice(-6).toUpperCase();

/** "2026-11-16T18:05:00" → "16/11/2026 18:05". */
export function fecha(fechaLocal) {
    if (!fechaLocal || fechaLocal.length < 16) return fechaLocal || '';
    const [a, m, d] = fechaLocal.slice(0, 10).split('-');
    return `${d}/${m}/${a} ${fechaLocal.slice(11, 16)}`;
}

const linea = (texto, o = {}) => ({ texto, centrado: !!o.centrado, negrita: !!o.negrita, grande: !!o.grande });
/** Nombre del negocio: en grande si cabe (en 58 mm no cabe al doble de ancho). */
const encabezado = (cols) => linea(NEGOCIO, { centrado: true, negrita: true, grande: NEGOCIO.length * 2 <= cols });

/** Parte [texto] en renglones de máximo [cols], por palabras (corta las que no caben). */
export function envolver(texto, cols) {
    const renglones = [];
    let actual = '';
    for (let p of String(texto).trim().split(/\s+/).filter(Boolean)) {
        while (p.length > cols) {
            if (actual) { renglones.push(actual); actual = ''; }
            renglones.push(p.slice(0, cols)); p = p.slice(cols);
        }
        if (!actual) actual = p;
        else if (actual.length + 1 + p.length <= cols) actual += ' ' + p;
        else { renglones.push(actual); actual = p; }
    }
    if (actual || !renglones.length) renglones.push(actual);
    return renglones;
}

/** [izq] a la izquierda y [der] a la derecha en [cols]. Si no caben, [izq] se parte y [der] va en el primero. */
export function renglon(izq, der, cols) {
    const espacio = cols - der.length - 1;
    if (izq.length <= espacio) return [izq + ' '.repeat(cols - izq.length - der.length) + der];
    if (espacio < 4) return [izq.slice(0, cols), der.padStart(cols)];
    const primero = envolver(izq, espacio);
    const resto = envolver(primero.slice(1).join(' '), cols);
    return [primero[0].padEnd(espacio) + ' ' + der, ...resto.filter(Boolean)];
}

/**
 * Renglones del ticket. [t]: { ventaId, fechaLocal, cajero, punto (vacío si solo hay uno), items: [{ nombre,
 * cantidad, precioCent, descuentoCent, promoCent, promo }] (los tres últimos, solo con descuento), metodo, pagoConCent (solo efectivo, opcional) }.
 */
export function lineasTicket(t, cols) {
    const suma = (f) => t.items.reduce((s, i) => s + f(i), 0);
    const total = suma(i => i.cantidad * i.precioCent - (i.descuentoCent || 0));
    // Lo que se descontó con PIN (el resto del descuento de cada renglón es de su promoción, que va debajo de él)
    const manual = suma(i => (i.descuentoCent || 0) - (i.promoCent || 0));
    const piezas = t.items.reduce((s, i) => s + i.cantidad, 0);
    const sep = linea('-'.repeat(cols));
    const l = [encabezado(cols)];
    if ((t.punto || '').trim()) l.push(linea(t.punto, { centrado: true }));
    l.push(sep);
    l.push(linea(renglon(`Folio: ${folio(t.ventaId)}`, fecha(t.fechaLocal), cols)[0]));
    envolver(`Cajero: ${t.cajero}`, cols).forEach(x => l.push(linea(x)));
    l.push(sep);
    for (const i of t.items) {
        renglon(`${i.cantidad} x ${i.nombre}`, dinero(i.cantidad * i.precioCent), cols).forEach(x => l.push(linea(x)));
        if (i.cantidad > 1) l.push(linea(`    ${dinero(i.precioCent)} c/u`));
        if (i.promoCent > 0) renglon(`  ${i.promo || 'Promoción'}`, `-${dinero(i.promoCent)}`, cols).forEach(x => l.push(linea(x)));
    }
    l.push(sep);
    if (manual > 0) {
        l.push(linea(renglon('Subtotal', dinero(total + manual), cols)[0]));
        l.push(linea(renglon('Descuento', `-${dinero(manual)}`, cols)[0]));
    }
    l.push(linea(renglon('TOTAL', dinero(total), Math.floor(cols / 2))[0], { negrita: true, grande: true }));
    l.push(linea(renglon(`${piezas} piezas`, METODOS[t.metodo] || t.metodo, cols)[0]));
    if (t.pagoConCent != null) {
        l.push(linea(renglon('Pagó con', dinero(t.pagoConCent), cols)[0]));
        l.push(linea(renglon('Cambio', dinero(Math.max(0, t.pagoConCent - total)), cols)[0], { negrita: true }));
    }
    l.push(sep);
    l.push(linea(GRACIAS, { centrado: true }));
    return l;
}

/** Ticket para probar la impresora: ancho, acentos y corte. */
export function lineasPrueba(cols, fechaLocal) {
    return [
        encabezado(cols),
        linea('Prueba de impresora', { centrado: true }),
        linea(fecha(fechaLocal), { centrado: true }),
        linea('-'.repeat(cols)),
        linea(renglon('Papel', cols <= 32 ? '58 mm' : '80 mm', cols)[0]),
        linea('Acentos: áéíóú ñ Ñ ¿? ¡!'),
        linea('1234567890'.repeat(Math.floor(cols / 10) + 1).slice(0, cols)),
        linea('-'.repeat(cols)),
        linea('Si lees todo bien, quedó lista.', { centrado: true }),
    ];
}

/** Venta devuelta por registrarVenta (datos.js) → datos del ticket. */
export const ticketDeVenta = (v, punto = '') => ({
    ventaId: v.id, fechaLocal: v.fechaLocal, cajero: v.cajeroNombre, punto, items: v.items, metodo: v.metodo,
    pagoConCent: v.pagoConCent ?? null,
});
