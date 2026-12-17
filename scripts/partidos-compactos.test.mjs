// Pruebas de public-index/partidos-compactos.js. Espejo de PartidosCompactosTest.kt (mismos casos).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    compactarPartido, expandirPartido, expandirTorneo, recompactar, codificarJugador, SIN_NOMBRE,
} from '../public/js/public-index/partidos-compactos.js';
import { estimarTamano } from '../public/js/admin/torneos/dominio.js';

const equipos = [
    { nombre: 'PORCINOS', jugadores: [{ nombre: 'ANA', jugadorId: 'a1' }, { nombre: 'BETO', jugadorId: 'b2' }, { nombre: 'VIEJO' }] },
    { nombre: 'CUATIZA', jugadores: [{ nombre: 'CARLOS', jugadorId: 'c3' }] },
];
const completo = {
    timestamp: '2026-12-17T20:00:00.000Z',
    local: { nombre: 'PORCINOS', jugadores: [
        { nombre: 'ANA', goles: 2, jugadorId: 'a1' },
        { nombre: 'BETO', faltas: 1, rojas: 1, jugadorId: 'b2' },
        { nombre: 'VIEJO', goles: 1 },
    ] },
    visitor: { nombre: 'CUATIZA', jugadores: [{ nombre: 'CARLOS', jugadorId: 'c3' }, { nombre: 'REFUERZO', jugadorId: 'r9' }] },
    ganadorShootouts: 'PORCINOS',
    mvp: { nombre: 'ANA', equipo: 'PORCINOS', jugadorId: 'a1' },
};

test('codifica id, goles, faltas y rojas sin los ceros del final', () => {
    assert.equal(codificarJugador({ jugadorId: 'a1' }), 'a1');
    assert.equal(codificarJugador({ jugadorId: 'a1', goles: 2 }), 'a1:2');
    assert.equal(codificarJugador({ jugadorId: 'b2', faltas: 1, rojas: 1 }), 'b2::1:1');
});

test('compacta a los de la plantilla y deja completos a los demás', () => {
    assert.deepEqual(compactarPartido(completo, equipos), {
        timestamp: '2026-12-17T20:00:00.000Z',
        local: { nombre: 'PORCINOS', j: ['a1:2', 'b2::1:1'], jugadores: [{ nombre: 'VIEJO', goles: 1 }] },
        visitor: { nombre: 'CUATIZA', j: ['c3'], jugadores: [{ nombre: 'REFUERZO', jugadorId: 'r9' }] },
        ganadorShootouts: 'PORCINOS',
        mvp: 'a1',
    });
});

test('expandir regresa el partido completo y compactar dos veces da lo mismo', () => {
    const c = compactarPartido(completo, equipos);
    assert.deepEqual(expandirPartido(c, equipos), completo);
    assert.deepEqual(compactarPartido(c, equipos), c);
});

test('un lado sin nadie compactable conserva jugadores; uno todo compacto ya no lo trae', () => {
    const g = { local: { nombre: 'PORCINOS', jugadores: [{ nombre: 'ANA', jugadorId: 'a1' }] }, visitor: { nombre: 'CUATIZA', jugadores: [] } };
    assert.deepEqual(compactarPartido(g, equipos), { local: { nombre: 'PORCINOS', j: ['a1'] }, visitor: { nombre: 'CUATIZA', jugadores: [] } });
});

test('no compacta si el nombre no coincide con la plantilla, hay campos de más o el MVP no es de su lado', () => {
    const g = {
        local: { nombre: 'PORCINOS', jugadores: [{ nombre: 'ANITA', jugadorId: 'a1' }, { nombre: 'BETO', jugadorId: 'b2', extra: true }] },
        visitor: { nombre: 'CUATIZA', jugadores: [{ nombre: 'CARLOS', jugadorId: 'c3' }] },
        mvp: { nombre: 'CARLOS', equipo: 'PORCINOS', jugadorId: 'c3' },
    };
    const c = compactarPartido(g, equipos);
    assert.deepEqual(c.local, g.local);
    assert.deepEqual(c.mvp, g.mvp);
    assert.deepEqual(c.visitor, { nombre: 'CUATIZA', j: ['c3'] });
});

