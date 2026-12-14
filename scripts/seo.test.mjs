// Pruebas del SEO de la web pública: public/js/public-index/seo.js, robots.txt, sitemap.xml,
// metadatos de las páginas y que no queden estilos ni scripts en línea.
// El SEO solo existe en la web: no tiene espejo en la app Android.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { metaDeVista, aplicarMeta, SITIO } from '../public/js/public-index/seo.js';

const PUBLIC = new URL('../public/', import.meta.url).pathname;
const leer = (ruta) => readFileSync(join(PUBLIC, ruta), 'utf8');

test('portada: título con la marca y canónica en la raíz', () => {
    const m = metaDeVista({ seccion: 'partidos' });
    assert.match(m.titulo, /^Cantera Indoor/);
    assert.equal(m.canonica, `${SITIO}/`);
    assert.ok(m.descripcion.length > 70 && m.descripcion.length <= 160, 'descripción entre 70 y 160 caracteres');
});

test('torneos: con y sin torneo elegido', () => {
    assert.equal(metaDeVista({ seccion: 'torneos' }).canonica, `${SITIO}/torneos`);
    const m = metaDeVista({ seccion: 'torneos', torneo: { nombre: 'Liga Libre' } });
    assert.match(m.titulo, /^Liga Libre · Torneos/);
    assert.match(m.descripcion, /Liga Libre/);
});

test('jugadores y ficha de jugador', () => {
    assert.equal(metaDeVista({ seccion: 'jugadores' }).canonica, `${SITIO}/jugadores`);
    const m = metaDeVista({ seccion: 'jugadores', jugador: { id: 'luis ramírez', nombre: 'Luis Ramírez', partidos: 1, goles: 12 } });
    assert.equal(m.canonica, `${SITIO}/jugador/luis%20ram%C3%ADrez`);
    assert.match(m.titulo, /^Luis Ramírez · Jugadores/);
    assert.match(m.descripcion, /1 partido, 12 goles/);
    assert.doesNotMatch(metaDeVista({ jugador: { id: 'x', nombre: 'X' } }).descripcion, /: /, 'sin estadísticas no pone lista');
});

test('página de equipo, comparación y salón de la fama', () => {
    const e = metaDeVista({ seccion: 'torneos', equipo: { torneoId: 'liga1', equipo: 'Águilas FC', torneo: 'Liga Libre', posicion: 2, total: 8 } });
    assert.equal(e.canonica, `${SITIO}/equipo/liga1/%C3%81guilas%20FC`);
    assert.match(e.titulo, /^Águilas FC · Liga Libre/);
    assert.match(e.descripcion, /2º de 8 en la tabla/);
    const c = metaDeVista({ seccion: 'jugadores', jugador: { id: 'a' }, comparacion: { a: { id: 'a', nombre: 'Ana' }, b: { id: 'b c', nombre: 'Beto' } } });
    assert.equal(c.canonica, `${SITIO}/jugador/a/vs/b%20c`);
    assert.match(c.titulo, /^Ana vs Beto/);
    const s = metaDeVista({ seccion: 'salon' });
    assert.equal(s.canonica, `${SITIO}/salon`);
    for (const m of [e, c, s]) assert.ok(m.descripcion.length > 70 && m.descripcion.length <= 160, m.descripcion);
});

test('actividad y página de un torneo', () => {
    const a = metaDeVista({ seccion: 'actividad' });
    assert.equal(a.canonica, `${SITIO}/actividad`);
    assert.match(a.titulo, /^Actividad/);
    const t = metaDeVista({ seccion: 'salon', torneoPagina: { torneoId: 'copa 1', nombre: 'Copa Otoño', campeon: 'Tigres' } });
    assert.equal(t.canonica, `${SITIO}/torneo/copa%201`);
    assert.match(t.titulo, /^Copa Otoño · Torneos/);
    assert.match(t.descripcion, /^Tigres, campeón de Copa Otoño/);
    for (const m of [a, t]) assert.ok(m.descripcion.length > 70 && m.descripcion.length <= 160, m.descripcion);
});

