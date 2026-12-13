// Pruebas de public/js/public-index/en-vivo.js (marcador en vivo de las tres canchas en la web pública)
// y de arreglos de la web pública que se revisan en sus archivos (sitemap, manifiesto, privacidad, sw).
// La app Android no tiene web pública: no hay espejo en Kotlin. La caducidad es la misma que tv.js (estadoDe).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { VIVO_CADUCA_MS, vivoVigente, canchasEnVivo } from '../public/js/public-index/en-vivo.js';

const ahora = Date.parse('2026-12-13T20:00:00Z');
const hace = (ms) => new Date(ahora - ms).toISOString();
const leer = (ruta) => readFileSync(new URL('../public/' + ruta, import.meta.url), 'utf8');

test('un partido en vivo reciente está vigente', () => {
    const v = { status: 'live', actualizado: hace(60_000) };
    assert.equal(vivoVigente(v, ahora), v);
});

test('sin marcador, terminado o en espera no hay vivo', () => {
    assert.equal(vivoVigente(null, ahora), null);
    assert.equal(vivoVigente({ status: 'finished', actualizado: hace(1000) }, ahora), null);
    assert.equal(vivoVigente({ status: 'waiting' }, ahora), null);
});

test('un marcador sin actualizarse en 3 horas caduca (como en la TV)', () => {
    assert.equal(vivoVigente({ status: 'live', actualizado: hace(VIVO_CADUCA_MS + 1) }, ahora), null);
    assert.ok(vivoVigente({ status: 'live', actualizado: hace(VIVO_CADUCA_MS - 1) }, ahora));
    assert.equal(VIVO_CADUCA_MS, 3 * 60 * 60 * 1000);
});

test('un marcador sin fecha de actualización sigue vigente', () => {
    assert.ok(vivoVigente({ status: 'live' }, ahora));
});

test('marca en vivo cada cancha que tiene partido, no solo la elegida', () => {
    const vivos = {
        rapido: null,
        mini6: { status: 'live', actualizado: hace(5000) },
        f7: { status: 'live', actualizado: hace(VIVO_CADUCA_MS * 2) },
    };
    assert.deepEqual(canchasEnVivo(vivos, ahora), { mini6: true });
    assert.deepEqual(canchasEnVivo({}, ahora), {});
    assert.deepEqual(canchasEnVivo(undefined, ahora), {});
});

test('la web escucha en vivo las tres canchas, no solo la elegida', () => {
    const app = leer('js/public-app.js');
    assert.match(app, /CANCHAS\.forEach\(c => onValue\(ref\(rtdb, `en_vivo\/\$\{enVivoId\(c\.id\)\}`\)/);
    assert.match(leer('index.html'), /v-if="canchasEnVivo\[c\.id\]" class="cancha-vivo"/);
    assert.match(leer('sw.js'), /'\/js\/public-index\/en-vivo\.js'/);
});

test('el detalle del partido marca liguilla con los lugares del torneo y compara ganadores normalizados', () => {
    const html = leer('index.html');
    assert.doesNotMatch(html, /top: i < 4/);
    assert.doesNotMatch(html, /ganadorDe\(g\) !== g\./);
});

test('el sitemap no lleva la sección oculta Renta', () => {
    assert.doesNotMatch(leer('sitemap.xml'), /s=renta/);
});

test('el aviso de privacidad respeta el tema elegido', () => {
    assert.match(leer('privacidad.html'), /<script src="\/js\/tema\.js"><\/script>/);
});

test('el manifiesto usa el fondo de la web y tiene acceso directo a Salón', () => {
    const m = JSON.parse(leer('manifest.webmanifest'));
    assert.equal(m.background_color, '#f6f5f4');
    assert.ok(m.shortcuts.some(s => s.url === '/?s=salon'));
});
