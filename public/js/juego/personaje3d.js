// Copa Cantera: futbolistas 3D personalizables (estilo anguloso, caras planas) a partir de UN SOLO modelo base
// (public/modelos/futbolista.glb, generado con herramientas/modelos/futbolista.py en Blender).
//
// Cómo comparte recursos:
//   - El GLB se descarga y se decodifica una sola vez (promesa en caché; acepta compresión meshopt).
//   - Cada jugador es SkeletonUtils.clone(escena): reutiliza la MISMA geometría (búferes en la GPU)
//     y vuelve a enlazar las mallas con huesos propios, así cada uno tiene su esqueleto y su pose.
//   - Los materiales salen de una caché por (parte, color): dos jugadores con la misma piel o camiseta
//     usan el mismo material. Número y escudo son texturas de canvas en caché por valor.
//   - La cara y el cuerpo cambian con morph targets (influencias por malla, geometría compartida);
//     peinados, cejas y accesorios son variantes de geometría que solo se prenden o apagan.
// Three.js solo dibuja: la lógica del juego no pasa por aquí.
// En los partidos del gacha (Copa, historia, torre, reto, evento, arena, penales…) los mismos
// futbolistas juegan en la cancha: `crearModelosFutbolista` tiene la misma interfaz que
// modelos3d.crearModelos y pasa cada pose del muñeco anterior a los huesos de este modelo.
import { extremidades } from './vista3d.js';

export const URL_MODELO = '/modelos/futbolista.glb?v=3';

export const PEINADOS = ['corto', 'copete', 'puntas', 'rizado', 'largo', 'despeinado', 'rapado'];
export const CEJAS = ['gruesa', 'arqueada', 'fina', 'enojada'];
export const NARICES = ['normal', 'grande', 'respingada', 'ancha', 'aguilena'];
export const CUERPOS = ['delgado', 'atletico', 'robusto'];
export const ACCESORIOS = ['munequera', 'cinta', 'capitan'];
export const OJOS = { normal: null, grandes: 'ojosGrandes', chicos: 'ojosChicos', almendrados: 'ojosAlmendrados' };   // morphs de la cabeza

/** Configuración por omisión (la de la referencia: atlético, copete, uniforme rojo). */
export const CONFIG_BASE = Object.freeze({
    piel: '#c9875a', pelo: '#3b2414', peinado: 'copete', ceja: 'gruesa', iris: '#5b3a1e', ojos: 'normal',
    nariz: 'normal', cara: {}, cuerpo: 'atletico', hombros: 0.3, estatura: 1, piernas: 1, cabeza: 1,
    camisa: '#d22a2d', franja: '#ffffff', short: '#111827', medias: '#d22a2d', botas: '#111827', suela: '#f1f5f9',
    numero: 10, colorNumero: '#ffffff', escudo: { fondo: '#ffffff', borde: '#111827', simbolo: '#d22a2d' },
    accesorios: [], colorAccesorio: '#ffffff', pose: 'relajado',
});

// Nombres en inglés que también se aceptan (como en la configuración de ejemplo)
const ALIAS = { skin: 'piel', hairColor: 'pelo', hairstyle: 'peinado', eyeColor: 'iris', height: 'estatura', bodyType: 'cuerpo', shirtColor: 'camisa', shortsColor: 'short', socksColor: 'medias', number: 'numero', bootsColor: 'botas' };
const VALORES = {
    peinado: { short: 'corto', quiff: 'copete', spiky: 'puntas', curly: 'rizado', long: 'largo', messy: 'despeinado', buzz: 'rapado' },
    cuerpo: { slim: 'delgado', athletic: 'atletico', stocky: 'robusto', robust: 'robusto' },
};

/** Junta la configuración con la base y traduce los nombres en inglés. */
export function normalizar(cfg = {}) {
    const c = { ...CONFIG_BASE, cara: {}, escudo: { ...CONFIG_BASE.escudo } };
    for (const [k, v] of Object.entries(cfg)) {
        const clave = ALIAS[k] || k;
        c[clave] = VALORES[clave]?.[v] || v;
    }
    c.cara = { ...(cfg.cara || {}) };
    if (!PEINADOS.includes(c.peinado)) c.peinado = 'corto';
    if (!CEJAS.includes(c.ceja)) c.ceja = 'gruesa';
    if (!NARICES.includes(c.nariz)) c.nariz = 'normal';
    if (!CUERPOS.includes(c.cuerpo)) c.cuerpo = 'atletico';
    c.estatura = Math.min(1.1, Math.max(0.88, Number(c.estatura) || 1));
    return c;
}

