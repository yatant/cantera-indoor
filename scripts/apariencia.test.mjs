// Apariencia del avatar de la cuenta (Perfil y ajustes → Avatar): opciones, limpieza y nube.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { OPCIONES_APARIENCIA, limpiarApariencia, aparienciaAlAzar, alternarAccesorio, ETIQUETAS_APARIENCIA, claveApariencia, NOMBRES_APARIENCIA, colorBota } from '../public/js/juego/gacha/apariencia.js';
import { perfilPublico } from '../public/js/juego/gacha/reglas.js';

test('las opciones usan los mismos nombres que el modelo 3D (personaje3d.js)', () => {
    const fuente = readFileSync(new URL('../public/js/juego/personaje3d.js', import.meta.url), 'utf8');
    const lista = (nombre) => JSON.parse(fuente.match(new RegExp(`export const ${nombre} = (\\[[^\\]]*\\])`))[1].replace(/'/g, '"'));
    assert.deepEqual(OPCIONES_APARIENCIA.peinado, lista('PEINADOS'));
    assert.deepEqual(OPCIONES_APARIENCIA.ceja, lista('CEJAS'));
    assert.deepEqual(OPCIONES_APARIENCIA.nariz, lista('NARICES'));
    assert.deepEqual(OPCIONES_APARIENCIA.cuerpo, lista('CUERPOS'));
    assert.deepEqual(OPCIONES_APARIENCIA.accesorios, lista('ACCESORIOS'));
    assert.deepEqual(OPCIONES_APARIENCIA.expresion, lista('EXPRESIONES'));
    for (const k of ['peinado', 'expresion', 'accesorios']) for (const v of OPCIONES_APARIENCIA[k]) assert.ok(ETIQUETAS_APARIENCIA[v], `falta el texto de ${v}`);
    for (const k of Object.keys(OPCIONES_APARIENCIA)) assert.ok(NOMBRES_APARIENCIA[k], `falta el nombre de ${k}`);
});

test('limpiarApariencia tira claves y valores desconocidos', () => {
    assert.equal(limpiarApariencia(null), null);
    assert.equal(limpiarApariencia([]), null);
    assert.equal(limpiarApariencia({ hackeo: 1, peinado: 'mohicano' }), null);
    assert.deepEqual(limpiarApariencia({ peinado: 'largo', piel: '#6b4026', estatura: 1.06, accesorios: ['cinta', 'corona'], camisa: '#000' }),
        { piel: '#6b4026', peinado: 'largo', estatura: 1.06, accesorios: ['cinta'] });
    assert.equal(limpiarApariencia({ estatura: 2 }), null);
});

test('al azar siempre da opciones válidas y la clave es estable', () => {
    let x = 0;
    const a = aparienciaAlAzar(() => (x = (x * 9301 + 49297) % 233280) / 233280);
    assert.deepEqual(limpiarApariencia(a), a);
    assert.equal(claveApariencia({ pelo: '#b91c1c', peinado: 'largo' }), claveApariencia({ peinado: 'largo', pelo: '#b91c1c' }));
    assert.equal(claveApariencia(null), '');
});

test('el perfil público lleva la apariencia limpia', () => {
    assert.deepEqual(perfilPublico({ nombre: 'Toño', apariencia: { peinado: 'rizado', raro: 1 } }, 1).apariencia, { peinado: 'rizado' });
    assert.equal(perfilPublico({ nombre: 'Toño' }, 1).apariencia, null);
});

test('los accesorios que ocupan el mismo lugar se reemplazan', () => {
    assert.deepEqual(alternarAccesorio(['cinta', 'barba'], 'gorra'), ['barba', 'gorra']);
    assert.deepEqual(alternarAccesorio(['barba', 'lentes'], 'bigote'), ['lentes', 'bigote']);
    assert.deepEqual(alternarAccesorio(['lentes'], 'lentes'), []);
});

test('las botas guardadas no cambian de valor: solo el color con que se ven', () => {
    // El Worker publicado y las cuentas de antes usan estos valores; si cambian, se pierde lo elegido
    assert.deepEqual(OPCIONES_APARIENCIA.botas, ['#111827', '#f8fafc', '#1d4ed8', '#16a34a', '#f59e0b', '#db2777']);
    assert.equal(limpiarApariencia({ botas: '#db2777' }).botas, '#db2777');
    assert.equal(colorBota('#db2777'), '#dc2626');
    assert.equal(colorBota('#1d4ed8'), '#1d4ed8');
});
