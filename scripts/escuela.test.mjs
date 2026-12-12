// Espejo: CanteraAndroid/.../admin/data/EscuelaValidarTest.kt
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validarAlumno, validarPago, validarCuota } from '../public/js/admin/escuela/validar.js';

test('alumno: nombre y año de nacimiento con su campo', () => {
    assert.deepEqual(validarAlumno('  ', 2016, 2026), { campo: 'nombre', error: 'Escribe el nombre.' });
    assert.equal(validarAlumno('Ana', 2000, 2026).campo, 'anio');
    assert.equal(validarAlumno('Ana', 2027, 2026).campo, 'anio');
    assert.equal(validarAlumno('Ana', NaN, 2026).campo, 'anio');
    assert.equal(validarAlumno('Ana', 2001, 2026), null);
    assert.equal(validarAlumno('Ana', 2016, 2026), null);
});

test('pago y cuota con su campo', () => {
    assert.deepEqual(validarPago(null), { campo: 'monto', error: 'Escribe el monto pagado.' });
    assert.equal(validarPago(0).campo, 'monto');
    assert.equal(validarPago(50000), null);
    assert.deepEqual(validarCuota(null, 10), { campo: 'monto', error: 'Escribe la cuota mensual.' });
    assert.equal(validarCuota(50000, 0).campo, 'dia');
    assert.equal(validarCuota(50000, 29).campo, 'dia');
    assert.equal(validarCuota(0, 28), null);
});
