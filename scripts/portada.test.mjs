// Pruebas de public/js/public-index/portada.js y renta.js (solo web pública, sin espejo en la app).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    colorEquipo, PALETA_EQUIPOS, fechaDePartido, proximoPartido, partesCuenta, movimientoTabla, lugaresLiguilla, puntosRadar, podio, torneoDePortada, cifrasSemana,
    agruparPorEstado, franjaPortada, enlaceCompartirWhatsApp, textoCompartirPartido, textoCompartirJugador,
    fasesTorneo, temporadasSalon, campeonesDeTemporada,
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

test('lista del día agrupada por estado, sin grupos vacíos', () => {
    const lista = [{ k: 'a', e: 'final' }, { k: 'b', e: 'programado' }, { k: 'c', e: 'vivo' }, { k: 'd', e: 'programado' }];
    const g = agruparPorEstado(lista, p => p.e);
    assert.deepEqual(g.map(x => [x.id, x.titulo, x.partidos.map(p => p.k)]), [
        ['vivo', 'En vivo', ['c']], ['programado', 'Por jugar', ['b', 'd']], ['final', 'Finalizados', ['a']],
    ]);
    assert.deepEqual(agruparPorEstado([], p => p.e), []);
});

test('franja de la portada: hoy (en vivo primero) y resultados recientes de días anteriores', () => {
    const P = (dia, hora, finalizado = false, e = finalizado ? 'final' : 'programado') => ({ dia, hora, finalizado, e, key: dia + hora });
    const partidos = [
        P('Lunes', '20:00', true), P('Lunes', '21:00', true), P('Martes', '19:00', true), P('Martes', '18:00', true),
        P('Miércoles', '18:00', true), P('Miércoles', '19:00', false, 'vivo'), P('Miércoles', '20:00'), P('Jueves', '18:00'),
    ];
    const f = franjaPortada(partidos, 'Miércoles', p => p.e);
    assert.deepEqual(f.hoy.map(p => p.key), ['Miércoles19:00', 'Miércoles20:00', 'Miércoles18:00']);
    assert.deepEqual(f.recientes.map(p => p.key), ['Martes19:00', 'Martes18:00', 'Lunes21:00']);
    assert.deepEqual(franjaPortada([], 'Lunes', p => p.e), { hoy: [], recientes: [] });
    // Domingo (sin partidos en DIAS): no hay de hoy y los recientes salen de toda la semana
    assert.equal(franjaPortada(partidos, 'Domingo', p => p.e).recientes.length, 3);
});

test('compartir por WhatsApp: enlace sin número y textos de partido y jugador', () => {
    assert.equal(enlaceCompartirWhatsApp('A & B\nhttps://x'), 'https://wa.me/?text=A%20%26%20B%0Ahttps%3A%2F%2Fx');
    const p = { local: 'TIGRES', visitor: 'LOBOS', dia: 'Sábado', hora: '16:50', torneo: 'Libre', finalizado: true };
    assert.equal(textoCompartirPartido(p, [3, 2], 'https://c/?p=1'), 'TIGRES 3-2 LOBOS · Final · Libre\nhttps://c/?p=1');
    assert.equal(textoCompartirPartido({ ...p, finalizado: false }, null, ''), 'TIGRES vs LOBOS · Sábado 16:50 · Libre');
    assert.equal(textoCompartirJugador({ nombre: 'ANA', goles: 1, partidos: 1 }, ''), 'ANA · 1 gol en 1 partido · Cantera Indoor');
    assert.equal(textoCompartirJugador({ nombre: 'ANA', goles: 12, partidos: 20, mvp: 3, campeonatos: 1 }, 'u'),
        'ANA · 12 goles en 20 partidos · 3 veces jugador del partido · 1 campeonato · Cantera Indoor\nu');
});

test('fases del torneo: regular, liguilla y campeón con su estado', () => {
    const e = (t) => fasesTorneo(t).map(f => f.estado).join(',');
    assert.deepEqual(fasesTorneo(null), []);
    assert.equal(e({ status: 'activo' }), 'actual');
    assert.equal(e({ status: 'activo', configLiguilla: {} }), 'actual,pendiente,pendiente');
    assert.equal(e({ status: 'liguilla', configLiguilla: {} }), 'hecha,actual,pendiente');
    const fin = fasesTorneo({ status: 'liguilla', configLiguilla: { campeon: 'TIGRES' } });
    assert.equal(fin.map(f => f.estado).join(','), 'hecha,hecha,hecha');
    assert.equal(fin[2].titulo, 'Campeón');
});

test('temporadas del salón por año y filtro de campeones', () => {
    const c = [{ campeon: 'A', fecha: '2025-05-01T12:00:00' }, { campeon: 'B', fecha: '2026-03-01T12:00:00' }, { campeon: 'C' }, { campeon: 'D', fecha: '2026-09-01T12:00:00' }];
    assert.deepEqual(temporadasSalon(c), [2026, 2025]);
    assert.deepEqual(campeonesDeTemporada(c, 2026).map(x => x.campeon), ['B', 'D']);
    assert.equal(campeonesDeTemporada(c, null).length, 4);
    assert.deepEqual(temporadasSalon([]), []);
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
