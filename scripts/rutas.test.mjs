// Pruebas de rutas.js: direcciones limpias de la web pública y lectura de los enlaces de antes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rutaDe, leerRuta, canchaDeTV, sinNocturnoTV, rutaTV } from '../public/js/public-index/rutas.js';

test('rutas limpias de cada vista', () => {
    assert.equal(rutaDe({}), '/');
    assert.equal(rutaDe({ cancha: 'rapido' }), '/');
    assert.equal(rutaDe({ cancha: 'f7' }), '/cancha/f7');
    assert.equal(rutaDe({ cancha: 'rapido', semana: '2026-12-06' }), '/cancha/rapido/semana/2026-12-06');
    assert.equal(rutaDe({ cancha: 'f7', semana: 'mal' }), '/cancha/f7', 'una semana inválida no entra');
    assert.equal(rutaDe({ seccion: 'torneos', cancha: 'f7' }), '/torneos/f7');
    assert.equal(rutaDe({ seccion: 'torneos', cancha: 'f7', torneo: 'ZibgjSJrVe9ZqkpqW0o0' }), '/torneos/f7/ZibgjSJrVe9ZqkpqW0o0');
    assert.equal(rutaDe({ seccion: 'jugadores', cancha: 'f7' }), '/jugadores');
    assert.equal(rutaDe({ seccion: 'salon' }), '/salon');
    assert.equal(rutaDe({ seccion: 'actividad' }), '/actividad');
    assert.equal(rutaDe({ seccion: 'renta' }), '/renta');
    assert.equal(rutaDe({ cancha: 'mini6', detalle: { tipo: 'partido', key: 'Lunes-20:00' } }), '/partido/mini6/Lunes-20%3A00');
    assert.equal(rutaDe({ cancha: 'mini6', semana: '2026-12-06', detalle: { tipo: 'partido', key: 'Lunes-1' } }), '/partido/mini6/Lunes-1/semana/2026-12-06');
    assert.equal(rutaDe({ seccion: 'torneos', cancha: 'f7', detalle: { tipo: 'resultado', torneoId: 'T1', clave: 'a b' } }), '/torneos/f7/T1/resultado/a%20b');
    assert.equal(rutaDe({ cancha: 'f7', detalle: { tipo: 'vivo' } }), '/vivo/f7');
    assert.equal(rutaDe({ cancha: 'rapido', detalle: { tipo: 'quiniela' } }), '/quiniela/rapido');
});

test('cada ruta se lee igual que se armó', () => {
    const casos = [
        { seccion: 'partidos', cancha: 'f7' },
        { seccion: 'partidos', cancha: 'rapido', semana: '2026-12-06' },
        { seccion: 'torneos', cancha: 'f7', torneo: 'ZibgjSJrVe9ZqkpqW0o0' },
        { seccion: 'torneos', cancha: 'mini6' },
        { seccion: 'partidos', cancha: 'mini6', semana: '2026-12-06', detalle: { tipo: 'partido', key: 'Lunes-20:00 x' } },
        { seccion: 'torneos', cancha: 'f7', torneo: 'T1', detalle: { tipo: 'resultado', torneoId: 'T1', clave: '1712/ab' } },
        { seccion: 'partidos', cancha: 'f7', detalle: { tipo: 'vivo' } },
        { seccion: 'partidos', cancha: 'rapido', detalle: { tipo: 'quiniela' } },
    ];
    for (const v of casos) {
        const r = leerRuta(rutaDe(v));
        assert.equal(r.seccion, v.seccion, rutaDe(v));
        assert.equal(r.cancha, v.cancha);
        assert.equal(r.semana, v.semana || null);
        assert.deepEqual(r.detalle, v.detalle || null);
        if (v.seccion === 'torneos') assert.equal(r.torneo, v.torneo || null);
    }
    assert.deepEqual(leerRuta('/'), { seccion: null, cancha: null, torneo: null, semana: null, detalle: null });
    assert.equal(leerRuta('/jugadores').seccion, 'jugadores');
    assert.equal(leerRuta('/salon').seccion, 'salon');
    assert.equal(leerRuta('/actividad').seccion, 'actividad');
    assert.equal(leerRuta('/algo/raro').seccion, null);
});

test('los enlaces de antes (?s=…) se siguen abriendo', () => {
    assert.deepEqual(leerRuta('/', '?c=f7'), { seccion: null, cancha: 'f7', torneo: null, semana: null, detalle: null });
    const t = leerRuta('/', '?s=torneos&c=f7&t=ZibgjSJrVe9ZqkpqW0o0');
    assert.equal(t.seccion, 'torneos'); assert.equal(t.cancha, 'f7'); assert.equal(t.torneo, 'ZibgjSJrVe9ZqkpqW0o0');
    assert.deepEqual(leerRuta('/', '?p=Lunes-1&sem=2026-12-06').detalle, { tipo: 'partido', key: 'Lunes-1' });
    assert.equal(leerRuta('/', '?p=Lunes-1&sem=2026-12-06').semana, '2026-12-06');
    assert.deepEqual(leerRuta('/', '?s=torneos&t=T&r=K').detalle, { tipo: 'resultado', torneoId: 'T', clave: 'K' });
    assert.deepEqual(leerRuta('/', '?j=abc').detalle, { tipo: 'jugador', id: 'abc' });
    assert.equal(leerRuta('/', '?vivo&c=mini6').detalle.tipo, 'vivo');
    assert.equal(leerRuta('/', '?quiniela').detalle.tipo, 'quiniela');
    assert.equal(leerRuta('/', '?s=salon').seccion, 'salon');
    assert.equal(leerRuta('/', '?s=otra').seccion, null);
    // Una ruta nueva manda sobre la consulta
    assert.equal(leerRuta('/salon', '?s=torneos').seccion, 'salon');
});

test('cancha de la TV: /tv/{c} o el ?cancha= de antes', () => {
    assert.equal(canchaDeTV('/tv/f7'), 'f7');
    assert.equal(canchaDeTV('/tv/mini6/'), 'mini6');
    assert.equal(canchaDeTV('/tv', '?cancha=f7'), 'f7');
    assert.equal(canchaDeTV('/tv'), null);
    assert.equal(canchaDeTV('/tv/f7/sin-nocturno'), 'f7');
    assert.equal(sinNocturnoTV('/tv/f7/sin-nocturno'), true);
    assert.equal(sinNocturnoTV('/tv', '?cancha=f7&nocturno=no'), true);
    assert.equal(sinNocturnoTV('/tv/f7'), false);
    assert.equal(rutaTV('f7'), '/tv/f7');
    assert.equal(rutaTV('mini6', true), '/tv/mini6/sin-nocturno');
});
