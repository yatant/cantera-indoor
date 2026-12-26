// Página de estreno (/estreno): cuentas del recorrido y lo mínimo que la página debe cumplir.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { avance, enTramo, parabola, distanciaPara, parpadeo } from '../public/js/estreno/recorrido.js';

const leer = (r) => readFileSync(new URL('../public/' + r, import.meta.url), 'utf8');
const tramos = [{ ini: 0, fin: 100 }, { ini: 300, fin: 400 }, { ini: 600, fin: 700 }];

test('avance: quieto en cada parada, volando entre ellas y sin pasarse', () => {
    assert.equal(avance(-50, tramos), 0, 'rebote de iOS arriba de todo');
    assert.equal(avance(80, tramos), 0);
    assert.equal(avance(200, tramos), 0.5);
    assert.equal(avance(350, tramos), 1);
    assert.equal(avance(450, tramos), 1.25);
    assert.equal(avance(9999, tramos), 2);
    assert.equal(avance(10, []), 0);
});

test('tramo, tiro y lámparas', () => {
    assert.equal(enTramo(350, tramos[1]), 0.5);
    assert.equal(enTramo(0, tramos[1]), 0);
    assert.deepEqual([0, 0.5, 1].map(t => parabola(t, 80)), [0, 80, 0]);
    assert.equal(parpadeo(0), 0);
    assert.equal(parpadeo(5), 1);
});

test('distancia: en un teléfono hay que alejarse más que en una computadora', () => {
    const base = { az: 0.3, el: 0.5, fov: 32, fx: 1, fy: 1 };
    assert.ok(distanciaPara([100, 50, 60], { ...base, aspecto: 0.46 }) > distanciaPara([100, 50, 60], { ...base, aspecto: 1.7 }));
});

test('lo que sigue: están los cuatro letreros y cada uno tiene su dibujo', () => {
    const h = leer('estreno.html');
    for (const t of ['Caja de bateo', 'Tochito', 'Área infantil', 'Comidas y bebidas']) assert.ok(h.includes(`<h3>${t}</h3>`), t);
    assert.match(h, /La Cantera<\/span> <span[^>]*>Sports Complex/);
    assert.match(h, /Academia <b>Savage Parral<\/b>/);
    for (const [, id] of h.matchAll(/<use[^>]* href="#([^"]+)"/g)) assert.ok(h.includes(`<symbol id="${id}"`), id);
});

test('tablero: cada renglón tiene su cara, porque se emparejan por orden', () => {
    const h = leer('estreno.html');
    assert.equal(h.match(/class="cara[ "]/g).length, h.match(/class="funcion"/g).length);
});

test('la página no sale en buscadores mientras es vista previa, y no lleva style fijos', () => {
    const h = leer('estreno.html');
    assert.match(h, /name="robots" content="noindex"/);
    assert.doesNotMatch(h, /\sstyle="/);
    assert.doesNotMatch(leer('sitemap.xml'), /estreno/);
});
