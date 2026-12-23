// Pruebas de admin/jugadores/unificar-calc.js. Espejo de UnificarJugadoresTest.kt (mismos casos).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sumarFichas, unificarEnTorneo, unificarHistoriales, unificarSalon } from '../public/js/admin/jugadores/unificar-calc.js';

const queda = { id: 'a', nombre: 'JOSÉ LUIS RAMÍREZ' }, quita = { id: 'b', nombre: 'JOSE LUIS RAMIRES' };

test('sumar fichas: suma estadísticas y conserva el año de quien queda (o el del otro si no tiene)', () => {
    assert.deepEqual(
        sumarFichas({ partidos: 3, goles: 2, mvp: 1, anioNacimiento: 1995 }, { partidos: 2, goles: 4, faltas: 1, torneos: 1, anioNacimiento: 1996 }),
        { partidos: 5, goles: 6, faltas: 1, torneos: 1, campeonatos: 0, campeonGoleador: 0, mvp: 1, anioNacimiento: 1995 });
    assert.equal(sumarFichas({ partidos: 1 }, { anioNacimiento: 1990 }).anioNacimiento, 1990);
});

test('en un torneo: plantillas, partidos y MVP pasan a quien queda; los repetidos se juntan', () => {
    const equipos = [
        { nombre: 'PORCINOS', jugadores: [{ nombre: 'JOSE LUIS RAMIRES', jugadorId: 'b' }, { nombre: 'OTRO', jugadorId: 'c' }] },
        { nombre: 'CUATIZA', jugadores: [{ nombre: 'JOSÉ LUIS RAMÍREZ', jugadorId: 'a' }, { nombre: 'JOSE LUIS RAMIRES', jugadorId: 'b' }] },
    ];
    const games = [
        { timestamp: 't1', local: { nombre: 'PORCINOS', jugadores: [{ nombre: 'JOSE LUIS RAMIRES', jugadorId: 'b', goles: 2 }, 'JOSE LUIS RAMIRES'] }, visitor: { nombre: 'X', jugadores: [{ nombre: 'JOSE LUIS RAMIRES', goles: 1 }] }, mvp: { nombre: 'JOSE LUIS RAMIRES', equipo: 'PORCINOS', jugadorId: 'b' } },
        { timestamp: 't2', local: { nombre: 'CUATIZA', jugadores: [{ nombre: 'JOSÉ LUIS RAMÍREZ', jugadorId: 'a', goles: 1 }, { nombre: 'JOSE LUIS RAMIRES', jugadorId: 'b', goles: 2, faltas: 1 }] }, visitor: { nombre: 'Y', jugadores: [] } },
    ];
    const r = unificarEnTorneo(equipos, games, quita, queda);
    assert.equal(r.cambio, true);
    assert.deepEqual(r.equipos[0].jugadores, [{ nombre: 'JOSÉ LUIS RAMÍREZ', jugadorId: 'a' }, { nombre: 'OTRO', jugadorId: 'c' }]);
    assert.deepEqual(r.equipos[1].jugadores, [{ nombre: 'JOSÉ LUIS RAMÍREZ', jugadorId: 'a' }], 'dos veces en el mismo equipo: queda uno');
    assert.deepEqual(r.games[0].local.jugadores, [{ nombre: 'JOSÉ LUIS RAMÍREZ', jugadorId: 'a', goles: 2 }],
        'la entrada vieja sin id en su equipo se reconoce por nombre y se junta');
    assert.deepEqual(r.games[0].visitor.jugadores, [{ nombre: 'JOSE LUIS RAMIRES', goles: 1 }], 'sin id en un equipo que no es suyo: no se toca');
    assert.deepEqual(r.games[0].mvp, { nombre: 'JOSÉ LUIS RAMÍREZ', equipo: 'PORCINOS', jugadorId: 'a' });
    assert.deepEqual(r.games[1].local.jugadores, [{ nombre: 'JOSÉ LUIS RAMÍREZ', jugadorId: 'a', goles: 3, faltas: 1 }], 'en el mismo lado: goles y faltas se suman');
    assert.equal(games[1].local.jugadores[0].goles, 1, 'no cambia los datos originales');
    assert.equal(unificarEnTorneo([{ nombre: 'Z', jugadores: [{ nombre: 'C', jugadorId: 'c' }] }], [], quita, queda).cambio, false);
});

test('historiales: torneos de los dos; en el mismo torneo se juntan partidos sin repetir', () => {
    const p = (ts, rv) => ({ ts, eq: 'E', rv, pro: 1, con: 0, r: 'G', g: 1, f: 0, mvp: false });
    const r = unificarHistoriales(
        { torneos: { t1: { n: 'Liga', eq: 'E', camp: false, gol: false, p: [p('2', 'B')] } } },
        { torneos: { t1: { n: 'Liga', eq: 'E', camp: true, gol: false, p: [p('1', 'A'), p('2', 'B')] }, t2: { n: 'Otra', eq: 'F', camp: false, gol: true, p: [] } } },
    );
    assert.deepEqual(Object.keys(r.torneos).sort(), ['t1', 't2']);
    assert.deepEqual(r.torneos.t1.p.map(x => x.ts), ['1', '2']);
    assert.equal(r.torneos.t1.camp, true);
    assert.equal(r.torneos.t2.gol, true);
    assert.deepEqual(unificarHistoriales(null, null), { torneos: {} });
});

test('salón: goleadores, récord y hat-tricks pasan a quien queda; los hat-tricks se suman', () => {
    const torneos = {
        t1: { n: 'Liga', gol: [{ n: 'JOSE LUIS RAMIRES', id: 'b', g: 5 }], mj: { ts: 'x', n: 'JOSE LUIS RAMIRES', id: 'b', g: 3 }, ht: [{ k: 'a', id: 'a', n: 'JOSÉ LUIS RAMÍREZ', x: 1 }, { k: 'b', id: 'b', n: 'JOSE LUIS RAMIRES', x: 2 }] },
        t2: { n: 'Otra', gol: [{ n: 'OTRO', id: 'c', g: 4 }], mj: null, ht: [] },
    };
    const r = unificarSalon(torneos, quita, queda);
    assert.equal(r.cambio, true);
    assert.deepEqual(r.torneos.t1.gol, [{ n: 'JOSÉ LUIS RAMÍREZ', id: 'a', g: 5 }]);
    assert.deepEqual(r.torneos.t1.mj, { ts: 'x', n: 'JOSÉ LUIS RAMÍREZ', id: 'a', g: 3 });
    assert.deepEqual(r.torneos.t1.ht, [{ k: 'a', id: 'a', n: 'JOSÉ LUIS RAMÍREZ', x: 3 }]);
    assert.equal(r.torneos.t2, torneos.t2, 'donde no aparece, la entrada no cambia');
    assert.equal(unificarSalon({ t2: torneos.t2 }, quita, queda).cambio, false);
});
