// Texto que acompaña la imagen de la ficha del jugador al compartir (public/js/public-index/imagen-jugador.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { textoJugador } from '../public/js/public-index/imagen-jugador.js';

const datos = {
    nombre: 'Juan Pérez', edad: 25, equipo: 'Tigres',
    partidos: 4, goles: 7, promedioGoles: '1.75', faltas: 6, promedioFaltas: '1.50',
    torneos: 2, campeonatos: 1, campeonGoleador: 0, mvp: 3,
};

test('incluye el resumen y el enlace a la ficha', () => {
    const t = textoJugador(datos, 'https://cantera-indoor.web.app/jugador/abc');
    assert.equal(t, [
        '⚽ Juan Pérez · Cantera Indoor',
        '25 años · Tigres',
        'Partidos: 4 · Goles: 7 (1.75 por partido)',
        'Faltas: 6 (1.50 por partido)',
        'Torneos: 2 · Campeonatos: 1 · Campeón goleador: 0',
        'Jugador del partido: 3',
        'Ver ficha: https://cantera-indoor.web.app/jugador/abc',
    ].join('\n'));
});

test('sin edad ni equipo omite esa línea', () => {
    const t = textoJugador({ ...datos, edad: null, equipo: '' }, 'https://x/jugador/1');
    assert.ok(!t.includes('años'));
    assert.equal(t.split('\n').length, 6);
});