test('los partidos viejos (jugadores como texto) no cambian al expandir', () => {
    const viejo = { local: { nombre: 'PORCINOS', jugadores: ['ANA', 'BETO'] }, visitor: { nombre: 'CUATIZA', jugadores: ['CARLOS'] } };
    assert.equal(expandirPartido(viejo, equipos), viejo);
    const t = { id: 't', equipos, games: [viejo] };
    assert.equal(expandirTorneo(t), t);
});

test('expandirTorneo rearma los compactos con la plantilla del torneo', () => {
    const t = expandirTorneo({ id: 't', equipos, games: [compactarPartido(completo, equipos)] });
    assert.deepEqual(t.games[0], completo);
});

test('si alguien sale de la plantilla, recompactar lo guarda otra vez con su nombre', () => {
    const c = [compactarPartido(completo, equipos)];
    const sinBeto = [{ ...equipos[0], jugadores: equipos[0].jugadores.filter(j => j.jugadorId !== 'b2') }, equipos[1]];
    const r = recompactar(c, equipos, sinBeto);
    assert.deepEqual(r[0].local, { nombre: 'PORCINOS', j: ['a1:2'], jugadores: [{ nombre: 'BETO', faltas: 1, rojas: 1, jugadorId: 'b2' }, { nombre: 'VIEJO', goles: 1 }] });
    assert.deepEqual(expandirPartido(r[0], sinBeto).local.jugadores.find(j => j.jugadorId === 'b2').nombre, 'BETO');
    // Sin recompactar, el nombre se perdería
    assert.equal(expandirPartido(c[0], sinBeto).local.jugadores.find(j => j.jugadorId === 'b2').nombre, SIN_NOMBRE);
});

test('recompactar aplica el cambio sobre el formato completo (renombre de un jugador)', () => {
    const renombrados = [{ ...equipos[0], jugadores: equipos[0].jugadores.map(j => (j.jugadorId === 'a1' ? { ...j, nombre: 'ANA MARÍA' } : j)) }, equipos[1]];
    const cambiar = (gs) => gs.map(g => ({ ...g, local: { ...g.local, jugadores: g.local.jugadores.map(j => (j.jugadorId === 'a1' ? { ...j, nombre: 'ANA MARÍA' } : j)) },
        mvp: g.mvp?.jugadorId === 'a1' ? { ...g.mvp, nombre: 'ANA MARÍA' } : g.mvp }));
    const r = recompactar([compactarPartido(completo, equipos)], equipos, renombrados, cambiar);
    assert.deepEqual(r[0].local.j, ['a1:2', 'b2::1:1']);
    assert.equal(r[0].mvp, 'a1');
    assert.equal(expandirPartido(r[0], renombrados).mvp.nombre, 'ANA MARÍA');
});

test('un partido típico pesa menos de la mitad', () => {
    const plantilla = Array.from({ length: 7 }, (_, i) => ({ nombre: `JUGADOR NUMERO ${i} APELLIDO`, jugadorId: `id${i}`.padEnd(20, 'x') }));
    const eqs = [{ nombre: 'LOCALES FC', jugadores: plantilla }, { nombre: 'VISITANTES FC', jugadores: plantilla.map(j => ({ ...j, jugadorId: j.jugadorId.replace('x', 'y') })) }];
    const g = { timestamp: '2026-12-17T20:00:00.000Z',
        local: { nombre: 'LOCALES FC', jugadores: eqs[0].jugadores.map((j, i) => ({ nombre: j.nombre, ...(i < 3 ? { goles: 1 } : {}), jugadorId: j.jugadorId })) },
        visitor: { nombre: 'VISITANTES FC', jugadores: eqs[1].jugadores.map(j => ({ ...j })) },
        mvp: { nombre: eqs[0].jugadores[0].nombre, equipo: 'LOCALES FC', jugadorId: eqs[0].jugadores[0].jugadorId } };
    const antes = estimarTamano({ games: [g] }), despues = estimarTamano({ games: [compactarPartido(g, eqs)] });
    assert.ok(despues < antes / 2, `${despues} vs ${antes}`);
});
