// Copa Cantera: La Cantera Sports Complex en 3D, la pantalla de inicio del juego. Usa las mismas
// maquetas de /estreno (padel3d.js y /modelos/cancha-*.glb), acomodadas como en la realidad pero con más
// espacio (lugares.js → PLANO), con colores de juguete, y le agrega caja de bateo, área infantil, comidas y bebidas, vestidores, el autobús de la Gira y a tus titulares. La luz cambia con la hora del teléfono.
// Se gira con el dedo; `visitar(id)` acerca la cámara a un lugar. Se entra tocando el lugar: `tocado(x, y)` dice
// cuál es y `resaltar(id)` lo ilumina. Los nombres y puntos rojos son HTML (pantalla.js): aquí solo se calcula dónde van. Dibuja a 30 cuadros por segundo y se detiene si la pantalla no se ve.
import { cargarTres } from '../tres.js';
import { construir } from '../objetos3d.js';
import { cargarModelo } from '../../public-index/modelo3d.js';
import { palmeras } from '../../estreno/complejo.js';
import { armarPadel } from '../../estreno/padel3d.js';
import { distanciaPara } from '../../estreno/recorrido.js';
import { PISOS, materialesVivos, texturaCielo, nube } from './colores3d.js';
import { crearTitulares } from './titulares3d.js';
import { LUGARES, PLANO, lugarDe, momentoDe } from './lugares.js';

const SUELO = -9, FOV = 32, CUADRO = 1 / 31;
const TODO = { x: -52, z: -28, medio: [344, 20, 250] };   // lo que debe caber en la vista general
export const LUCES = Object.freeze({
    dia: { cielo: ['#1c86ff', '#7fd6ff', '#e9fbff'], niebla: '#bfeaff', hemi: ['#ffffff', '#9fd08a', 1.75], sol: ['#fff3d2', 2.5, [-260, 420, 260]], suelo: '#79dd58', lampara: 0 },
    tarde: { cielo: ['#2f5fe0', '#ff9a8a', '#ffe0a0'], niebla: '#ffc9a0', hemi: ['#ffe6d2', '#c9a06a', 1.35], sol: ['#ffb27a', 2.8, [-420, 170, 120]], suelo: '#8fc95a', lampara: 0.7 },
    noche: { cielo: ['#0c2467', '#1c4bb4', '#4f93f0'], niebla: '#2a5fc0', hemi: ['#dbe8ff', '#5c84c4', 1.9], sol: ['#d6e4ff', 1.3, [-200, 380, 200]], suelo: '#4fb56a', lampara: 1.6 },
});

/**
 * `lienzo`: canvas del fondo; `pantalla`: su sección (para saber si se ve). `alMover(lugares)` recibe en cada
 * cuadro [{ id, x, y, cerca }] en pixeles para acomodar los letreros. Regresa null si no hay 3D.
 */
