// Compacta el GLB de Blender: posiciones y morphs en 16 bits (KHR_mesh_quantization, lo lee el GLTFLoader),
// pesos en 8 bits, huesos y pesos repetidos una sola vez y morphs vacíos sin datos.
// Las posiciones van divididas entre ESCALA; las matrices inversas de los huesos la compensan.
const ESCALA = 2.5, PASO = 13;   // paso ≈ 1 mm en un jugador de 2 m

export function leerGlb(b) {
    const n = b.readUInt32LE(12); return { json: JSON.parse(b.subarray(20, 20 + n)), bin: b.subarray(28 + n) };
}
export function compactar(b) {
    const { json: g, bin } = leerGlb(b), A = g.accessors, vistas = new Map(), accesores = [], hechos = new Map(); let largo = 0;
    const lee = (i) => {   // accesor → arreglo de números
        const a = A[i], v = g.bufferViews[a.bufferView], o = (v.byteOffset || 0) + (a.byteOffset || 0), k = { SCALAR: 1, VEC3: 3, VEC4: 4, MAT4: 16 }[a.type];
        const [t, m] = { 5121: [1, 'readUInt8'], 5123: [2, 'readUInt16LE'], 5125: [4, 'readUInt32LE'], 5126: [4, 'readFloatLE'] }[a.componentType], paso = v.byteStride || t * k;
        return Array.from({ length: a.count * k }, (_, j) => bin[m](o + Math.floor(j / k) * paso + (j % k) * t));
    };
    const pon = (datos, acc, vista = {}) => {
        const clave = datos.toString('base64') + JSON.stringify([acc, vista]); if (hechos.has(clave)) return hechos.get(clave);
        const kv = JSON.stringify([vista, acc.type, acc.componentType]); if (!vistas.has(kv)) vistas.set(kv, { i: vistas.size, vista, trozos: [], n: 0 });
        const v = vistas.get(kv), byteOffset = v.n; v.trozos.push(datos, Buffer.alloc((4 - datos.length % 4) % 4)); v.n += Math.ceil(datos.length / 4) * 4;   // una vista por tipo de dato
        accesores.push({ bufferView: v.i, ...(byteOffset ? { byteOffset } : {}), ...acc }); hechos.set(clave, accesores.length - 1); return accesores.length - 1;
    };
    const vacio = (acc) => { const k = JSON.stringify(acc); if (!hechos.has(k)) { accesores.push(acc); hechos.set(k, accesores.length - 1); } return hechos.get(k); };
    const corto = (v) => Buffer.from(Int16Array.from(v).buffer);
    const pos16 = (v, count) => {
        const q = new Array(count * 4).fill(0); for (let i = 0; i < count * 3; i++) q[Math.floor(i / 3) * 4 + i % 3] = Math.round(v[i] / ESCALA * 32767 / PASO) * PASO;
        const lado = (f) => [0, 1, 2].map(k => f(q.filter((_, i) => i % 4 === k)));
        const lim = (f) => (x) => x.reduce((a, c) => f(a, c));
        return pon(corto(q), { componentType: 5122, normalized: true, count, type: 'VEC3', min: lado(lim(Math.min)), max: lado(lim(Math.max)) }, { byteStride: 8, target: 34962 });
    };
    const conPiel = new Set(g.nodes.filter(n => n.skin != null).map(n => n.mesh));
    g.meshes.forEach((m, im) => m.primitives.forEach(p => {
        const a = p.attributes, count = A[a.POSITION].count;
        if (conPiel.has(im)) {
            const w = lee(a.WEIGHTS_0), j = lee(a.JOINTS_0), wq = Buffer.alloc(count * 4), jq = Buffer.alloc(count * 4);
            for (let i = 0; i < count; i++) {
                let r = 255; for (let c = 3; c > 0; c--) { const q = Math.round(w[i * 4 + c] * 255); wq[i * 4 + c] = q; r -= q; } wq[i * 4] = r;
                for (let c = 0; c < 4; c++) jq[i * 4 + c] = wq[i * 4 + c] ? j[i * 4 + c] : 0;
            }
            p.attributes = { POSITION: pos16(lee(a.POSITION), count), JOINTS_0: pon(jq, { componentType: 5121, count, type: 'VEC4' }, { target: 34962 }), WEIGHTS_0: pon(wq, { componentType: 5121, normalized: true, count, type: 'VEC4' }, { target: 34962 }) };
            if (p.targets) p.targets = p.targets.map(t => {
                const v = lee(t.POSITION);
                return { POSITION: v.every(x => Math.abs(x) < 2e-4) ? vacio({ componentType: 5126, count, type: 'VEC3', min: [0, 0, 0], max: [0, 0, 0] }) : pos16(v, count) };
            });
        } else {
            const v = lee(a.POSITION).map(x => Math.round(x * 4096) / 4096), l = (f) => [0, 1, 2].map(k => f(...v.filter((_, i) => i % 3 === k)));
            p.attributes = { POSITION: pon(Buffer.from(Float32Array.from(v).buffer), { componentType: 5126, count, type: 'VEC3', min: l(Math.min), max: l(Math.max) }, { target: 34962 }) };
        }
        const idx = lee(p.indices); p.indices = pon(Buffer.from(Uint16Array.from(idx).buffer), { componentType: 5123, count: idx.length, type: 'SCALAR' }, { target: 34963 });
    }));
    for (const s of g.skins) {
        const m = lee(s.inverseBindMatrices).map((x, i) => i % 16 < 12 ? x * ESCALA : x);
        s.inverseBindMatrices = pon(Buffer.from(Float32Array.from(m).buffer), { componentType: 5126, count: m.length / 16, type: 'MAT4' });
    }
    for (const m of g.materials) { delete m.pbrMetallicRoughness; delete m.doubleSided; }   // los colores los pone el juego
    for (const m of g.meshes) if (m.weights) m.weights = m.weights.map(() => 0);
    const juntas = [...vistas.values()].map(v => { const r = { buffer: 0, byteOffset: largo, byteLength: v.n, ...v.vista }; largo += v.n; return r; }), trozos = [...vistas.values()].flatMap(v => v.trozos);
    Object.assign(g, { accessors: accesores, bufferViews: juntas, buffers: [{ byteLength: largo }], extensionsUsed: ['KHR_mesh_quantization'], extensionsRequired: ['KHR_mesh_quantization'] });
    let j = Buffer.from(JSON.stringify(g)); j = Buffer.concat([j, Buffer.alloc((4 - j.length % 4) % 4, 32)]);
    const cab = Buffer.alloc(20); cab.write('glTF'); cab.writeUInt32LE(2, 4); cab.writeUInt32LE(28 + j.length + largo, 8); cab.writeUInt32LE(j.length, 12); cab.write('JSON', 16);
    const cb = Buffer.alloc(8); cb.writeUInt32LE(largo, 0); cb.write('BIN\0', 4); return Buffer.concat([cab, j, cb, ...trozos]);
}