// ------------------------------------------------------------------ Carga única del modelo base
let base = null;
let baseResuelta = null;
/** La base ya cargada (o null si todavía no): para armar jugadores sin esperar. */
export const baseLista = () => baseResuelta;

/** Descarga y prepara el modelo base una sola vez. Regresa { T, escena, clonar, ... }. */
export function cargarBase(url = URL_MODELO) {
    if (base) return base;
    base = (async () => {
        const [T, { GLTFLoader }, { MeshoptDecoder }, SkeletonUtils] = await Promise.all([
            import('three'), import('three/addons/loaders/GLTFLoader.js'),
            import('three/addons/libs/meshopt_decoder.module.js'), import('three/addons/utils/SkeletonUtils.js'),
        ]);
        const cargador = new GLTFLoader();
        cargador.setMeshoptDecoder(MeshoptDecoder);
        const gltf = await cargador.loadAsync(url);
        const escena = gltf.scene;
        // La cara, el pelo y los ojos no reciben sombra propia (la nariz manchaba la boca); el cuerpo sí
        escena.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = !/^(Cabeza|Ojo|Boca|Dientes|Pelo_|Ceja_|Acc_cinta)/.test(o.name); o.frustumCulled = false; } });
        baseResuelta = { T, escena, SkeletonUtils, materiales: new Map(), texturas: new Map() };
        return baseResuelta;
    })().catch(e => { base = null; throw e; });
    return base;
}

