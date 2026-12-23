// Pruebas de herramientas/construir-web.mjs: reescritura de rutas hacia /v/<hash>/ y hash estable.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { hashDeArchivos, reescribirHtml, reescribirCodigo, reescribirSw } from '../herramientas/construir-web.mjs';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const P = '/v/abc123';

test('HTML: scripts, hojas, modulepreload y fuentes van a /v/<hash>/; lo externo y los íconos no', () => {
    const html = `<link rel="stylesheet" href="/css/cantera.css">
<link rel="modulepreload" href="/js/public-app.js">
<link rel="preload" href="/fonts/saira.woff2" as="font">
<script src="/js/tema.js"></script>
<script type="module" src='/js/admin/jornada/index.js'></script>
<link rel="icon" href="/icons/icono.svg">
<script src="https://unpkg.com/vue@3/dist/vue.global.prod.js"></script>
<a href="/jugadores">Jugadores</a>`;
    const r = reescribirHtml(html, P);
    assert.match(r, /href="\/v\/abc123\/css\/cantera\.css"/);
    assert.match(r, /href="\/v\/abc123\/js\/public-app\.js"/);
    assert.match(r, /href="\/v\/abc123\/fonts\/saira\.woff2"/);
    assert.match(r, /src="\/v\/abc123\/js\/tema\.js"/);
    assert.match(r, /src='\/v\/abc123\/js\/admin\/jornada\/index\.js'/);
    assert.match(r, /href="\/icons\/icono\.svg"/);
    assert.match(r, /src="https:\/\/unpkg\.com/);
    assert.match(r, /href="\/jugadores"/);
});

test('código: cadenas, import() y url() con ruta absoluta; lo relativo y otras rutas no cambian', () => {
    const js = `const A=['/js/tv.js',"/css/tv.css",\`/js/x.js\`];import("/js/admin/comun/firebase.js");import './utils.js';fetch('/admin/');const t='/jsx/no';`;
    const r = reescribirCodigo(js, P);
    assert.equal(r, `const A=['/v/abc123/js/tv.js',"/v/abc123/css/tv.css",\`/v/abc123/js/x.js\`];import("/v/abc123/js/admin/comun/firebase.js");import './utils.js';fetch('/admin/');const t='/jsx/no';`);
    assert.equal(reescribirCodigo(`src:url(/fonts/a.woff2) format("woff2");b{background:url('/fonts/b.woff2')}`, P),
        `src:url(/v/abc123/fonts/a.woff2) format("woff2");b{background:url('/v/abc123/fonts/b.woff2')}`);
});

test('sw.js: VERSION lleva el hash y solo la lista de esenciales cambia de ruta', () => {
    const sw = `const VERSION = 'cantera-v53';\nconst ESENCIALES = ['/', '/css/a.css', '/js/b.js', '/icons/c.png'];\nconst OTRA = '/js/no-se-toca.js';`;
    const r = reescribirSw(sw, P, 'abc123');
    assert.match(r, /const VERSION = 'cantera-v53-abc123';/);
    assert.match(r, /\['\/', '\/v\/abc123\/css\/a\.css', '\/v\/abc123\/js\/b\.js', '\/icons\/c\.png'\]/);
    assert.match(r, /const OTRA = '\/js\/no-se-toca\.js';/);
    assert.throws(() => reescribirSw('const VERSION = "x";', P, 'h'), /VERSION/);
});

test('hash: mismo contenido → mismo hash sin importar el orden; cualquier byte lo cambia', () => {
    const a = { ruta: 'js/a.js', bytes: Buffer.from('uno') };
    const b = { ruta: 'css/b.css', bytes: Buffer.from('dos') };
    assert.equal(hashDeArchivos([a, b]), hashDeArchivos([b, a]));
    assert.match(hashDeArchivos([a, b]), /^[0-9a-f]{10}$/);
    assert.notEqual(hashDeArchivos([a, b]), hashDeArchivos([a, { ...b, bytes: Buffer.from('tres') }]));
    assert.notEqual(hashDeArchivos([a]), hashDeArchivos([{ ...a, ruta: 'js/otro.js' }]));
});

test('los HTML de public/ apuntan a JS, CSS y fuentes con ruta absoluta (si no, no se versionarían)', () => {
    const relativas = [];
    const recorrer = (dir) => {
        for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
            const f = path.join(dir, e.name);
            if (e.isDirectory()) recorrer(f);
            else if (e.name.endsWith('.html')) {
                const texto = fs.readFileSync(f, 'utf8');
                for (const m of texto.matchAll(/\s(?:src|href)=["']([^"'#]+\.(?:m?js|css|woff2))["']/g)) {
                    if (!/^(\/|https?:)/.test(m[1])) relativas.push(`${path.relative(RAIZ, f)}: ${m[1]}`);
                }
            }
        }
    };
    recorrer(path.join(RAIZ, 'public'));
    assert.deepEqual(relativas, []);
});

test('firebase.json: /v/** con caché de un año y js/, css/, HTML y sw.js sin caché', () => {
    const { hosting } = JSON.parse(fs.readFileSync(path.join(RAIZ, 'firebase.json'), 'utf8'));
    const cache = (fuente) => hosting.headers.find(h => h.source === fuente)?.headers.find(x => x.key === 'Cache-Control')?.value;
    assert.equal(cache('/v/**'), 'public, max-age=31536000, immutable');
    assert.equal(cache('/@(js|css)/**'), 'no-cache');
    assert.equal(cache('**/*.@(html|webmanifest)'), 'no-cache');
    assert.equal(cache('/sw.js'), 'no-cache');
    // Ninguna regla sin caché puede alcanzar /v/ (la de un año perdería)
    assert.ok(!hosting.headers.some(h => /^\*\*\/\*\.@\([^)]*(js|css)/.test(h.source)));
});
