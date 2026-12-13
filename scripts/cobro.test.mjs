// Espejo de EstadoCobroTest.kt (app): mismos casos del cobro en efectivo de la Caja.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { estadoCobro, dinero } from '../public/js/admin/tienda/resumen.js';

test('vacío es pago exacto', () => {
    assert.deepEqual(estadoCobro(4500, '  '), { recibidoCent: 4500, cambioCent: 0, faltaCent: 0, error: null });
});
test('paga de más: cambio', () => {
    assert.deepEqual(estadoCobro(4500, '100'), { recibidoCent: 10000, cambioCent: 5500, faltaCent: 0, error: null });
    assert.deepEqual(estadoCobro(4500, '$45'), { recibidoCent: 4500, cambioCent: 0, faltaCent: 0, error: null });
});
test('paga de menos: cuánto falta', () => {
    assert.deepEqual(estadoCobro(4500, '40'), { recibidoCent: 4000, cambioCent: null, faltaCent: 500, error: `Faltan ${dinero(500)}.` });
});
test('importe no válido', () => {
    assert.deepEqual(estadoCobro(4500, 'abc'), { recibidoCent: null, cambioCent: null, faltaCent: 0, error: 'Escribe un monto válido, por ejemplo 200 o 150.50.' });
});
