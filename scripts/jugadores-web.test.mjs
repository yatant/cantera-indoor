// Prefijos de búsqueda y líderes de la web pública. Espejo: JugadoresWebTest.kt (mismos casos).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    normalizarBusqueda, prefijosBusqueda, terminoBusqueda, topCategoria, lideresDesde, fusionarLideres,
    mismosLideres, listasLideres, jugadorWeb, LIMITE_BUSQUEDA, TOP_LIDERES,
} from '../public/js/public-index/jugadores-web.js';
import { calcularEstadisticas, referenciaCopa, percentilEn } from '../public/js/juego/estadisticas.js';

test('normaliza sin acentos, minúsculas y un espacio', () => {
    assert.equal(normalizarBusqueda('  José  RAMÍREZ-Ñúñez '), 'jose ramirez nunez');
    assert.equal(normalizarBusqueda(null), '');
});

test('prefijos desde cada palabra, de 3 letras en adelante', () => {
    const p = prefijosBusqueda('José Luis Ramírez');
    for (const x of ['jos', 'jose', 'jose l', 'jose luis r', 'jose luis ramirez', 'lui', 'luis ram', 'ram', 'ramirez']) assert.ok(p.includes(x), x);
    for (const x of ['jo', 'jose ', 'mirez', 'ramirez jose']) assert.ok(!p.includes(x), x);
    assert.equal(new Set(p).size, p.length);
    assert.deepEqual(prefijosBusqueda('Li'), []);
    assert.deepEqual(prefijosBusqueda('Ana'), ['ana']);
});

test('los prefijos no pasan de 30 letras', () => {
    const p = prefijosBusqueda('Maximiliano Alejandro Hernandez Gutierrez');
    assert.ok(p.every(x => x.length <= 30));
    assert.ok(p.includes('maximiliano alejandro hernande'));
    assert.ok(p.includes('gutierrez'));
});

test('término de búsqueda: mínimo 3 letras y recortado a 30', () => {
    assert.equal(terminoBusqueda('Jo'), null);
    assert.equal(terminoBusqueda(' Ramí '), 'rami');
    assert.equal(terminoBusqueda('a'.repeat(40)).length, 30);
    assert.equal(LIMITE_BUSQUEDA, 5);
});

const j = (id, nombre, s = {}) => ({ id, nombre, partidos: 0, goles: 0, faltas: 0, torneos: 0, campeonatos: 0, campeonGoleador: 0, mvp: 0, ...s });

test('top por categoría: sin ceros, empate por nombre y promedio con mínimo 5 partidos', () => {
    const lista = [j('a', 'BETO', { goles: 5, partidos: 10 }), j('b', 'ANA', { goles: 5, partidos: 4 }), j('c', 'CARLOS', { goles: 0, partidos: 20 })];
    assert.deepEqual(topCategoria(lista, 'goles').map(x => x.id), ['b', 'a']);
    assert.deepEqual(topCategoria(lista, 'partidos').map(x => x.id), ['c', 'a', 'b']);
    assert.deepEqual(topCategoria(lista, 'promedio').map(x => x.id), ['a']);
    assert.deepEqual(topCategoria(lista, 'mvp'), []);
});

test('líderes guardan solo a los que aparecen, hasta 10 por categoría', () => {
    const lista = Array.from({ length: 15 }, (_, i) => j('j' + i, 'J' + String(i).padStart(2, '0'), { goles: i + 1, partidos: 1 }));
    const l = lideresDesde(lista);
    assert.equal(l.listas.goles.length, TOP_LIDERES);
    assert.equal(l.listas.goles[0], 'j14');
    assert.equal(Object.keys(l.jugadores).length, 15);
    assert.deepEqual(l.jugadores.j14, { nombre: 'J14', partidos: 1, goles: 15, faltas: 0, torneos: 0, campeonatos: 0, campeonGoleador: 0, mvp: 0 });
});

