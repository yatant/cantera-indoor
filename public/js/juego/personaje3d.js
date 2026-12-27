// Copa Cantera: futbolistas 3D personalizables (estilo anguloso, caras planas) a partir de UN SOLO archivo de piezas
// (public/modelos/futbolista-2.glb, generado con herramientas/modelos/futbolista.py en Blender).
//
// Cómo se arma cada jugador:
//   - El GLB se descarga y se decodifica una sola vez (promesa en caché).
//   - `piezasDe(cfg)` dice qué piezas lleva (cuerpo, cabeza, ojos, boca, cejas, peinado, extras, portero…) y
//     `pesosDe(cfg)` cuánto se deforma cada una (cara, nariz, ojos y complexión).
//   - `fundir` suma esas deformaciones y junta las piezas:
//       · detallado (avatares y menús): una malla por parte (piel, camisa, pelo…), cada una con su material;
//       · sencillo (partidos): UNA sola malla con el color en los vértices y el cuerpo de menos caras, para que
//         cada futbolista sea un solo dibujo de la GPU más su número.
//     Como la geometría es de cada jugador, hay que llamar a `liberar()` cuando ya no se usa.
// Three.js solo dibuja: la lógica del juego no pasa por aquí.
// En los partidos del gacha (Copa, historia, torre, reto, evento, arena, penales…) los mismos
// futbolistas juegan en la cancha: `crearModelosFutbolista` tiene la misma interfaz que
// modelos3d.crearModelos y pasa cada pose del muñeco anterior a los huesos de este modelo.
import { extremidades } from './vista3d.js';
import { colorBota } from './gacha/apariencia.js';

export const URL_MODELO = '/modelos/futbolista-2.glb?v=1';

export const PEINADOS = ['corto', 'copete', 'puntas', 'rizado', 'largo', 'despeinado', 'rapado', 'fleco', 'melena', 'afro', 'cresta', 'trenzas', 'rastas', 'chongo', 'coleta', 'hongo'];
export const CEJAS = ['gruesa', 'arqueada', 'fina', 'enojada'];
export const NARICES = ['normal', 'grande', 'respingada', 'ancha', 'aguilena'];
export const CUERPOS = ['delgado', 'atletico', 'robusto'];
export const EXPRESIONES = ['alegre', 'picara', 'campeon', 'seria', 'grito'];
export const ACCESORIOS = ['munequera', 'cinta', 'capitan', 'punos', 'lentes', 'diadema', 'aretes', 'gorra', 'barba', 'bigote', 'candado'];
export const ACCESORIOS_RAREZA = ['corona', 'capa', 'hombreras'];   // solo los da la rareza (no se eligen)
export const DISENOS = ['liso', 'v', 'lineas', 'banda'];
export const OJOS = { normal: null, grandes: 'ojosGrandes', chicos: 'ojosChicos', almendrados: 'ojosAlmendrados' };   // morphs de los ojos
const PARPADO = { alegre: 0, picara: 0.9, campeon: 0.5, seria: 0.4, grito: 0.15 };
const BOCA = { alegre: 'sonrisa', picara: 'picara', campeon: 'campeon', seria: 'seria', grito: 'grito' };
const PEINADOS_ALTOS = ['afro', 'rizado', 'copete', 'puntas', 'cresta', 'chongo'];   // levantan la corona
const PEINADOS_CON_GORRA = ['largo', 'melena', 'rapado'];                              // los demás se guardan bajo la gorra

/** Configuración por omisión. */
export const CONFIG_BASE = Object.freeze({
    piel: '#c9875a', pelo: '#3b2414', mecha: null, peinado: 'copete', ceja: 'gruesa', iris: '#5b3a1e', ojos: 'normal',
    nariz: 'normal', expresion: 'alegre', cara: {}, cuerpo: 'atletico', hombros: 0.3, estatura: 1, piernas: 1, cabeza: 1,
    camisa: '#d22a2d', franja: '#ffffff', short: '#111827', medias: '#d22a2d', botas: '#111827', suela: '#f1f5f9', diseno: 'liso',
    numero: 10, colorNumero: '#ffffff', escudo: { fondo: '#ffffff', borde: '#111827', simbolo: '#d22a2d' },
    accesorios: [], colorAccesorio: '#ffffff', detalle: '#f6b91d', capa: '#b3142f', guante: '#f8fafc', portero: false, pose: 'relajado',
});

