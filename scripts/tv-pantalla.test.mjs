// Pruebas de public/js/public-index/tv-pantalla.js: carrusel, marquesina, línea de tiempo y final de la TV.
// La TV solo existe en la web (/tv): no tiene espejo en la app Android.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    minutosPara, textoCuentaRegresiva, tablaConMovimiento, figurasDeTorneo, laminasDeEspera, torneoPorNombre,
    eventosNuevos, eventosIniciales, textoEvento, agregarEventos, goleadoresDelPartido, itemsMarquesina,
    claveDePartido, MAX_EVENTOS, DURACION_CORTA_MS,
    previaDePartido, recordsDeTorneos, esHorarioNocturno, esquemaConJornada, proximaApertura, firmaDeTexto, copaParaTV,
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
    assert.deepEqual(laminasDeEspera({ proximos: [{}], previa: true, promos: 0 }).map(x => x.id), ['previa', 'proximos']);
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
        records: [{ tipo: 'record', icono: 'x', texto: 'Tigres lleva 3 victorias seguidas' }],
    });
    assert.deepEqual(items.map(i => i.texto), ['En vivo Mini 6: A 2–0 B', 'Siguiente 21:00: E vs F', 'Tigres lleva 3 victorias seguidas', 'G 1–1 H', 'Refaccionaria']);
    assert.deepEqual(itemsMarquesina(), []);
});

test('previa: lugar, goleador e historial entre los dos equipos', () => {
    const torneo = {
        nombre: 'Liga',
        equipos: [{ nombre: 'Tigres' }, { nombre: 'Lobos' }, { nombre: 'Halcones' }],
        games: [
            partido('Tigres', 3, 'Lobos', 1, '2026-10-01'),
            partido('Lobos', 2, 'Tigres', 2, '2026-10-08'),
            { ...partido('Tigres', 1, 'Lobos', 1, '2026-10-15'), ganadorShootouts: 'Lobos' },
            partido('Halcones', 0, 'Tigres', 5, '2026-10-22'),
        ],
    };
    const p = previaDePartido(torneo, 'Lobos', 'Tigres');
    assert.equal(p.local.nombre, 'Lobos');
    assert.equal(p.visitor.pos, 1);
    assert.equal(p.visitor.goleador.nombre, 'Tigres 9');
    assert.equal(p.visitor.goleador.goles, 11);
    assert.deepEqual(p.h2h, { jugados: 3, ganaLocal: 1, ganaVisitor: 1, empates: 1 });
    assert.equal(p.ultimo.ganador, 'Lobos');
    assert.equal(previaDePartido({ games: [] }, 'A', 'B'), null);
});

test('rachas y récords para la marquesina', () => {
    const ahora = new Date('2026-11-14T22:00:00');
    const torneo = {
        nombre: 'Liga',
        equipos: [{ nombre: 'Tigres' }, { nombre: 'Lobos' }],
        games: [
            partido('Lobos', 1, 'Tigres', 0, '2026-10-01'),
            partido('Tigres', 2, 'Lobos', 1, '2026-10-08'),
            partido('Lobos', 0, 'Tigres', 3, '2026-10-15'),
            partido('Tigres', 9, 'Lobos', 1, '2026-11-12'),
        ],
    };
    const textos = recordsDeTorneos([torneo], ahora).map(r => r.texto);
    assert.ok(textos.includes('Tigres lleva 3 victorias seguidas'));
    assert.ok(textos.includes('Tigres 9 (Tigres) lidera el goleo con 14 goles'));
    assert.ok(textos.includes('Tigres, el equipo más goleador: 14 goles'));
    assert.ok(textos.includes('Mayor goleada: Tigres 9–1 Lobos'));
    assert.ok(textos.includes('9 goles de Tigres 9 contra Lobos'));
    // Con varios torneos se dice de cuál es cada dato
    const otro = { ...torneo, id: 'b', nombre: 'Copa' };
    assert.ok(recordsDeTorneos([torneo, otro], ahora).every(r => r.texto.includes(' · ') || r.texto.includes(' contra ')));
    assert.deepEqual(recordsDeTorneos([], ahora), []);
    assert.equal(textos.length, new Set(textos).size);
});

test('modo nocturno fuera del horario de la cancha', () => {
    const horas = ['15:00', '21:40'];
    const a = (h, m) => new Date(2026, 10, 16, h, m);
    assert.equal(esHorarioNocturno(a(13, 59), horas), true);
    assert.equal(esHorarioNocturno(a(14, 0), horas), false);
    assert.equal(esHorarioNocturno(a(23, 40), horas), false);
    assert.equal(esHorarioNocturno(a(23, 41), horas), true);
    assert.equal(esHorarioNocturno(a(18, 0), []), true);

    const dias = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
    const esquema = { Lunes: ['15:00', '21:40'], 'Sábado': ['09:00'] };
    // Lunes 16 nov 2026 a las 10:00: abre hoy
    assert.deepEqual(proximaApertura(a(10, 0), esquema, dias), { dia: 'Lunes', hora: '15:00', hoy: true });
    // Lunes en la noche: el siguiente día con horarios es el sábado
    assert.deepEqual(proximaApertura(a(23, 50), esquema, dias), { dia: 'Sábado', hora: '09:00', hoy: false });
    assert.equal(proximaApertura(a(10, 0), {}, dias), null);
    // Un torneo corto que juega a las 08:00 adelanta la apertura; lo que ya pasó de la semana no cuenta para la siguiente
    const jornada = { 'Domingo-09:00': {}, 'Lunes-08:00': {}, 'Martes-10:00': {} };
    const con = (h, m) => proximaApertura(a(h, m), esquemaConJornada(a(h, m), esquema, jornada, dias), dias);
    assert.deepEqual(con(1, 0), { dia: 'Lunes', hora: '08:00', hoy: true });
    assert.deepEqual(con(23, 50), { dia: 'Martes', hora: '10:00', hoy: false });
    assert.equal(esquemaConJornada(a(1, 0), esquema, jornada, dias).Domingo, undefined);
});

test('la firma cambia si cambia el archivo', () => {
    assert.equal(firmaDeTexto('abc'), firmaDeTexto('abc'));
    assert.notEqual(firmaDeTexto('abc'), firmaDeTexto('abd'));
});

test('Copa Cantera en la TV: top 5 y goleadores con nombre; sin datos no hay lámina', () => {
    assert.equal(copaParaTV([], {}, {}), null);
    const top = Array.from({ length: 7 }, (_, i) => ({ nombre: `N${i}`, puntos: 1000 - i, campeon: i === 0 }));
    const c = copaParaTV(top, { a: 3, b: 9, c: 1, x: 50 }, { a: 'Ana', b: 'Beto', c: 'Caro' });
    assert.equal(c.top.length, 5);
    assert.equal(c.top[0].campeon, true);
    assert.deepEqual(c.goleadores.map(g => g.nombre), ['Beto', 'Ana', 'Caro'], 'sin nombre no sale');
    const l = laminasDeEspera({ copa: true, patrocinadores: 1 });
    assert.ok(l.findIndex(x => x.tipo === 'copa') < l.findIndex(x => x.tipo === 'patrocinador'));
    assert.ok(!laminasDeEspera({}).some(x => x.tipo === 'copa'));
});
