// Jornada: jugadores en dos canchas a la misma hora (public/js/admin/jornada/empalmes.js) y el autogenerador
// (generador.js). Mismos casos que EmpalmesTest.kt y JornadaGeneratorTest.kt de la app.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { horariosPasados } from '../public/js/admin/comun/horarios.js';
import { ocupados, bloqueos, empalmesDe, choques, textoEmpalme, avisoJugadores, listaNombres } from '../public/js/admin/jornada/empalmes.js';
import { generarJornada, avisoAutogenerar, horarioPermitido, torneosParaHorarioManual, horariosParaEquipo } from '../public/js/admin/jornada/generador.js';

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

test('desde Equipos: horarios libres para el equipo, primero los de su torneo', () => {
    const claves = ['Lunes-15:00', 'Lunes-16:00', 'Lunes-17:00', 'Martes-15:00'];
    const t = { id: 't1', horariosPermitidos: ['Lunes-17:00', 'Lunes-16:00'] };
    const r = horariosParaEquipo(t, claves, new Set(['Lunes-16:00']));
    assert.deepEqual(r, [
        { k: 'Lunes-17:00', permitido: true },
        { k: 'Lunes-15:00', permitido: false },
        { k: 'Martes-15:00', permitido: false },
    ]);
    assert.deepEqual(horariosParaEquipo(t, claves, new Set(claves)), []);
});

test('el autogenerador completa los horarios con un solo equipo sin moverlo', () => {
    const t = torneo(['A', 'B', 'C', 'D']);
    t.games = [{ local: { nombre: 'A' }, visitor: { nombre: 'B' } }];
    const antes = { [lunes[3]]: { local: 'A', visitor: null, torneoId: 't1', nombreTorneo: 'Liga t1' } };
    const r = generarJornada([t], antes);
    // A se queda en su horario y su rival es uno con el que no ha jugado (C, no B)
    assert.equal(r.partidos[lunes[3]].local, 'A');
    assert.equal(r.partidos[lunes[3]].visitor, 'C');
    assert.deepEqual(r.completados, [lunes[3]]);
    // B y D se cruzan en otro horario
    const otros = Object.entries(r.partidos).filter(([k]) => k !== lunes[3]).map(([, p]) => [p.local, p.visitor].sort().join());
    assert.deepEqual(otros, ['B,D']);
    assert.ok(horariosNuevos(antes, r.partidos).includes(lunes[3]));
    // Si ya todos tienen partido, el rival es uno que solo tiene 1 (no se queda vacío)
    const lleno = { ...antes, [lunes[0]]: { local: 'B', visitor: 'C', torneoId: 't1', nombreTorneo: 'Liga t1' } };
    const r2 = generarJornada([torneo(['A', 'B', 'C'])], lleno);
    assert.ok(['B', 'C'].includes(r2.partidos[lunes[3]].visitor));
    // Sin rival posible (jugador en otra cancha a esa hora) se queda como estaba
    const solo = generarJornada([torneo(['A', 'B'])], antes, new Set(), { [lunes[3]]: new Set(['B']) });
    assert.equal(solo.partidos[lunes[3]].visitor, null);
    assert.deepEqual(solo.completados, []);
});

// ---------- Reglas 9 y 10, liguilla a media semana y equipos fuera (mismos casos que JornadaGeneratorTest.kt) ----------
const vecesPorEquipo = (ps) => { const v = {}; for (const p of Object.values(ps)) for (const n of [p.local, p.visitor]) v[n] = (v[n] || 0) + 1; return v; };
const enLiguilla = (equipos, cruces, rondaActual = 'Semifinales') => ({ ...torneo(equipos), status: 'liguilla', configLiguilla: { rondaActual, equiposClasificados: equipos, rondas: { [rondaActual]: cruces.map(([local, visitante]) => ({ local, visitante, ganador: null })) }, campeon: null } });

test('horarios que ya pasaron en la semana', () => {
    const jueves = horariosPasados(new Date(2026, 10, 5, 18, 0));
    assert.ok(jueves.has('Lunes-21:40') && jueves.has('Jueves-18:00'));
    assert.ok(!jueves.has('Jueves-18:50') && !jueves.has('Viernes-15:00'));
    assert.equal(jueves.size, 9 + 8 + 8 + 4);
    assert.equal(horariosPasados(new Date(2026, 10, 1, 23, 0)).size, 0); // domingo: empieza la semana
    assert.ok(horariosPasados(new Date(2026, 10, 7, 9, 5)).has('Sábado-09:00'));
});

