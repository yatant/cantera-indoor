// Juego gacha: objetos 3D de juguete (cofre, sobre, trofeo, camión de la Gira, monedas…) hechos con piezas de
// Three.js, sin archivos de modelo. Plástico de colores vivos con contorno oscuro, como un muñeco de vinil.
// - construir(T).crear('cofre') → un T.Group de unas 2 unidades de alto, para las escenas vivas.
// - imagenObjeto('cofre') → la imagen ya dibujada para usarla de icono (null mientras se prepara; avisa con el
//   evento `avatares3d`, el mismo de los futbolistas, para que las pantallas se repinten).
import { cargarTres } from './tres.js';

export const COLOR = Object.freeze({
    rojo: '#ff4b55', bermellon: '#ff5a3f', amarillo: '#ffd23f', oro: '#ffbf1f', verde: '#3ddc62', bosque: '#1fae4b', celeste: '#3fc6ff', azul: '#3478ff',
    anil: '#2459e6', coral: '#ff6a70', blanco: '#ffffff', crema: '#fff1cf', cafe: '#a5602f', madera: '#d08a45', gris: '#a9b7d0', acero: '#d8e4f5', tinta: '#122a5e', hielo: '#a9f3ff',
});
const C = COLOR;

/** Fábrica de objetos con la librería `T` ya cargada. Las geometrías y materiales se reparten entre todos. */
const fabricas = new WeakMap();
export function construir(T) {
    if (fabricas.has(T)) return fabricas.get(T);
    const materiales = new Map();
    const mat = (color, { luz = 0, rugoso = 0.38 } = {}) => {
        const k = `${color}|${luz}|${rugoso}`;
        if (!materiales.has(k)) materiales.set(k, new T.MeshStandardMaterial({ color, roughness: rugoso, metalness: 0.04, emissive: color, emissiveIntensity: 0.1 + luz }));
        return materiales.get(k);
    };
    // Contorno: la misma pieza por dentro, inflada sobre sus normales
    const tinta = new T.MeshBasicMaterial({ color: C.tinta, side: T.BackSide });
    tinta.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = position + normalize(normal) * 0.045;'); };

    const V = (x, y) => new T.Vector2(x, y);
    const pieza = (geo, color, [x = 0, y = 0, z = 0] = [], [rx = 0, ry = 0, rz = 0] = [], op = {}) => {
        const m = new T.Mesh(geo, mat(color, op));
        m.position.set(x, y, z); m.rotation.set(rx, ry, rz);
        m.castShadow = true;
        if (op.borde !== false) m.add(new T.Mesh(geo, tinta));
        return m;
    };
    const extruir = (forma, fondo, bisel = 0.06) => {
        const g = new T.ExtrudeGeometry(forma, { depth: Math.max(0.01, fondo - bisel * 2), bevelEnabled: true, bevelSize: bisel, bevelThickness: bisel, bevelSegments: 4, curveSegments: 20 });
        g.translate(0, 0, -(fondo / 2 - bisel));
        return g;
    };
    const rect = (w, h, r = 0.12) => {
        const s = new T.Shape(), x = -w / 2, y = -h / 2;
        r = Math.min(r, w / 2 - 0.001, h / 2 - 0.001);
        s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r); s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
        s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r); s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
        return s;
    };
    const caja = (w, h, d, r = 0.12, b = 0.06) => extruir(rect(w - b * 2, h - b * 2, r), d, b);
    const poligono = (puntos) => new T.Shape(puntos.map(([x, y]) => V(x, y)));
    const estrellaForma = (r = 1, dentro = 0.52, n = 5) => poligono(Array.from({ length: n * 2 }, (_, k) => { const a = Math.PI / 2 + k * Math.PI / n, q = k % 2 ? r * dentro : r; return [Math.cos(a) * q, Math.sin(a) * q]; }));
    const cil = (a, b, h, n = 28) => new T.CylinderGeometry(a, b, h, n);
    const bola = (r, n = 24) => new T.SphereGeometry(r, n, Math.round(n * 0.7));
    const dona = (r, t, arco = Math.PI * 2) => new T.TorusGeometry(r, t, 12, 36, arco);
    const giro = (perfil) => new T.LatheGeometry(perfil.map(([x, y]) => V(x, y)), 32);
    const corazon = () => { const s = new T.Shape(); s.moveTo(0, -0.85); s.bezierCurveTo(-1.5, 0.1, -0.95, 1.15, 0, 0.45); s.bezierCurveTo(0.95, 1.15, 1.5, 0.1, 0, -0.85); return s; };
    const escudoForma = (k = 1) => { const s = new T.Shape(); s.moveTo(0, -1.05 * k); s.quadraticCurveTo(-0.85 * k, -0.6 * k, -0.85 * k, 0.65 * k); s.quadraticCurveTo(-0.4 * k, 0.65 * k, 0, 0.95 * k); s.quadraticCurveTo(0.4 * k, 0.65 * k, 0.85 * k, 0.65 * k); s.quadraticCurveTo(0.85 * k, -0.6 * k, 0, -1.05 * k); return s; };
    const grupo = (...hijos) => { const g = new T.Group(); g.add(...hijos.flat()); return g; };
    const mover = (g, x = 0, y = 0, z = 0, k = 1) => { g.position.set(x, y, z); g.scale.setScalar(k); return g; };
    /** Ojitos y sonrisa: le dan vida a los objetos. */
    const cara = (z, y = 0, k = 1) => grupo([-1, 1].flatMap(s => [pieza(bola(0.13 * k, 14), C.tinta, [s * 0.3 * k, y, z], [], { borde: false }), pieza(bola(0.045 * k, 8), C.blanco, [s * 0.3 * k + 0.045 * k, y + 0.05 * k, z + 0.11 * k], [], { borde: false, luz: 0.5 })]),
        pieza(new T.TorusGeometry(0.13 * k, 0.035 * k, 8, 14, Math.PI), C.tinta, [0, y - 0.14 * k, z + 0.05 * k], [0, 0, Math.PI], { borde: false }));
    const estrella = (r = 1, color = C.amarillo, fondo = 0.4) => pieza(extruir(estrellaForma(r), fondo, 0.09), color);

    function balon(r = 1) {
        const g = grupo(pieza(bola(r, 32), C.blanco));
        // 12 parches (vértices del icosaedro)
        const f = (1 + Math.sqrt(5)) / 2, disco = new T.CircleGeometry(r * 0.31, 5);
        for (const a of [-1, 1]) for (const b of [-f, f]) for (const p of [[0, a, b], [a, b, 0], [b, 0, a]]) {
            const n = new T.Vector3(...p).normalize(), m = new T.Mesh(disco, mat(C.tinta));
            m.position.copy(n).multiplyScalar(r * 0.985); m.lookAt(n.clone().multiplyScalar(r * 3));
            g.add(m);
        }
        return g;
    }
    function trofeo() {
        const copa = pieza(giro([[0, -0.5], [0.16, -0.5], [0.2, -0.3], [0.62, 0.05], [0.8, 0.95], [0.68, 0.95], [0.5, 0.15], [0, 0]]), C.oro);
        copa.material = mat(C.oro, { luz: 0.15, rugoso: 0.22 });
        return grupo(copa, pieza(dona(0.34, 0.09), C.oro, [-0.82, 0.5, 0]), pieza(dona(0.34, 0.09), C.oro, [0.82, 0.5, 0]), pieza(cil(0.17, 0.3, 0.3), C.oro, [0, -0.6, 0]), pieza(caja(1.1, 0.4, 0.9), C.rojo, [0, -0.95, 0]),
            mover(estrella(0.3, C.blanco, 0.14), 0, 0.45, 0.72));
    }
    function moneda() {
        return grupo(pieza(cil(1, 1, 0.26, 36), C.oro, [], [Math.PI / 2, 0, 0], { luz: 0.1 }), pieza(cil(0.78, 0.78, 0.3, 36), C.amarillo, [], [Math.PI / 2, 0, 0], { borde: false }),
            mover(estrella(0.5, C.bermellon, 0.44), 0, 0, 0));
    }
    function diamante(color = C.celeste) {
        const m = new T.MeshStandardMaterial({ color, roughness: 0.12, metalness: 0.05, emissive: color, emissiveIntensity: 0.28, flatShading: true });
        const g = grupo(pieza(cil(0.62, 1, 0.42, 8), color, [0, 0.42, 0]), pieza(new T.ConeGeometry(1, 1.15, 8), color, [0, -0.365, 0], [Math.PI, 0, 0]));
        g.children.forEach(x => { x.material = m; });
        return g;
    }
    function camion(color = C.rojo) {
        const g = grupo(pieza(caja(2.4, 1.15, 1, 0.25, 0.1), color, [0, 0.05, 0]), pieza(caja(2.44, 0.2, 1.04, 0.06), C.amarillo, [0, -0.2, 0]), pieza(caja(1.9, 0.14, 0.7), C.blanco, [0, 0.68, 0]));
        for (const x of [-0.8, -0.2, 0.4]) g.add(pieza(caja(0.48, 0.4, 1.06, 0.08, 0.04), C.hielo, [x, 0.27, 0], [], { borde: false }));
        g.add(pieza(caja(0.2, 0.46, 0.8, 0.08, 0.04), C.hielo, [1.15, 0.25, 0], [], { borde: false }));
        for (const x of [-0.7, 0.7]) for (const z of [-0.45, 0.45]) g.add(pieza(cil(0.28, 0.28, 0.22), C.tinta, [x, -0.55, z], [Math.PI / 2, 0, 0]), pieza(cil(0.13, 0.13, 0.25), C.amarillo, [x, -0.55, z], [Math.PI / 2, 0, 0], { borde: false }));
        g.add(mover(balon(0.32), -0.3, 1, 0));
        return g;
    }
    /** Cofre: `tapa` queda en userData para abrirlo en vivo. */
    function cofre() {
        const base = grupo(pieza(caja(2.1, 0.95, 1.3, 0.12, 0.08), C.madera, [0, -0.45, 0]), ...[-0.72, 0.72].map(x => pieza(caja(0.26, 1.02, 1.38, 0.05), C.oro, [x, -0.45, 0])));
        const tapa = new T.Group(), media = new T.CylinderGeometry(0.65, 0.65, 2.1, 28, 1, false, 0, Math.PI);
        tapa.position.set(0, 0.04, -0.65);
        const t = pieza(media, C.madera, [0, 0, 0.65], [0, 0, Math.PI / 2]); t.rotation.set(0, 0, Math.PI / 2); t.scale.set(1.05, 1, 1);
        tapa.add(t, pieza(caja(2.14, 0.14, 1.34, 0.05, 0.04), C.oro, [0, 0.02, 0.65]));
        for (const x of [-0.72, 0.72]) { const a = pieza(new T.CylinderGeometry(0.7, 0.7, 0.26, 28, 1, false, 0, Math.PI), C.oro, [x, 0, 0.65]); a.rotation.set(0, 0, Math.PI / 2); a.scale.set(1.05, 1, 1); tapa.add(a); }
        tapa.add(pieza(caja(0.42, 0.5, 0.2, 0.1), C.amarillo, [0, -0.08, 1.36], [], { luz: 0.15 }), pieza(cil(0.08, 0.08, 0.05), C.tinta, [0, -0.06, 1.48], [Math.PI / 2, 0, 0], { borde: false }));
        const g = grupo(base, tapa);
        g.userData.tapa = tapa;
        return g;
    }
    const SOBRES = { gratis: [C.verde, C.celeste], uno: [C.azul, C.anil], diez: [C.bermellon, C.amarillo], cien: [C.anil, C.coral], evento: [C.rojo, C.amarillo] };
    function sobre(tipo = 'uno') {
        const [a, b] = SOBRES[tipo] || SOBRES.uno;
        const g = grupo(pieza(caja(1.5, 1.7, 0.34, 0.1, 0.09), a, [0, -0.1, 0]));
        for (const y of [0.86, -1.06]) g.add(pieza(caja(1.56, 0.24, 0.16, 0.03, 0.03), b, [0, y, 0]));
        g.add(pieza(caja(1.54, 0.44, 0.37, 0.03, 0.03), b, [0, -0.5, 0], [], { borde: false }), mover(estrella(0.48, C.amarillo, 0.3), 0, 0.2, 0.2), mover(cara(0.36, 0.2, 0.55), 0, 0, 0));
        return g;
    }
    function camiseta() {
        const s = poligono([[-0.55, -1], [0.55, -1], [0.6, 0.2], [0.95, -0.05], [1.25, 0.5], [0.6, 0.95], [0.28, 0.95], [0, 0.7], [-0.28, 0.95], [-0.6, 0.95], [-1.25, 0.5], [-0.95, -0.05], [-0.6, 0.2]]);
        return grupo(pieza(extruir(s, 0.44, 0.09), C.rojo), pieza(caja(0.26, 1.5, 0.5, 0.04, 0.03), C.blanco, [0, -0.2, 0], [], { borde: false }), mover(estrella(0.24, C.amarillo, 0.12), 0, 0, 0.26));
    }
    function libro() {
        const g = grupo(pieza(caja(1.7, 1.9, 0.18, 0.1), C.anil, [0, 0, -0.22]), pieza(caja(1.56, 1.74, 0.4, 0.05, 0.03), C.crema, [0.05, 0, 0]), pieza(caja(1.7, 1.9, 0.18, 0.1), C.anil, [0, 0, 0.22]), pieza(caja(0.22, 1.9, 0.6, 0.08), C.amarillo, [-0.8, 0, 0]));
        g.add(mover(estrella(0.5, C.amarillo, 0.2), 0.1, 0.1, 0.36));
        return g;
    }
    function torre() {
        const g = grupo(pieza(cil(0.62, 0.78, 1.5), C.celeste, [0, -0.3, 0]), pieza(cil(0.82, 0.7, 0.3), C.azul, [0, 0.55, 0]), pieza(caja(0.42, 0.62, 0.2, 0.2), C.cafe, [0, -0.7, 0.72]));
        for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3; g.add(pieza(caja(0.32, 0.3, 0.26, 0.05), C.azul, [Math.sin(a) * 0.66, 0.82, Math.cos(a) * 0.66], [0, a, 0])); }
        g.add(pieza(cil(0.04, 0.04, 0.7, 8), C.crema, [0, 1.1, 0]), pieza(extruir(poligono([[0, 0], [0.6, 0.2], [0, 0.42]]), 0.1, 0.03), C.rojo, [0.02, 1, 0]));
        return g;
    }
    function podio() {
        return grupo([[0, 1.1, C.amarillo, 0], [-0.8, 0.75, C.acero, 1], [0.8, 0.5, C.bermellon, 2]].map(([x, h, c]) => pieza(caja(0.8, h, 0.8, 0.08), c, [x, h / 2 - 1, 0])), mover(estrella(0.42, C.rojo, 0.22), 0, 0.6, 0));
    }
    function corona() {
        const picos = poligono([[-1, -0.55], [1, -0.55], [1.1, 0.6], [0.52, 0.08], [0, 0.95], [-0.52, 0.08], [-1.1, 0.6]]);
        return grupo(pieza(extruir(picos, 0.46, 0.08), C.oro, [], [], { luz: 0.12 }), pieza(caja(2.1, 0.3, 0.56, 0.08), C.amarillo, [0, -0.55, 0]), ...[[-1.1, 0.72, C.celeste], [0, 1.06, C.rojo], [1.1, 0.72, C.verde]].map(([x, y, c]) => pieza(bola(0.17, 16), c, [x, y, 0])), pieza(bola(0.16, 16), C.coral, [0, -0.54, 0.26]));
    }
    function castillo() {
        const t = (x, c) => [pieza(cil(0.34, 0.38, 1.3), C.crema, [x, -0.3, 0]), pieza(new T.ConeGeometry(0.46, 0.7, 24), c, [x, 0.7, 0])];
        return grupo(pieza(caja(1.4, 0.95, 0.6, 0.06), C.crema, [0, -0.48, 0]), pieza(caja(0.5, 0.62, 0.7, 0.24), C.cafe, [0, -0.62, 0.02]), t(-0.8, C.rojo), t(0.8, C.anil), pieza(cil(0.03, 0.03, 0.6, 8), C.tinta, [0, 0.3, 0]), pieza(extruir(poligono([[0, 0], [0.5, 0.17], [0, 0.34]]), 0.1, 0.03), C.verde, [0.02, 0.3, 0]));
    }
    function guante(color = C.verde) {
        const g = grupo(pieza(bola(0.68), color, [0, -0.1, 0]), pieza(cil(0.4, 0.5, 0.45), C.blanco, [0, -0.85, 0]));
        [-0.48, -0.16, 0.16, 0.48].forEach((x, k) => g.add(pieza(new T.CapsuleGeometry(0.17, 0.42, 6, 14), color, [x, 0.62 + (k === 1 || k === 2 ? 0.14 : 0), 0], [0, 0, -x * 0.35])));
        g.add(pieza(new T.CapsuleGeometry(0.17, 0.35, 6, 14), color, [0.78, 0.1, 0.05], [0, 0, -0.9]), pieza(bola(0.36), C.blanco, [0, -0.05, 0.42], [], { borde: false }));
        return g;
    }
    function regalo() {
        return grupo(pieza(caja(1.6, 1.1, 1.4, 0.08), C.coral, [0, -0.4, 0]), pieza(caja(1.8, 0.36, 1.6, 0.08), C.rojo, [0, 0.26, 0]), pieza(caja(0.32, 1.5, 1.66, 0.04), C.amarillo, [0, -0.2, 0]), pieza(dona(0.3, 0.1), C.amarillo, [-0.32, 0.72, 0], [0, 0, 0.5]), pieza(dona(0.3, 0.1), C.amarillo, [0.32, 0.72, 0], [0, 0, -0.5]), pieza(bola(0.16), C.amarillo, [0, 0.54, 0]));
    }
    function pesa() {
        const g = grupo(pieza(cil(0.12, 0.12, 2, 16), C.acero, [], [0, 0, Math.PI / 2]));
        for (const s of [-1, 1]) g.add(pieza(cil(0.66, 0.66, 0.3), C.azul, [s * 0.62, 0, 0], [0, 0, Math.PI / 2]), pieza(cil(0.46, 0.46, 0.26), C.amarillo, [s * 0.9, 0, 0], [0, 0, Math.PI / 2]));
        g.rotation.z = 0.35;
        return g;
    }
    const conCara = (g, z, y = 0, k = 1) => { g.add(cara(z, y, k)); return g; };
    function escudo() { return grupo(pieza(extruir(escudoForma(), 0.4, 0.09), C.amarillo), pieza(extruir(escudoForma(0.76), 0.5, 0.06), C.azul, [], [], { borde: false }), mover(balon(0.42), 0, 0, 0.2)); }
    function pizarra() {
        const g = grupo(pieza(caja(2.2, 1.6, 0.24, 0.12), C.madera), pieza(caja(1.9, 1.3, 0.3, 0.06, 0.03), C.bosque, [], [], { borde: false }), pieza(dona(0.24, 0.035), C.blanco, [0, 0, 0.16], [], { borde: false }), pieza(caja(0.05, 1.2, 0.1, 0.01, 0.01), C.blanco, [0, 0, 0.13], [], { borde: false }));
        for (const [x, y, c] of [[-0.6, 0.35, C.rojo], [-0.65, -0.35, C.rojo], [-0.3, 0, C.rojo], [0.6, 0.35, C.celeste], [0.5, -0.35, C.celeste]]) g.add(pieza(cil(0.13, 0.13, 0.1, 16), c, [x, y, 0.2], [Math.PI / 2, 0, 0]));
        return g;
    }
    function fantasma() {
        const p = [[0, 1], [0.45, 0.86], [0.72, 0.45], [0.8, -0.1], [0.86, -0.8], [0, -0.7]].reverse();
        const g = conCara(grupo(pieza(giro(p), C.blanco, [], [], { luz: 0.12 })), 0.7, 0.35, 1.15);
        for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3; g.add(pieza(bola(0.25, 14), C.blanco, [Math.sin(a) * 0.6, -0.78, Math.cos(a) * 0.6], [], { luz: 0.12 })); }
        for (const s of [-1, 1]) g.add(pieza(bola(0.2, 14), C.blanco, [s * 0.88, 0.05, 0.2]), pieza(bola(0.09, 10), C.coral, [s * 0.5, 0.12, 0.62], [], { borde: false }));
        return g;
    }
    function tienda() {
        const g = grupo(pieza(caja(1.9, 1.2, 1, 0.06), C.crema, [0, -0.45, 0]), pieza(caja(0.5, 0.8, 1.06, 0.06), C.azul, [-0.45, -0.62, 0]), pieza(caja(0.7, 0.5, 1.06, 0.06), C.hielo, [0.4, -0.45, 0]));
        for (let k = 0; k < 5; k++) g.add(pieza(caja(0.46, 0.55, 1.4, 0.16, 0.05), k % 2 ? C.blanco : C.rojo, [-0.88 + k * 0.44, 0.42, 0.12], [0.18, 0, 0]));
        return g;
    }
    function lista() {
        const g = grupo(pieza(caja(1.6, 2, 0.26, 0.12), C.bermellon), pieza(caja(1.32, 1.6, 0.34, 0.05, 0.03), C.blanco, [0, -0.08, 0], [], { borde: false }), pieza(caja(0.7, 0.3, 0.44, 0.1), C.acero, [0, 0.95, 0]));
        [0.42, -0.05, -0.52].forEach((y, k) => g.add(pieza(caja(0.24, 0.24, 0.1, 0.05, 0.03), k < 2 ? C.verde : C.gris, [-0.42, y, 0.2]), pieza(caja(0.6, 0.12, 0.08, 0.04, 0.02), C.gris, [0.16, y, 0.18], [], { borde: false })));
        return g;
    }
    function martillo() { const g = grupo(pieza(caja(1.5, 0.75, 0.75, 0.14), C.acero, [0, 0.6, 0]), pieza(caja(0.3, 0.85, 0.85, 0.1), C.rojo, [0.62, 0.6, 0]), pieza(cil(0.15, 0.19, 1.7, 18), C.madera, [0, -0.45, 0])); g.rotation.z = 0.5; return g; }
    function candado() { return grupo(pieza(dona(0.46, 0.13, Math.PI), C.acero, [0, 0.18, 0]), pieza(cil(0.13, 0.13, 0.3, 14), C.acero, [-0.46, 0.06, 0]), pieza(cil(0.13, 0.13, 0.3, 14), C.acero, [0.46, 0.06, 0]), pieza(caja(1.5, 1.15, 0.56, 0.16), C.gris, [0, -0.5, 0]), pieza(cil(0.15, 0.15, 0.1), C.tinta, [0, -0.42, 0.28], [Math.PI / 2, 0, 0], { borde: false }), pieza(caja(0.12, 0.34, 0.1, 0.02, 0.02), C.tinta, [0, -0.62, 0.28], [], { borde: false })); }
    function campana() { return grupo(pieza(giro([[0, 0.95], [0.3, 0.88], [0.52, 0.5], [0.62, -0.2], [0.95, -0.55], [0.95, -0.7], [0, -0.7]].reverse()), C.amarillo, [], [], { luz: 0.1 }), pieza(bola(0.24, 16), C.bermellon, [0, -0.82, 0]), pieza(dona(0.17, 0.07), C.bermellon, [0, 1.1, 0])); }
    function rayo(color = C.amarillo) { return grupo(pieza(extruir(poligono([[0.25, 1.1], [-0.75, -0.15], [-0.1, -0.15], [-0.3, -1.1], [0.75, 0.25], [0.1, 0.25]]), 0.42, 0.08), color, [], [], { luz: 0.15 })); }
    function calavera() {
        const g = grupo(pieza(bola(0.85), C.blanco, [0, 0.2, 0]), pieza(caja(0.9, 0.5, 0.7, 0.14), C.blanco, [0, -0.62, 0.15]));
        for (const s of [-1, 1]) g.add(pieza(bola(0.25, 16), C.tinta, [s * 0.32, 0.15, 0.66], [], { borde: false }), pieza(bola(0.09, 10), C.rojo, [s * 0.32, 0.17, 0.88], [], { borde: false, luz: 0.8 }), pieza(new T.ConeGeometry(0.2, 0.55, 16), C.rojo, [s * 0.55, 1.02, 0], [0, 0, -s * 0.4]));
        for (const x of [-0.24, 0, 0.24]) g.add(pieza(caja(0.05, 0.3, 0.06, 0.01, 0.01), C.tinta, [x, -0.66, 0.52], [], { borde: false }));
        return g;
    }
    function pregunta() { const g = grupo(pieza(caja(1.7, 1.7, 1.7, 0.2, 0.12), C.amarillo)); const s = [pieza(dona(0.32, 0.12, Math.PI * 1.45), C.blanco, [0, 0.24, 0.9], [0, 0, -Math.PI * 0.45]), pieza(caja(0.2, 0.32, 0.18, 0.06), C.blanco, [0.02, -0.18, 0.9]), pieza(bola(0.15, 14), C.blanco, [0.02, -0.56, 0.9])]; g.add(...s); return g; }
    function silbato() { return grupo(pieza(cil(0.7, 0.7, 0.6), C.rojo, [-0.2, -0.1, 0], [Math.PI / 2, 0, 0]), pieza(caja(1.2, 0.42, 0.58, 0.08), C.rojo, [0.55, 0.36, 0]), pieza(cil(0.32, 0.32, 0.66), C.amarillo, [-0.2, -0.1, 0], [Math.PI / 2, 0, 0], { borde: false }), pieza(dona(0.2, 0.06), C.acero, [-0.95, 0.35, 0])); }
    function globo(color = C.coral) { return grupo(pieza(bola(0.85), color, [0, 0.35, 0], [], { luz: 0.1 }), pieza(new T.ConeGeometry(0.15, 0.2, 12), color, [0, -0.58, 0]), pieza(cil(0.02, 0.02, 1, 6), C.blanco, [0, -1.15, 0], [], { borde: false })); }

    const LISTA = {
        cofre, sobre, 'sobre-gratis': () => sobre('gratis'), 'sobre-diez': () => sobre('diez'), 'sobre-cien': () => sobre('cien'), 'sobre-evento': () => sobre('evento'),
        balon, trofeo, moneda, diamante, camion, camiseta, libro, torre, podio, corona, castillo, guante, regalo, pesa, escudo, pizarra, fantasma, tienda, lista, martillo, candado, campana, rayo, calavera, pregunta, silbato, globo,
        corazon: () => grupo(pieza(extruir(corazon(), 0.55, 0.14), C.rojo, [], [], { luz: 0.08 })), estrella: () => conCara(grupo(estrella(1.1, C.amarillo, 0.5)), 0.27, 0.08, 0.9),
        balones: () => grupo(mover(balon(0.72), -0.5, -0.25, 0), mover(balon(0.62), 0.6, 0.35, -0.3)),
        medalla: () => grupo(pieza(caja(0.42, 1, 0.12, 0.04), C.rojo, [-0.28, 0.7, -0.05], [0, 0, 0.35]), pieza(caja(0.42, 1, 0.12, 0.04), C.celeste, [0.28, 0.7, -0.05], [0, 0, -0.35]), mover(moneda(), 0, -0.35, 0.1, 0.78)),
    };
    const f = { crear: (nombre) => { const g = LISTA[nombre] ? LISTA[nombre]() : estrella(); g.name = nombre; return g; }, nombres: Object.keys(LISTA), pieza, caja, cil, bola, mat, extruir, poligono, globo, estrella };
    fabricas.set(T, f);
    return f;
}

