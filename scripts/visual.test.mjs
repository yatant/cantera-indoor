// Espejo de VisualTest.kt (app): mismos casos.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { colorEquipo, iniciales, saludo, rolDe, siguienteTema, nombreTema, colorSeccion, tonoPorcentaje, colorTono, tonoAccion, colorAccion } from '../public/js/admin/comun/visual.js';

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

test('acento de cada sección', () => {
    assert.equal(colorSeccion('inicio'), '#d22a2d');
    assert.equal(colorSeccion('torneos'), '#d97706');
    assert.equal(colorSeccion('jornada'), '#4f46e5');
    assert.equal(colorSeccion('partidos'), '#16a34a');
    assert.equal(colorSeccion('tienda'), '#ea580c');
    assert.equal(colorSeccion('cobros'), '#0d9488');
    assert.equal(colorSeccion('escuela'), '#7c3aed');
    assert.equal(colorSeccion('jugadores'), '#0284c7');
    assert.equal(colorSeccion('cuenta'), '#db2777');
    assert.equal(colorSeccion('otra'), '#737373');
});

test('tono de porcentaje (igual que la app)', () => {
    assert.equal(tonoPorcentaje(0), 'bajo');
    assert.equal(tonoPorcentaje(39.9), 'bajo');
    assert.equal(tonoPorcentaje(40), 'medio');
    assert.equal(tonoPorcentaje(75), 'alto');
    assert.equal(tonoPorcentaje(null), 'bajo');
    assert.equal(colorTono('alto'), '#16a34a');
});

test('tono de la bitácora (igual que la app)', () => {
    assert.equal(tonoAccion('venta_cancelada'), 'quita');
    assert.equal(tonoAccion('pago_escuela_quitado'), 'quita');
    assert.equal(tonoAccion('torneo_eliminado'), 'quita');
    assert.equal(tonoAccion('cortesia'), 'autoriza');
    assert.equal(tonoAccion('inventario'), 'ajusta');
    assert.equal(tonoAccion('usuario_modificado'), 'cambia');
    assert.equal(colorAccion('autoriza'), '#7c3aed');
});