test('fusionar: entra quien supera al último y se quitan los unificados', () => {
    const lista = Array.from({ length: 12 }, (_, i) => j('j' + i, 'J' + String(i).padStart(2, '0'), { goles: i + 1 }));
    const guardado = lideresDesde(lista);
    const r = fusionarLideres(guardado, [j('nuevo', 'NUEVO', { goles: 50 }), j('j11', 'J11', { goles: 13 })], ['j10']);
    assert.deepEqual(r.listas.goles.slice(0, 3), ['nuevo', 'j11', 'j9']);
    assert.ok(!r.listas.goles.includes('j10'));
    assert.equal(r.jugadores.j11.goles, 13);
    // Es lo mismo que rehacerlo con la lista completa ya cambiada
    const completa = lista.filter(x => x.id !== 'j10' && x.id !== 'j11').concat([j('nuevo', 'NUEVO', { goles: 50 }), j('j11', 'J11', { goles: 13 })]);
    assert.ok(mismosLideres(r, lideresDesde(completa)));
});

test('mismosLideres detecta cambios de cifras, nombre y orden', () => {
    const a = lideresDesde([j('a', 'A', { goles: 2 }), j('b', 'B', { goles: 1 })]);
    assert.ok(mismosLideres(a, lideresDesde([j('a', 'A', { goles: 2 }), j('b', 'B', { goles: 1 })])));
    assert.ok(!mismosLideres(a, lideresDesde([j('a', 'A', { goles: 3 }), j('b', 'B', { goles: 1 })])));
    assert.ok(!mismosLideres(a, lideresDesde([j('a', 'AA', { goles: 2 }), j('b', 'B', { goles: 1 })])));
    assert.ok(!mismosLideres(a, null));
});

test('listas para la web: 5 por categoría con su id', () => {
    const lista = Array.from({ length: 8 }, (_, i) => j('j' + i, 'J' + i, { goles: i + 1 }));
    const l = listasLideres(lideresDesde(lista));
    assert.equal(l.goles.length, 5);
    assert.equal(l.goles[0].id, 'j7');
    assert.equal(l.goles[0].goles, 8);
});

test('jugador de la web desde su documento', () => {
    assert.deepEqual(jugadorWeb('x', { nombre: 'ANA', goles: 3, fechaNacimiento: '2010-01-02', prefijos: ['ana'] }),
        { id: 'x', nombre: 'ANA', partidos: 0, goles: 3, faltas: 0, torneos: 0, campeonatos: 0, campeonGoleador: 0, mvp: 0, anioNacimiento: null });
    assert.equal(jugadorWeb('y', { nombre: 'B', anioNacimiento: 2011 }).anioNacimiento, 2011);
});

test('carta de Copa con referencia: igual que con la lista completa', () => {
    const lista = Array.from({ length: 30 }, (_, i) => j('c' + i, 'C' + i, { partidos: i, goles: (i * 7) % 11, mvp: i % 3, faltas: i % 4, torneos: i % 5, campeonatos: i % 2 }));
    const completa = calcularEstadisticas(lista, 2026);
    const ref = referenciaCopa(lista);
    const sueltos = lista.map(x => calcularEstadisticas([x], 2026, ref)[0]);
    sueltos.forEach((s, i) => {
        for (const k of ['tiro', 'velocidad', 'pase', 'defensa', 'control', 'porteria', 'media']) assert.equal(s[k], completa[i][k], `${s.id} ${k}`);
    });
});

test('referencia de Copa con muchos jugadores: 101 puntos y lugar aproximado', () => {
    const lista = Array.from({ length: 500 }, (_, i) => j('m' + i, 'M' + i, { partidos: i % 50, goles: i % 37 }));
    const ref = referenciaCopa(lista);
    assert.equal(ref.golesPartido.length, 101);
    assert.equal(percentilEn([1, 2, 3], 0), 0);
    assert.equal(percentilEn([1, 2, 3], 9), 1);
    assert.equal(percentilEn([1, 2, 3], 2.5), 0.75);
    assert.equal(percentilEn([2, 2, 2], 5), 0.5);
});
