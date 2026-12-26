// Futbolistas 3D del gacha: que el modelo tenga todas las piezas que pide personaje3d.js y las reglas de la configuración.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as P from '../public/js/juego/personaje3d.js';

const archivo = readFileSync(new URL(`../public${P.URL_MODELO.split('?')[0]}`, import.meta.url));
const glb = JSON.parse(archivo.subarray(20, 20 + archivo.readUInt32LE(12)));
const piezas = new Map(glb.meshes.map(m => [m.name, m]));
const triangulos = (lista) => lista.reduce((s, n) => s + piezas.get(n).primitives.reduce((t, p) => t + glb.accessors[p.indices].count / 3, 0), 0);

test('el modelo trae cada peinado, ceja, expresión, extra, diseño y las piezas del portero', () => {
    const piden = new Set();
    const pide = (cfg) => { const c = P.normalizar(cfg); for (const s of [true, false]) P.piezasDe(c, s).forEach(p => piden.add(p)); };
    for (const peinado of P.PEINADOS) pide({ peinado });
    for (const ceja of P.CEJAS) pide({ ceja });
    for (const expresion of P.EXPRESIONES) pide({ expresion });
    for (const a of [...P.ACCESORIOS, ...P.ACCESORIOS_RAREZA]) pide({ accesorios: [a] });
    for (const diseno of P.DISENOS) pide({ diseno });
    pide({ portero: true });
    for (const p of piden) assert.ok(piezas.has(p), `falta la pieza ${p}`);
    assert.deepEqual([...piezas.keys()].filter(p => !piden.has(p)), [], 'piezas que nadie usa');
});

test('cada parte del modelo tiene color y cada deformación existe', () => {
    const colores = P.coloresDe(P.normalizar());
    for (const m of glb.materials) assert.match(colores[m.name] || '', /^#[0-9a-f]{6}$/, `sin color: ${m.name}`);
    const morphs = new Set(glb.meshes.flatMap(m => m.extras?.targetNames || []));
    for (const nariz of P.NARICES) for (const ojos of Object.keys(P.OJOS)) for (const k of Object.keys(P.pesosDe(P.normalizar({ nariz, ojos })))) assert.ok(morphs.has(k), `falta la deformación ${k}`);
    for (const k of Object.keys(P.configDesdeId('x').cara)) assert.ok(morphs.has(k), `falta la deformación ${k}`);
});

test('el del partido es más sencillo y el archivo no crece de más', () => {
    for (let i = 0; i < 60; i++) {
        const c = P.normalizar(P.configDesdeId(`j${i}`));
        assert.ok(triangulos(P.piezasDe(c, true)) < triangulos(P.piezasDe(c)) - 500);
        assert.ok(triangulos(P.piezasDe(c, true)) <= 3300);
    }
    assert.ok(archivo.length < 400 * 1024, `${archivo.length} bytes`);
});

test('los extras que chocan se resuelven y lo desconocido se corrige', () => {
    assert.deepEqual(P.normalizar({ accesorios: ['corona', 'gorra', 'cinta'] }).accesorios, ['corona']);
    assert.equal(P.normalizar({ accesorios: ['gorra'], peinado: 'afro' }).peinado, 'rapado');
    assert.deepEqual(P.normalizar({ accesorios: ['barba', 'bigote', 'raro'] }).accesorios, ['barba']);
    assert.equal(P.normalizar({ peinado: 'raro', ojos: 'raro' }).peinado, 'corto');
    assert.equal(P.normalizar({ ojos: 'raro' }).ojos, 'normal');
});

test('la cara sale siempre igual del id, sin barba ni corona al azar', () => {
    assert.deepEqual(P.configDesdeId('abc'), P.configDesdeId('abc'));
    const vistos = new Set();
    for (let i = 0; i < 400; i++) {
        const c = P.configDesdeId(`jugador-${i}`);
        vistos.add(c.peinado);
        for (const a of ['barba', 'bigote', 'candado', ...P.ACCESORIOS_RAREZA]) assert.ok(!c.accesorios.includes(a), a);
    }
    assert.equal(vistos.size, P.PEINADOS.length);
});

test('el aspecto de la rareza cambia la ropa y no la cara', () => {
    assert.deepEqual(['C', 'S', 'SR', 'UR', 'SP', 'SSS', undefined].map(P.aspectoDe), [null, null, 'epico', 'epico', 'mvp', 'mvp', null]);
    const c = P.configDesdeId('abc'), m = P.conAspecto(c, 'mvp');
    for (const k of ['piel', 'pelo', 'peinado', 'nariz', 'cuerpo', 'expresion']) assert.equal(m[k], c[k]);
    assert.ok(m.accesorios.includes('corona') && m.accesorios.includes('capa'));
    assert.equal(P.conAspecto(c, null), c);
});