// ------------------------------------------------------------------ Imágenes para los iconos

const LADO = 176;
const imagenes = new Map(), faltan = new Set();
let programado = false, sin3d = false, estudio = null;

/** Imagen (URL) del objeto; null si todavía no está o el teléfono no tiene 3D. */
export function imagenObjeto(nombre) {
    if (imagenes.has(nombre)) return imagenes.get(nombre);
    if (sin3d || typeof document === 'undefined') return null;
    faltan.add(nombre);
    if (!programado) { programado = true; setTimeout(dibujarTodas, 20); }
    return null;
}
/** Icono listo para el HTML: el objeto 3D y, mientras no está, el de Font Awesome `fa`. */
export function iconoObjeto(nombre, fa = 'fa-star') {
    const u = imagenObjeto(nombre);
    return u ? `<img class="obj3d" src="${u}" alt="" draggable="false">` : `<i class="fa-solid ${fa}"></i>`;
}

/** Qué objeto 3D reemplaza a cada icono de Font Awesome del juego. */
export const OBJETO_DE = Object.freeze({
    'fa-bus': 'camion', 'fa-book-open': 'libro', 'fa-chess-rook': 'torre', 'fa-ranking-star': 'podio', 'fa-table-list': 'escudo', 'fa-sitemap': 'medalla', 'fa-crown': 'corona', 'fa-chess-board': 'castillo',
    'fa-person-running': 'balon', 'fa-people-arrows': 'balones', 'fa-dumbbell': 'pesa', 'fa-calendar-days': 'estrella', 'fa-list-ol': 'medalla', 'fa-handshake': 'corazon', 'fa-shield-heart': 'escudo', 'fa-people-group': 'camiseta',
    'fa-ghost': 'fantasma', 'fa-envelope-open-text': 'sobre', 'fa-store': 'tienda', 'fa-list-check': 'lista', 'fa-hammer': 'martillo', 'fa-gavel': 'martillo', 'fa-trophy': 'trofeo', 'fa-futbol': 'balon', 'fa-skull': 'calavera', 'fa-couch': 'camiseta',
    'fa-question': 'pregunta', 'fa-coins': 'moneda', 'fa-gift': 'regalo', 'fa-gem': 'diamante', 'fa-bolt': 'rayo', 'fa-bell': 'campana', 'fa-lock': 'candado', 'fa-layer-group': 'sobre', 'fa-heart': 'corazon', 'fa-star': 'estrella', 'fa-flag-checkered': 'silbato', 'fa-shirt': 'camiseta', 'fa-shield-halved': 'escudo', 'fa-medal': 'medalla',
});
/** El icono `fa` en 3D si tiene objeto; si no, el de Font Awesome. */
export const icono3d = (fa) => (OBJETO_DE[fa] ? iconoObjeto(OBJETO_DE[fa], fa) : `<i class="fa-solid ${fa}"></i>`);

