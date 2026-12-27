// Promociones y descuentos de la caja (public/js/admin/tienda/promociones-calc.js). Mismos casos que PromocionesTest.kt.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    promocionDe, errorPromocion, describirPromocion, porcentajeDe, errorDescuento, calcularCuenta, itemsDeCuenta, detalleDescuento,
} from '../public/js/admin/tienda/promociones-calc.js';
import { deltasVenta, sumarResumenes } from '../public/js/admin/tienda/resumen.js';

const coca = { id: 'coca', nombre: 'Coca', categoria: 'Bebidas', precioCent: 2500, costoCent: 1200 };
const papas = { id: 'papas', nombre: 'Papas', categoria: 'Botanas', precioCent: 1800, costoCent: 900 };
const dosPorUno = promocionDe({ id: 'p1', nombre: '2x1 en bebidas', tipo: 'nxm', lleva: 2, paga: 1, aplica: 'categoria', valor: 'Bebidas' });
const diez = promocionDe({ id: 'p2', nombre: '10 % en todo', tipo: 'porcentaje', porcentaje: 10 });
const VIERNES = 5, LUNES = 1;

test('valida la promoción', () => {
    assert.equal(errorPromocion(dosPorUno), '');
    assert.equal(errorPromocion(diez), '');
    assert.equal(errorPromocion({ ...diez, nombre: ' ' }), 'Escribe el nombre de la promoción.');
    assert.equal(errorPromocion({ ...diez, porcentaje: 101 }), 'El porcentaje va de 1 a 100.');
    assert.equal(errorPromocion({ ...dosPorUno, lleva: 1 }), 'Las piezas que lleva van de 2 a 20.');
    assert.equal(errorPromocion({ ...dosPorUno, paga: 2 }), 'Las piezas que paga deben ser menos que las que lleva.');
    assert.equal(errorPromocion({ ...dosPorUno, valor: '' }), 'Elige la categoría.');
    assert.equal(errorPromocion({ ...dosPorUno, aplica: 'producto', valor: '' }), 'Elige el producto.');
});

test('describe la promoción', () => {
    assert.equal(describirPromocion({ ...dosPorUno, dias: [6, 5] }), '2×1 · Bebidas · Vie, Sáb');
    assert.equal(describirPromocion(diez), '10 % · Toda la tienda · Todos los días');
    assert.equal(describirPromocion({ ...diez, aplica: 'producto', valor: 'coca' }, 'Coca'), '10 % · Coca · Todos los días');
});

test('el porcentaje se redondea al medio peso', () => {
    assert.equal(porcentajeDe(2500, 15), 400); // 3.75 → 4.00
    assert.equal(porcentajeDe(2500, 10), 250);
    assert.equal(porcentajeDe(1800, 20), 350); // 3.60 → 3.50
    assert.equal(porcentajeDe(125, 100), 125); // nunca más que el importe
});

test('2x1 descuenta por cada par y solo en su categoría', () => {
    const c = calcularCuenta([{ producto: coca, cantidad: 3 }, { producto: papas, cantidad: 2 }], [dosPorUno], VIERNES);
    assert.deepEqual([c.subtotalCent, c.promosCent, c.manualCent, c.totalCent], [11100, 2500, 0, 8600]);
    assert.deepEqual(c.lineas.map(l => [l.promo, l.descuentoCent]), [['2x1 en bebidas', 2500], ['', 0]]);
});

test('se usa la promoción que más descuenta y no se suman', () => {
    const c = calcularCuenta([{ producto: coca, cantidad: 1 }, { producto: { ...coca, id: 'agua' }, cantidad: 2 }], [diez, dosPorUno], VIERNES);
    assert.deepEqual(c.lineas.map(l => [l.promo, l.descuentoCent]), [['10 % en todo', 250], ['2x1 en bebidas', 2500]]);
});

