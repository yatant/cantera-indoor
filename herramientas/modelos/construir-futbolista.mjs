#!/usr/bin/env node
// Compacta futbolista-crudo.glb (lo genera futbolista.py en Blender) en public/modelos/futbolista-2.glb.
// Al cambiar el modelo, sube el ?v= de URL_MODELO en public/js/juego/personaje3d.js. Pruebas: scripts/personaje3d.test.mjs.
import fs from 'node:fs';
import zlib from 'node:zlib';
import { compactar, leerGlb } from './compactar-futbolista.mjs';

const b = compactar(fs.readFileSync(new URL('futbolista-crudo.glb', import.meta.url)));
fs.writeFileSync(new URL('../../public/modelos/futbolista-2.glb', import.meta.url), b);
const g = leerGlb(b).json;
for (const m of g.meshes) console.log(m.name.padEnd(20), m.primitives.reduce((s, p) => s + g.accessors[p.indices].count / 3, 0), 'triángulos');
console.log(`${(b.length / 1024).toFixed(0)} KB; ${(zlib.brotliCompressSync(b).length / 1024).toFixed(0)} KB con brotli`);
