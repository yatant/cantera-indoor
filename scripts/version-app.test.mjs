// Pruebas de public/js/admin/cuenta/version-app.js: aviso y actualización obligatoria de la app Android.
// Mismos casos que CanteraAndroid · VersionAppTest.kt (domain/VersionApp.kt). Si cambias uno, cambia el otro.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { versionDe, estadoVersion, esObligatoria, errorVersion, minimaAlGuardar } from '../public/js/admin/cuenta/version-app.js';
import { campoDeError } from '../public/js/admin/comun/campos.js';

const url = 'https://ejemplo.com/app.apk';
const nada = { ultima: 0, minima: 0, nombre: '', enlace: '' };

test('avisa si hay nueva y bloquea por debajo de la mínima', () => {
    const v = { ultima: 5, minima: 3 };
    assert.deepEqual([2, 3, 4, 5, 6].map(n => estadoVersion(v, n)), ['obligatoria', 'hay-nueva', 'hay-nueva', 'al-dia', 'al-dia']);
    assert.equal(estadoVersion(nada, 1), 'al-dia');
});

test('lo mal guardado no bloquea a nadie', () => {
    const v = { ultima: 5, minima: 3, nombre: '1.4.0', enlace: url };
    assert.deepEqual(versionDe(v), v);
    assert.deepEqual(versionDe(null), nada);
    assert.deepEqual(versionDe({ ultima: '5', minima: 3 }), nada);
    assert.deepEqual(versionDe({ ultima: 3, minima: 5 }), nada);
    assert.equal(versionDe({ ultima: 5, minima: 0, enlace: 'http://ejemplo.com' }).enlace, '');
});

test('errores del formulario, cada uno en su campo', () => {
    assert.equal(errorVersion('3', '1.2.0', ''), null);
    assert.equal(errorVersion(' 3 ', ' 1.2 ', url), null);
    for (const n of ['', '0', '-1', '1.5', 'abc', '9999999999']) assert.match(errorVersion(n, '1.2.0', ''), /número de versión/);
    for (const n of ['', '3', 'v1.2']) assert.equal(errorVersion('3', n, ''), 'Escribe la versión como 1.2.0.');
    assert.equal(errorVersion('3', '1.2.0', 'http://ejemplo.com'), 'El enlace debe empezar con https://');
    assert.match(errorVersion('3', '1.2.0', url + 'a'.repeat(500)), /a lo más 500/);
    const campos = ['version', 'nombre', 'enlace'];
    assert.equal(campoDeError(errorVersion('', '1.2.0', ''), campos), 'version');
    assert.equal(campoDeError(errorVersion('3', '', ''), campos), 'nombre');
    assert.equal(campoDeError(errorVersion('3', '1.2.0', 'x'), campos), 'enlace');
});

test('la mínima al publicar', () => {
    assert.equal(minimaAlGuardar(3, 5, true), 5);
    assert.equal(minimaAlGuardar(3, 5, false), 3, 'se queda la de antes');
    assert.equal(minimaAlGuardar(5, 5, false), 0, 'quita la obligación');
    assert.equal(minimaAlGuardar(30, 5, false), 0, 'corrige un número de más');
    assert.equal(esObligatoria({ ultima: 5, minima: 5 }), true);
    assert.equal(esObligatoria({ ultima: 5, minima: 3 }), false);
    assert.equal(esObligatoria(nada), false);
});
