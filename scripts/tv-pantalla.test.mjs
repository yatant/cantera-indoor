// Pruebas de public/js/public-index/tv-pantalla.js: carrusel, marquesina, línea de tiempo y final de la TV.
// La TV solo existe en la web (/tv): no tiene espejo en la app Android.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    minutosPara, textoCuentaRegresiva, tablaConMovimiento, figurasDeTorneo, laminasDeEspera, torneoPorNombre,
    eventosNuevos, eventosIniciales, textoEvento, agregarEventos, goleadoresDelPartido, itemsMarquesina,
    claveDePartido, MAX_EVENTOS, DURACION_CORTA_MS,
} from '../public/js/public-index/tv-pantalla.js';

const j = (nombre, extra = {}) => ({ nombre, ...extra });
const partido = (local, gl, visitor, gv, ts, mvp) => ({
    local: { nombre: local, jugadores: [j(local + ' 9', { goles: gl })] },
    visitor: { nombre: visitor, jugadores: [j(visitor + ' 9', { goles: gv })] },
    timestamp: ts, ...(mvp ? { mvp } : {}),
});

test('cuenta regresiva hacia la hora del partido', () => {
    const ahora = new Date(2026, 10, 14, 19, 48);
    assert.equal(minutosPara('20:00', ahora), 12);
    assert.equal(minutosPara('19:40', ahora), -8);
    assert.equal(minutosPara('sin hora', ahora), null);
    assert.equal(textoCuentaRegresiva(12), 'En 12 min');
    assert.equal(textoCuentaRegresiva(65), 'En 1 h 05 min');
    assert.equal(textoCuentaRegresiva(120), 'En 2 h');
    assert.equal(textoCuentaRegresiva(0), 'A punto de empezar');
    assert.equal(textoCuentaRegresiva(-8), 'A punto de empezar');
    assert.equal(textoCuentaRegresiva(null), null);
});

test('la tabla marca cuántos lugares movió el partido de hoy', () => {
    const torneo = {
        equipos: [{ nombre: 'Tigres' }, { nombre: 'Halcones' }, { nombre: 'Lobos' }],
        games: [
            partido('Tigres', 3, 'Lobos', 0, '2026-11-07T20:00:00'),
            partido('Halcones', 1, 'Lobos', 0, '2026-11-07T21:00:00'),
            partido('Halcones', 4, 'Tigres', 0, '2026-11-14T20:00:00'),
        ],
    };
    const { filas, ultimo } = tablaConMovimiento(torneo, new Date(2026, 10, 14, 22, 0));
    assert.equal(ultimo.timestamp, '2026-11-14T20:00:00');
    assert.deepEqual(filas.map(f => [f.nombre, f.pos, f.cambio, f.jugoUltimo]), [
        ['Halcones', 1, 1, true],
        ['Tigres', 2, -1, true],
        ['Lobos', 3, 0, false],
    ]);
    // Al día siguiente ya no se marca movimiento
    const otroDia = tablaConMovimiento(torneo, new Date(2026, 10, 15, 12, 0));
    assert.equal(otroDia.ultimo, null);
    assert.ok(otroDia.filas.every(f => f.cambio === 0 && !f.jugoUltimo));
});

test('figuras: goleadores y jugadores con más MVP', () => {
    const torneo = {
        equipos: [{ nombre: 'Tigres' }, { nombre: 'Lobos' }],
        games: [
            partido('Tigres', 2, 'Lobos', 1, '2026-11-01', { nombre: 'Tigres 9', equipo: 'Tigres' }),
            partido('Tigres', 1, 'Lobos', 0, '2026-11-08', { nombre: ' Tigres 9 ', equipo: 'Tigres' }),
            partido('Lobos', 3, 'Tigres', 0, '2026-11-09', { nombre: 'Lobos 9', jugadorId: 'L9', equipo: 'Lobos' }),
        ],
    };
    const f = figurasDeTorneo(torneo);
    assert.deepEqual(f.goleadores.map(g => [g.nombre, g.goles]), [['Lobos 9', 4], ['Tigres 9', 3]]);
    assert.deepEqual(f.mvps.map(m => [m.nombre, m.veces]), [['Tigres 9', 2], ['Lobos 9', 1]]);
});

