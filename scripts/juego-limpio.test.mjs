// Indicador de mejor juego limpio en las estadísticas del torneo (public/js/public-index/stats-engine.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mejorJuegoLimpio, procesarEstadisticas } from '../public/js/public-index/stats-engine.js';

const equipos = ['Tigres', 'Pumas', 'Leones'].map(nombre => ({ nombre }));
const eq = (nombre, ...faltas) => ({ nombre, jugadores: faltas.map((f, i) => ({ nombre: `J${i}`, faltas: f })) });
const g = (local, visitor) => ({ local, visitor });

test('una roja pesa más que muchas faltas repartidas', () => {
    // Tigres: 7 faltas sin tarjeta. Pumas: 6 faltas de un solo jugador = roja.
    const games = [g(eq('Tigres', 2, 2, 2, 1), eq('Pumas', 6))];
    assert.deepEqual(mejorJuegoLimpio(games, equipos), ['Tigres']);
});

test('se compara por partido jugado', () => {
    // Pumas: 1 amarilla en 1 partido (1.0). Tigres: 1 amarilla en 2 partidos (0.5).
    const games = [g(eq('Tigres', 3), eq('Pumas', 3)), g(eq('Tigres'), eq('Leones', 3, 3))];
    assert.deepEqual(mejorJuegoLimpio(games, equipos), ['Tigres']);
});

test('empate en tarjetas: menos faltas por partido', () => {
    const games = [g(eq('Tigres', 1), eq('Pumas', 2))];
    assert.deepEqual(mejorJuegoLimpio(games, equipos), ['Tigres']);
});

test('empatados en todo: se marcan todos los del primer lugar', () => {
    const games = [g(eq('Tigres', 1), eq('Pumas', 1)), g(eq('Leones', 4), eq('Tigres', 1))];
    // Tigres 2 faltas/2 PJ = 1, Pumas 1/1 = 1, Leones con amarilla
    assert.deepEqual(mejorJuegoLimpio(games, equipos).sort(), ['Pumas', 'Tigres']);
});

test('sin indicador si nadie se distingue', () => {
    assert.deepEqual(mejorJuegoLimpio([], equipos), []);
    assert.deepEqual(mejorJuegoLimpio([g(eq('Tigres', 1), eq('Pumas', 1))], equipos), []);
});

test('nombres sin importar mayúsculas y equipos fuera del torneo no cuentan', () => {
    const games = [g(eq(' tigres '), eq('PUMAS', 3)), g(eq('Visitante X'), eq('Leones', 3))];
    assert.deepEqual(mejorJuegoLimpio(games, equipos), ['Tigres']);
});

test('viene en procesarEstadisticas', () => {
    const r = procesarEstadisticas([g(eq('Tigres'), eq('Pumas', 3))], equipos);
    assert.deepEqual(r.juegoLimpio, ['Tigres']);
});
