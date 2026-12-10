// Jornada: equipos ligados entre canchas (public/js/admin/jornada/ligados.js) y el autogenerador
// (generador.js). Mismos casos que EquiposLigadosTest.kt y JornadaGeneratorTest.kt de la app.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ocupados, bloqueos, empalmesDe, choques, validar, renombrar, sugerencias, motivoSugerencia, textoEmpalme } from '../public/js/admin/jornada/ligados.js';
import { generarJornada, horarioPermitido } from '../public/js/admin/jornada/generador.js';

const tigres = { id: 'g1', nombre: 'Tigres', miembros: [{ cancha: 'rapido', equipo: 'Tigres' }, { cancha: 'f7', equipo: 'Tigres FC' }, { cancha: 'mini6', equipo: 'Felinos' }] };
const otras = {
    f7: { 'Lunes-18:20': { local: 'tigres fc ', visitor: 'Leones' } },
    mini6: { 'Martes-20:30': { local: 'Águilas', visitor: 'Felinos' } },
};

test('marca la hora en que el equipo ligado juega en otra cancha', () => {
    const o = ocupados('rapido', [tigres], otras);
    assert.deepEqual(Object.keys(o).sort(), ['Lunes-18:20', 'Martes-20:30']);
    assert.deepEqual(o['Lunes-18:20'], [{ equipo: 'Tigres', ligado: 'Tigres FC', cancha: 'f7' }]);
    assert.deepEqual(Object.fromEntries(Object.entries(bloqueos(o)).map(([k, v]) => [k, [...v]])), { 'Lunes-18:20': ['TIGRES'], 'Martes-20:30': ['TIGRES'] });
    assert.equal(textoEmpalme(o['Lunes-18:20'][0]), 'Tigres ya juega en 7 vs 7 a esta hora (como Tigres FC)');
});

test('no marca nada para equipos sin liga ni para la misma cancha', () => {
    assert.deepEqual(ocupados('f7', [tigres], { f7: otras.f7 }), {});
});

test('detecta el empalme de un partido y del tablero', () => {
    const o = ocupados('rapido', [tigres], otras);
    assert.equal(empalmesDe('Lunes-18:20', 'Pumas', 'TIGRES', o).length, 1);
    assert.equal(empalmesDe('Lunes-19:10', 'Pumas', 'Tigres', o).length, 0);
    const tablero = { 'Lunes-18:20': { local: 'Tigres', visitor: 'Pumas' }, 'Martes-20:30': { local: 'Pumas', visitor: 'Toros' } };
    assert.deepEqual(Object.keys(choques(tablero, o)), ['Lunes-18:20']);
});

test('valida nombre, dos canchas, uno por cancha y equipos ya ligados', () => {
    const otro = { id: '', nombre: 'Otro', miembros: [{ cancha: 'rapido', equipo: 'Pumas' }, { cancha: 'f7', equipo: 'Pumas 7' }] };
    assert.equal(validar(otro, [tigres]), null);
    assert.equal(validar({ ...otro, nombre: ' ' }, []), 'Ponle nombre al grupo.');
    assert.equal(validar({ ...otro, miembros: otro.miembros.slice(0, 1) }, []), 'Elige equipos de al menos dos canchas.');
    assert.equal(validar({ ...otro, miembros: [...otro.miembros, { cancha: 'f7', equipo: 'Otro' }] }, []), 'Solo un equipo por cancha.');
    assert.equal(validar({ ...otro, miembros: [{ cancha: 'rapido', equipo: 'TIGRES' }, { cancha: 'f7', equipo: 'X' }] }, [tigres]), 'TIGRES (Rápido) ya está ligado en «Tigres».');
    assert.equal(validar(tigres, [tigres]), null);
});

test('al renombrar un equipo la liga sigue al nuevo nombre solo en su cancha', () => {
    const r = renombrar([tigres], 'f7', { 'Tigres FC': 'Tigres Siete' });
    assert.equal(r[0].miembros[1].equipo, 'Tigres Siete');
    assert.equal(r[0].miembros[0].equipo, 'Tigres');
    assert.deepEqual(renombrar([tigres], 'rapido', { 'Tigres FC': 'X' }), []);
});

const torneoCon = (id, cancha, equipos) => ({
    id, nombre: id, status: 'activo', cancha, horariosPermitidos: [], games: [],
    equipos: Object.entries(equipos).map(([n, js]) => ({ nombre: n, jugadores: js.map(j => ({ nombre: j, jugadorId: `id-${j}` })) })),
});

test('sugiere equipos que comparten jugadores aunque se llamen distinto, sin ligarlos solos', () => {
    const torneos = [
        torneoCon('r', 'rapido', { Tigres: ['ana', 'beto', 'caro'], Pumas: ['dani'] }),
        torneoCon('s', 'f7', { Felinos: ['ana', 'beto', 'eva'], Pumas: ['fer'] }),
        torneoCon('m', 'mini6', { Gatos: ['caro', 'ana', 'beto', 'gil'] }),
    ];
    const s = sugerencias(torneos, []);
    assert.deepEqual(s[0].miembros.map(m => [m.cancha, m.equipo]), [['rapido', 'Tigres'], ['mini6', 'Gatos'], ['f7', 'Felinos']]);
    assert.equal(s[0].compartidos, 3);
    const pumas = s.filter(x => x.mismoNombre);
    assert.equal(pumas.length, 1);
    assert.deepEqual(pumas[0].miembros.map(m => m.equipo), ['Pumas', 'Pumas']);
    assert.equal(motivoSugerencia(pumas[0]), 'Mismo nombre');
    const ligado = { id: 'g', nombre: 'Pumas', miembros: pumas[0].miembros };
    assert.ok(sugerencias(torneos, [ligado]).every(x => !x.mismoNombre));
});

test('basta 1 jugador en común para sugerir ligar', () => {
    const s = sugerencias([
        torneoCon('r', 'rapido', { Tigres: ['ana', 'beto'] }),
        torneoCon('m', 'mini6', { Leones: ['ana', 'caro'] }),
    ], []);
    assert.equal(s.length, 1);
    assert.deepEqual(s[0].miembros.map(m => m.equipo), ['Tigres', 'Leones']);
    assert.equal(motivoSugerencia(s[0]), 'Comparten 1 jugador');
});

// ---- Autogenerador: regla 8 y horarios permitidos ----

const lunes = ['15:00', '15:50', '16:40', '17:30', '18:20', '19:10', '20:00', '20:50', '21:40'].map(h => `Lunes-${h}`);
const torneo = (equipos, horarios = lunes, id = 't1') => ({ id, nombre: `Liga ${id}`, status: 'activo', equipos: equipos.map(nombre => ({ nombre })), horariosPermitidos: horarios, games: [] });

test('nunca pone a un equipo a la hora en que su ligado juega en otra cancha', () => {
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