test('el autogenerador no usa horarios que ya pasaron ni completa partidos ahí', () => {
    const pasados = new Set(lunes.slice(0, 4)), antes = { [lunes[1]]: { local: 'A', visitor: null, torneoId: 't1', nombreTorneo: 'Liga t1' } };
    const r = generarJornada([torneo(['A', 'B', 'C', 'D', 'E'])], antes, new Set(), {}, { pasados, llenar: true });
    assert.ok(r.agregados > 0);
    assert.deepEqual(r.partidos[lunes[1]], antes[lunes[1]]);
    assert.deepEqual(Object.keys(r.partidos).filter(k => pasados.has(k)), [lunes[1]]);
});

test('llena los horarios que sobran con segundos partidos, máximo 2 por equipo y sin repetir cruce', () => {
    const r = generarJornada([torneo(['A', 'B', 'C', 'D'])], {}, new Set(), {}, { llenar: true });
    assert.equal(r.agregados, 4);
    assert.equal(r.segundos, 2);
    assert.deepEqual(vecesPorEquipo(r.partidos), { A: 2, B: 2, C: 2, D: 2 });
    assert.equal(new Set(Object.values(r.partidos).map(p => [p.local, p.visitor].sort().join())).size, 4);
    // Sin horarios de sobra no hay segundos partidos
    assert.equal(generarJornada([torneo(['A', 'B', 'C', 'D'], lunes.slice(0, 2))], {}, new Set(), {}, { llenar: true }).segundos, 0);
});

test('al llenar prefiere otro día y respeta a los jugadores de otra cancha', () => {
    const horarios = [lunes[0], lunes[1], 'Martes-15:30'];
    assert.deepEqual(Object.keys(generarJornada([torneo(['A', 'B'], horarios)], {}, new Set(), {}, { llenar: true }).partidos), [lunes[0], 'Martes-15:30']);
    const r = generarJornada([torneo(['A', 'B'], horarios)], {}, new Set(), { 'Martes-15:30': new Set(['A']) }, { llenar: true });
    assert.deepEqual(Object.keys(r.partidos), [lunes[0], lunes[1]]);
});

test('la liguilla se programa aunque el equipo ya haya jugado una vez esa semana', () => {
    const t = enLiguilla(['A', 'B', 'C', 'D'], [['A', 'D'], ['B', 'C']]);
    const jugado = { local: 'A', visitor: 'B', torneoId: 't1', nombreTorneo: 'Liga t1', status: 'finalizado' };
    const r = generarJornada([t], { [lunes[0]]: jugado }, new Set(), {}, { llenar: true });
    assert.equal(r.agregados, 2);
    assert.deepEqual(r.liguillaPendiente, []);
    // Volver a autogenerar no repite los cruces
    assert.equal(generarJornada([t], r.partidos, new Set(), {}, { llenar: true }).agregados, 0);
    // Con 2 partidos ya jugados, el cruce espera y se avisa cuál es
    const dos = generarJornada([t], { [lunes[0]]: jugado, [lunes[1]]: jugado });
    assert.equal(dos.agregados, 0);
    assert.deepEqual(dos.liguillaPendiente, ['A vs D', 'B vs C']);
});

test('los eliminados y los que esperan rival en liguilla nunca reciben partido, ni al llenar horarios', () => {
    const t = enLiguilla(['A', 'B', 'C', 'D', 'E', 'F'], [['A', 'B']], 'Final');
    const r = generarJornada([t], {}, new Set(), {}, { llenar: true });
    assert.deepEqual(Object.values(r.partidos).map(p => [p.local, p.visitor]), [['A', 'B']]);
    assert.deepEqual(r.sinPartido, []);
});

test('no deja fuera a equipos que caben en un horario libre', () => {
    // C no puede en ninguno; A, B y D sí caben entre ellos
    const horarios = lunes.slice(0, 3), ocup = Object.fromEntries(horarios.map(k => [k, new Set(['C'])]));
    const r = generarJornada([torneo(['A', 'B', 'C', 'D'], horarios)], {}, new Set(), ocup);
    assert.deepEqual(r.sinPartido, ['C']);
});

test('aviso de segundos partidos, liguilla sin lugar y horarios pasados', () => {
    assert.equal(avisoAutogenerar({ segundos: 0, liguillaPendiente: [] }, 0), '');
    assert.equal(avisoAutogenerar({ segundos: 1, liguillaPendiente: ['A vs B'] }, 1),
        ' 1 es un segundo partido para llenar horarios. 1 cruce de liguilla quedó sin lugar (falta horario o un equipo ya juega 2 veces esta semana): A vs B. No se usó 1 horario que ya pasó.');
    assert.equal(avisoAutogenerar({ segundos: 3, liguillaPendiente: ['A vs B', 'C vs D', 'E vs F', 'G vs H'] }, 20),
        ' 3 son segundos partidos para llenar horarios. 4 cruces de liguilla quedaron sin lugar (falta horario o un equipo ya juega 2 veces esta semana): A vs B, C vs D, E vs F y 1 más. No se usaron 20 horarios que ya pasaron.');
});
