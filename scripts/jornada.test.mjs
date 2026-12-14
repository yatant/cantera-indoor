// Jornada: jugadores en dos canchas a la misma hora (public/js/admin/jornada/empalmes.js) y el autogenerador
// (generador.js). Mismos casos que EmpalmesTest.kt y JornadaGeneratorTest.kt de la app.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ocupados, bloqueos, empalmesDe, choques, textoEmpalme, avisoJugadores, listaNombres } from '../public/js/admin/jornada/empalmes.js';
import { generarJornada, horarioPermitido, torneosParaHorarioManual } from '../public/js/admin/jornada/generador.js';

const torneoCon = (id, cancha, equipos, status = 'activo') => ({
    id, nombre: id, status, cancha, horariosPermitidos: [], games: [],
    equipos: Object.entries(equipos).map(([n, js]) => ({ nombre: n, jugadores: js.map(j => ({ nombre: j, jugadorId: `id-${j}` })) })),
});
const torneos = [
    torneoCon('r', 'rapido', { Tigres: ['ana', 'beto', 'caro'], Pumas: ['dani'] }),
    torneoCon('m', 'mini6', { Leones: ['ana', 'beto', 'gil'], Osos: ['eva'] }),
];
const otras = { mini6: { 'Lunes-18:20': { local: 'leones ', visitor: 'Osos' }, 'Martes-19:40': { local: 'Osos', visitor: null } } };

test('marca la hora en que un equipo con jugadores en común juega en otra cancha', () => {
    const o = ocupados('rapido', torneos, otras);
    assert.deepEqual(Object.keys(o), ['Lunes-18:20']);
    assert.deepEqual(o['Lunes-18:20'], [{ equipo: 'Tigres', otro: 'Leones', cancha: 'mini6', jugadores: ['ana', 'beto'] }]);
    assert.deepEqual(Object.fromEntries(Object.entries(bloqueos(o)).map(([k, v]) => [k, [...v]])), { 'Lunes-18:20': ['TIGRES'] });
    assert.equal(textoEmpalme(o['Lunes-18:20'][0]), 'ana y beto (Tigres) ya juegan en 6vs6 (SOCCA) a esta hora con Leones');
});

test('sin jugadores en común, en la misma cancha o en torneos inactivos no marca nada', () => {
    assert.deepEqual(ocupados('mini6', torneos, { mini6: otras.mini6 }), {});
    assert.deepEqual(ocupados('rapido', [torneos[0], torneoCon('m', 'mini6', { Leones: ['ana'] }, 'inactivo')], otras), {});
    assert.deepEqual(ocupados('rapido', [torneoCon('r', 'rapido', { Pumas: ['dani'] }), torneos[1]], otras), {});
});

test('sin ficha compara por nombre normalizado', () => {
    const sinFicha = (id, cancha, equipos) => ({ id, nombre: id, status: 'activo', cancha, equipos: Object.entries(equipos).map(([n, js]) => ({ nombre: n, jugadores: js.map(j => ({ nombre: j })) })) });
    const o = ocupados('rapido', [sinFicha('r', 'rapido', { Tigres: ['José Pérez'] }), sinFicha('m', 'mini6', { Leones: ['JOSE PEREZ '] })], otras);
    assert.equal(o['Lunes-18:20'][0].jugadores.length, 1);
    assert.equal(textoEmpalme(o['Lunes-18:20'][0]), 'José Pérez (Tigres) ya juega en 6vs6 (SOCCA) a esta hora con Leones');
});

test('detecta el empalme de un partido y del tablero', () => {
    const o = ocupados('rapido', torneos, otras);
    assert.equal(empalmesDe('Lunes-18:20', 'Pumas', 'TIGRES', o).length, 1);
    assert.equal(empalmesDe('Lunes-19:10', 'Pumas', 'Tigres', o).length, 0);
    const tablero = { 'Lunes-18:20': { local: 'Tigres', visitor: 'Pumas' }, 'Lunes-19:10': { local: 'Tigres', visitor: 'Pumas' } };
    assert.deepEqual(Object.keys(choques(tablero, o)), ['Lunes-18:20']);
});

test('textos del aviso de jugadores en común', () => {
    assert.equal(listaNombres(['ana']), 'ana');
    assert.equal(listaNombres(['ana', 'beto', 'caro']), 'ana, beto y caro');
    assert.equal(listaNombres(['a', 'b', 'c', 'd', 'e']), 'a, b, c y 2 más');
    assert.equal(avisoJugadores(0), '');
    assert.equal(avisoJugadores(1), ' Ojo: 1 partido tiene jugadores que también juegan en otra cancha a esa hora.');
    assert.equal(avisoJugadores(3), ' Ojo: 3 partidos tienen jugadores que también juegan en otra cancha a esa hora.');
});

// ---- Autogenerador: regla 8 y horarios permitidos ----

const lunes = ['15:00', '15:50', '16:40', '17:30', '18:20', '19:10', '20:00', '20:50', '21:40'].map(h => `Lunes-${h}`);
const torneo = (equipos, horarios = lunes, id = 't1') => ({ id, nombre: `Liga ${id}`, status: 'activo', equipos: equipos.map(nombre => ({ nombre })), horariosPermitidos: horarios, games: [] });