test('una promoción apagada, de otro día o mal escrita no se aplica', () => {
    const carrito = [{ producto: coca, cantidad: 2 }];
    assert.equal(calcularCuenta(carrito, [{ ...dosPorUno, activo: false }], VIERNES).totalCent, 5000);
    assert.equal(calcularCuenta(carrito, [{ ...dosPorUno, dias: [VIERNES] }], LUNES).totalCent, 5000);
    assert.equal(calcularCuenta(carrito, [{ ...dosPorUno, dias: [VIERNES] }], VIERNES).totalCent, 2500);
    assert.equal(calcularCuenta(carrito, [promocionDe({ nombre: 'Rota', tipo: 'nxm' })], VIERNES).totalCent, 5000);
});

test('el descuento manual se reparte y cuadra al centavo', () => {
    const c = calcularCuenta([{ producto: coca, cantidad: 3 }, { producto: papas, cantidad: 2 }], [dosPorUno], VIERNES, { tipo: 'monto', valor: 1000 });
    assert.deepEqual([c.promosCent, c.manualCent, c.totalCent], [2500, 1000, 7600]);
    assert.deepEqual(c.lineas.map(l => l.descuentoCent), [2500 + 581, 419]);
    const p = calcularCuenta([{ producto: coca, cantidad: 1 }], [], VIERNES, { tipo: 'porcentaje', valor: 15 });
    assert.deepEqual([p.manualCent, p.totalCent], [400, 2100]);
});

test('valida el descuento manual', () => {
    assert.equal(errorDescuento('porcentaje', 10, 5000), '');
    assert.equal(errorDescuento('porcentaje', 100, 5000), 'El descuento va de 1 a 99 %.');
    assert.equal(errorDescuento('monto', null, 5000), 'Escribe de cuánto es el descuento.');
    assert.equal(errorDescuento('monto', 5000, 5000), 'El descuento debe ser menor que el total. Para no cobrar nada usa Cortesía.');
    assert.equal(errorDescuento('porcentaje', 1, 1000), 'El descuento es muy chico para este ticket.');
});

test('los renglones de la venta solo llevan los campos nuevos si hay descuento', () => {
    const c = calcularCuenta([{ producto: coca, cantidad: 2 }, { producto: papas, cantidad: 1 }], [dosPorUno], VIERNES);
    assert.deepEqual(itemsDeCuenta(c), [
        { productoId: 'coca', nombre: 'Coca', categoria: 'Bebidas', cantidad: 2, precioCent: 2500, costoCent: 1200, descuentoCent: 2500, promoCent: 2500, promo: '2x1 en bebidas' },
        { productoId: 'papas', nombre: 'Papas', categoria: 'Botanas', cantidad: 1, precioCent: 1800, costoCent: 900 },
    ]);
});

test('el resumen suma lo cobrado, y cancelar deja todo en cero', () => {
    const c = calcularCuenta([{ producto: coca, cantidad: 2 }, { producto: papas, cantidad: 1 }], [dosPorUno], VIERNES, { tipo: 'monto', valor: 300 });
    const v = {
        items: itemsDeCuenta(c), totalCent: c.totalCent, costoCent: 3300, unidades: 3, metodo: 'efectivo', hora: 18, diaSemana: 5, dia: '2026-11-06',
        cajeroId: 'u', cajeroNombre: 'Juan',
    };
    const r = deltasVenta(v, 1, true);
    assert.equal(r.ventasCent, 4000);
    assert.equal(r.productos.coca.cent + r.productos.papas.cent, 4000);
    assert.equal(r.categorias.Bebidas.cent + r.categorias.Botanas.cent, 4000);
    assert.deepEqual(r.descuentos, { tickets: 1, cent: 2800 });
    const cero = sumarResumenes([r, deltasVenta(v, -1, true)]);
    assert.deepEqual(cero.descuentos, { tickets: 0, cent: 0 });
    assert.equal(cero.productos.coca.cent, 0);
});

test('texto de la bitácora', () => {
    const d = (c) => '$' + (c / 100).toFixed(2);
    assert.equal(detalleDescuento(3000, { tipo: 'porcentaje', valor: 10 }, 30000, 'Antonio', ' Cliente frecuente ', d),
        '-$30.00 (10 %) en un ticket de $300.00 · autorizó Antonio · Motivo: Cliente frecuente');
    assert.equal(detalleDescuento(500, { tipo: 'monto', valor: 500 }, 30000, 'Antonio', '', d), '-$5.00 en un ticket de $300.00 · autorizó Antonio');
});
