// Pruebas de public/js/admin/comun/lecturas-calc.js. Espejo de LecturasTest.kt: mismos casos.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lecturasDe, crearMedidor, moduloDeRuta } from '../public/js/admin/comun/lecturas-calc.js';

test('la copia local no cuesta', () => {
    assert.equal(lecturasDe({ desdeCache: true, esConsulta: true, tamano: 5 }), 0);
    assert.equal(lecturasDe({ desdeCache: true, esConsulta: false }), 0);
});

test('un documento suelto cuesta 1 cada vez que llega del servidor', () => {
    assert.equal(lecturasDe({ desdeCache: false, esConsulta: false }), 1);
    assert.equal(lecturasDe({ desdeCache: false, esConsulta: false, anteriorDesdeCache: false }), 1);
});

test('una consulta cobra todo la primera vez o al reabrir y luego solo lo que cambió', () => {
    assert.equal(lecturasDe({ desdeCache: false, esConsulta: true, anteriorDesdeCache: null, tamano: 5, cambios: 5 }), 5);
    assert.equal(lecturasDe({ desdeCache: false, esConsulta: true, anteriorDesdeCache: true, tamano: 5, cambios: 0 }), 5);
    assert.equal(lecturasDe({ desdeCache: false, esConsulta: true, anteriorDesdeCache: null, tamano: 0, cambios: 0 }), 1);
    assert.equal(lecturasDe({ desdeCache: false, esConsulta: true, anteriorDesdeCache: false, tamano: 5, cambios: 2 }), 2);
    assert.equal(lecturasDe({ desdeCache: false, esConsulta: true, anteriorDesdeCache: false, tamano: 5, cambios: 0 }), 0);
});

test('el medidor suma por módulo y da el total', () => {
    const m = crearMedidor();
    m.sumar('tienda', 40); m.sumar('cobros', 3); m.sumar('tienda', 2); m.sumar('cobros', 0);
    assert.deepEqual(m.resumen(), { tienda: 42, cobros: 3, total: 45 });
});

test('módulo del panel por la dirección', () => {
    assert.equal(moduloDeRuta('/admin/tienda/caja'), 'tienda');
    assert.equal(moduloDeRuta('/admin/cobros'), 'cobros');
    assert.equal(moduloDeRuta('/admin/'), 'inicio');
    assert.equal(moduloDeRuta('/'), 'inicio');
});