/** Junta la configuración con la base, corrige lo desconocido y quita los extras que chocan entre sí. */
export function normalizar(cfg = {}) {
    const c = { ...CONFIG_BASE, ...cfg, cara: { ...(cfg.cara || {}) }, escudo: { ...CONFIG_BASE.escudo, ...(cfg.escudo || {}) } };
    if (!PEINADOS.includes(c.peinado)) c.peinado = 'corto';
    if (!CEJAS.includes(c.ceja)) c.ceja = 'gruesa';
    if (!NARICES.includes(c.nariz)) c.nariz = 'normal';
    if (!CUERPOS.includes(c.cuerpo)) c.cuerpo = 'atletico';
    if (!EXPRESIONES.includes(c.expresion)) c.expresion = 'alegre';
    if (!DISENOS.includes(c.diseno)) c.diseno = 'liso';
    if (!(c.ojos in OJOS)) c.ojos = 'normal';
    c.estatura = Math.min(1.1, Math.max(0.88, Number(c.estatura) || 1));
    const a = new Set((c.accesorios || []).filter(x => ACCESORIOS.includes(x) || ACCESORIOS_RAREZA.includes(x)));
    const sin = (...l) => l.forEach(x => a.delete(x));
    if (a.has('corona')) sin('gorra', 'cinta', 'diadema');
    if (a.has('gorra')) { sin('cinta', 'diadema'); if (!PEINADOS_CON_GORRA.includes(c.peinado)) c.peinado = 'rapado'; }
    if (a.has('barba')) sin('bigote', 'candado'); else if (a.has('candado')) sin('bigote');
    if (a.has('punos')) sin('munequera');
    if (c.portero) sin('punos', 'munequera');   // los guantes ya tapan la muñeca
    c.accesorios = [...a];
    return c;
}

/** Piezas del GLB que lleva una configuración ya normalizada. */
export function piezasDe(c, sencillo = false) {
    return [sencillo ? 'CuerpoSencillo' : 'Cuerpo', 'Cabeza', 'Ojos', `Ceja_${c.ceja}`, `Boca_${BOCA[c.expresion]}`, `Pelo_${c.peinado}`,
        ...c.accesorios.map(a => `Acc_${a}`), ...(c.diseno === 'liso' ? [] : [`Diseno_${c.diseno}`]),
        ...(c.portero ? ['Portero_mangas', 'Portero_guantes'] : [])];
}

/** Cuánto pesa cada deformación (0 a 1): cara, nariz, ojos, párpado, complexión y altura de la corona. */
export function pesosDe(c) {
    const p = { ...c.cara, delgado: c.cuerpo === 'delgado' ? 1 : 0, robusto: c.cuerpo === 'robusto' ? 1 : 0, hombros: c.hombros || 0, alta: PEINADOS_ALTOS.includes(c.peinado) ? 1 : 0 };
    const ojo = OJOS[c.ojos];
    if (ojo) p[ojo] = 1;
    p.parpado = PARPADO[c.expresion] * (ojo === 'ojosAlmendrados' ? 0.3 : ojo ? 0.8 : 1);
    if (c.nariz !== 'normal') { const k = `nariz${c.nariz[0].toUpperCase()}${c.nariz.slice(1)}`; p[k] = Math.max(0.85, p[k] || 0); }
    for (const k of Object.keys(p)) p[k] = Math.min(1, Math.max(0, p[k]));
    return p;
}

const oscuro = (hex, k) => `#${[1, 3, 5].map(i => Math.round(parseInt(hex.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join('')}`;
/** Color de cada parte (el nombre del material en el GLB). */
export function coloresDe(c) {
    return {
        piel: c.piel, pielOscura: oscuro(c.piel, 0.86), mano: c.mano || c.piel, pelo: c.pelo, barba: c.pelo, ceja: oscuro(c.pelo, 0.88), mecha: c.mecha || c.pelo,
        ojo: '#fbfaf6', iris: c.iris, pupila: '#0b0b0f', brillo: '#ffffff', pestana: '#1a1012', boca: '#5a1518', lengua: '#d9636b', dientes: '#ffffff',
        camisa: c.camisa, franja: c.franja, detalle: c.detalle, short: c.short, ribeteShort: c.ribeteShort || c.franja, medias: c.medias,
        bota: colorBota(c.botas), suela: c.suela, detalleBota: c.detalleBota || c.camisa, accesorio: c.colorAccesorio, visera: oscuro(c.colorAccesorio, 0.8),
        capitan: '#facc15', oro: '#f6b91d', oroOscuro: '#b9780f', gemaRoja: '#e11d48', marco: '#111827', cristal: '#7dd3fc', capa: c.capa,
        guante: c.guante, guanteDetalle: c.guanteDetalle || c.franja,
    };
}

// ------------------------------------------------------------------ Carga única del archivo de piezas
let base = null;
let baseResuelta = null;
/** La base ya cargada (o null si todavía no): para armar jugadores sin esperar. */
export const baseLista = () => baseResuelta;

/** Descarga y prepara las piezas una sola vez. Regresa { T, esqueleto, inversas, piezas, … }. */
export function cargarBase(url = URL_MODELO) {
    if (base) return base;
    base = (async () => {
        const [T, { GLTFLoader }] = await Promise.all([import('three'), import('three/addons/loaders/GLTFLoader.js')]);
        const gltf = await new GLTFLoader().loadAsync(url);
        baseResuelta = prepararBase(T, gltf.scene);
        return baseResuelta;
    })().catch(e => { base = null; throw e; });
    return base;
}

const sinPunto = (n) => n.replace(/\./g, '');
const NOMBRE_PIEZA = /^(CuerpoSencillo|Cuerpo|Cabeza|Ojos|(?:Boca|Ceja|Pelo|Acc|Diseno|Portero)_[a-z]+)(?:_\d+)?$/;