export async function crearComplejo3d({ lienzo, pantalla, alMover = () => {}, alCaer = () => {}, calidad = () => 'alta', hora = new Date().getHours() }) {
    const T = await cargarTres();
    if (!T) return null;
    const quieto = matchMedia('(prefers-reduced-motion: reduce)').matches, alta = calidad() !== 'baja';
    const render = new T.WebGLRenderer({ canvas: lienzo, antialias: true, powerPreference: 'high-performance' });
    render.outputColorSpace = T.SRGBColorSpace;
    render.shadowMap.enabled = alta; render.shadowMap.type = T.PCFShadowMap;
    render.shadowMap.autoUpdate = false;                 // lo que hace sombra no se mueve: se calcula una vez
    const L = LUCES[momentoDe(hora)];
    const escena = new T.Scene(), camara = new T.PerspectiveCamera(FOV, 2, 10, 4000);
    escena.background = texturaCielo(T, L.cielo);
    escena.fog = new T.Fog(L.niebla, 1100, 2600);
    escena.add(new T.HemisphereLight(...L.hemi));
    const sol = new T.DirectionalLight(L.sol[0], L.sol[1]);
    sol.position.set(...L.sol[2]).add(new T.Vector3(TODO.x, 0, TODO.z)); sol.target.position.set(TODO.x, 0, TODO.z);
    if (alta) {
        sol.castShadow = true; sol.shadow.mapSize.set(2048, 2048); sol.shadow.bias = -0.0005; sol.shadow.normalBias = 1.2;
        Object.assign(sol.shadow.camera, { left: -460, right: 460, top: 330, bottom: -330, near: 50, far: 1200 });
    }
    escena.add(sol, sol.target);
    const f = construir(T), { pieza } = f;

    // ------------------------------------------------------------ Terreno, canchas y edificios
    const suelo = new T.Mesh(new T.CircleGeometry(2400, 48), new T.MeshLambertMaterial({ color: L.suelo }));
    suelo.rotation.x = -Math.PI / 2; suelo.position.y = SUELO - 0.4; suelo.receiveShadow = true;
    escena.add(suelo);
    const colocar = (grupo, id, escala = 1, giro = 0) => {
        const p = PLANO[id];
        grupo.position.set(p.x, 8 * (escala - 1), p.z); grupo.rotation.y = giro; grupo.scale.setScalar(escala);
        grupo.traverse(o => { if (o.isMesh) { o.receiveShadow = true; o.castShadow = !o.material.transparent; } });
        escena.add(grupo);
    };
    colocar(armarPadel(T, PISOS.padelAzul[0], materialesVivos(T, PISOS.padelAzul, L.lampara)), 'padelAzul', 0.56, Math.PI / 2);
    colocar(armarPadel(T, PISOS.padelNegra[0], materialesVivos(T, PISOS.padelNegra, L.lampara)), 'padelNegra', 0.56, Math.PI / 2);
    const canchas = [['rapido', 'verde'], ['mini6', 'roja'], ['f7', 'azul']].map(([id, lugar]) => cargarModelo(T, `cancha-${id}`, materialesVivos(T, PISOS[id], L.lampara)).then(({ grupo, mallas }) => {
        for (const rol of ['scoreboard', 'screen']) for (const m of mallas[rol] || []) m.visible = false;
        colocar(grupo, lugar, lugar === 'roja' ? 1 : 1.15, lugar === 'roja' ? Math.PI / 2 : 0);
        if (alta) render.shadowMap.needsUpdate = true;
        if (quieto) pintar();
    }).catch((e) => console.warn(`Complejo: sin la cancha ${id}`, e)));

    // ------------------------------------------------------------ Áreas nuevas
    const poner = (o, x, y, z, k = 1, giro = 0) => { o.position.set(x, SUELO + y, z); o.scale.setScalar(k); o.rotation.y = giro; o.traverse(m => { if (m.isMesh) m.castShadow = true; }); escena.add(o); return o; };
    const plano = (w, d, color, x, z, y = 0.5, giro = 0) => {
        const m = new T.Mesh(new T.BoxGeometry(w, 1, d), new T.MeshLambertMaterial({ color }));
        m.position.set(x, SUELO + y, z); m.rotation.y = giro; m.receiveShadow = true; escena.add(m);
        return m;
    };
    const flotan = [], olas = [], RIO = -336;            // `olas`: espuma y lanchas que lleva el río
    const flotar = (o, amp, vel, gira = 0) => { flotan.push({ o, y: o.position.y, amp, vel, gira, fase: flotan.length * 1.7 }); return o; };
    {   // Terreno: pasto, andadores, barda, calle y palmeras
        const { x, z } = TODO, X = 340, Z = 250;
        plano(X * 2, Z * 2, '#f3dfae', x, z, 0);                                                  // terreno
        plano(180, 240, '#5bd04a', -300, -160, 0.2); plano(298, 222, '#5bd04a', 112, -150, 0.2);    // pasto de las canchas
        plano(146, 262, '#5bd04a', -301, 88, 0.2); plano(262, 178, '#5bd04a', 164, 78, 0.2);
        plano(144, 214, '#5bd04a', -124, -156, 0.15);                                              // jardín de la entrada a las canchas
        plano(26, 214, '#fff1cf', -124, -156, 0.3); plano(516, 26, '#fff1cf', 30, -28, 0.25);
        plano(16, 234, '#fff1cf', -219, 102, 0.3); plano(24, 234, '#fff1cf', -114, 102, 0.3); plano(30, 234, '#fff1cf', 12, 102, 0.3);
        // Fuente con el balón, a la mitad del pasillo
        poner(pieza(f.cil(24, 26, 5, 28), '#ffffff', []), -124, 2.5, -156); poner(pieza(f.cil(21, 21, 1, 28), '#5fd8ff', [], [], { borde: false }), -124, 5, -156);
        poner(pieza(f.cil(3, 5, 12, 14), '#ffffff', []), -124, 8, -156); flotar(poner(f.crear('balon'), -124, 22, -156, 8), 1.5, 0.3, 0.6);
        const barda = (w, d, a, b) => { const m = plano(w, d, '#ffffff', a, b, 5); m.scale.y = 10; m.castShadow = true; };
        barda(X * 2, 3, x, z - Z); barda(3, Z * 2, x - X, z); barda(3, Z * 2, x + X, z); barda(390, 3, x - X + 195, z + Z); barda(234, 3, x + X - 117, z + Z);
        // Calles al frente y a los lados; atrás pasa el río
        plano(2600, 46, '#6b7fa8', x, 254, -0.1);
        for (const a of [-1, 1]) plano(40, 900, '#6b7fa8', x + a * (X + 48), 152, -0.2);
        for (let a = -1200; a <= 1200; a += 60) plano(26, 1.6, '#ffffff', a, 254, 0.45);
        plano(2600, 72, '#f6e2a8', x, RIO, -0.3); plano(2600, 56, '#2f9bff', x, RIO, -0.15); plano(2600, 34, '#4db4ff', x, RIO, -0.05);
        for (let i = 0; i < 34; i++) olas.push({ o: plano(14 + (i % 4) * 8, 1.5, '#e6f8ff', -1100 + i * 66, RIO - 22 + (i * 17) % 45, 0.15), v: 16 + (i % 3) * 5 });
        [['#ff4757', -180, 9], ['#ffd23f', 330, 7]].forEach(([c, a, v], i) => {
            const lancha = new T.Group();
            lancha.add(pieza(f.caja(30, 7, 13, 3, 1.5), c, [0, 4, 0]), pieza(f.caja(22, 2, 8, 1, 0.5), '#ffffff', [0, 8, 0], [], { borde: false }), pieza(f.cil(0.6, 0.6, 18, 8), '#b5793f', [2, 16, 0]), pieza(new T.ConeGeometry(8, 14, 4), '#ffffff', [2, 19, 0]));
            olas.push({ o: poner(lancha, a, 0, RIO + (i ? -10 : 9), 1), v });
        });
        const de = (n, f) => Array.from({ length: n }, (_, i) => f(i));
        const mat = (color, extra = {}) => new T.MeshLambertMaterial({ color, ...extra });
        for (const m of palmeras(T, [...de(10, i => [-380 + i * 73, -291, 0.8 + (i % 3) * 0.12]), ...de(5, i => [-408, -200 + i * 92, 0.85 + (i % 2) * 0.15]), ...de(5, i => [304, -200 + i * 92, 0.85 + (i % 2) * 0.15]), ...[-1, 1].flatMap(a => [-234, -198, -114, -78].map(b => [-124 + a * 50, b, 0.62])), ...[-1, 1].flatMap(a => [36, 92, 140, 196].map(b => [-300 + a * 56, b, 0.5]))], SUELO, mat('#c98b4b'), mat('#25c256', { side: T.DoubleSide }))) { m.castShadow = true; m.frustumCulled = false; escena.add(m); }
    }
    {   // La colonia: casas y árboles alrededor, para que el complejo no quede en medio de la nada
        const casas = [], arboles = [], azarFijo = (a, b) => { const q = Math.sin(a * 12.99 + b * 78.23) * 43758.5; return q - Math.floor(q); };
        const { x, z } = TODO;
        for (let a = -13; a <= 13; a++) for (let b = -11; b <= 5; b++) {
            const px = x + a * 84 + (azarFijo(a, b) - 0.5) * 16, pz = -20 + b * 84 + (azarFijo(b, a) - 0.5) * 14;
            if (Math.abs(px - x) < 440 && pz > -400 && pz < 314) { if (Math.abs(px - x) < 412 || pz > 208 || pz < -290) continue; }
            if (Math.abs(pz - 254) < 62 || Math.abs(pz + 336) < 62 || Math.abs(Math.abs(px - x) - 388) < 56) continue;
            const q = azarFijo(a + 5, b + 9);
            if (q < 0.55) casas.push([px, pz, q]);
            for (let k = 0; k < (q < 0.55 ? 1 : 3); k++) arboles.push([px + (azarFijo(a + k, b) - 0.5) * 62, pz + 26 + (azarFijo(b, a + k) - 0.5) * 34, 0.7 + azarFijo(k, a + b) * 0.6]);
        }
        const o = new T.Object3D(), tinta = new T.Color(), PARED = ['#fff1cf', '#ffffff', '#bfe3ff', '#ffd9d2', '#d9f7d0'], TECHO = ['#ff4757', '#2f8bff', '#e0563f', '#2459e6'];
        const varios = (geo, lista, colores, dejar) => {
            const m = new T.InstancedMesh(geo, new T.MeshLambertMaterial({ flatShading: true }), lista.length);
            lista.forEach((q, i) => { o.rotation.set(0, 0, 0); dejar(q); o.updateMatrix(); m.setMatrixAt(i, o.matrix); m.setColorAt(i, tinta.set(colores[Math.floor(azarFijo(i, colores.length) * colores.length)])); });
            m.castShadow = m.receiveShadow = true; m.frustumCulled = false; escena.add(m);
        };
        varios(new T.BoxGeometry(42, 22, 34), casas, PARED, ([a, b]) => { o.position.set(a, SUELO + 11, b); o.scale.setScalar(1); });
        varios(new T.ConeGeometry(34, 15, 4), casas, TECHO, ([a, b]) => { o.position.set(a, SUELO + 29.5, b); o.rotation.y = Math.PI / 4; o.scale.setScalar(1); });
        varios(new T.CylinderGeometry(1.8, 2.4, 14, 6), arboles, ['#b5793f'], ([a, b, k]) => { o.position.set(a, SUELO + 7 * k, b); o.scale.setScalar(k); });
        varios(new T.IcosahedronGeometry(12, 1), arboles, ['#2fc452', '#25b04a', '#49d65f'], ([a, b, k]) => { o.position.set(a, SUELO + 21 * k, b); o.scale.setScalar(k); });
    }
    /** Letrero pintado en una tablita (para los edificios nuevos). */
    const rotulo = (texto, w, h, fondo, tinta = '#ffffff') => {
        const c = document.createElement('canvas'); c.height = 128; c.width = Math.round(128 * w / h);
        const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace;
        const dibujar = () => { const g = c.getContext('2d'); g.fillStyle = fondo; g.fillRect(0, 0, c.width, 128); g.fillStyle = tinta; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = "italic 900 88px 'Saira Condensed', sans-serif"; g.fillText(texto, c.width / 2, 68, c.width * 0.9); t.needsUpdate = true; if (quieto) pintar(); };
        dibujar(); document.fonts?.load("italic 900 40px 'Saira Condensed'").then(dibujar).catch(() => {});
        return new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map: t, toneMapped: false }));
    };
    {   // Oficinas y arco de la entrada
        const { x, z } = PLANO.oficinas, casa = new T.Group();
        casa.add(pieza(f.caja(48, 19, 24, 1.5, 0.8), '#fff1cf', [0, 9.5, 0]), pieza(f.caja(53, 2.4, 29, 1, 0.6), '#2459e6', [0, 20, 0]));
        for (const a of [-16, 0, 16]) casa.add(pieza(f.caja(9, 7, 1.4, 0.6, 0.3), '#a9f3ff', [a, 6, 12.2], [], { borde: false }));
        const l = rotulo('OFICINAS', 32, 6, '#14532d'); l.position.set(0, 14.6, 12.8); casa.add(l);
        poner(casa, x, 0, z, 1.4);
        const arco = new T.Group();
        arco.add(pieza(f.caja(6, 34, 6, 1, 0.5), '#ff4757', [-22, 17, 0]), pieza(f.caja(6, 34, 6, 1, 0.5), '#ff4757', [22, 17, 0]), pieza(f.caja(56, 12, 7, 2, 1), '#ffffff', [0, 36, 0]));
        const c = rotulo('LA CANTERA', 50, 9, '#a31c1f'); c.position.set(0, 36, 3.8); arco.add(c);
        poner(arco, 26, 0, 224, 0.95);
    }
    {   // Caja de bateo: jaula larga de red entre la Cancha Roja y la Pádel Negra
        const { x, z } = PLANO.bateo;
        plano(106, 52, '#f0d49a', x, z, 0.3); plano(26, 26, '#d8904f', x - 34, z, 0.7, Math.PI / 4); plano(20, 20, '#d8904f', x + 34, z, 0.7, Math.PI / 4);
        plano(5, 5, '#ffffff', x - 34, z, 1.1, Math.PI / 4);
        const red = new T.Mesh(new T.BoxGeometry(104, 26, 50), new T.MeshBasicMaterial({ color: '#dff0ff', transparent: true, opacity: 0.14, depthWrite: false }));
        red.position.set(x, SUELO + 13, z); escena.add(red);
        for (const a of [-1, -0.33, 0.33, 1]) for (const b of [-1, 1]) poner(pieza(f.cil(1, 1, 26, 8), '#2459e6', []), x + a * 52, 13, z + b * 25);
        for (const b of [-1, 1]) poner(pieza(f.caja(105, 1.6, 1.6, 0.5, 0.3), '#2459e6', []), x, 26, z + b * 25);
        poner(pieza(f.caja(9, 11, 8, 2, 1), '#ff4757', []), x + 34, 6, z);
        const bate = new T.Group();
        bate.add(pieza(f.cil(2.4, 1.1, 24, 16), '#d08a45', [0, 0, 0], [0, 0, -0.7]), pieza(f.bola(3.8, 18), '#ffffff', [13, 12, 0]));
        flotar(poner(bate, x - 6, 20, z), 2, 0.3, 0.5);
    }
    {   // Área infantil: castillo, tobogán, alberca de pelotas y globos
        const { x, z } = PLANO.infantil;
        plano(76, 68, '#2ee6c0', x, z); plano(24, 14, '#ffd23f', x - 14, z + 8, 0.8);
        poner(f.crear('castillo'), x + 17, 10, z - 4, 9, -0.4);
        const tobo = new T.Group();
        tobo.add(pieza(f.caja(30, 2.4, 11, 1, 0.5), '#ff4757', [6, 11, 0], [0, 0, -0.62]), pieza(f.caja(12, 2, 12, 1, 0.5), '#3478ff', [-11, 20, 0]), ...[-16, -6].flatMap(a => [-5, 5].map(b => pieza(f.cil(0.9, 0.9, 20, 8), '#ffffff', [a, 10, b]))));
        poner(tobo, x - 14, 0, z - 8, 0.62);
        ['#ff4b55', '#ffd23f', '#3fc6ff', '#3ddc62', '#ffffff', '#ff6a70'].forEach((c, i) => poner(pieza(f.bola(2.6, 14), c), x - 23 + (i % 3) * 7, 3, z + 5 + Math.floor(i / 3) * 6));
        [['#ff4b55', -26], ['#3fc6ff', 27]].forEach(([c, a]) => flotar(poner(f.globo(c), x + a, 19, z + 12, 4.5), 1.6, 0.35));
    }
    {   // Comidas y bebidas: puesto con mesas y sombrillas
        const { x, z } = PLANO.comidas;
        plano(76, 68, '#ffe9b8', x, z);
        poner(f.crear('tienda'), x - 16, 9, z - 6, 9);
        [[4, 6, '#ff4757'], [20, -6, '#2f8bff'], [20, 9, '#2fd65b']].forEach(([a, b, c]) => {
            const g = new T.Group();
            g.add(pieza(f.cil(0.5, 0.5, 13, 8), '#ffffff', [0, 6.5, 0]), pieza(new T.ConeGeometry(8, 4.5, 8), c, [0, 14, 0]), pieza(f.cil(4, 4, 1, 16), '#ffffff', [0, 5, 0]));
            poner(g, x + a, 0, z + b, 0.85);
        });
    }
    {   // Vestidores: edificio rojo con casilleros
        const { x, z } = PLANO.vestidores, casa = new T.Group();
        casa.add(pieza(f.caja(50, 15, 22, 1.5, 0.8), '#ff4757', [0, 7.5, 0]), pieza(f.caja(55, 2.4, 27, 1, 0.6), '#ffffff', [0, 16, 0]));
        for (let i = 0; i < 5; i++) casa.add(pieza(f.caja(5, 9, 1.4, 0.5, 0.3), i % 2 ? '#ffd23f' : '#2f8bff', [-20 + i * 6, 4.6, 11.4], [], { borde: false }));
        const l = rotulo('VESTIDORES', 34, 6, '#0c2047'); l.position.set(0, 12.4, 11.8); casa.add(l);
        poner(casa, x, 0, z, 1.4);
    }
    {   // El autobús de la Gira de leyendas, estacionado en la entrada
        const { x, z } = PLANO.autobus, bus = new T.Group();
        bus.add(pieza(f.caja(58, 17, 15, 3, 1.4), '#ffbf1f', [0, 12, 0]), pieza(f.caja(59, 3, 15.6, 1, 0.5), '#ff4757', [0, 6, 0], [], { borde: false }), pieza(f.caja(46, 2, 11, 1, 0.5), '#ffffff', [-2, 21, 0]));
        for (let i = 0; i < 5; i++) bus.add(pieza(f.caja(8, 6, 15.8, 0.8, 0.4), '#a9f3ff', [-21 + i * 10, 15.5, 0], [], { borde: false }));
        for (const a of [-19, 19]) for (const b of [-7, 7]) bus.add(pieza(f.cil(4, 4, 3, 18), '#122a5e', [a, 4, b], [Math.PI / 2, 0, 0], { borde: false }));
        const l = rotulo('GIRA DE LEYENDAS', 34, 4.4, '#ffbf1f', '#0c2047'); l.position.set(0, 9.6, 8.2); bus.add(l);
        poner(bus, x, 0, z, 1.15);
    }
    // Trofeo gigante en la entrada y globo aerostático de balón
    flotar(poner(f.crear('trofeo'), 26, 45, 224, 8), 2, 0.3, 0.7);
    const aero = new T.Group(), vela = f.crear('balon');
    vela.scale.setScalar(26); vela.position.y = 40;
    aero.add(vela, pieza(f.caja(16, 11, 16, 2, 1), '#d08a45', [0, -4, 0]));
    if (alta) poner(aero, 60, 150, -480, 0.8); else poner(aero, 60, 150, -480, 0.7);
    flotar(aero, 9, 0.08, 0.15);
    const nubes = [];
    const matNube = new T.MeshLambertMaterial({ color: '#ffffff', emissive: '#ffffff', emissiveIntensity: L.lampara > 1 ? 0.05 : 0.35, fog: false });
    for (const [x, y, z, k] of [[-520, 230, -640, 60], [-160, 300, -760, 74], [260, 250, -700, 56], [640, 280, -640, 70]]) {
        const g = nube(T, f, matNube);
        g.position.set(x, y, z); g.scale.setScalar(k); escena.add(g); nubes.push(g);
    }
    // Resplandor bajo cada cancha cuando no es de día
    if (L.lampara) {
        const c = document.createElement('canvas'); c.width = c.height = 64;
        const t = c.getContext('2d'), g = t.createRadialGradient(32, 32, 0, 32, 32, 32);
        g.addColorStop(0, 'rgba(255,255,255,.9)'); g.addColorStop(1, 'rgba(255,255,255,0)'); t.fillStyle = g; t.fillRect(0, 0, 64, 64);
        const halo = new T.CanvasTexture(c);
        for (const l of LUGARES) {
            const s = new T.Mesh(new T.PlaneGeometry(l.cerca * 0.95, l.cerca * 0.8), new T.MeshBasicMaterial({ map: halo, color: l.color, transparent: true, opacity: 0.32 * L.lampara, blending: T.AdditiveBlending, depthWrite: false }));
            s.rotation.x = -Math.PI / 2; s.position.set(l.x, SUELO + 11, l.z); escena.add(s);
        }
    }

    // ------------------------------------------------------------ Gente: caminan por los pasillos y juegan en las canchas
    const N = alta ? 54 : 26, gente = [];
    const JUEGAN = ['roja', 'azul', 'padelAzul', 'roja', 'azul', 'padelNegra'];
    // Pasillos: [x, z] de una punta a la otra y su ancho
    const RUTAS = [[-124, -260, -124, -190, 18], [-220, -28, 280, -28, 18], [-219, -10, -219, 212, 10], [-114, -10, -114, 212, 16], [12, -10, 12, 212, 20], [-220, -28, 280, -28, 18]];
    for (let i = 0; i < N; i++) {
        if (i % 2) { const [x0, z0, x1, z1, a] = RUTAS[(i >> 1) % RUTAS.length], q = (Math.random() - 0.5) * a, de = x0 === x1 ? [q, 0] : [0, q]; gente.push({ x0: x0 + de[0], z0: z0 + de[1], x1: x1 + de[0], z1: z1 + de[1], u: Math.random(), v: (0.012 + Math.random() * 0.02) * (i % 4 === 1 ? 1 : -1), y: 1 }); }
        else { const l = lugarDe(JUEGAN[(i >> 1) % JUEGAN.length]), r = l.cerca * 0.17; gente.push({ juega: l, r, a: Math.random() * 6.28, b: Math.random() * 6.28, v: 0.5 + Math.random() * 0.7, y: 9 }); }
    }
    const cuerpos = new T.InstancedMesh(new T.CapsuleGeometry(2.1, 3.6, 3, 8), new T.MeshLambertMaterial(), N);
    const cabezas = new T.InstancedMesh(new T.SphereGeometry(2.3, 12, 9), new T.MeshLambertMaterial(), N);
    const tono = new T.Color(), aux = new T.Object3D();
    const ROPA = ['#ff4757', '#ffffff', '#ffd23f', '#2f8bff', '#2fd65b', '#38d6ff'], PIEL = ['#f3d2b3', '#e8b48c', '#c9875a', '#a96e45', '#8a5634'];
    gente.forEach((_, i) => { cuerpos.setColorAt(i, tono.set(ROPA[i % 6])); cabezas.setColorAt(i, tono.set(PIEL[i % 5])); });
    cuerpos.frustumCulled = cabezas.frustumCulled = false;
    escena.add(cuerpos, cabezas);
    // Un balón vivo en las canchas de fútbol (en la Verde lo traen tus titulares) y una pelota en cada pádel
    const balones = ['roja', 'azul', 'padelAzul', 'padelNegra'].map((id, i) => {
        const l = lugarDe(id), padel = i > 1;
        const o = padel ? pieza(f.bola(1.9, 12), '#d9f24b') : f.crear('balon');
        if (!padel) o.scale.setScalar(4.2);
        escena.add(o);
        return { o, l, padel, de: [0, 0], a: [0, 0], t: 1, dur: 1 };
    });
    const carros = [['#ff4757', 1, 264], ['#ffffff', -1, 243], ['#2f8bff', 1, 264]].map(([c, s, z], i) => {
        const g = new T.Group();
        g.add(pieza(f.caja(26, 7, 12, 2, 1), c, [0, 5, 0]), pieza(f.caja(14, 6, 11, 2, 1), '#a9f3ff', [-1, 11, 0]));
        for (const a of [-8, 8]) for (const b of [-6, 6]) g.add(pieza(f.cil(3, 3, 2, 14), '#122a5e', [a, 2, b], [Math.PI / 2, 0, 0], { borde: false }));
        poner(g, i * 260 - 320, 1, z, 1, s < 0 ? Math.PI : 0);
        return { g, s, v: 48 + i * 11 };
    });

    let tuyos = null, pidiendo = null, ultimos = [];
    /** Tus titulares en la Cancha Verde. Se arman la primera vez que hay equipo. */
    async function titulares(lista) {
        ultimos = lista;
        if (!tuyos && !lista.length) return;
        pidiendo ??= crearTitulares(T, f, escena);
        try { tuyos = await pidiendo; if (!muerto) { tuyos.poner(ultimos); if (quieto) andar(); } } catch (e) { console.warn('Complejo sin titulares 3D', e); }
    }

    // ------------------------------------------------------------ Cámara
    const cam = { az: -0.1, el: 0.86, d: 900, x: TODO.x, z: TODO.z }, meta = { ...cam };
    let margen = 0, visita = null, ancho = 0, alto = 0, arrastre = 0;
    /** Lo que tapa la ficha del lugar: la cámara centra en lo que queda libre. */
    let libre = { x: 0, y: 0 };
    function fijarMeta() {
        const l = visita && lugarDe(visita);
        if (l) { Object.assign(meta, { x: l.x, z: l.z, d: l.cerca * (camara.aspect < 1 ? 1.75 : 1.05), el: 0.62 }); return; }
        // Acostado, desde la calle; parado, desde un costado para que el complejo quede a lo largo de la pantalla
        const parado = camara.aspect < 1, az = parado ? 1.42 : -0.1, el = parado ? 0.98 : 0.74;
        // Lo que tapan la cabecera y los botones no cuenta
        const arriba = pantalla.querySelector('.cj-arriba')?.offsetHeight || 0, abajo = pantalla.querySelector('.cj-abajo')?.offsetHeight || 0;
        margen = (abajo - arriba) / 2 + (parado ? 0 : 14);
        Object.assign(meta, { x: TODO.x, z: TODO.z, el });
        meta.d = distanciaPara(TODO.medio, { az, el, fov: FOV, aspecto: camara.aspect, fx: 1.02, fy: Math.max(0.3, (alto - arriba - abajo) / alto) * (parado ? 1.05 : 1.24) });
        if (!arrastre) meta.az = az;
    }
    function ajustar() {
        const w = lienzo.clientWidth, h = lienzo.clientHeight;
        if (!w || !h || (w === ancho && h === alto)) return;
        const primera = !ancho;
        ancho = w; alto = h;
        render.setPixelRatio(Math.min(devicePixelRatio || 1, alta ? 1.75 : 1)); render.setSize(w, h, false);
        camara.aspect = w / h; camara.updateProjectionMatrix();
        fijarMeta();
        if (primera) Object.assign(cam, meta, quieto ? {} : { d: meta.d * 1.55, az: meta.az - 0.7, el: 1.05 });
    }
    const v = new T.Vector3();
    function mirar(dt) {
        const k = quieto ? 1 : 1 - Math.exp(-dt * 4.2);
        for (const e of ['az', 'el', 'd', 'x', 'z']) cam[e] += (meta[e] - cam[e]) * k;
        const c = Math.cos(cam.el) * cam.d;
        camara.position.set(cam.x + Math.sin(cam.az) * c, Math.sin(cam.el) * cam.d, cam.z + Math.cos(cam.az) * c);
        camara.lookAt(cam.x, 0, cam.z);
        const ox = visita ? libre.x : 0, oy = visita ? libre.y : margen;
        if (ox || oy) camara.setViewOffset(ancho, alto, ox, oy, ancho, alto); else camara.clearViewOffset();
        escena.fog.near = cam.d + 350; escena.fog.far = cam.d + 2200;      // la niebla solo tapa lo de atrás
        camara.updateMatrixWorld();
    }
    // ------------------------------------------------------------ Tocar un lugar
    const rayo = new T.Raycaster(), piso = new T.Plane(new T.Vector3(0, 1, 0), 0), golpe = new T.Vector3();
    const luz = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0, depthTest: false, depthWrite: false, toneMapped: false }));
    luz.rotation.x = -Math.PI / 2; luz.visible = false; escena.add(luz);
    /** Lugar que está en ese punto de la pantalla (o casi: hasta 14 de distancia), o null. */
    function tocado(px, py) {
        const r = lienzo.getBoundingClientRect();
        rayo.setFromCamera({ x: (px - r.left) / r.width * 2 - 1, y: 1 - (py - r.top) / r.height * 2 }, camara);
        if (!rayo.ray.intersectPlane(piso, golpe)) return null;
        let id = null, menor = 14;
        for (const l of LUGARES) {
            const d = Math.hypot(Math.max(0, Math.abs(golpe.x - l.x) - l.medio[0]), Math.max(0, Math.abs(golpe.z - l.z) - l.medio[1]));
            if (d < menor) { menor = d; id = l.id; }
        }
        return id;
    }
    function resaltar(id) {
        const l = id && lugarDe(id);
        luz.visible = !!l;
        if (l) { luz.position.set(l.x, 1, l.z); luz.scale.set(l.medio[0] * 2, l.medio[1] * 2, 1); luz.material.opacity = 0.34; }
        if (quieto) andar();
    }
    function letreros() {
        alMover(LUGARES.map(l => {
            v.set(l.x, l.alto, l.z).project(camara);
            return { id: l.id, x: (v.x + 1) / 2 * ancho, y: (1 - v.y) / 2 * alto, cerca: 1 - v.z };
        }));
    }

    // ------------------------------------------------------------ Cada cuadro
    let t = 0;
    function avanzar(dt) {
        t += dt;
        for (const x of flotan) { x.o.position.y = x.y + Math.sin(t * 6.283 * x.vel + x.fase) * x.amp; if (x.gira) x.o.rotation.y += dt * x.gira; }
        nubes.forEach((n, i) => { n.position.x += dt * (7 + i * 2); if (n.position.x > 900) n.position.x = -900; });
        for (const w of olas) { w.o.position.x += dt * w.v; if (w.o.position.x > 1100) w.o.position.x = -1100; }
        for (const c of carros) { c.g.position.x += dt * c.v * c.s; if (Math.abs(c.g.position.x) > 900) c.g.position.x = -900 * c.s; }
        gente.forEach((p, i) => {
            let x, z, giro, y = SUELO + p.y;
            if (p.juega) {
                p.a += dt * p.v * 0.6; p.b += dt * p.v * 0.47;
                x = p.juega.x + Math.sin(p.a) * p.r; z = p.juega.z + Math.sin(p.b) * p.r * 0.8; giro = p.a;
                y += Math.abs(Math.sin(t * 8 + i)) * 1.1;
            } else {
                p.u += dt * p.v; if (p.u > 1 || p.u < 0) { p.v = -p.v; p.u = Math.max(0, Math.min(1, p.u)); }
                x = p.x0 + (p.x1 - p.x0) * p.u; z = p.z0 + (p.z1 - p.z0) * p.u; giro = Math.atan2((p.x1 - p.x0) * p.v, (p.z1 - p.z0) * p.v); y += Math.abs(Math.sin(t * 6 + i)) * 0.7;
            }
            aux.position.set(x, y + 4, z); aux.rotation.set(0, giro, Math.sin(t * 8 + i) * 0.1); aux.updateMatrix(); cuerpos.setMatrixAt(i, aux.matrix);
            aux.position.y += 5.4; aux.updateMatrix(); cabezas.setMatrixAt(i, aux.matrix);
        });
        cuerpos.instanceMatrix.needsUpdate = cabezas.instanceMatrix.needsUpdate = true;
        for (const b of balones) {
            b.t += dt / b.dur;
            if (b.t >= 1) { b.t = 0; b.dur = b.padel ? 0.9 : 1 + Math.random(); b.de = b.a; const r = b.l.cerca * 0.17; b.a = b.padel ? [(Math.random() - 0.5) * r * 0.9, (b.de[1] > 0 ? -1 : 1) * r * 1.3] : [(Math.random() - 0.5) * r * 2, (Math.random() - 0.5) * r * 1.6]; }
            b.o.position.set(b.l.x + b.de[0] + (b.a[0] - b.de[0]) * b.t, 4 + Math.sin(b.t * Math.PI) * (b.padel ? 13 : 20), b.l.z + b.de[1] + (b.a[1] - b.de[1]) * b.t);
            b.o.rotation.x += dt * 7;
        }
        tuyos?.avanzar(dt, cam.az);
        if (visita) meta.az += dt * 0.07;                 // al visitar un lugar la cámara gira despacio
        mirar(dt);
    }
    const pintar = () => { render.render(escena, camara); letreros(); };
    let raf = 0, antes = 0, muerto = false;
    const seVe = () => pantalla.classList.contains('activa') && !document.hidden;
    function cuadro(ahora) {
        raf = 0;
        if (muerto || !seVe()) return;
        const dt = (ahora - antes) / 1000;
        if (dt >= CUADRO) { antes = ahora; avanzar(Math.min(0.06, dt)); pintar(); }
        raf = requestAnimationFrame(cuadro);
    }
    function andar() {
        if (muerto || !seVe()) return;
        ajustar();
        if (quieto) { avanzar(0.0001); pintar(); return; }
        if (!raf) { antes = performance.now(); raf = requestAnimationFrame(cuadro); }
    }
    const mide = new ResizeObserver(andar); mide.observe(lienzo);
    document.addEventListener('visibilitychange', andar);
    const vigia = new MutationObserver(andar); vigia.observe(pantalla, { attributes: true, attributeFilter: ['class'] });

    // Girar con el dedo (o el ratón)
    let dedo = null;
    lienzo.addEventListener('pointerdown', (e) => { dedo = { id: e.pointerId, x: e.clientX, az: meta.az }; lienzo.setPointerCapture(e.pointerId); });
    lienzo.addEventListener('pointermove', (e) => {
        if (!dedo || e.pointerId !== dedo.id) return;
        arrastre = 1;
        meta.az = dedo.az - (e.clientX - dedo.x) / Math.max(1, ancho) * 2.6;
        if (quieto) andar();
    });
    const soltar = () => { dedo = null; };
    lienzo.addEventListener('pointerup', soltar); lienzo.addEventListener('pointercancel', soltar);
    lienzo.addEventListener('webglcontextlost', (e) => { e.preventDefault(); if (muerto) return; destruir(); alCaer(); });

    function destruir() {
        muerto = true; cancelAnimationFrame(raf); mide.disconnect(); vigia.disconnect();
        document.removeEventListener('visibilitychange', andar);
    }
    if (alta) render.shadowMap.needsUpdate = true;
    andar();
    if (new URLSearchParams(location.search).has('depurar')) window.complejo3d = { render, escena, camara, T };
    return {
        listo: Promise.all(canchas),
        /** Acerca la cámara a un lugar; null = vista de todo el complejo. `tapa` = pixeles que tapa la ficha. */
        visitar(id, tapa = { x: 0, y: 0 }) {
            visita = id; libre = { x: tapa.x / 2, y: tapa.y / 2 };
            if (!id) arrastre = 0;
            fijarMeta(); andar();
        },
        /** La cabecera o los botones cambiaron de tamaño: vuelve a encuadrar. */
        encuadrar() { if (!visita) { fijarMeta(); andar(); } },
        tocado, resaltar, titulares, festejar: () => tuyos?.festejar(),
        andar, destruir,
        info: () => ({ ...render.info.render, ...render.info.memory }),
    };
}
