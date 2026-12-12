// Resultados del torneo en la web pública (public/js/public-index/resultados-torneo.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    resultadosOrdenados, paginar, totalPaginas, claveResultado, buscarResultado, partidoDeResultado,
} from '../public/js/public-index/resultados-torneo.js';

const juego = (dia, local = 'A', visitor = 'B') => ({
    timestamp: new Date(2026, 10, dia, 19, 30).toISOString(),
    local: { nombre: local, jugadores: [] }, visitor: { nombre: visitor, jugadores: [] },
});

test('ordena del más reciente al más viejo y quita partidos incompletos', () => {
    const games = [juego(3), juego(10), { timestamp: juego(20).timestamp, local: { nombre: 'X' } }, juego(5)];
    assert.deepEqual(resultadosOrdenados(games).map(g => new Date(g.timestamp).getDate()), [10, 5, 3]);
    assert.deepEqual(resultadosOrdenados(undefined), []);
});

test('pagina de 5 en 5 y ajusta la página al rango', () => {
    const lista = Array.from({ length: 12 }, (_, i) => i + 1);
    assert.equal(totalPaginas(12), 3);
    assert.equal(totalPaginas(0), 1);
    assert.deepEqual(paginar(lista, 1), { items: [1, 2, 3, 4, 5], pagina: 1, total: 3, desde: 1, hasta: 5 });
    assert.deepEqual(paginar(lista, 3), { items: [11, 12], pagina: 3, total: 3, desde: 11, hasta: 12 });
    assert.equal(paginar(lista, 9).pagina, 3);
    assert.equal(paginar(lista, 0).pagina, 1);
    assert.deepEqual(paginar([], 1), { items: [], pagina: 1, total: 1, desde: 0, hasta: 0 });
});

test('la clave encuentra el mismo partido y no inventa uno que no existe', () => {
    const games = [juego(3), juego(10, 'Leones', 'Tigres')];
    const clave = claveResultado(games[1]);
    assert.ok(clave);
    assert.equal(buscarResultado(games, clave), games[1]);
    assert.equal(buscarResultado(games, 'zzz'), null);
    assert.equal(buscarResultado(games, ''), null);
    assert.equal(claveResultado({}), '');
});

test('arma el partido para la hoja de detalle', () => {
    const g = juego(10, 'Leones', 'Tigres');
    const p = partidoDeResultado(g, { id: 't1', nombre: 'Liga Libre' });
    assert.equal(p.local, 'Leones');
    assert.equal(p.visitor, 'Tigres');
    assert.equal(p.torneoId, 't1');
    assert.equal(p.dia, 'Martes');
    assert.equal(p.hora, '19:30');
    assert.match(p.fechaTexto, /^Martes 10 nov · 19:30$/);
    assert.equal(p.resultado, g);
    assert.ok(p.esResultado && p.finalizado);
    assert.equal(p.key, 'r-' + claveResultado(g));
});