/** Separa el esqueleto (se clona por jugador) de las piezas (se leen al fundir). */
export function prepararBase(T, escena) {
    const mallas = [], piezas = new Map();
    escena.traverse(o => { if (o.isSkinnedMesh) mallas.push(o); });
    const { bones, boneInverses } = mallas[0].skeleton;
    for (const m of mallas) {
        // Una pieza de varios materiales llega como grupo con su nombre y una malla por material
        const nombre = [m.name, m.parent?.name].map(n => NOMBRE_PIEZA.exec(n || '')?.[1]).find(Boolean);
        if (!nombre) continue;
        const g = m.geometry, lee = (a) => { const r = new Float32Array(a.count * 3); for (let i = 0; i < a.count; i++) { r[i * 3] = a.getX(i); r[i * 3 + 1] = a.getY(i); r[i * 3 + 2] = a.getZ(i); } return r; };
        const morphs = {};
        for (const [k, i] of Object.entries(m.morphTargetDictionary || {})) { const d = lee(g.morphAttributes.position[i]); if (d.some(x => x !== 0)) morphs[k] = d; }
        if (!piezas.has(nombre)) piezas.set(nombre, []);
        piezas.get(nombre).push({ parte: m.material.name, posiciones: lee(g.attributes.position), indices: g.index.array, huesos: g.attributes.skinIndex, pesos: g.attributes.skinWeight, morphs });
    }
    for (const m of mallas) m.removeFromParent();
    return { T, esqueleto: escena, nombresHuesos: bones.map(h => h.name), inversas: boneInverses, piezas, materiales: new Map(), texturas: new Map() };
}

/** Junta trozos de piezas (con sus deformaciones sumadas) en una geometría. */
function fundir(b, trozos, pesos, conColor) {
    const { T } = b, nv = trozos.reduce((s, t) => s + t.posiciones.length / 3, 0), ni = trozos.reduce((s, t) => s + t.indices.length, 0);
    const pos = new Float32Array(nv * 3), huesos = new Uint8Array(nv * 4), peso = new Uint8Array(nv * 4), indices = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni), rangos = [];
    let v = 0, i = 0;
    for (const t of trozos) {
        const n = t.posiciones.length / 3;
        pos.set(t.posiciones, v * 3);
        for (const [k, d] of Object.entries(t.morphs)) { const w = pesos[k]; if (w) for (let j = 0; j < d.length; j++) pos[v * 3 + j] += d[j] * w; }
        huesos.set(t.huesos.array.subarray(0, n * 4), v * 4); peso.set(t.pesos.array.subarray(0, n * 4), v * 4);
        for (let j = 0; j < t.indices.length; j++) indices[i + j] = t.indices[j] + v;
        rangos.push([t.parte, v, v + n]);
        v += n; i += t.indices.length;
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(pos, 3));
    g.setAttribute('skinIndex', new T.BufferAttribute(huesos, 4));
    g.setAttribute('skinWeight', new T.BufferAttribute(peso, 4, true));
    if (conColor) g.setAttribute('color', new T.BufferAttribute(new Float32Array(nv * 3), 3));
    g.setIndex(new T.BufferAttribute(indices, 1));
    return { geometria: g, rangos };
}

/** Pinta los vértices de la malla sencilla con el color de cada parte. */
function pintarVertices(T, geometria, rangos, colores) {
    const a = geometria.attributes.color, c = new T.Color();
    for (const [parte, desde, hasta] of rangos) { c.set(colores[parte] || '#ff00ff'); for (let i = desde; i < hasta; i++) a.setXYZ(i, c.r, c.g, c.b); }
    a.needsUpdate = true;
}

const RUGOSIDAD = { iris: 0.25, pupila: 0.25, gemaRoja: 0.25, oro: 0.34, oroOscuro: 0.34, bota: 0.42, cristal: 0.15, dientes: 0.4 };
const LUZ_PROPIA = { piel: 0.06, mano: 0.06, iris: 0.25, brillo: 1, oro: 0.16, oroOscuro: 0.16 };
/** Material compartido por (parte, color). `parte` 'todo' = el de la malla sencilla (color en los vértices). */
function material(b, parte, color) {
    const k = `${parte}|${color}`;
    let m = b.materiales.get(k);
    if (m) return m;
    const { T } = b;
    if (parte === 'todo') m = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.76, metalness: 0, flatShading: true });
    else {
        m = new T.MeshStandardMaterial({ color, roughness: RUGOSIDAD[parte] ?? 0.76, metalness: /^oro/.test(parte) ? 0.45 : 0, flatShading: true });
        if (LUZ_PROPIA[parte]) m.emissive = new T.Color(color).multiplyScalar(LUZ_PROPIA[parte]);
        if (parte === 'cristal') { m.transparent = true; m.opacity = 0.38; m.depthWrite = false; }
    }
    m.name = parte;
    b.materiales.set(k, m);
    return m;
}

