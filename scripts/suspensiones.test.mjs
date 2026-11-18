// Sanción por roja (public/js/admin/partidos/suspensiones.js). Mismos casos que SuspensionesTest.kt.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { suspendidosPendientes, buscarSuspendido, motivoSuspension } from '../public/js/admin/partidos/suspensiones.js';

const juego = (local, visitor, jl = [], jv = []) => ({ local: { nombre: local, jugadores: jl }, visitor: { nombre: visitor, jugadores: jv } });

test('el expulsado en el último partido del equipo queda suspendido', () => {
    const s = suspendidosPendientes([juego('Tigres', 'Pumas', [{ nombre: 'Juan', rojas: 1, jugadorId: 'j1' }, { nombre: 'Luis' }])], 'Tigres');
    assert.deepEqual(s, [{ nombre: 'Juan', jugadorId: 'j1', rival: 'Pumas' }]);
    assert.equal(motivoSuspension(s[0]), 'Suspendido: roja contra Pumas');
});

test('ya cumplió en cuanto el equipo juega otro partido', () => {
    const games = [juego('Tigres', 'Pumas', [{ nombre: 'Juan', rojas: 1 }]), juego('Leones', 'Tigres')];
    assert.deepEqual(suspendidosPendientes(games, 'Tigres'), []);
});

test('solo cuenta el último partido del propio equipo', () => {
    const games = [juego('Tigres', 'Pumas', [], [{ nombre: 'Pedro', rojas: 1 }]), juego('Tigres', 'Leones')];
    assert.equal(suspendidosPendientes(games, 'pumas')[0].rival, 'Tigres');
    assert.deepEqual(suspendidosPendientes(games, 'Tigres'), []);
});

test('partidos viejos sin rojas cuentan 6 faltas como roja', () => {
    const games = [juego('Tigres', 'Pumas', [{ nombre: 'Juan', faltas: 6 }, { nombre: 'Luis', faltas: 5 }])];
    assert.deepEqual(suspendidosPendientes(games, 'Tigres').map(e => e.nombre), ['Juan']);
});

test('equipo sin partidos no tiene suspendidos', () => {
    assert.deepEqual(suspendidosPendientes(undefined, 'Tigres'), []);
});

test('se busca por id y si falta por nombre normalizado', () => {
    const exp = [{ nombre: 'José Pérez', jugadorId: null, rival: 'Pumas' }, { nombre: 'Luis', jugadorId: 'j2', rival: 'Pumas' }];
    assert.equal(buscarSuspendido(exp, null, 'jose  perez')?.nombre, 'José Pérez');
    assert.equal(buscarSuspendido(exp, 'j2', 'Otro nombre')?.nombre, 'Luis');
    assert.equal(buscarSuspendido(exp, 'j9', 'Luis'), null);
});
