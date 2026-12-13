// Pruebas de public/js/public-index/portada.js y renta.js (solo web pública, sin espejo en la app).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    colorEquipo, PALETA_EQUIPOS, fechaDePartido, torneoDePortada, cifrasSemana, proximoPartido, partesCuenta, movimientoTabla, lugaresLiguilla, puntosRadar, podio,
} from '../public/js/public-index/portada.js';
import { horariosRenta, mensajeRenta, horarioSemanal } from '../public/js/public-index/renta.js';
import { fechasDeLaSemana } from '../public/js/public-index/utils.js';

// Semana del domingo 6 de diciembre de 2026: lunes 7 … sábado 12
const ref = new Date(2026, 11, 9, 12);
const fechas = fechasDeLaSemana(ref);

test('cada equipo tiene un color fijo de la paleta, sin importar acentos', () => {
    assert.ok(PALETA_EQUIPOS.includes(colorEquipo('Tigres')));
    assert.equal(colorEquipo('Atlético'), colorEquipo('  atletico '));
    assert.equal(colorEquipo(''), '#737373');
});

test('fecha de un partido y el próximo que no ha empezado', () => {
    assert.deepEqual(fechaDePartido({ dia: 'Miércoles', hora: '18:00' }, fechas), new Date(2026, 11, 9, 18, 0));
    assert.equal(fechaDePartido({ dia: 'Domingo', hora: '18:00' }, fechas), null);
    const partidos = [
        { dia: 'Miércoles', hora: '10:00', visitor: 'B' },             // ya pasó
        { dia: 'Jueves', hora: '18:00', visitor: 'B' },
        { dia: 'Miércoles', hora: '20:00', visitor: 'B', finalizado: true },
        { dia: 'Miércoles', hora: '19:00', visitor: 'B' },
        { dia: 'Miércoles', hora: '19:30', visitor: '' },              // sin rival
    ];
    const p = proximoPartido(partidos, fechas, new Date(2026, 11, 9, 12));
    assert.equal(p.dia, 'Miércoles'); assert.equal(p.hora, '19:00');
    assert.equal(proximoPartido(partidos, fechas, new Date(2026, 11, 11, 12)), null);
});

test('cuenta regresiva en días, horas, minutos y segundos', () => {
    assert.deepEqual(partesCuenta(new Date(2026, 0, 2, 3, 4, 5), new Date(2026, 0, 1, 0, 0, 0)), { dias: 1, horas: 3, min: 4, seg: 5 });
    assert.deepEqual(partesCuenta(new Date(2026, 0, 1), new Date(2026, 0, 2)), { dias: 0, horas: 0, min: 0, seg: 0 });
});

const juego = (local, gl, visitor, gv, timestamp) => ({
    local: { nombre: local, jugadores: [{ nombre: 'x', goles: gl }] },
    visitor: { nombre: visitor, jugadores: [{ nombre: 'y', goles: gv }] },
    timestamp,
});

test('movimiento de la tabla con la última fecha jugada', () => {
    const equipos = ['A', 'B', 'C'].map(nombre => ({ nombre }));
    const games = [
        juego('A', 3, 'B', 0, '2026-12-01T20:00:00'),  // A 3, B 0, C 0
        juego('C', 2, 'B', 0, '2026-12-08T20:00:00'),  // C sube a 2.º
        juego('C', 1, 'A', 0, '2026-12-08T21:00:00'),  // C 6 pts: 1.º
    ];
    const m = movimientoTabla(games, equipos);
    assert.equal(m.c, 1);   // antes 2.º (empataba con B en puntos, pero B tenía −3 de diferencia), ahora 1.º
    assert.equal(m.a, -1);
    assert.equal(m.b, 0);
    assert.deepEqual(movimientoTabla([games[0]], equipos), {}, 'una sola fecha: sin flechas');
    assert.deepEqual(movimientoTabla([], equipos), {});
});