test('el carrusel se salta las láminas sin datos', () => {
    const conPartidos = { id: 't1', nombre: 'Liga', equipos: [{ nombre: 'A' }, { nombre: 'B' }], games: [partido('A', 1, 'B', 0, '2026-11-01')] };
    const sinPartidos = { id: 't2', nombre: 'Copa', games: [] };
    const l = laminasDeEspera({ proximos: [{}], ultimos: [{}], torneos: [conPartidos, sinPartidos], patrocinadores: 2 });
    assert.deepEqual(l.map(x => x.id), ['proximos', 'tabla:t1', 'figuras:t1', 'resultados', 'patrocinador', 'promo']);
    assert.equal(l.find(x => x.tipo === 'patrocinador').dur, DURACION_CORTA_MS);
    assert.deepEqual(laminasDeEspera({ promos: 0 }).map(x => x.id), ['bienvenida']);
    assert.equal(torneoPorNombre([conPartidos], ' liga ').id, 't1');
    assert.equal(torneoPorNombre([conPartidos], 'Otra'), null);
});

test('eventos entre dos lecturas del marcador en vivo', () => {
    const viejo = {
        local: { nombre: 'Tigres', goles: 1, jugadores: [j('Ana', { goles: 1, faltas: 3 }), j('Beto', { faltas: 2 })] },
        visitor: { nombre: 'Lobos', goles: 0, jugadores: [j('Caro')] },
    };
    const nuevo = {
        local: { nombre: 'Tigres', goles: 3, jugadores: [j('Ana', { goles: 2, faltas: 3, amarillas: 1 }), j('Beto', { faltas: 3 })] },
        visitor: { nombre: 'Lobos', goles: 1, jugadores: [j('Caro', { rojas: 1 })] },
    };
    assert.deepEqual(eventosNuevos(nuevo, viejo).map(textoEvento), [
        'Gol · Ana', 'Amarilla · Ana', 'Gol · Tigres', '6 faltas · Tigres', 'Roja · Caro', 'Gol · Lobos',
    ]);
    // La sexta falta solo se avisa una vez
    assert.deepEqual(eventosNuevos(nuevo, nuevo), []);
});

test('al abrir la TV a medio partido se arma la línea con lo que ya pasó', () => {
    const p = {
        local: { nombre: 'Tigres', goles: 2, jugadores: [j('Ana', { goles: 2, amarillas: 1, faltas: 6 })] },
        visitor: { nombre: 'Lobos', goles: 0, jugadores: [] },
    };
    assert.deepEqual(eventosIniciales(p).map(textoEvento), ['Gol · Ana', 'Gol · Ana', 'Amarilla · Ana', '6 faltas · Tigres']);
    assert.equal(claveDePartido({ partidoKey: 'sab-20:00' }), 'sab-20:00');
    assert.equal(claveDePartido(p), 'Tigres|Lobos');
    const larga = agregarEventos(Array(MAX_EVENTOS).fill({ tipo: 'gol' }), [{ tipo: 'roja' }]);
    assert.equal(larga.length, MAX_EVENTOS);
    assert.equal(larga.at(-1).tipo, 'roja');
});

test('goleadores del partido para la pantalla final', () => {
    const p = { local: { jugadores: [j('Beto', { goles: 1 }), j('Ana', { goles: 3 }), j('Caro')] } };
    assert.deepEqual(goleadoresDelPartido(p, 'local'), [{ nombre: 'Ana', goles: 3 }, { nombre: 'Beto', goles: 1 }]);
    assert.deepEqual(goleadoresDelPartido(p, 'visitor'), []);
});

test('la marquesina junta otras canchas en vivo, el siguiente partido, resultados y patrocinadores', () => {
    const items = itemsMarquesina({
        otras: [
            { cancha: { corto: 'Mini 6' }, partido: { status: 'live', local: { nombre: 'A', goles: 2 }, visitor: { nombre: 'B' } } },
            { cancha: { corto: 'F7' }, partido: { status: 'finished', local: { nombre: 'C' }, visitor: { nombre: 'D' } } },
        ],
        proximos: [{ hora: '21:00', local: 'E', visitor: 'F' }],
        ultimos: [{ local: 'G', golesLocal: 1, golesVisitor: 1, visitor: 'H' }],
        patrocinadores: [{ id: 'p', nombre: 'Refaccionaria', imagenUrl: 'https://x.com/l.png' }],
    });
    assert.deepEqual(items.map(i => i.texto), ['En vivo Mini 6: A 2–0 B', 'Siguiente 21:00: E vs F', 'G 1–1 H', 'Refaccionaria']);
    assert.deepEqual(itemsMarquesina(), []);
});
