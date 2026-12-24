// 3D de la web pública: convertidor de modelos, lector de GLB, y lo que se escribe en el tablero y la placa.
// Solo existe en la web pública (no tiene espejo en la app ni en el panel).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { leerStl, unirVertices, armarGlb, aWeb } from '../herramientas/convertir-modelos.mjs';
import { leerGlb } from '../public/js/public-index/modelo3d.js';
import { conviene3D, encuadre, giroPorArrastre, textoAjustado } from '../public/js/public-index/visor3d.js';
import { tableroDe, huboGol } from '../public/js/public-index/cancha3d.js';
import { placaDe } from '../public/js/public-index/copa3d.js';
import { giroEscudo } from '../public/js/public-index/escudo3d.js';
import { CANCHAS } from '../public/js/public-index/canchas.js';

/** Cubo de lado 10 con sus caras hacia afuera: 12 triángulos. */
function cubo() {
    const t = [];
    for (let e = 0; e < 3; e++) for (const s of [0, 10]) {
        const p = (u, v) => { const r = [0, 0, 0]; r[e] = s; r[(e + 1) % 3] = u; r[(e + 2) % 3] = v; return r; };
        const [a, b, c, d] = s ? [p(0, 0), p(10, 0), p(10, 10), p(0, 10)] : [p(0, 0), p(0, 10), p(10, 10), p(10, 0)];
        t.push(...a, ...b, ...c, ...a, ...c, ...d);
    }
    return Float32Array.from(t);
}
function stlBinario(t) {
    const n = t.length / 9, b = Buffer.alloc(84 + n * 50);
    b.writeUInt32LE(n, 80);
    for (let i = 0; i < n; i++) for (let k = 0; k < 9; k++) b.writeFloatLE(t[i * 9 + k], 84 + i * 50 + 12 + k * 4);
    return b;
}
const aBuffer = (b) => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);

test('STL: binario y de texto dan los mismos triángulos; uno vacío se rechaza', () => {
    const t = cubo();
    assert.deepEqual(leerStl(stlBinario(t)), t);
    let texto = 'solid x\n';
    for (let i = 0; i < t.length; i += 3) texto += `vertex ${t[i]} ${t[i + 1]} ${t[i + 2]}\n`;
    assert.deepEqual(leerStl(Buffer.from(texto)), t);
    assert.throws(() => leerStl(Buffer.from('solid x\nendsolid x')));
});

test('un cubo conserva sus aristas: 4 vértices por cara, no 6', () => {
    const m = unirVertices(cubo());
    assert.equal(m.indices.length, 36);
    assert.equal(m.posiciones.length / 3, 24);
});

test('el frente del CAD (−Y) queda hacia la cámara (+Z) y arriba sigue arriba', () => {
    assert.deepEqual(aWeb([0, -1, 0]).map(v => v + 0), [0, 0, 1]);
    assert.deepEqual(aWeb([0, 0, 1]).map(v => v + 0), [0, 1, 0]);
});

test('GLB: lo que escribe el convertidor lo lee la web', () => {
    const glb = armarGlb([{ rol: 'floor', color: '#ffffff', malla: unirVertices(cubo()) }, { rol: 'line', color: '#000000', malla: unirVertices(cubo()) }],
        { centro: [1, -2, 3], ancho: 8, alto: 4, normal: [0, -1, 0] });
    const { partes, pantalla } = leerGlb(aBuffer(glb));
    assert.deepEqual(partes.map(p => p.rol), ['floor', 'line']);
    assert.deepEqual(partes[0].color, [1, 1, 1]);
    assert.deepEqual(pantalla.centro, [1, 3, 2]);
    const { datos, paso, cuenta } = partes[0].posiciones;
    const alturas = Array.from({ length: cuenta }, (_, i) => datos[i * paso + 1] / 32767 * partes[0].escala);
    assert.ok(Math.abs(Math.max(...alturas) - 10) < 0.01 && Math.abs(Math.min(...alturas)) < 0.01);
    assert.ok(Math.max(...partes[0].indices) < cuenta);
    assert.throws(() => leerGlb(new ArrayBuffer(40)));
});

test('sin 3D con ahorro de datos, 2G, poca memoria o sin WebGL', () => {
    const si = () => true;
    assert.equal(conviene3D({}, si), true);
    assert.equal(conviene3D({ connection: { saveData: true } }, si), false);
    assert.equal(conviene3D({ connection: { effectiveType: 'slow-2g' } }, si), false);
    assert.equal(conviene3D({ connection: { effectiveType: '4g' }, deviceMemory: 1 }, si), false);
    assert.equal(conviene3D({}, () => false), false);
});