test('nunca pone a un equipo a la hora en que alguno de sus jugadores juega en otra cancha', () => {
    const ocup = { [lunes[0]]: new Set(['A', 'B']), [lunes[1]]: new Set(['A']) };
    const r = generarJornada([torneo(['A', 'B', 'C', 'D'])], {}, new Set(), ocup);
    assert.equal(r.agregados, 2);
    for (const [k, p] of Object.entries(r.partidos)) {
        const o = ocup[k] || new Set();
        assert.ok(!o.has(p.local.toUpperCase()) && !o.has(p.visitor.toUpperCase()), `${k}: ${p.local} vs ${p.visitor}`);
    }
    assert.deepEqual(r.sinPartido, []);
});

test('si el único horario libre está ocupado para un equipo, ese equipo no juega ahí', () => {
    const r = generarJornada([torneo(['A', 'B'], lunes.slice(0, 1))], {}, new Set(), { [lunes[0]]: new Set(['A']) });
    assert.equal(r.agregados, 0);
    assert.deepEqual([...r.sinPartido].sort(), ['A', 'B']);
});

test('sin empalmes el resultado es el mismo de siempre', () => {
    const t = [torneo(['A', 'B', 'C', 'D', 'E', 'F'])];
    assert.deepEqual(generarJornada(t, {}, new Set(), { 'Sábado-09:00': new Set(['A']) }).partidos, generarJornada(t, {}).partidos);
});

test('los partidos a mano solo van en horarios permitidos del torneo', () => {
    const t = torneo(['A', 'B'], lunes.slice(0, 2));
    assert.ok(horarioPermitido(t, lunes[0]));
    assert.ok(!horarioPermitido(t, lunes[5]));
    const viejo = { local: 'A', visitor: 'B', torneoId: 't1', nombreTorneo: 'Liga t1' };
    assert.ok(horarioPermitido(t, lunes[5], viejo, lunes[5]));
    assert.ok(!horarioPermitido(t, lunes[6], viejo, lunes[5]));
    assert.ok(!horarioPermitido(torneo(['X', 'Y'], lunes.slice(0, 1), 't2'), lunes[5], viejo, lunes[5]));
});

test('a mano se ofrecen todos los torneos (primero los que tienen el horario); el autogenerador no sale de los permitidos', () => {
    const t1 = torneo(['A', 'B'], lunes.slice(0, 1), 't1'), t2 = torneo(['X', 'Y'], lunes.slice(5, 6), 't2'), t3 = torneo(['M', 'N'], [], 't3');
    assert.deepEqual(torneosParaHorarioManual([t1, t2, t3], lunes[5]).map(t => t.id), ['t2', 't1', 't3']);
    assert.deepEqual(torneosParaHorarioManual([t1, t3], lunes[8]).map(t => t.id), ['t1', 't3']);
    const r = generarJornada([t1, t2, t3], {});
    assert.deepEqual(Object.keys(r.partidos).sort(), [lunes[0], lunes[5]].sort());
    assert.equal(r.partidos[lunes[0]].torneoId, 't1');
    assert.equal(r.partidos[lunes[5]].torneoId, 't2');
});

// ---------- Cambios entre lo publicado y el tablero (espejo de CambiosJornadaTest.kt) ----------
import { resumenCambios, textoCambios, horariosNuevos } from '../public/js/admin/jornada/cambios.js';

test('cambios de la jornada: nuevos, movidos, editados y quitados', () => {
    const p = (local, visitor, torneoId = 't1') => ({ local, visitor, torneoId, nombreTorneo: 'Liga' });
    const remotos = { 'Lunes-19:00': p('A', 'B'), 'Lunes-20:00': p('C', 'D'), 'Martes-19:00': p('E', 'F') };
    const locales = { 'Lunes-21:00': p('A', 'B'), 'Lunes-20:00': p('C', 'G'), 'Miércoles-19:00': p('H', null) };
    assert.deepEqual(resumenCambios(remotos, locales), { nuevos: 1, movidos: 1, editados: 1, quitados: 1 });
    assert.equal(textoCambios(resumenCambios(remotos, locales)), '1 nuevo, 1 movido, 1 editado y 1 quitado');
    assert.deepEqual(resumenCambios(remotos, remotos), { nuevos: 0, movidos: 0, editados: 0, quitados: 0 });
    assert.equal(textoCambios({ nuevos: 0, movidos: 0, editados: 0, quitados: 0 }), 'Sin cambios');
    assert.equal(textoCambios({ nuevos: 3, movidos: 0, editados: 0, quitados: 2 }), '3 nuevos y 2 quitados');
    assert.deepEqual(resumenCambios({}, { 'Lunes-19:00': p('A', 'B') }), { nuevos: 1, movidos: 0, editados: 0, quitados: 0 });
    assert.deepEqual(horariosNuevos({ a: 1 }, { a: 1, b: 2, c: 3 }), ['b', 'c']);
});