/** Textura de canvas compartida (número o escudo) por clave. */
function textura(b, clave, dibujar, w = 256, h = 256) {
    let t = b.texturas.get(clave);
    if (t) return t;
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    dibujar(c.getContext('2d'), w, h);
    t = new b.T.CanvasTexture(c);
    t.colorSpace = b.T.SRGBColorSpace;
    t.anisotropy = 4;
    b.texturas.set(clave, t);
    return t;
}

function texturaNumero(b, numero, color) {
    return textura(b, `num|${numero}|${color}`, (g, w, h) => {
        g.font = `900 italic ${Math.round(h * 0.78)}px Saira, "Arial Black", system-ui, sans-serif`;
        g.textAlign = 'center'; g.textBaseline = 'middle';
        g.lineWidth = h * 0.06; g.strokeStyle = 'rgba(0,0,0,.25)';
        g.strokeText(String(numero), w / 2, h * 0.54);
        g.fillStyle = color;
        g.fillText(String(numero), w / 2, h * 0.54);
    });
}

function texturaEscudo(b, e) {
    return textura(b, `esc|${e.fondo}|${e.borde}|${e.simbolo}`, (g, w, h) => {
        const forma = () => { g.beginPath(); g.moveTo(w * .12, h * .1); g.lineTo(w * .88, h * .1); g.lineTo(w * .88, h * .5); g.quadraticCurveTo(w * .86, h * .82, w * .5, h * .95); g.quadraticCurveTo(w * .14, h * .82, w * .12, h * .5); g.closePath(); };
        forma(); g.fillStyle = e.fondo; g.fill();
        g.lineWidth = w * 0.07; g.strokeStyle = e.borde; g.stroke();
        g.save(); forma(); g.clip();
        g.fillStyle = e.simbolo; g.fillRect(w * .4, 0, w * .2, h);        // franja central
        g.beginPath(); g.arc(w * .5, h * .46, w * .15, 0, Math.PI * 2); g.fillStyle = e.borde; g.fill();
        g.beginPath(); g.arc(w * .5, h * .46, w * .1, 0, Math.PI * 2); g.fillStyle = e.fondo; g.fill();
        g.restore();
    });
}

/** Calcomanía curva (sigue el pecho) pegada a un hueso. */
function calcomania(b, hueso, tex, ancho, alto, posMundo, curva) {
    const { T } = b;
    const k = `geo|${ancho}|${alto}|${curva}`;
    let geo = b.texturas.get(k);
    if (!geo) {
        geo = new T.PlaneGeometry(ancho, alto, 8, 1);
        const p = geo.attributes.position;
        for (let i = 0; i < p.count; i++) { const x = p.getX(i); p.setZ(i, -curva * (x / (ancho / 2)) ** 2); }
        b.texturas.set(k, geo);
    }
    const mk = `calc|${tex.uuid}`;
    let mat = b.materiales.get(mk);
    if (!mat) {
        mat = new T.MeshStandardMaterial({ map: tex, transparent: true, alphaTest: 0.3, roughness: 0.85, polygonOffset: true, polygonOffsetFactor: -4 });
        b.materiales.set(mk, mat);
    }
    const m = new T.Mesh(geo, mat);
    hueso.updateWorldMatrix(true, false);
    const local = hueso.worldToLocal(posMundo.clone());
    m.position.copy(local);
    // Que mire hacia afuera del pecho (+Z del mundo) aunque el hueso esté girado
    const q = new T.Quaternion();
    hueso.getWorldQuaternion(q);
    m.quaternion.copy(q.invert());
    hueso.add(m);
    return m;
}


/**
 * Crea un futbolista con la configuración `cfg` (síncrono: necesita la base ya cargada con
 * `await cargarBase()`). `sencillo` = el de los partidos. Regresa { raiz, huesos, cfg, vestir(cfg), liberar() }.
 */
