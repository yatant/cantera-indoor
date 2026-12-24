/**
 * Lector de los modelos 3D de la web pública (`/modelos/*.glb`, hechos con herramientas/convertir-modelos.mjs).
 * Lee solo lo que ese convertidor escribe; así no hace falta descargar el GLTFLoader de Three.js.
 */

/** Sube este número al cambiar un modelo: `/modelos/**` se guarda 30 días en el navegador. */
export const VERSION_MODELOS = 1;
export const urlModelo = (nombre) => `/modelos/${nombre}.glb?v=${VERSION_MODELOS}`;

const TIPOS = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };

/** GLB → { partes: [{ rol, color: [r, g, b] lineal, escala, posiciones, normales, indices }], pantalla }. */
export function leerGlb(buffer) {
    const v = new DataView(buffer);
    if (v.byteLength < 28 || v.getUint32(0, true) !== 0x46546C67) throw new Error('No es un archivo GLB');
    const largoJson = v.getUint32(12, true);
    const json = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 20, largoJson)));
    const inicio = 28 + largoJson;
    const accesor = (i) => {
        const a = json.accessors[i], b = json.bufferViews[a.bufferView], Tipo = TIPOS[a.componentType];
        const porElemento = a.type === 'SCALAR' ? 1 : 3;
        const paso = b.byteStride ? b.byteStride / Tipo.BYTES_PER_ELEMENT : porElemento;
        return { datos: new Tipo(buffer, inicio + (b.byteOffset || 0), a.count * paso), paso, cuenta: a.count };
    };
    const partes = json.nodes.map(n => {
        const p = json.meshes[n.mesh].primitives[0];
        return {
            rol: n.name, color: json.materials[p.material].pbrMetallicRoughness.baseColorFactor.slice(0, 3), escala: n.scale?.[0] ?? 1,
            posiciones: accesor(p.attributes.POSITION), normales: accesor(p.attributes.NORMAL), indices: accesor(p.indices).datos,
        };
    });
    return { partes, pantalla: json.scenes[0].extras?.pantalla || null };
}

const pedidos = new Map();
/** Descarga los bytes de un modelo una sola vez: volver a una cancha ya vista no la pide de nuevo. */
export function bajarModelo(nombre) {
    if (!pedidos.has(nombre)) {
        const p = fetch(urlModelo(nombre)).then(r => { if (!r.ok) throw new Error(`Modelo ${nombre}: ${r.status}`); return r.arrayBuffer(); });
        p.catch(() => pedidos.delete(nombre));              // si falló, se puede volver a intentar
        pedidos.set(nombre, p);
    }
    return pedidos.get(nombre);
}

/**
 * Descarga un modelo y arma su grupo de Three.js. [materialDe](rol, color) regresa el material de cada parte.
 * Regresa { grupo, mallas: { rol: [Mesh] }, pantalla }.
 */
export async function cargarModelo(T, nombre, materialDe) {
    const { partes, pantalla } = leerGlb(await bajarModelo(nombre));
    const grupo = new T.Group(), mallas = {};
    for (const p of partes) {
        const g = new T.BufferGeometry();
        const atributo = ({ datos, paso }) => new T.InterleavedBufferAttribute(new T.InterleavedBuffer(datos, paso), 3, 0, true);
        g.setAttribute('position', atributo(p.posiciones));
        g.setAttribute('normal', atributo(p.normales));
        g.setIndex(new T.BufferAttribute(p.indices, 1));
        const malla = new T.Mesh(g, materialDe(p.rol, new T.Color(...p.color)));
        malla.name = p.rol;
        malla.scale.setScalar(p.escala);
        (mallas[p.rol] ??= []).push(malla);
        grupo.add(malla);
    }
    return { grupo, mallas, pantalla };
}