test('zona de liguilla: clasificados reales o 4', () => {
    assert.equal(lugaresLiguilla({}), 4);
    assert.equal(lugaresLiguilla({ configLiguilla: { equiposClasificados: ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] } }), 8);
});

test('radar: arriba el primero, sentido horario y valores acotados', () => {
    assert.equal(puntosRadar([100, 100, 100, 100], 10, 0, 0), '0,-10 10,0 0,10 -10,0');
    assert.equal(puntosRadar([150, -5], 10, 0, 0), '0,-10 0,0');
});

test('podio: 2.º, 1.º y 3.º; el resto aparte', () => {
    const g = ['a', 'b', 'c', 'd'].map(nombre => ({ nombre }));
    const r = podio(g);
    assert.deepEqual(r.top.map(x => [x.nombre, x.lugar]), [['b', 2], ['a', 1], ['c', 3]]);
    assert.deepEqual(r.resto.map(x => x.nombre), ['d']);
    assert.deepEqual(podio([{ nombre: 'solo' }]).top.map(x => x.lugar), [1]);
});

test('renta: ocupado con partido publicado, pasó y libre', () => {
    const jornada = {
        'Miércoles-18:00': { local: { nombre: 'A' }, visitor: { nombre: 'B' } },
        'Miércoles-15:30': { local: { nombre: 'A' }, visitor: { nombre: '' } },  // sin rival: no ocupa
        'Miércoles-23:00': { local: { nombre: 'C' }, visitor: { nombre: 'D' } }, // fuera del esquema
    };
    const esquema = { 'Miércoles': ['15:30', '18:00', '19:00'] };
    const r = horariosRenta({ jornada, esquema, fechas, ahora: new Date(2026, 11, 9, 16) });
    const mie = r.find(d => d.dia === 'Miércoles');
    assert.deepEqual(mie.horas.map(h => [h.hora, h.estado]), [['15:30', 'paso'], ['18:00', 'ocupado'], ['19:00', 'libre'], ['23:00', 'ocupado']]);
    assert.equal(mie.horas[1].partido.visitor, 'B');
    assert.equal(r.length, 6);
    assert.equal(r.find(d => d.dia === 'Lunes').horas.length, 0);
});

test('mensaje de renta y horario de la semana', () => {
    assert.equal(mensajeRenta({ cancha: 'Fútbol 7', dia: 'Miércoles', fecha: fechas['Miércoles'], hora: '19:00' }),
        'Hola, quiero rentar la cancha de Fútbol 7 el miércoles 9 a las 19:00. ¿Está disponible?');
    const h = horarioSemanal({ Lunes: ['21:40', '15:00'] });
    assert.deepEqual(h[0], { dia: 'Lunes', abre: '15:00', cierra: '22:30' });
    assert.deepEqual(h[6], { dia: 'Domingo', abre: null, cierra: null });
    assert.equal(h.length, 7);
});

test('torneo que resume la portada: el de mi equipo, luego temporada regular, luego liguilla', () => {
    const l = [{ id: 'a', status: 'liguilla' }, { id: 'b', status: 'activo' }, { id: 'c', status: 'activo' }];
    assert.equal(torneoDePortada(l, 'c').id, 'c');
    assert.equal(torneoDePortada(l, 'otro').id, 'b');
    assert.equal(torneoDePortada([l[0]], null).id, 'a');
    assert.equal(torneoDePortada([], 'a'), null);
});

test('cifras de la semana: partidos, jugados y goles', () => {
    const ps = [{ finalizado: true, m: [3, 2] }, { finalizado: false, m: [1, 0] }, { finalizado: false, m: null }];
    assert.deepEqual(cifrasSemana(ps, p => p.m), { partidos: 3, jugados: 1, goles: 6 });
    assert.deepEqual(cifrasSemana([], () => null), { partidos: 0, jugados: 0, goles: 0 });
});