export function crearFutbolista(b, cfg = {}, { sencillo = false } = {}) {
    const c = normalizar(cfg);
    const { T } = b;
    const raiz = b.esqueleto.clone(true);
    const huesos = {}, porNombre = {};
    raiz.traverse(o => { if (o.isBone) { huesos[sinPunto(o.name)] = o; porNombre[o.name] = o; } });
    const esqueleto = new T.Skeleton(b.nombresHuesos.map(n => porNombre[n]), b.inversas);
    raiz.updateMatrixWorld(true);

    const pesos = pesosDe(c), colores = coloresDe(c), geometrias = [];
    const trozos = piezasDe(c, sencillo).flatMap(p => b.piezas.get(p) || []).filter(t => !sencillo || t.parte !== 'cristal');
    const malla = (g, m) => {
        const o = new T.SkinnedMesh(g, m);
        o.bind(esqueleto, new T.Matrix4());
        o.castShadow = m.name !== 'cristal'; o.frustumCulled = false;
        geometrias.push(g); raiz.add(o);
        return o;
    };
    let fundida = null;
    if (sencillo) {
        fundida = fundir(b, trozos, pesos, true);
        pintarVertices(T, fundida.geometria, fundida.rangos, colores);
        malla(fundida.geometria, material(b, 'todo', ''));
    } else {
        // La ropa recibe sombra; la cara, los brazos y el pelo no (la nariz manchaba la boca)
        const conSombra = /^(camisa|franja|detalle|short|ribeteShort|medias|bota|suela|detalleBota)$/;
        for (const parte of new Set(trozos.map(t => t.parte))) {
            const o = malla(fundir(b, trozos.filter(t => t.parte === parte), pesos, false).geometria, material(b, parte, colores[parte] || '#ff00ff'));
            o.receiveShadow = conSombra.test(parte);
        }
    }

    // Proporciones con los huesos (cada jugador tiene los suyos): estatura, largo de piernas y cabeza
    raiz.scale.setScalar(c.estatura);
    for (const s of ['L', 'R']) {
        if (huesos[`muslo${s}`]) huesos[`muslo${s}`].scale.y = c.piernas;
        if (huesos[`pie${s}`]) huesos[`pie${s}`].scale.y = 1 / c.piernas;
    }
    if (huesos.cabeza) huesos.cabeza.scale.setScalar(c.cabeza);
    raiz.updateMatrixWorld(true);

    // Número al frente y atrás, y escudo en el pecho izquierdo (pegados al hueso del pecho). El pecho es plano
    // al frente; si el cuerpo es robusto o delgado, la calcomanía se mueve con él. Con la banda cruzada, el
    // número va chico arriba a la derecha; con capa no lleva número atrás.
    if (huesos.pecho && c.numero !== '' && c.numero != null) {
        const e = c.estatura, fondo = c.cuerpo === 'robusto' ? 1.15 : c.cuerpo === 'delgado' ? 0.87 : 1;
        const panza = c.cuerpo === 'robusto' ? 0.03 : 0, banda = c.diseno === 'banda';
        const tex = texturaNumero(b, c.numero, c.colorNumero), en = (x, y, z) => new T.Vector3(x * e, y * e, z * e);
        if (banda) calcomania(b, huesos.pecho, tex, 0.12, 0.12, en(0.085, 1.29, 0.143 * fondo + 0.008), 0);
        else calcomania(b, huesos.pecho, tex, 0.17, 0.17, en(0, c.diseno === 'v' ? 1.115 : 1.14, 0.134 * fondo + 0.008 + panza), 0);
        if (!c.accesorios.includes('capa')) calcomania(b, huesos.pecho, tex, 0.22, 0.22, en(0, 1.14, -0.134 * fondo - 0.01), 0).rotateY(Math.PI);
        if (c.diseno === 'liso') calcomania(b, huesos.pecho, texturaEscudo(b, c.escudo), 0.06, 0.068, en(0.085, 1.3, 0.146 * fondo + 0.006), 0);
    }

    posar({ raiz, huesos, T }, c.pose);
    return {
        raiz, huesos, cfg: c,
        /** Cambia los colores del uniforme (solo el sencillo, en el partido). */
        vestir(nuevos) { if (fundida) pintarVertices(T, fundida.geometria, fundida.rangos, coloresDe({ ...c, ...nuevos })); },
        /** Quita al jugador y suelta su geometría; los materiales y texturas siguen en caché para los demás. */
        liberar() {
            raiz.removeFromParent();
            for (const g of geometrias) g.dispose();
            esqueleto.dispose();
        },
    };
}

// ------------------------------------------------------------------ Poses (rotando huesos)
const _v = [], _q = [];
/** Gira `hueso` para que su eje (de la cabeza a la punta) apunte a `dir` en el mundo. */
function apuntar(T, hueso, hijo, dir) {
    if (!hueso || !hijo) return;
    _v[0] ||= new T.Vector3(); _v[1] ||= new T.Vector3(); _q[0] ||= new T.Quaternion(); _q[1] ||= new T.Quaternion(); _q[2] ||= new T.Quaternion();
    hueso.updateWorldMatrix(true, true);
    const a = hueso.getWorldPosition(_v[0]);
    const actual = hijo.getWorldPosition(_v[1]).sub(a).normalize();
    const giro = _q[0].setFromUnitVectors(actual, dir.clone().normalize());
    const mundo = hueso.getWorldQuaternion(_q[1]);
    const padre = hueso.parent.getWorldQuaternion(_q[2]).invert();
    hueso.quaternion.copy(padre.multiply(giro.multiply(mundo)));
    hueso.updateWorldMatrix(false, true);
}