/** Material compartido por (parte, color). Ojos con barniz (MeshPhysicalMaterial); lo demás mate. */
function material(b, parte, color) {
    const k = `${parte}|${color}`;
    let m = b.materiales.get(k);
    if (m) return m;
    const { T } = b;
    if (parte === 'ojo' || parte === 'iris' || parte === 'pupila') {
        m = new T.MeshPhysicalMaterial({ color, roughness: 0.4, clearcoat: 0.6, clearcoatRoughness: 0.2, flatShading: true });
    } else {
        const rugosidad = { piel: 0.72, pelo: 0.62, bota: 0.45, dientes: 0.4, boca: 0.8 }[parte] ?? 0.82;
        m = new T.MeshStandardMaterial({ color, roughness: rugosidad, metalness: 0, flatShading: true });   // caras planas (estilo anguloso)
        if (parte === 'piel') { m.emissive = new T.Color(color).multiplyScalar(0.05); }   // la piel no se ve gris en la sombra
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

const sinPunto = (n) => n.replace(/\./g, '');

/**
 * Crea un futbolista con la configuración `cfg` (síncrono: necesita la base ya cargada con
 * `await cargarBase()`). Regresa { raiz, huesos, cfg, liberar() }.
 */
export function crearFutbolista(b, cfg = {}) {
    const c = normalizar(cfg);
    const { T, SkeletonUtils } = b;
    const raiz = SkeletonUtils.clone(b.escena);
    const huesos = {};
    raiz.traverse(o => { if (o.isBone) huesos[sinPunto(o.name)] = o; });

    const caraPesos = {
        mandibulaAncha: 0, mandibulaFina: 0, menton: 0, mejillas: 0, caraLarga: 0, frente: 0, orejasGrandes: 0,
        narizGrande: 0, narizRespingada: 0, narizAncha: 0, narizAguilena: 0, ojosGrandes: 0, ojosChicos: 0, ojosAlmendrados: 0, ...c.cara,
    };
    if (OJOS[c.ojos]) caraPesos[OJOS[c.ojos]] = 1;
    if (c.nariz !== 'normal') caraPesos[`nariz${c.nariz[0].toUpperCase()}${c.nariz.slice(1)}`] = Math.max(0.85, caraPesos[`nariz${c.nariz[0].toUpperCase()}${c.nariz.slice(1)}`] || 0);
    const cuerpoPesos = { delgado: c.cuerpo === 'delgado' ? 1 : 0, robusto: c.cuerpo === 'robusto' ? 1 : 0, hombros: c.hombros || 0 };
    const colorDe = {
        piel: c.piel, camisa: c.camisa, franja: c.franja, short: c.short, medias: c.medias, bota: c.botas, suela: c.suela,
        ojo: '#f8f6f0', iris: c.iris, pupila: '#0a0a0a', boca: '#2a0a0a', dientes: '#fbfaf6', pelo: c.pelo,
        accesorio: c.colorAccesorio, capitan: '#facc15',
    };

    raiz.traverse(o => {
        if (!o.isMesh) return;
        const nombre = sinPunto(o.name);
        // Variantes de geometría: solo la elegida queda prendida
        if (nombre.startsWith('Pelo_')) o.visible = nombre.startsWith(`Pelo_${c.peinado}`);
        if (nombre.startsWith('Ceja_')) o.visible = nombre.startsWith(`Ceja_${c.ceja}`);
        if (nombre.startsWith('Acc_')) o.visible = c.accesorios.some(a => nombre.startsWith(`Acc_${a}`));
        // Morph targets
        if (o.morphTargetDictionary) {
            const pesos = nombre.startsWith('Cabeza') ? caraPesos : nombre.startsWith('Cuerpo') ? cuerpoPesos : null;
            if (pesos) for (const [k, i] of Object.entries(o.morphTargetDictionary)) o.morphTargetInfluences[i] = Math.min(1, Math.max(0, pesos[k] || 0));
        }
        // Materiales compartidos por color
        const parte = o.material?.name;
        if (parte && colorDe[parte]) o.material = material(b, parte, colorDe[parte]);
    });

    // Un solo esqueleto por jugador: el GLB trae uno por malla (26 iguales) y cada uno sube su textura de
    // huesos en cada cuadro. Si son el mismo esqueleto (mismos huesos y matrices inversas), se comparte:
    // en el partido con 13 futbolistas el cuadro pasa de ~8.5 a ~2.6 ms.
    const mallas = [];
    raiz.traverse(o => { if (o.isSkinnedMesh) mallas.push(o); });
    const s0 = mallas[0]?.skeleton;
    if (s0 && mallas.every(m => m.skeleton.bones.length === s0.bones.length && m.skeleton.bones.every((h, i) => h === s0.bones[i] && m.skeleton.boneInverses[i].equals(s0.boneInverses[i])))) {
        for (const m of mallas) if (m.skeleton !== s0) { m.skeleton.dispose(); m.skeleton = s0; }
    }
    // Las variantes apagadas (otros peinados, cejas y accesorios) no se dibujan: fuera del clon
    for (const m of mallas) if (!m.visible) m.removeFromParent();

    // Proporciones con los huesos (cada clon tiene los suyos): estatura, largo de piernas y cabeza
    raiz.scale.setScalar(c.estatura);
    for (const s of ['L', 'R']) {
        if (huesos[`muslo${s}`]) huesos[`muslo${s}`].scale.y = c.piernas;
        if (huesos[`pie${s}`]) huesos[`pie${s}`].scale.y = 1 / c.piernas;
    }
    if (huesos.cabeza) huesos.cabeza.scale.setScalar(c.cabeza);
    raiz.updateMatrixWorld(true);

    // Número al frente y atrás, y escudo en el pecho izquierdo (pegados al hueso del pecho). El pecho
    // del modelo es plano al frente; si el cuerpo es robusto o delgado, la calcomanía se mueve con él.
    if (huesos.pecho && c.numero !== '' && c.numero != null) {
        const e = c.estatura, fondo = c.cuerpo === 'robusto' ? 1.16 : c.cuerpo === 'delgado' ? 0.86 : 1;
        const tex = texturaNumero(b, c.numero, c.colorNumero);
        calcomania(b, huesos.pecho, tex, 0.15, 0.15, new T.Vector3(0, 1.17 * e, 0.128 * fondo * e + 0.004), 0);
        const atras = calcomania(b, huesos.pecho, tex, 0.22, 0.22, new T.Vector3(0, 1.2 * e, -0.128 * fondo * e - 0.004), 0);
        atras.rotateY(Math.PI);
        calcomania(b, huesos.pecho, texturaEscudo(b, c.escudo), 0.06, 0.068, new T.Vector3(0.062 * e, 1.31 * e, 0.134 * fondo * e + 0.004), 0);
    }

    posar({ raiz, huesos, T }, c.pose);
    return {
        raiz, huesos, cfg: c,
        /** Quita al jugador; la geometría y los materiales siguen en caché para los demás. */
        liberar() {
            raiz.removeFromParent();
            const vistos = new Set();
            raiz.traverse(o => { if (o.isSkinnedMesh && !vistos.has(o.skeleton)) { vistos.add(o.skeleton); o.skeleton.dispose(); } });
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

/** Poses de pie: relajado (brazos abajo), manos en la cintura o puño derecho en alto. */
export function posar({ raiz, huesos: h, T }, pose = 'relajado') {
    const V = (x, y, z) => new T.Vector3(x, y, z);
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
    const camisa = portero ? (uniforme.portero || '#f59e0b') : (uniforme.camisa || '#d22a2d');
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
        accesorios: ACCESORIOS.filter((a, i) => r(40 + i) < (a === 'capitan' ? 0.06 : 0.16)),
        pose: ['relajado', 'relajado', 'cintura', 'puno'][hash(id, 4, 34)],
    };
}

// ------------------------------------------------------------------ En la cancha (partidos del gacha)
const ALTO_CABEZA_PARTIDO = 1.95;   // alto del muñeco anterior (de los pies a la coronilla), para no cambiar la escala de la cancha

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
    if (!b.medidas) {
        const caja = new T.Box3().setFromObject(b.escena);
        let cadera = null;
        b.escena.traverse(o => { if (o.isBone && sinPunto(o.name) === 'cadera') cadera = o; });
        b.escena.updateMatrixWorld(true);
        const yCadera = cadera ? cadera.getWorldPosition(new T.Vector3()).y - caja.min.y : (caja.max.y - caja.min.y) * 0.45;
        b.medidas = { alto: caja.max.y - caja.min.y, cadera: yCadera };
    }
    const k = ALTO_CABEZA_PARTIDO / b.medidas.alto;
    const qa = new T.Quaternion();

    function jugador(colores) {
        const cfg = configDesdeId(colores.id || `${colores.camisa}|${colores.piel}|${colores.peinado}`, { numero: colores.numero ?? '' });
        Object.assign(cfg, {
            camisa: colores.camisa, short: colores.short, medias: colores.medias, franja: colores.franja || colores.camisa,
            colorNumero: colores.guantes ? '#111827' : '#ffffff', pose: 'relajado',
        });
        if (colores.arbitro) Object.assign(cfg, { accesorios: [], numero: '' });
        const f = crearFutbolista(b, cfg);
        const raiz = new T.Group(), ajuste = new T.Group();
        raiz.add(ajuste); ajuste.add(f.raiz);
        ajuste.scale.setScalar(k);
        // Rotaciones de referencia (pose relajada) relativas al modelo
        f.raiz.updateMatrixWorld(true);
        const inv = f.raiz.getWorldQuaternion(new T.Quaternion()).invert();
        const rel = (o) => inv.clone().multiply(o.getWorldQuaternion(new T.Quaternion()));
        const h = f.huesos;
        const articulacion = (hueso) => {
            if (!hueso) return { rotation: new T.Euler() };
            const w0 = rel(hueso), w0pInv = rel(hueso.parent).invert();
            const prox = { rotation: new T.Euler(), hueso };
            prox.rotation._onChange(() => { qa.setFromEuler(prox.rotation); hueso.quaternion.copy(w0pInv).multiply(qa).multiply(w0); });
            return prox;
        };
        const partes = {
            cuerpo: articulacion(h.cadera),
            piernaI: { cadera: articulacion(h.musloL), rodilla: articulacion(h.piernaL) },
            piernaD: { cadera: articulacion(h.musloR), rodilla: articulacion(h.piernaR) },
            brazoI: { hombro: articulacion(h.brazoL), codo: articulacion(h.antebrazoL), mano: h.manoL },
            brazoD: { hombro: articulacion(h.brazoR), codo: articulacion(h.antebrazoR), mano: h.manoR },
            cabeza: articulacion(h.cabeza),
        };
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
        return { raiz, ajuste, partes, sombra: s, colores: { ...colores }, futbolista: f, cadera: b.medidas.cadera * k * (cfg.estatura || 1), nuevo: true };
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
        const color = { camisa: colores.camisa, short: colores.short, medias: colores.medias, franja: colores.franja || colores.camisa };
        m.futbolista.raiz.traverse(o => { const parte = o.isMesh && o.material?.name; if (parte && color[parte]) o.material = material(b, parte, color[parte]); });
        Object.assign(m.colores, colores);
    }

    return { jugador, posar, vestir, balon: viejos.balon, sombra: viejos.sombra, mat: viejos.mat, geo: viejos.geo };
}