test('renta tu cancha', () => {
    const m = metaDeVista({ seccion: 'renta' });
    assert.equal(m.canonica, `${SITIO}/renta`);
    assert.match(m.titulo, /^Renta tu cancha/);
    assert.ok(m.descripcion.length > 70 && m.descripcion.length <= 160);
});

test('partido abierto: título con los equipos y canónica en la portada', () => {
    const m = metaDeVista({ seccion: 'partidos', partido: { local: 'Tigres', visitor: 'Pumas' } });
    assert.equal(m.titulo, 'Tigres vs Pumas · Cantera Indoor');
    assert.equal(m.canonica, `${SITIO}/`);
});

test('aplicarMeta escribe título, descripción, canónica y Open Graph', () => {
    const attrs = {};
    const doc = { title: '', head: { querySelector: (sel) => ({ setAttribute: (a, v) => { attrs[sel] = v; } }) } };
    aplicarMeta(doc, { titulo: 'T', descripcion: 'D', canonica: 'U' });
    assert.equal(doc.title, 'T');
    assert.equal(attrs['meta[name="description"]'], 'D');
    assert.equal(attrs['link[rel="canonical"]'], 'U');
    assert.equal(attrs['meta[property="og:url"]'], 'U');
    // Si falta una etiqueta no truena
    aplicarMeta({ title: '', head: { querySelector: () => null } }, { titulo: 'T', descripcion: 'D', canonica: 'U' });
});

test('robots.txt apunta al sitemap y bloquea el panel', () => {
    const r = leer('robots.txt');
    assert.match(r, /^Sitemap: https:\/\/cantera-indoor\.web\.app\/sitemap\.xml$/m);
    assert.match(r, /^Disallow: \/admin$/m);
    assert.match(r, /^Disallow: \/juego\/admin$/m);
});

test('sitemap.xml: solo páginas públicas e indexables', () => {
    const urls = [...leer('sitemap.xml').matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]);
    assert.ok(urls.includes(`${SITIO}/`));
    for (const u of urls) {
        assert.ok(u.startsWith(SITIO), u);
        assert.doesNotMatch(u, /\/(admin|tv|manual|presentacion)/, u);
    }
});

test('páginas indexables: title, description, canonical, Open Graph y JSON-LD válido', () => {
    for (const [archivo, ruta] of [['index.html', '/'], ['juego.html', '/juego'], ['privacidad.html', '/privacidad']]) {
        const h = leer(archivo);
        assert.match(h, /<html lang="es-MX">/, archivo);
        assert.match(h, /<title>[^<]{10,70}<\/title>/, archivo);
        assert.match(h, /<meta name="description" content="[^"]{50,160}">/, archivo);
        assert.ok(h.includes(`<link rel="canonical" href="${SITIO}${ruta}">`), archivo);
        assert.match(h, /<meta property="og:image" content="https:\/\/[^"]+">/, archivo);
        for (const m of h.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) JSON.parse(m[1]);
    }
});

test('páginas privadas o de pantalla llevan noindex', () => {
    for (const archivo of ['tv.html', 'manual.html', 'presentacion.html', '404.html', 'admin/index.html', 'juego/admin/index.html'])
        assert.match(leer(archivo), /<meta name="robots" content="noindex">/, archivo);
});

test('ningún HTML tiene <style> ni <script> en línea (salvo JSON-LD e import map)', () => {
    const html = [];
    const recorrer = (dir) => {
        for (const n of readdirSync(dir)) {
            const r = join(dir, n);
            if (statSync(r).isDirectory()) recorrer(r);
            else if (n.endsWith('.html')) html.push(r);
        }
    };
    recorrer(PUBLIC);
    for (const r of html) {
        const h = readFileSync(r, 'utf8');
        assert.doesNotMatch(h, /<style[\s>]/, r);
        for (const m of h.matchAll(/<script(\s[^>]*)?>([\s\S]*?)<\/script>/g)) {
            const attrs = m[1] || '';
            if (/type="application\/ld\+json"/.test(attrs)) continue;
            // El import map (solo JSON, no ejecuta código) no puede cargarse desde un archivo: el navegador lo exige en línea
            if (/type="importmap"/.test(attrs)) continue;
            assert.match(attrs, /\ssrc="/, `${r}: script en línea`);
        }
    }
});