/** Poses de pie: relajado (brazos abajo), manos en la cintura, puño derecho en alto o portero listo para atajar. */
export function posar({ raiz, huesos: h, T }, pose = 'relajado') {
    const V = (x, y, z) => new T.Vector3(x, y, z);
    if (pose === 'portero') return posarPortero({ raiz, huesos: h, T }, V);
    for (const s of [1, -1]) {
        const L = s > 0 ? 'L' : 'R';
        if (pose === 'cintura') {
            apuntar(T, h[`brazo${L}`], h[`antebrazo${L}`], V(s * 0.55, -0.75, -0.12));
            apuntar(T, h[`antebrazo${L}`], h[`mano${L}`], V(-s * 0.8, -0.45, 0.2));
            apuntar(T, h[`mano${L}`], null, V(0, -1, 0));
        } else if (pose === 'puno' && s < 0) {
            // Puño derecho en alto (festejo); el otro brazo relajado
            apuntar(T, h[`brazo${L}`], h[`antebrazo${L}`], V(s * 0.85, 0.35, 0.1));
            apuntar(T, h[`antebrazo${L}`], h[`mano${L}`], V(s * 0.1, 1, 0.05));
        } else {
            apuntar(T, h[`brazo${L}`], h[`antebrazo${L}`], V(s * 0.22, -1, 0.03));
            apuntar(T, h[`antebrazo${L}`], h[`mano${L}`], V(s * 0.1, -1, 0.2));
        }
        // Mano: sigue al antebrazo (relajada)
        const mano = h[`mano${L}`], ante = h[`antebrazo${L}`];
        if (mano && ante && pose !== 'cintura') mano.quaternion.identity();
        // Piernas un poco abiertas y pies hacia afuera
        apuntar(T, h[`muslo${L}`], h[`pierna${L}`], V(s * 0.06, -1, 0.01));
    }
    raiz.updateMatrixWorld(true);
}

/** Portero listo: rodillas dobladas, brazos abiertos, guantes al frente y los pies en el piso. */
function posarPortero({ raiz, huesos: h, T }, V) {
    raiz.updateMatrixWorld(true);
    const pie = (L) => h[`pie${L}`].getWorldPosition(V()).y, antes = pie('L');
    for (const s of [1, -1]) {
        const L = s > 0 ? 'L' : 'R', p = h[`pie${L}`], q = p.getWorldQuaternion(new T.Quaternion());
        apuntar(T, h[`muslo${L}`], h[`pierna${L}`], V(s * 0.42, -1, 0.5));
        apuntar(T, h[`pierna${L}`], p, V(s * 0.1, -1, -0.42));
        p.quaternion.copy(p.parent.getWorldQuaternion(new T.Quaternion()).invert().multiply(q));
        apuntar(T, h[`brazo${L}`], h[`antebrazo${L}`], V(s * 0.95, -0.6, 0.25));
        apuntar(T, h[`antebrazo${L}`], h[`mano${L}`], V(s * 0.35, 0.5, 0.85));
    }
    raiz.updateMatrixWorld(true);
    h.cadera.position.y -= (Math.min(pie('L'), pie('R')) - antes) / raiz.scale.y;
    raiz.updateMatrixWorld(true);
}

// ------------------------------------------------------------------ Configuración a partir del id
function hash(texto, n, sal = 0) {
    let x = 2166136261 ^ sal;
    for (const ch of String(texto)) { x ^= ch.charCodeAt(0); x = Math.imul(x, 16777619); }
    return Math.abs(x) % n;
}
const azar = (id, sal) => hash(id, 10007, sal) / 10007;
const PIELES = ['#f3d2b3', '#e8b48c', '#d6996b', '#c9875a', '#a96e45', '#8a5634', '#6b4026'];
const COLORES_PELO = ['#1b120c', '#29201a', '#3b2414', '#5a3a1e', '#8a5a2b', '#c99a55', '#111111', '#6b6b6b'];
const COLORES_IRIS = ['#5b3a1e', '#3a2412', '#69452b', '#2f5d3a', '#3b6aa0', '#7a5a2b'];

const MECHAS = [null, null, '#facc15', '#38bdf8', '#22c55e', '#ef4444'];   // puntas de la cresta (null = del color del pelo)
// Extras que un jugador puede traer de su id. Barba y bigote no: hay jugadores niños, solo se eligen en el avatar.
const EXTRAS_AL_AZAR = { munequera: 0.16, cinta: 0.16, capitan: 0.06, punos: 0.1, lentes: 0.08, aretes: 0.08 };

/**
 * Configuración estable de un jugador sacada de su id: cara, pelo, cuerpo y proporciones propias.
 * `uniforme` = { camisa, short, medias, franja, portero } y `portero` cambia la camiseta.
 */
