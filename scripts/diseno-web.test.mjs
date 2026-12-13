// Sistema de diseño de la web pública: un solo juego de tokens (cantera.css), un marco común
// (sitio.css) en portada, privacidad y 404, y nada de style="…" fijos en el HTML.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const leer = (r) => readFileSync(new URL('../public/' + r, import.meta.url), 'utf8');
// style="…" fijo (no :style de Vue)
const estilosFijos = (html) => [...html.matchAll(/(?<![:\w-])style="([^"]*)"/g)].map(m => m[1]);

test('cantera.css define los tokens de medidas y sombras', () => {
    const css = leer('css/cantera.css');
    for (const t of ['--radius-xs', '--radius-sm', '--radius:', '--radius-lg', '--pill', '--shadow:', '--shadow-lg', '--final', '--piso-rapido', '--piso-mini6', '--piso-f7'])
        assert.ok(css.includes(t), t);
});

test('las hojas de la web pública no definen otros tokens (--rd-*)', () => {
    for (const r of ['css/index.css', 'css/rediseno.css', 'css/sitio.css', 'css/privacidad.css', 'css/404.css', 'css/tv.css'])
        assert.doesNotMatch(leer(r), /--rd-/, r);
});

test('portada, privacidad y 404 cargan cantera.css y luego sitio.css', () => {
    for (const r of ['index.html', 'privacidad.html', '404.html']) {
        const h = leer(r);
        const a = h.indexOf('/css/cantera.css'), b = h.indexOf('/css/sitio.css');
        assert.ok(a > 0 && b > a, r);
        assert.match(h, /class="topbar"/, r);
        assert.match(h, /class="brand-mark"/, r);
        assert.match(h, /class="footer/, r);
    }
});

test('la 404 lleva a las cuatro secciones y al juego', () => {
    const h = leer('404.html');
    for (const ruta of ['"/"', '/?s=torneos', '/?s=jugadores', '/?s=salon', '/juego']) assert.ok(h.includes(ruta), ruta);
});

test('sin style="…" fijos en las páginas públicas', () => {
    for (const r of ['index.html', 'privacidad.html', '404.html', 'tv.html'])
        assert.deepEqual(estilosFijos(leer(r)), [], r);
});

test('las hojas de detalle no fijan el rojo: siguen el color de la cancha', () => {
    assert.doesNotMatch(leer('index.html'), /--tc:\s*#/);
    assert.match(leer('css/rediseno.css'), /\.sheet \{ --tc: var\(--primary\); \}/);
});

test('el service worker guarda sitio.css', () => {
    assert.match(leer('sw.js'), /'\/css\/sitio\.css'/);
});

test('el #app de las páginas no lleva enlaces de Vue (Vue no los lee)', () => {
    for (const pagina of ['index.html', 'tv.html', 'juego.html']) {
        const html = leer(pagina);
        const app = html.match(/<div id="app"[^>]*>/);
        if (!app) continue;
        assert.doesNotMatch(app[0], /\s(:|@|v-(?!cloak))/, pagina);
    }
    assert.match(leer('tv.html'), /class="tv" :class="\{ dormida: nocturno \}" @dblclick="pantallaCompleta"/);
});
