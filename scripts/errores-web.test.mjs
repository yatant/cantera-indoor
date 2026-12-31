// Errores de la web (public/js/errores-web-calc.js). agruparErrores: mismos casos que ErroresWebTest.kt.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { seReporta, limpiarTexto, limpiarOrigen, limpiarPagina, navegadorCorto, huella, agruparErrores } from '../public/js/errores-web-calc.js';

const UA = 'Mozilla/5.0 (Linux; Android 14; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Mobile Safari/537.36';

test('solo se reportan fallos nuestros', () => {
    assert.ok(seReporta({ mensaje: 'TypeError: x is undefined' }, UA));
    assert.ok(!seReporta({ mensaje: '' }, UA));
    assert.ok(!seReporta({ mensaje: 'Script error.' }, UA));
    assert.ok(!seReporta({ mensaje: 'TypeError: Failed to fetch' }, UA));
    assert.ok(!seReporta({ mensaje: 'TypeError: x', origen: 'chrome-extension://abc/x.js' }, UA));
    assert.ok(!seReporta({ mensaje: 'AbortError: cancelado', nombre: 'AbortError' }, UA));
    assert.ok(!seReporta({ mensaje: 'FirebaseError: offline', codigo: 'unavailable' }, UA));
    assert.ok(seReporta({ mensaje: 'FirebaseError: permisos', codigo: 'permission-denied' }, UA));
    assert.ok(!seReporta({ mensaje: 'TypeError: x' }, 'Googlebot/2.1'));
});

test('no viajan correos, teléfonos ni parámetros', () => {
    assert.equal(limpiarTexto('Error de ana.p@correo.com al 6271234567', 300), 'Error de (correo) al #');
    assert.equal(limpiarTexto('en https://canteraindoor.com/x?token=abc#z fin', 300), 'en https://canteraindoor.com/x fin');
    assert.equal(limpiarTexto('a'.repeat(400), 300).length, 300);
});

test('el origen es igual en cualquier versión publicada', () => {
    assert.equal(limpiarOrigen('https://canteraindoor.com/v/abc123/js/tv.js:20'), '/js/tv.js:20');
    assert.equal(limpiarOrigen('https://cantera-indoor.web.app/js/tv.js?nav=3:20'), '/js/tv.js:20');
    assert.equal(limpiarOrigen('https://unpkg.com/vue@3.5.44/dist/vue.js:1'), 'https://unpkg.com/vue@3.5.44/dist/vue.js:1');
});

test('la página va sin ids', () => {
    assert.equal(limpiarPagina('/'), '/');
    assert.equal(limpiarPagina('/jugadores/ana-perez'), '/jugadores/…');
    assert.equal(limpiarPagina('/admin/tienda/caja'), '/admin/tienda/caja');
});

test('navegador corto', () => {
    assert.equal(navegadorCorto(UA), 'Chrome 141 · Android');
    assert.equal(navegadorCorto('Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605 (KHTML, like Gecko) Version/26.0 Mobile Safari/604.1'), 'Safari 26 · iOS');
    assert.equal(navegadorCorto('Mozilla/5.0 (Windows NT 10.0) AppleWebKit/537 (KHTML, like Gecko) Chrome/141.0 Safari/537 Edg/141.0'), 'Edge 141 · Windows');
    assert.equal(navegadorCorto(''), 'Otro navegador · otro sistema');
});

test('la huella son 8 hexadecimales y cambia con el texto', () => {
    assert.match(huella('a'), /^[0-9a-f]{8}$/);
    assert.equal(huella('a'), huella('a'));
    assert.notEqual(huella('a'), huella('b'));
});

test('agrupa el mismo error de varios días, el más reciente primero', () => {
    const d = (id, dia, mensaje, veces, navegador = 'Chrome') => ({ id, dia, mensaje, origen: 'o', pagina: '/', navegador, veces });
    const r = agruparErrores([d('1', '2026-12-01', 'A', 2, 'Safari'), d('2', '2026-12-03', 'A', 1), d('3', '2026-12-02', 'B', 9)]);
    assert.deepEqual(r.map(g => [g.mensaje, g.veces, g.dias, g.ultimoDia, g.navegador, g.ids]), [
        ['A', 3, 2, '2026-12-03', 'Chrome', ['2', '1']], ['B', 9, 1, '2026-12-02', 'Chrome', ['3']],
    ]);
});

test('todas las páginas del panel, la web y la TV cargan el reporte antes que los demás scripts', () => {
    const raiz = new URL('../public/', import.meta.url);
    const panel = readdirSync(new URL('admin/', raiz), { recursive: true }).filter(f => f.endsWith('.html')).map(f => 'admin/' + f);
    for (const f of ['index.html', 'tv.html', 'estreno.html', 'manual.html', ...panel]) {
        const primero = /<script(?! type="application\/ld)[^>]*>/.exec(readFileSync(new URL(f, raiz), 'utf8'))[0];
        assert.match(primero, /src="\/js\/errores-web\.js" defer/, f);
    }
});
