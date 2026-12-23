// Plantillas del panel (Vue en el DOM): un `\"` dentro de un atributo rompe la compilación de toda la página
// («Invalid or unexpected token») y la deja en blanco. Pasó en Gastos, Escuela, Pádel y Jugadores.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const RAIZ = new URL('../public/admin/', import.meta.url).pathname;
const html = (dir) => readdirSync(dir, { withFileTypes: true })
    .flatMap(e => (e.isDirectory() ? html(join(dir, e.name)) : e.name.endsWith('.html') ? [join(dir, e.name)] : []));

test('ninguna plantilla del panel tiene \\" (rompe Vue)', () => {
    const malas = html(RAIZ).flatMap(p => readFileSync(p, 'utf8').split('\n')
        .map((l, i) => (l.includes('\\"') ? `${p.slice(RAIZ.length)}:${i + 1}` : null)).filter(Boolean));
    assert.deepEqual(malas, []);
});
