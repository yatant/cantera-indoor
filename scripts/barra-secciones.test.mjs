// Barra de secciones del panel web (public/js/admin/comun/barra-secciones.js): cuáles se ven y cuáles van a «Más».
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cuantasCaben, cabenSecciones } from '../public/js/admin/comun/barra-secciones.js';

const secs = ['torneos', 'jornada', 'partidos', 'tienda', 'cobros', 'escuela', 'jugadores', 'cuenta'].map(id => ({ id }));
const anchos = secs.map(() => 100);  // 8 secciones de 100 px; con gap 4 y relleno 8 ocupan 836 px

test('si caben todas no hay menú «Más»', () => {
    assert.equal(cuantasCaben(anchos, 0, 836, 80), Infinity);
    assert.deepEqual(cabenSecciones(secs, 'torneos', Infinity), secs);
});

test('deja lugar para el botón «Más» y corta en orden', () => {
    // 8 + 80 (Más) + 4 + 4×(100+4) = 508 ≤ 520: caben 4
    const n = cuantasCaben(anchos, 0, 520, 80);
    assert.equal(n, 4);
    assert.deepEqual(cabenSecciones(secs, 'torneos', n).map(x => x.id), ['torneos', 'jornada', 'partidos', 'tienda']);
});

test('la sección abierta siempre se ve aunque esté al final', () => {
    const n = cuantasCaben(anchos, 7, 520, 80);
    assert.equal(n, 4);
    assert.deepEqual(cabenSecciones(secs, 'cuenta', n).map(x => x.id), ['torneos', 'jornada', 'partidos', 'cuenta']);
});

test('sin sección abierta (o desconocida) solo cuenta las que caben', () => {
    assert.equal(cuantasCaben(anchos, -1, 520, 80), 4);
    assert.deepEqual(cabenSecciones(secs, 'otra', 2).map(x => x.id), ['torneos', 'jornada']);
});

test('muy angosto: al menos la sección abierta', () => {
    assert.equal(cuantasCaben(anchos, 3, 150, 80), 1);
    assert.deepEqual(cabenSecciones(secs, 'tienda', 1).map(x => x.id), ['tienda']);
});
