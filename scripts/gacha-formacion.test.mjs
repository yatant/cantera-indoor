// Reglas puras de las secciones Formación y Equipo del gacha (public/js/juego/gacha/formacion.js):
// lugares en la cancha, cambios banca ↔ titulares, orden por poder y menú de mejoras.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    LISTA_FORMACIONES, papelesFormacion, lugaresFormacion, cambiarJugadores, ordenarPorPoder, MENU_MEJORAS,
} from '../public/js/juego/gacha/formacion.js';
import { FORMACIONES_VALIDAS, POR_EQUIPO } from '../public/js/juego/gacha/reglas.js';

const usuario = (extra = {}) => ({
    jugadores: Object.fromEntries('abcdefghi'.split('').map(id => [id, { nivel: 1 }])),
    alineacion: ['a', 'b', 'c', 'd', 'e', 'f'], alineacionB: [], formacion: '2-1-2', ...extra,
});

test('las formaciones de la sección son las válidas del gacha y cada una da 6 lugares dentro de la cancha', () => {
    assert.deepEqual(LISTA_FORMACIONES, FORMACIONES_VALIDAS);
    for (const f of LISTA_FORMACIONES) {
        const l = lugaresFormacion(f);
        assert.equal(l.length, POR_EQUIPO, f);
        for (const p of l) { assert.ok(p.left > 0 && p.left < 100, f); assert.ok(p.top > 0 && p.top < 100, f); }
        assert.ok(l.slice(1).every(p => p.top < l[0].top - 10), `${f}: el portero va abajo de todos, con espacio`);
        assert.equal(papelesFormacion(f).length, POR_EQUIPO, f);
    }
    assert.deepEqual(lugaresFormacion('9-9-9'), lugaresFormacion('2-1-2'), 'una desconocida usa la 2-1-2');
});

test('los titulares no se amontonan: cada fila a su altura y separados a lo ancho', () => {
    for (const f of LISTA_FORMACIONES) {
        const l = lugaresFormacion(f), papeles = papelesFormacion(f);
        for (let a = 0; a < l.length; a++) for (let b = a + 1; b < l.length; b++) {
            const misma = l[a].top === l[b].top;
            assert.ok(misma ? Math.abs(l[a].left - l[b].left) >= 30 : Math.abs(l[a].top - l[b].top) >= 20, `${f}: lugares ${a} y ${b} muy juntos`);
            if (papeles[a] === papeles[b]) assert.equal(l[a].top, l[b].top, `${f}: la misma fila va a la misma altura`);
        }
    }
    assert.deepEqual(lugaresFormacion('3-1-1').slice(1, 4).map(p => p.left), [16, 84, 50], 'en la fila se respeta izquierda-derecha del motor');
});

test('el papel de cada lugar sale de las filas de la formación', () => {
    assert.deepEqual(papelesFormacion('2-1-2'), ['portero', 'defensa', 'defensa', 'medio', 'delantero', 'delantero']);
    assert.deepEqual(papelesFormacion('1-2-2'), ['portero', 'defensa', 'medio', 'medio', 'delantero', 'delantero']);
    assert.deepEqual(papelesFormacion('3-1-1'), ['portero', 'defensa', 'defensa', 'defensa', 'medio', 'delantero']);
    assert.deepEqual(papelesFormacion('1-3-1'), ['portero', 'defensa', 'medio', 'medio', 'medio', 'delantero']);
    assert.deepEqual(papelesFormacion('x'), papelesFormacion('2-1-2'));
});

test('el de la banca entra en el lugar del titular, sin importar el orden en que se toquen', () => {
    const u = usuario();
    assert.deepEqual(cambiarJugadores(u, 'g', 'c').alineacion, ['a', 'b', 'g', 'd', 'e', 'f']);
    assert.deepEqual(cambiarJugadores(u, 'c', 'g').alineacion, ['a', 'b', 'g', 'd', 'e', 'f']);
    assert.deepEqual(cambiarJugadores(u, 'g', 'a').alineacion[0], 'g', 'puede entrar de portero');
});

test('dos titulares cambian de lugar', () => {
    assert.deepEqual(cambiarJugadores(usuario(), 'a', 'f').alineacion, ['f', 'b', 'c', 'd', 'e', 'a']);
});

test('nadie queda en las dos alineaciones: el que sale toma el lugar del que entra en la segunda', () => {
    const u = usuario({ alineacionB: ['g', 'h', 'i'] });
    const n = cambiarJugadores(u, 'h', 'b');
    assert.deepEqual(n.alineacion, ['a', 'h', 'c', 'd', 'e', 'f']);
    assert.deepEqual(n.alineacionB, ['g', 'b', 'i']);
    assert.ok(!n.alineacionB.some(id => n.alineacion.includes(id)));
});

test('sin cambio: dos de la banca, el mismo jugador o uno que no tienes', () => {
    const u = usuario();
    assert.equal(cambiarJugadores(u, 'g', 'h'), u);
    assert.equal(cambiarJugadores(u, 'a', 'a'), u);
    assert.equal(cambiarJugadores(u, 'zz', 'a'), u);
    assert.equal(cambiarJugadores(u, null, 'a'), u);
});

test('la lista va del más poderoso al más débil y los empates no brincan', () => {
    const poder = { a: 10, b: 50, c: 30, d: 50 };
    assert.deepEqual(ordenarPorPoder(['a', 'b', 'c', 'd'], id => poder[id]), ['b', 'd', 'c', 'a']);
    assert.deepEqual(ordenarPorPoder(['d', 'c', 'b', 'a'], id => poder[id]), ['b', 'd', 'c', 'a']);
});

test('el menú de mejoras trae nivel, estrellas, categoría, habilidades, potencial, botín, equipamiento, artefactos y almas', () => {
    assert.deepEqual(MENU_MEJORAS.map(o => o.id), ['nivel', 'estrellas', 'categoria', 'habilidades', 'potencial', 'botin', 'equipamiento', 'artefactos', 'almas']);
    assert.ok(MENU_MEJORAS.every(o => o.icono.startsWith('fa-') && o.nombre));
});
