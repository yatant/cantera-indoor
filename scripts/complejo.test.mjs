import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LUGARES, MODOS, ATAJOS, PLANO, SECCIONES, lugarDe, lugarDeModo, modosDe, momentoDe } from '../public/js/juego/complejo/lugares.js';
import { IDS, JUEGOS } from '../public/js/juego/arcade/reglas.js';

test('todo se abre desde el complejo: cada modo está en un solo lugar y no falta ninguno', () => {
    const puestos = LUGARES.flatMap(l => l.modos);
    assert.equal(new Set(puestos).size, puestos.length);
    assert.deepEqual([...puestos].sort(), Object.keys(MODOS).sort());
    for (const id of ATAJOS) assert.ok(MODOS[id].seccion, id);
});

test('cada minijuego está en el lugar que dicen sus reglas', () => {
    for (const id of IDS) assert.equal(lugarDeModo(id)?.id, JUEGOS[id].lugar, id);
});

test('plano: ningún lugar se encima con otro', () => {
    for (const a of LUGARES) for (const b of LUGARES) {
        if (a.id >= b.id) continue;
        const x = Math.abs(a.x - b.x) - a.medio[0] - b.medio[0], z = Math.abs(a.z - b.z) - a.medio[1] - b.medio[1];
        assert.ok(x >= 0 || z >= 0, `${a.id} y ${b.id}`);
    }
});

test('plano: el acomodo del complejo real', () => {
    const p = PLANO;
    // Izquierda, de atrás hacia la calle: Roja, caja de bateo, Pádel Negra y Pádel Azul
    assert.ok(p.roja.z < p.bateo.z && p.bateo.z < p.padelNegra.z && p.padelNegra.z < p.padelAzul.z);
    assert.ok(p.padelNegra.x === p.padelAzul.x && p.padelNegra.medio[1] > p.padelNegra.medio[0], 'pádel verticales, una arriba de la otra');
    for (const id of ['infantil', 'comidas']) assert.ok(p.padelAzul.x < p[id].x && p[id].x < p.oficinas.x, `${id} entre la Pádel Azul y las oficinas`);
    assert.ok(p.azul.x > p.roja.x && p.verde.z > p.azul.z);
});

test('sin teclado no sale «2 jugadores»', () => {
    assert.ok(modosDe(lugarDe('azul')).includes('dos')); assert.ok(!modosDe(lugarDe('azul'), { teclado: false }).includes('dos'));
});

test('la luz sigue la hora', () => assert.deepEqual([3, 6, 12, 17, 19, 20, 23].map(momentoDe), ['noche', 'dia', 'dia', 'tarde', 'tarde', 'noche', 'noche']));

test('juego.html y juego.js: ya no queda nada de la Copa vieja', () => {
    const html = readFileSync(new URL('../public/juego.html', import.meta.url), 'utf8'), js = readFileSync(new URL('../public/js/juego/juego.js', import.meta.url), 'utf8');
    for (const id of ['p-seleccion', 'p-reto', 'p-fin"', 'p-gacha-menu']) assert.ok(!html.includes(`id="${id}`), id);
    for (const [, id] of js.matchAll(/\$\('([\w-]+)'\)/g)) assert.ok(html.includes(`id="${id}"`), `falta #${id}`);
    assert.equal(SECCIONES.length, 22);
});