async function dibujarTodas() {
    try {
        const T = await cargarTres();
        if (!T) { sin3d = true; faltan.clear(); return; }
        estudio ||= crearEstudio(T);
        let hechas = 0;
        for (const n of [...faltan]) {
            imagenes.set(n, estudio.foto(n)); faltan.delete(n);
            if (++hechas % 6 === 0) await new Promise(r => setTimeout(r, 0));   // sin congelar la pantalla
        }
        document.dispatchEvent(new CustomEvent('avatares3d'));
    } catch (e) {
        console.warn('Objetos 3D: se quedan los iconos de siempre', e);
        sin3d = true; faltan.clear();
    } finally { programado = false; if (faltan.size) { programado = true; setTimeout(dibujarTodas, 20); } }
}

/** Luces de juguetería: cálida de frente, blanca y celeste por los lados. */
export function luces(T, escena) {
    escena.add(new T.HemisphereLight('#ffffff', '#8cb8ff', 1.9));
    const l = new T.DirectionalLight('#fff4d6', 2.6); l.position.set(3, 5, 6);
    const r = new T.DirectionalLight('#ffe3e0', 0.9); r.position.set(-5, 1, 2);
    const c = new T.DirectionalLight('#8fe3ff', 1.2); c.position.set(2, 3, -5);
    escena.add(l, r, c);
    return l;
}
function crearEstudio(T) {
    const lienzo = document.createElement('canvas');
    const render = new T.WebGLRenderer({ canvas: lienzo, antialias: true, alpha: true, preserveDrawingBuffer: true });
    render.outputColorSpace = T.SRGBColorSpace;
    render.setPixelRatio(1); render.setSize(LADO, LADO, false); render.setClearColor(0, 0);
    const escena = new T.Scene(), camara = new T.PerspectiveCamera(24, 1, 0.1, 40), f = construir(T);
    luces(T, escena);
    return {
        foto(nombre) {
            const o = f.crear(nombre), g = new T.Group();
            g.add(o); g.rotation.set(0.24, -0.42, 0); escena.add(g);
            g.updateMatrixWorld(true);
            const caja = new T.Box3().setFromObject(g), c = caja.getCenter(new T.Vector3()), t = caja.getSize(new T.Vector3());
            const d = Math.max(t.x, t.y) * 0.56 / Math.tan(12 * Math.PI / 180) + t.z / 2;
            camara.position.set(c.x, c.y, c.z + d); camara.lookAt(c);
            render.render(escena, camara);
            escena.remove(g);
            const u = lienzo.toDataURL('image/webp', 0.92);
            return u.startsWith('data:image/webp') ? u : lienzo.toDataURL('image/png');
        },
    };
}