export function configDesdeId(id, { uniforme = {}, portero = false, numero = '' } = {}) {
    const r = (sal) => azar(id, sal);
    const cara = {
        mandibulaAncha: r(1) < 0.45 ? r(2) * 0.9 : 0, mandibulaFina: r(1) > 0.7 ? r(3) * 0.8 : 0,
        menton: r(4) * 0.8, mejillas: r(5) < 0.4 ? r(6) * 0.8 : 0, caraLarga: r(7) < 0.35 ? r(8) * 0.8 : 0,
        frente: r(9) * 0.6, orejasGrandes: r(10) < 0.3 ? r(11) : 0,
    };
    const camisa = portero ? (uniforme.portero || '#facc15') : (uniforme.camisa || '#d22a2d');
    return {
        piel: PIELES[hash(id, PIELES.length, 21)], pelo: COLORES_PELO[hash(id, COLORES_PELO.length, 22)],
        peinado: PEINADOS[hash(id, PEINADOS.length, 23)], ceja: CEJAS[hash(id, CEJAS.length, 24)],
        iris: COLORES_IRIS[hash(id, COLORES_IRIS.length, 25)], ojos: Object.keys(OJOS)[hash(id, 4, 26)],
        nariz: NARICES[hash(id, NARICES.length, 27)], cara,
        cuerpo: CUERPOS[[0, 1, 1, 1, 2][hash(id, 5, 28)]], hombros: r(29) * 0.8,
        estatura: 0.94 + r(30) * 0.12, piernas: 0.96 + r(31) * 0.08, cabeza: 0.97 + r(32) * 0.06,
        camisa, franja: portero ? '#111827' : (uniforme.franja || '#ffffff'),
        short: portero ? '#111827' : (uniforme.short || '#111827'), medias: portero ? camisa : (uniforme.medias || camisa),
        botas: ['#111827', '#f8fafc', '#1d4ed8', '#16a34a'][hash(id, 4, 33)], numero, colorNumero: portero ? '#111827' : (uniforme.numero || '#ffffff'),
        accesorios: Object.entries(EXTRAS_AL_AZAR).filter(([, p], i) => r(40 + i) < p).map(([k]) => k),
        expresion: ['alegre', 'alegre', 'picara', 'campeon', 'seria'][hash(id, 5, 35)], mecha: MECHAS[hash(id, MECHAS.length, 36)],
        portero, ...(portero ? { diseno: 'banda', guanteDetalle: '#16a34a' } : {}),
        pose: portero ? 'portero' : ['relajado', 'relajado', 'cintura', 'puno'][hash(id, 4, 34)],
    };
}

/** Aspecto por categoría en los menús: SR a UR, épico; SP, SS, SSS y MVP, leyenda. Las demás, el uniforme del club. */
export const aspectoDe = (categoria) => (/^(SR|SSR|UR)$/.test(categoria) ? 'epico' : /^(SP|SS|SSS)$/.test(categoria) ? 'mvp' : null);
const ASPECTOS = {
    epico: { camisa: '#1746c4', franja: '#e6f1ff', short: '#0c1c44', ribeteShort: '#38d6ff', medias: '#1746c4', botas: '#38d6ff', suela: '#f5f3ff', detalleBota: '#1746c4', colorNumero: '#ffffff', colorAccesorio: '#38d6ff', detalle: '#38d6ff', diseno: 'v', extras: ['punos'] },
    mvp: { camisa: '#fbf7ec', franja: '#f6b91d', short: '#fbf7ec', medias: '#fbf7ec', botas: '#f6b91d', suela: '#fffaf0', detalleBota: '#b3142f', colorNumero: '#b9780f', colorAccesorio: '#f6b91d', diseno: 'lineas', extras: ['corona', 'capa', 'hombreras', 'punos'] },
};
/** Viste una configuración con el aspecto de su categoría; la cara, el peinado y el cuerpo no cambian. */
export function conAspecto(cfg, aspecto) {
    const a = ASPECTOS[aspecto];
    if (!a) return cfg;
    const { extras, ...ropa } = a;
    return { ...cfg, ...ropa, guanteDetalle: ropa.detalleBota, accesorios: [...new Set([...(cfg.accesorios || []), ...extras])] };
}

/**
 * Articulaciones para mover a un futbolista a mano (cadera, rodilla, hombro, codo, cabeza y cuerpo): cada una es un
 * «apoderado» con su `rotation`; al cambiarla, su hueso gira igual. Rotación cero = la pose que tiene ahora.
 */
export function articular(T, f) {
    const qa = new T.Quaternion(), h = f.huesos;
    f.raiz.updateMatrixWorld(true);
    const inv = f.raiz.getWorldQuaternion(new T.Quaternion()).invert();
    const rel = (o) => inv.clone().multiply(o.getWorldQuaternion(new T.Quaternion()));
    const una = (hueso) => {
        if (!hueso) return { rotation: new T.Euler() };
        const w0 = rel(hueso), w0pInv = rel(hueso.parent).invert();
        const prox = { rotation: new T.Euler(), hueso };
        prox.rotation._onChange(() => { qa.setFromEuler(prox.rotation); hueso.quaternion.copy(w0pInv).multiply(qa).multiply(w0); });
        return prox;
    };
    return {
        cuerpo: una(h.cadera),
        piernaI: { cadera: una(h.musloL), rodilla: una(h.piernaL) },
        piernaD: { cadera: una(h.musloR), rodilla: una(h.piernaR) },
        brazoI: { hombro: una(h.brazoL), codo: una(h.antebrazoL), mano: h.manoL },
        brazoD: { hombro: una(h.brazoR), codo: una(h.antebrazoR), mano: h.manoR },
        cabeza: una(h.cabeza),
    };
}

// ------------------------------------------------------------------ En la cancha (partidos del gacha)
const ALTO_CABEZA_PARTIDO = 1.95;   // alto del muñeco anterior (de los pies a la coronilla), para no cambiar la escala de la cancha
const ALTO_MODELO = 2.240, ALTO_CADERA = 0.860;   // medidas de referencia del modelo (con pelo alto); fijas para que un peinado nuevo no cambie el tamaño de todos