test('encuadre: la caja cabe en pantallas anchas y angostas, también girada', () => {
    const caja = { min: [-119, -8, -88], max: [119, 60, 80] }, fov = 26, inclinacion = 0.56, limite = 0.6;
    for (const aspecto of [0.7, 1.8, 3]) {
        const { distancia, y } = encuadre(caja, { fov, aspecto, inclinacion, limite });
        const t = Math.tan(fov * Math.PI / 360), s = Math.sin(inclinacion), c = Math.cos(inclinacion);
        let mayor = 0;
        for (const g of [-limite, 0, limite]) for (const x0 of [-119, 119]) for (const y0 of [-8, 60]) for (const z0 of [-88, 80]) {
            const x = x0 * Math.cos(g) + z0 * Math.sin(g), z = z0 * Math.cos(g) - x0 * Math.sin(g);
            const fondo = distancia - ((y0 - y) * s + z * c);
            mayor = Math.max(mayor, Math.abs(x) / (fondo * t * aspecto), Math.abs((y0 - y) * c - z * s) / (fondo * t));
        }
        assert.ok(mayor <= 1 && mayor > 0.9, `${aspecto}: ocupa ${mayor}`);
    }
});

test('arrastrar de lado a lado da media vuelta', () => assert.equal(giroPorArrastre(300, 300), Math.PI));

test('tablero: marcador en vivo o el nombre de la cancha', () => {
    assert.deepEqual(tableroDe(null, 'Fútbol rápido'), { vivo: false, titulo: 'La Cantera', texto: 'Fútbol rápido' });
    assert.deepEqual(tableroDe({ local: { nombre: 'Tigres', goles: 2 }, visitor: { nombre: 'Pumas' } }).goles, [2, 0]);
});

test('gol: solo cuando sube el marcador del mismo partido', () => {
    const v = (l, g, h = 0, r = 'Pumas') => tableroDe({ local: { nombre: l, goles: g }, visitor: { nombre: r, goles: h } });
    assert.equal(huboGol(v('Tigres', 0), v('Tigres', 1)), true);
    assert.equal(huboGol(v('Tigres', 1), v('Tigres', 0)), false);        // el árbitro lo corrigió
    assert.equal(huboGol(v('Tigres', 0), v('Leones', 3)), false);        // otro partido
    assert.equal(huboGol(null, v('Tigres', 1)), false);
    assert.equal(huboGol(tableroDe(null), v('Tigres', 1)), false);       // apenas empezó a verse
});

test('placa de la copa: campeón, torneo y año', () => {
    assert.deepEqual(placaDe({ campeon: 'Tigres', torneo: 'Liga Libre', fecha: '2026-11-16T20:00:00.000Z' }), { titulo: 'Tigres', texto: 'Liga Libre · 2026' });
    assert.deepEqual(placaDe({ campeon: 'Tigres', torneo: 'Liga Libre', fecha: null }), { titulo: 'Tigres', texto: 'Liga Libre' });
    assert.deepEqual(placaDe(null), { titulo: 'La Cantera', texto: 'Indoor' });
});

test('los nombres largos se encogen y, si no caben, se cortan', () => {
    const c = { font: '', measureText(s) { return { width: s.length * parseFloat(this.font.match(/([\d.]+)px/)[1]) * 0.5 }; }, fillText() {} };
    assert.equal(textoAjustado(c, 'Tigres', 0, 0, 200, { tam: 40 }), 'Tigres');
    const largo = textoAjustado(c, 'Deportivo Hidalgo del Parral Veteranos', 0, 0, 100, { tam: 40 });
    assert.match(largo, /…$/);
    assert.ok(c.measureText(largo).width <= 100);
});

test('el escudo del splash da una vuelta y termina de frente', () => {
    assert.equal(giroEscudo(0), -2 * Math.PI);
    assert.equal(giroEscudo(5) + 0, 0);
});

test('hay una maqueta por cancha, la copa y el escudo, y son ligeros', () => {
    for (const nombre of [...CANCHAS.map(c => `cancha-${c.id}`), 'copa', 'escudo']) {
        const f = new URL(`../public/modelos/${nombre}.glb`, import.meta.url);
        assert.ok(existsSync(f), nombre);
        assert.ok(statSync(f).size < 600 * 1024, `${nombre} pesa ${statSync(f).size}`);
        const { partes, pantalla } = leerGlb(aBuffer(readFileSync(f)));
        assert.ok(partes.length, nombre);
        assert.equal(!!pantalla, nombre !== 'escudo', `${nombre}: pantalla o placa`);
        if (nombre.startsWith('cancha-')) assert.ok(partes.some(p => p.rol === 'lamp'), `${nombre}: lámparas`);
    }
});
