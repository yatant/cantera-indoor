// Espejo de VisualTest.kt (app): mismos casos.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { colorEquipo, iniciales, saludo, rolDe, siguienteTema, nombreTema } from '../public/js/admin/comun/visual.js';

test('color de equipo: fijo, sin importar acentos, mayúsculas ni espacios', () => {
    assert.equal(colorEquipo('Tigres'), '#c026d3');
    assert.equal(colorEquipo('Atlético'), '#db2777');
    assert.equal(colorEquipo('atletico'), '#db2777');
    assert.equal(colorEquipo('  ATLÉTICO '), '#db2777');
    assert.equal(colorEquipo('CANTERA'), '#d97706');
    assert.equal(colorEquipo('Pumas de la Ñ'), '#4f46e5');
    assert.equal(colorEquipo(''), '#737373');
});

test('iniciales', () => {
    assert.equal(iniciales('Real Madrid'), 'RM');
    assert.equal(iniciales('  juan   pérez lópez '), 'JP');
    assert.equal(iniciales('Tigres'), 'TI');
    assert.equal(iniciales('X'), 'X');
    assert.equal(iniciales(''), '?');
    assert.equal(iniciales(null), '?');
});

test('saludo según la hora', () => {
    assert.equal(saludo(4), 'Buenas noches');
    assert.equal(saludo(5), 'Buenos días');
    assert.equal(saludo(11), 'Buenos días');
    assert.equal(saludo(12), 'Buenas tardes');
    assert.equal(saludo(18), 'Buenas tardes');
    assert.equal(saludo(19), 'Buenas noches');
    assert.equal(saludo(0), 'Buenas noches');
});

test('roles', () => {
    assert.equal(rolDe('admin').nombre, 'Administrador');
    assert.equal(rolDe('arbitro').nombre, 'Árbitro');
    assert.equal(rolDe('cajero').color, '#16a34a');
    assert.equal(rolDe('otro').nombre, 'Sin rol');
});

test('tema en 3 pasos', () => {
    assert.equal(siguienteTema(null), 'dark');
    assert.equal(siguienteTema('dark'), 'light');
    assert.equal(siguienteTema('light'), null);
    assert.equal(nombreTema(null), 'Tema automático');
});