/**
 * Fábrica de futbolistas para el partido con la MISMA interfaz que modelos3d.crearModelos:
 * jugador(colores), posar(m, pose, electro), vestir(m, colores), y balón, sombra, mat y geo de `viejos`.
 * Cada articulación del muñeco anterior (cadera, rodilla, hombro, codo, cabeza y el cuerpo entero) es un
 * «apoderado» con su `rotation`; al cambiarla, el hueso equivalente gira igual. La pose de referencia
 * (rotación cero) es la pose relajada: brazos abajo y piernas rectas, como el muñeco en reposo.
 * Así el partido, los penales y el árbitro (que mueven partes a mano) funcionan sin cambios.
 */
export function crearModelosFutbolista(viejos, b) {
    const { T } = b;
    const k = ALTO_CABEZA_PARTIDO / ALTO_MODELO;

    function jugador(colores) {
        const cfg = configDesdeId(colores.id || `${colores.camisa}|${colores.piel}|${colores.peinado}`, { numero: colores.numero ?? '', portero: !!colores.guantes });
        Object.assign(cfg, {
            camisa: colores.camisa, short: colores.short, medias: colores.medias, franja: colores.franja || colores.camisa,
            colorNumero: colores.guantes ? '#111827' : '#ffffff', pose: 'relajado',
        });
        if (colores.arbitro) Object.assign(cfg, { accesorios: [], numero: '', expresion: 'seria' });
        const f = crearFutbolista(b, cfg, { sencillo: true });
        const raiz = new T.Group(), ajuste = new T.Group();
        raiz.add(ajuste); ajuste.add(f.raiz);
        ajuste.scale.setScalar(k);
        const h = f.huesos, partes = articular(T, f);
        // Tarjeta en la mano derecha (solo el árbitro la enseña), del mismo tamaño que antes
        partes.tarjeta = new T.Mesh(viejos.geo.tarjeta, viejos.mat('#facc15'));
        partes.tarjeta.visible = false;
        if (h.manoR) {
            const e = 1 / (k * (cfg.estatura || 1));
            partes.tarjeta.scale.setScalar(e);
            partes.tarjeta.position.set(0, 0.1 * e, 0.04 * e);
            h.manoR.add(partes.tarjeta);
        }
        const s = viejos.sombra(0.95);
        return { raiz, ajuste, partes, sombra: s, colores: { ...colores }, futbolista: f, cadera: ALTO_CADERA * k * (cfg.estatura || 1), nuevo: true, liberar: f.liberar };
    }

    /** Pone un jugador en la pose de vista3d.poseJugador (igual que modelos3d.posar). */
    function posar(m, pose, electro = false) {
        const e = extremidades(pose);
        const p = m.partes;
        m.raiz.rotation.y = pose.yaw;
        m.raiz.scale.setScalar(pose.escala);
        const rodillas = pose.piernas === 'rodillas';
        const sY = rodillas ? 1 : pose.escalaY;
        const tumbado = Math.max(0.25, Math.cos(pose.inclina) * Math.cos(pose.ladeo));
        const objetivo = (rodillas ? m.cadera * 0.52 : m.cadera * tumbado * sY) + pose.alzado + e.rebote;
        m.ajuste.scale.set(k, k * sY, k);
        m.ajuste.position.set(electro ? (Math.random() - 0.5) * 0.08 : 0, objetivo - m.cadera * sY, electro ? (Math.random() - 0.5) * 0.08 : 0);
        p.cuerpo.rotation.set(pose.inclina, 0, pose.ladeo);
        p.piernaI.cadera.rotation.x = -e.musloI; p.piernaI.rodilla.rotation.x = -e.rodillaI;
        p.piernaD.cadera.rotation.x = -e.musloD; p.piernaD.rodilla.rotation.x = -e.rodillaD;
        p.brazoI.hombro.rotation.set(-e.hombroI, 0, e.abreI);
        p.brazoD.hombro.rotation.set(-e.hombroD, 0, -e.abreD);
        p.brazoI.codo.rotation.x = -e.codoI; p.brazoD.codo.rotation.x = -e.codoD;
        p.cabeza.rotation.set(pose.cara === 'grito' ? -0.25 : 0, 0, pose.cara === 'mareado' ? Math.sin(Date.now() / 120) * 0.25 : 0);
    }

    /** Cambia los colores del uniforme si son otros (portero, otro rival). */
    function vestir(m, colores) {
        const a = m.colores;
        if (a.camisa === colores.camisa && a.short === colores.short && a.medias === colores.medias && a.franja === colores.franja) return;
        m.futbolista.vestir({ camisa: colores.camisa, short: colores.short, medias: colores.medias, franja: colores.franja || colores.camisa });
        Object.assign(m.colores, colores);
    }

    return { jugador, posar, vestir, balon: viejos.balon, sombra: viejos.sombra, mat: viejos.mat, geo: viejos.geo };
}
