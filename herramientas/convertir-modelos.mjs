#!/usr/bin/env node
/**
 * Convierte los modelos 3D de la web pública (cancha, copa y escudo) de STL a GLB ligero.
 *
 * Los modelos se diseñan en 3D Builds, que exporta STL: un archivo por color. Aquí se juntan en un solo
 * GLB por modelo, con Y hacia arriba y centrado, vértices compartidos y medidas compactas (posiciones de
 * 16 bits y normales de 8). Lo lee `public/js/public-index/modelo3d.js`.
 *
 * Uso: node herramientas/convertir-modelos.mjs <carpeta con modelos.json> [public/modelos]
 * `modelos.json`: { modelos: { <modelo>: { partes: [{ archivo, color, rol }], pantalla?|placa?: { centro, ancho, alto, normal } } } }
 * (medidas en mm, Z hacia arriba y el frente hacia −Y). Pruebas: scripts/modelos3d.test.mjs.
 */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

/** Triángulos de un STL (binario o de texto): Float32Array con 9 números por triángulo. */
export function leerStl(bytes) {
    const n = bytes.length >= 84 ? bytes.readUInt32LE(80) : -1;
    if (n >= 0 && bytes.length === 84 + n * 50) {
        const t = new Float32Array(n * 9);
        for (let i = 0; i < n; i++) for (let k = 0; k < 9; k++) t[i * 9 + k] = bytes.readFloatLE(84 + i * 50 + 12 + k * 4);
        return t;
    }
    const numeros = [...bytes.toString('utf8').matchAll(/vertex\s+(\S+)\s+(\S+)\s+(\S+)/g)].flatMap(m => [+m[1], +m[2], +m[3]]);
    if (!numeros.length || numeros.length % 9 || numeros.some(v => !Number.isFinite(v))) throw new Error('STL sin triángulos válidos');
    return Float32Array.from(numeros);
}

/** De Z arriba (CAD) a Y arriba (web); el frente −Y queda hacia +Z, donde está la cámara. */
export const aWeb = ([x, y, z]) => [x, z, -y];

/**
 * Une los vértices repetidos. Las caras que se doblan menos de [grados] comparten normal (se ven curvas);
 * las demás conservan su arista. Regresa { posiciones, normales, indices }.
 */
export function unirVertices(triangulos, grados = 32) {
    const limite = Math.cos(grados * Math.PI / 180);
    const puntos = new Map(), caras = [];
    for (let i = 0; i < triangulos.length; i += 9) {
        const v = [0, 3, 6].map(k => aWeb([triangulos[i + k], triangulos[i + k + 1], triangulos[i + k + 2]]));
        const a = v[1].map((c, k) => c - v[0][k]), b = v[2].map((c, k) => c - v[0][k]);
        const n = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
        const largo = Math.hypot(...n);
        if (largo < 1e-9) continue;                       // triángulo sin área
        const cara = { n: n.map(c => c / largo), area: largo, claves: v.map(p => p.map(c => Math.round(c * 1000)).join(',')), v };
        caras.push(cara);
        for (const k of cara.claves) { if (!puntos.has(k)) puntos.set(k, []); puntos.get(k).push(cara); }
    }
    const posiciones = [], normales = [], indices = [], vistos = new Map();
    for (const cara of caras) cara.claves.forEach((clave, k) => {
        const s = [0, 0, 0];
        for (const otra of puntos.get(clave)) {
            if (otra.n[0] * cara.n[0] + otra.n[1] * cara.n[1] + otra.n[2] * cara.n[2] < limite) continue;
            for (let e = 0; e < 3; e++) s[e] += otra.n[e] * otra.area;
        }
        const largo = Math.hypot(...s) || 1;
        const normal = s.map(c => Math.round(c / largo * 127));
        const id = `${clave}|${normal}`;
        if (!vistos.has(id)) { vistos.set(id, posiciones.length / 3); posiciones.push(...cara.v[k]); normales.push(...normal); }
        indices.push(vistos.get(id));
    });
    return { posiciones, normales, indices };
}

const rgb = (hex) => [1, 3, 5].map(i => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return +(c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4).toFixed(5);   // glTF guarda color lineal
});

