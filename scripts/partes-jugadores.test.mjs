// Pruebas de public-index/partes-jugadores.js. Espejo de PartesJugadoresTest.kt (mismos casos).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
    PARTES_JUGADORES, JUGADORES_POR_PARTE, CAPACIDAD_JUGADORES, parteJugador, idParte, idsPartes, idParteDe, repartir, unir, ocupacion,
} from '../public/js/public-index/partes-jugadores.js';

test('la parte sale de la primera letra del id', () => {
    assert.equal(PARTES_JUGADORES, 4);
    for (const id of ['0abc', '9x', 'Aq', 'F1']) assert.equal(parteJugador(id), 0, id);
    for (const id of ['G', 'M2', 'U9']) assert.equal(parteJugador(id), 1, id);
    for (const id of ['V', 'Z', 'a', 'k0']) assert.equal(parteJugador(id), 2, id);
    for (const id of ['l', 'q', 'z']) assert.equal(parteJugador(id), 3, id);
});

test('un id raro o vacío va a la parte 0', () => {
    for (const id of ['', null, undefined, '_x', '-a', 'ñ', 'é']) assert.equal(parteJugador(id), 0, String(id));
});

test('nombres de los documentos', () => {
    assert.equal(idParte(2), 'jugadores_2');
    assert.deepEqual(idsPartes(), ['jugadores_0', 'jugadores_1', 'jugadores_2', 'jugadores_3']);
    assert.equal(idParteDe('zz'), 'jugadores_3');
});

test('repartir y unir regresan lo mismo', () => {
    const mapa = { A1: { nombre: 'UNO' }, H2: { nombre: 'DOS' }, b3: { nombre: 'TRES' }, x4: { nombre: 'CUATRO' }, C5: { nombre: 'CINCO' } };
    const partes = repartir(mapa);
    assert.equal(partes.length, 4);
    assert.deepEqual(Object.keys(partes[0]).sort(), ['A1', 'C5']);
    assert.deepEqual(Object.keys(partes[1]), ['H2']);
    assert.deepEqual(Object.keys(partes[2]), ['b3']);
    assert.deepEqual(Object.keys(partes[3]), ['x4']);
    assert.deepEqual(unir(partes), mapa);
    assert.deepEqual(repartir(null).map(p => Object.keys(p).length), [0, 0, 0, 0]);
    assert.deepEqual(unir([undefined, { a: 1 }, null]), { a: 1 });
});

test('ids automáticos de Firestore quedan parejos entre las partes', () => {
    const letras = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
    const cuenta = [0, 0, 0, 0];
    for (const c of letras) cuenta[parteJugador(c + 'resto')]++;
    assert.deepEqual(cuenta, [16, 15, 16, 15]);
});

test('ocupación: total y % de la parte más llena', () => {
    assert.equal(CAPACIDAD_JUGADORES, PARTES_JUGADORES * JUGADORES_POR_PARTE);
    assert.deepEqual(ocupacion([]), { total: 0, porParte: [0, 0, 0, 0], porcentaje: 0, capacidad: 18000 });
    const ids = [...Array(900)].map((_, i) => 'A' + i).concat([...Array(450)].map((_, i) => 'z' + i));
    const o = ocupacion(ids);
    assert.equal(o.total, 1350);
    assert.deepEqual(o.porParte, [900, 0, 0, 450]);
    assert.equal(o.porcentaje, 20);
});

test('las reglas de Firestore usan los mismos tramos de letras', () => {
    const reglas = readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');
    assert.match(reglas, /\[0-9A-F\]/);
    assert.match(reglas, /\[G-U\]/);
    assert.match(reglas, /\[V-Za-k\]/);
    assert.match(reglas, /\[l-z\]/);
});

test('texto de ocupación para el contador', async () => {
    const { textoOcupacion } = await import('../public/js/public-index/partes-jugadores.js');
    assert.equal(textoOcupacion({ porcentaje: 7, capacidad: 18000 }), 'Espacio usado: 7 % · caben ~18,000');
    assert.equal(textoOcupacion({ porcentaje: 80, capacidad: 18000 }), 'Espacio casi lleno (80 %): hay que agregar partes al resumen');
});
