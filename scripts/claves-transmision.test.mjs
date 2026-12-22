// Pruebas de public/js/admin/comun/claves-transmision.js: claves de transmisión que guarda el admin.
// Mismos casos que CanteraAndroid · ClavesTransmisionTest.kt (data/ClavesTransmision.kt). Si cambias uno, cambia el otro.
// (aplicar la clave elegida a la configuración es solo de la app: transmitir es solo de Android).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clavesDe, errorClave, conClave, resumenClave, MAX_CLAVES } from '../public/js/admin/comun/claves-transmision.js';

const fb = { id: 'a', descripcion: 'Página de La Cantera', destino: 'Facebook', servidor: '', clave: 'FB-1234567890xyz' };

test('la lista de Firestore se limpia: sin rotas, sin repetidas y con máximo', () => {
    const l = clavesDe({
        lista: [
            { id: 'a', descripcion: ' Página de La Cantera ', destino: 'Facebook', servidor: 'rtmp://x', clave: ' FB-1234567890xyz ' },
            { id: 'a', descripcion: 'Repetida', destino: 'Facebook', clave: 'FB-2' },
            { id: 'b', descripcion: '', destino: 'YouTube', clave: 'yt' },
            { id: 'c', descripcion: 'Sin destino', destino: 'Twitch', clave: 'x' },
            { id: 'd', descripcion: 'Sin clave', destino: 'YouTube', clave: '' },
            { id: 'e', descripcion: 'Servidor propio', destino: 'Otro', servidor: 'rtmp://mi.servidor/live', clave: '' },
            'basura',
        ],
    });
    assert.deepEqual(l.map(c => c.id), ['a', 'e']);
    assert.deepEqual(l[0], fb);
    assert.equal(l[1].servidor, 'rtmp://mi.servidor/live');
    assert.equal(clavesDe({ lista: Array.from({ length: 25 }, (_, i) => ({ id: 'c' + i, descripcion: 'C' + i, destino: 'YouTube', clave: 'k' + i })) }).length, MAX_CLAVES);
    assert.deepEqual(clavesDe(null), []);
});

test('errores al guardar, cada uno con su campo', () => {
    const lista = [fb];
    const campo = (c, l = lista) => errorClave(c, l)?.campo ?? null;
    assert.equal(campo({ ...fb, id: '', descripcion: '  ' }), 'descripcion');
    assert.equal(campo({ ...fb, id: '', descripcion: 'página de la cantera ' }), 'descripcion');
    assert.equal(campo(fb), null);
    assert.equal(campo({ ...fb, id: '', descripcion: 'Otra', clave: '' }), 'clave');
    assert.equal(campo({ ...fb, id: '', descripcion: 'Otra', clave: 'con espacio' }), 'clave');
    assert.equal(campo({ ...fb, id: '', descripcion: 'Otra', destino: 'Otro', servidor: 'http://x' }), 'servidor');
    assert.equal(campo({ ...fb, id: '', descripcion: 'Otra', destino: 'Otro', servidor: 'rtmp://x.com/live', clave: '' }), null);
    const llena = Array.from({ length: 20 }, (_, i) => ({ ...fb, id: 'c' + i, descripcion: 'C' + i }));
    assert.equal(campo({ ...fb, id: '', descripcion: 'Nueva' }, llena), 'descripcion');
});

test('agregar limpia y reemplazar conserva el lugar', () => {
    const nueva = conClave([fb], { id: '', descripcion: ' Canal ', destino: 'YouTube', servidor: 'rtmp://no', clave: ' yt-1 ' }, 'n1');
    assert.deepEqual(nueva[1], { id: 'n1', descripcion: 'Canal', destino: 'YouTube', servidor: '', clave: 'yt-1' });
    const cambiada = conClave(nueva, { ...fb, clave: 'FB-nueva' }, 'x');
    assert.deepEqual(cambiada.map(c => c.id), ['a', 'n1']);
    assert.equal(cambiada[0].clave, 'FB-nueva');
    assert.equal(resumenClave(fb), 'Facebook · FB-1…xyz');
});