// ------------------------------------------------------------------ Vitrina: un objeto 3D vivo sobre la pantalla

let escaparate = null;   // un solo lienzo para todas las veces (los navegadores limitan cuántos WebGL hay)
/**
 * Pone un objeto 3D animado dentro de `caja` (que ya trae su dibujo de respaldo). Regresa { golpe(), abrir(), quitar() };
 * mientras Three no está cargado, o si no hay 3D, no hace nada y se queda el respaldo.
 */
export function vitrina(caja, nombre) {
    let vivo = null, abierto = 0, golpe = 0, fuera = false, cuadro = 0;
    const t0 = performance.now();
    (async () => {
        if (sin3d) return;
        const T = await cargarTres().catch(() => null);
        if (!T || fuera || !caja.isConnected) return;
        if (!escaparate) {
            const lienzo = document.createElement('canvas');
            lienzo.className = 'obj3d-vivo';
            const render = new T.WebGLRenderer({ canvas: lienzo, antialias: true, alpha: true });
            render.outputColorSpace = T.SRGBColorSpace;
            render.setPixelRatio(Math.min(2, devicePixelRatio || 1)); render.setSize(320, 320, false); render.setClearColor(0, 0);
            const escena = new T.Scene(), camara = new T.PerspectiveCamera(26, 1, 0.1, 40);
            luces(T, escena); camara.position.set(0, 0.5, 9.6); camara.lookAt(0, 0.1, 0);
            escaparate = { lienzo, render, escena, camara };
        }
        const { lienzo, render, escena, camara } = escaparate;
        const o = construir(T).crear(nombre), g = new T.Group();
        g.add(o); escena.add(g); vivo = g;
        const paso = (t) => {
            if (fuera || !lienzo.isConnected) return;
            const s = (t - t0) / 1000, a = abierto ? Math.min(1, (t - abierto) / 420) : 0, k = golpe ? Math.max(0, 1 - (t - golpe) / 220) : 0;
            const rebote = a ? 1 + Math.sin(a * Math.PI) * 0.3 : 1;
            g.rotation.set(0.2, -0.4 + Math.sin(s * 2.2) * 0.25 + (nombre === 'cofre' ? 0 : a * Math.PI * 2), Math.sin(s * 34) * 0.05 * Math.min(1, s * 1.6) * (1 - a));
            g.position.y = Math.abs(Math.sin(s * 5)) * 0.16 * (1 - a) + Math.sin(a * Math.PI) * 0.7;
            g.scale.set(rebote * (1 + k * 0.12), rebote * (1 - k * 0.14), rebote);
            if (o.userData.tapa) o.userData.tapa.rotation.x = -a * 1.9;
            render.render(escena, camara);
            cuadro = requestAnimationFrame(paso);
        };
        caja.appendChild(lienzo); caja.classList.add('con-3d');
        cuadro = requestAnimationFrame(paso);
    })().catch(() => { sin3d = true; });
    return {
        golpe() { golpe = performance.now(); },
        abrir() { abierto ||= performance.now(); },
        quitar() {
            fuera = true; cancelAnimationFrame(cuadro);
            if (vivo) { escaparate.escena.remove(vivo); if (escaparate.lienzo.parentElement === caja) escaparate.lienzo.remove(); }
        },
    };
}