/** Arma el GLB. [partes]: [{ rol, color, malla }]; [pantalla]: en medidas de CAD. */
export function armarGlb(partes, pantalla = null) {
    let maximo = 0;
    for (const p of partes) for (const c of p.malla.posiciones) maximo = Math.max(maximo, Math.abs(c));
    const trozos = [], vistas = [], accesores = [], mallas = [], materiales = [], nodos = [];
    let largo = 0;
    const agregar = (arreglo, target, byteStride) => {
        const b = Buffer.from(arreglo.buffer, arreglo.byteOffset, arreglo.byteLength);
        vistas.push({ buffer: 0, byteOffset: largo, byteLength: b.length, target, ...(byteStride && { byteStride }) });
        trozos.push(b, Buffer.alloc((4 - b.length % 4) % 4));
        largo += b.length + (4 - b.length % 4) % 4;
        return vistas.length - 1;
    };
    for (const { rol, color, malla } of partes) {
        const n = malla.posiciones.length / 3;
        const pos = new Int16Array(n * 4), nor = new Int8Array(n * 4);
        const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
        for (let i = 0; i < n; i++) for (let e = 0; e < 3; e++) {
            const q = Math.round(malla.posiciones[i * 3 + e] / maximo * 32767);
            pos[i * 4 + e] = q; nor[i * 4 + e] = malla.normales[i * 3 + e];
            min[e] = Math.min(min[e], q); max[e] = Math.max(max[e], q);
        }
        const ind = n > 65535 ? Uint32Array.from(malla.indices) : Uint16Array.from(malla.indices);
        const base = accesores.length;
        accesores.push(
            { bufferView: agregar(pos, 34962, 8), componentType: 5122, normalized: true, count: n, type: 'VEC3', min, max },
            { bufferView: agregar(nor, 34962, 4), componentType: 5120, normalized: true, count: n, type: 'VEC3' },
            { bufferView: agregar(ind, 34963), componentType: n > 65535 ? 5125 : 5123, count: ind.length, type: 'SCALAR' });
        materiales.push({ name: rol, pbrMetallicRoughness: { baseColorFactor: [...rgb(color), 1], metallicFactor: 0, roughnessFactor: 0.8 } });
        mallas.push({ name: rol, primitives: [{ attributes: { POSITION: base, NORMAL: base + 1 }, indices: base + 2, material: materiales.length - 1 }] });
        nodos.push({ name: rol, mesh: mallas.length - 1, scale: [maximo, maximo, maximo] });
    }
    const extras = pantalla && { pantalla: { centro: aWeb(pantalla.centro), ancho: pantalla.ancho, alto: pantalla.alto, normal: aWeb(pantalla.normal) } };
    const json = {
        asset: { version: '2.0', generator: 'cantera/convertir-modelos' },
        extensionsUsed: ['KHR_mesh_quantization'], extensionsRequired: ['KHR_mesh_quantization'],
        scene: 0, scenes: [{ nodes: nodos.map((_, i) => i), ...(extras && { extras }) }],
        nodes: nodos, meshes: mallas, materials: materiales, accessors: accesores, bufferViews: vistas, buffers: [{ byteLength: largo }],
    };
    let texto = Buffer.from(JSON.stringify(json));
    texto = Buffer.concat([texto, Buffer.alloc((4 - texto.length % 4) % 4, 0x20)]);
    const encabezado = (n, tipo) => { const b = Buffer.alloc(8); b.writeUInt32LE(n, 0); b.writeUInt32LE(tipo, 4); return b; };
    const inicio = Buffer.alloc(12);
    inicio.writeUInt32LE(0x46546C67, 0); inicio.writeUInt32LE(2, 4); inicio.writeUInt32LE(28 + texto.length + largo, 8);
    return Buffer.concat([inicio, encabezado(texto.length, 0x4E4F534A), texto, encabezado(largo, 0x004E4942), ...trozos]);
}

function convertir(origen, destino) {
    const lista = JSON.parse(fs.readFileSync(path.join(origen, 'modelos.json'), 'utf8')).modelos;
    fs.mkdirSync(destino, { recursive: true });
    for (const [nombre, m] of Object.entries(lista)) {
        const partes = m.partes.map(p => ({ rol: p.rol, color: p.color, malla: unirVertices(leerStl(fs.readFileSync(path.join(origen, p.archivo)))) }));
        const glb = armarGlb(partes, m.pantalla || m.placa);
        fs.writeFileSync(path.join(destino, `${nombre}.glb`), glb);
        console.log(`${nombre}.glb · ${partes.reduce((n, p) => n + p.malla.indices.length / 3, 0)} triángulos · ${(glb.length / 1024).toFixed(0)} KB`);
    }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
    if (!process.argv[2]) { console.error('Uso: node herramientas/convertir-modelos.mjs <carpeta> [destino]'); process.exit(1); }
    convertir(process.argv[2], process.argv[3] || 'public/modelos');
}
