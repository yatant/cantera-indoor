// Juego gacha: el mundo de juguete de la pantalla principal. Es la cancha de fútbol rápido de La Cantera (la misma
// maqueta de la portada, /modelos/cancha-rapido.glb) de día, con nubes y globos; tus 6 titulares están vivos ahí:
// bailan, saludan, brincan y se pasan el balón.
// El portero cuida la portería y los otros cinco están repartidos en la cancha. Los botones y las placas siguen siendo
// HTML (pantallas.js): aquí se calcula en qué parte de la pantalla quedó cada jugador y se pone su botón encima. Si no hay 3D, se quedan las imágenes de siempre. Con «reducir movimiento» se pinta quieto.
import { cargarTres } from '../tres.js';
import { cargarModelo } from '../../public-index/modelo3d.js';
import { crearLetrero, textoAjustado } from '../../public-index/visor3d.js';
import { construir, luces, COLOR as C } from '../objetos3d.js';

const CUADRO = 1 / 32;      // a lo más ~30 cuadros por segundo: gasta menos batería
const ESCALA_CANCHA = 0.33;   // de la maqueta a los metros de esta escena
const LINEA_META = 92;        // del centro de la maqueta a su línea de gol
const META_Z = -9.6;          // línea de gol en la escena
/** Lugar de cada titular (0 = portero): x a lo ancho, z hacia el fondo, k = tamaño. */
export const LUGARES = Object.freeze([{ x: 0, z: META_Z + 0.5, k: 1.3 }, { x: -5.2, z: -5, k: 0.95 }, { x: 5, z: -5, k: 0.95 }, { x: -2.75, z: -1.9, k: 0.92 }, { x: 0, z: -1.9, k: 0.92 }, { x: 2.75, z: -1.9, k: 0.92 }]);
const PICADO = 14.5 * Math.PI / 180;   // cuánto mira hacia abajo la cámara
/** La maqueta con los colores del juego (los demás, los suyos). */
const COLOR_CANCHA = { floor: '#45cf4b', line: '#ffffff', goal: '#ffffff', board: '#2f7bff', mast: '#e3283b', lamp: '#fff3b0' };
const ALTO_JUGADOR = 2.24;
const ONDA = Math.PI * 2;
export const BAILES = Object.freeze(['ola', 'saludo', 'brincos', 'pasos', 'molino', 'porra']);

/**
 * Pose de un baile en el segundo `t` (puro, sin 3D): alturas en metros, giros en radianes.
 * `I`/`D` = lado izquierdo y derecho; `hombro` positivo sube el brazo por el frente, `abre` lo abre de lado.
 */
export function poseBaile(baile, t) {
    const p = { x: 0, y: 0, aplasta: 1, giro: 0, ladeo: 0, inclina: 0, cabeza: 0, hombroI: 0, hombroD: 0, abreI: 0.15, abreD: 0.15, codoI: 0.3, codoD: 0.3, musloI: 0, musloD: 0, rodillaI: 0, rodillaD: 0 };
    const s = Math.sin(t * ONDA), c = Math.cos(t * ONDA), medio = Math.abs(Math.sin(t * Math.PI));
    if (baile === 'ola') Object.assign(p, { y: medio * 0.07, ladeo: s * 0.12, cabeza: -s * 0.16, abreI: 1.7 + s * 0.6, abreD: 1.7 - s * 0.6, codoI: 0.5 + s * 0.4, codoD: 0.5 - s * 0.4 });
    else if (baile === 'saludo') Object.assign(p, { y: medio * 0.03, cabeza: s * 0.1, ladeo: s * 0.04, abreD: 2.5 + Math.sin(t * ONDA * 2) * 0.32, codoD: 0.25, giro: s * 0.1 });
    else if (baile === 'brincos') {
        const k = Math.max(0, s);
        Object.assign(p, { y: k * 0.5, aplasta: k > 0 ? 1 + k * 0.08 : 1 + s * 0.13, abreI: 0.4 + k * 2.3, abreD: 0.4 + k * 2.3, musloI: k * 0.9, musloD: k * 0.35, rodillaI: -k * 1.5, rodillaD: -k * 1 });
    } else if (baile === 'pasos') Object.assign(p, { y: Math.abs(s) * 0.08, giro: c * 0.25, musloI: Math.max(0, s) * 0.95, rodillaI: -Math.max(0, s) * 1.25, musloD: Math.max(0, -s) * 0.95, rodillaD: -Math.max(0, -s) * 1.25, hombroI: -s * 0.9, hombroD: s * 0.9, codoI: 1.4, codoD: 1.4 });
    else if (baile === 'molino') Object.assign(p, { y: medio * 0.06, giro: t * ONDA / 2, abreI: 1.5, abreD: 1.5, codoI: 0, codoD: 0, cabeza: 0.12 });
    else if (baile === 'guardia') Object.assign(p, { x: Math.sin(t * ONDA * 0.35) * 1.1, y: -0.12 + medio * 0.05, inclina: 0.12, abreI: 1.25 + s * 0.12, abreD: 1.25 - s * 0.12, codoI: 0.5, codoD: 0.5, musloI: 0.42, musloD: 0.42, rodillaI: -0.8, rodillaD: -0.8 });
    else if (baile === 'porra') Object.assign(p, { y: Math.abs(s) * 0.12, ladeo: s * 0.07, hombroI: 2.5 + s * 0.45, hombroD: 2.5 - s * 0.45, codoI: 0.4, codoD: 0.4, cabeza: s * 0.12 });
    return p;
}

/** Aplica una pose a las articulaciones de personaje3d.js. */
export function ponerPose(partes, raiz, p, { yBase = 0, escala = 1, yaw = 0 } = {}) {
    raiz.position.set(p.x * escala, yBase + p.y * escala, 0);
    raiz.scale.set(escala * (2 - p.aplasta), escala * p.aplasta, escala * (2 - p.aplasta));
    raiz.rotation.y = yaw + p.giro;
    partes.cuerpo.rotation.set(p.inclina, 0, p.ladeo);
    partes.cabeza.rotation.set(0, 0, p.cabeza);
    partes.brazoI.hombro.rotation.set(-p.hombroI, 0, p.abreI); partes.brazoD.hombro.rotation.set(-p.hombroD, 0, -p.abreD);
    partes.brazoI.codo.rotation.x = -p.codoI; partes.brazoD.codo.rotation.x = -p.codoD;
    partes.piernaI.cadera.rotation.x = -p.musloI; partes.piernaD.cadera.rotation.x = -p.musloD;
    partes.piernaI.rodilla.rotation.x = -p.rodillaI; partes.piernaD.rodilla.rotation.x = -p.rodillaD;
}

const COLOR_CAT = { C: '#a9b7d0', B: '#3ddc62', A: '#3fa9ff', S: '#3468ff', SR: '#ffbf1f', SSR: '#ffbf1f', UR: '#ff6b6b', SP: '#2ee6c0', SS: '#ff4b55', SSS: '#38d6ff' };

function texturaCielo(T) {
    const c = document.createElement('canvas'); c.width = 4; c.height = 256;
    const t = c.getContext('2d'), g = t.createLinearGradient(0, 0, 0, 256);
    [[0, '#1c86ff'], [0.4, '#55c4ff'], [0.7, '#b6efff'], [1, '#fff0cf']].forEach(([k, v]) => g.addColorStop(k, v));
    t.fillStyle = g; t.fillRect(0, 0, 4, 256);
    const x = new T.CanvasTexture(c); x.colorSpace = T.SRGBColorSpace;
    return x;
}

/**
 * `lienzo`: canvas del fondo; `pantalla`: la sección del menú (para saber si se ve). `alListo()` avisa cuando los
 * jugadores ya están vivos (se esconden las imágenes) y `sonar(nombre)` toca los sonidos.
 */
export async function crearMundo({ lienzo, pantalla, sonar = () => {}, alListo = () => {}, alCaer = () => {}, calidad = () => 'alta' }) {
    const T = await cargarTres();
    if (!T) return null;
    const p3d = await import('../personaje3d.js');
    const [base, { UNIFORMES }] = await Promise.all([p3d.cargarBase(), import('../dibujo.js')]);
    const quieto = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const f = construir(T), { pieza } = f;
    const escenario = pantalla.querySelector('.gh-escenario');
    const render = new T.WebGLRenderer({ canvas: lienzo, antialias: true, powerPreference: 'low-power' });
    render.outputColorSpace = T.SRGBColorSpace;
    const alta = calidad() !== 'baja';
    render.shadowMap.enabled = alta; render.shadowMap.type = T.PCFShadowMap;
    const escena = new T.Scene();
    escena.background = texturaCielo(T);
    escena.fog = new T.Fog('#b6efff', 34, 95);
    const camara = new T.PerspectiveCamera(32, 2, 0.1, 160);
    camara.position.set(0, 5.5, 12);
    camara.rotation.x = -PICADO;
    const sol = luces(T, escena);
    if (alta) {
        sol.position.set(5, 11, 9); sol.castShadow = true; sol.shadow.mapSize.set(1024, 1024); sol.shadow.bias = -0.0006; sol.shadow.normalBias = 0.04;
        Object.assign(sol.shadow.camera, { left: -13, right: 13, top: 13, bottom: -10, near: 1, far: 40 });
    }

    // ------------------------------------------------------------ Cancha y adornos
    const flotan = [];     // { o, y, vel, amp, gira }
    const flotar = (o, amp = 0.25, vel = 0.35, gira = 0) => { flotan.push({ o, y: o.position.y, amp, vel, gira, fase: flotan.length * 1.7 }); return o; };
    const poner = (o, x, y, z, k = 1) => { o.position.set(x, y, z); o.scale.setScalar(k); escena.add(o); return o; };
    const lamparas = [];
    const maqueta = await cargarModelo(T, 'cancha-rapido', (rol, color) => {
        const m = new T.MeshStandardMaterial({ color: COLOR_CANCHA[rol] || color, roughness: rol === 'floor' ? 0.95 : 0.5 });
        if (rol === 'net' || rol === 'glass') { m.transparent = true; m.opacity = rol === 'net' ? 0.6 : 0.22; m.depthWrite = false; }
        if (rol === 'lamp') { m.emissive.set('#ffe58a'); lamparas.push(m); }
        return m;
    });
    maqueta.grupo.traverse(o => { if (o.isMesh) o.receiveShadow = true; });
    // El tablero de la maqueta queda fuera de cuadro: su letrero va en la barda, junto a la portería
    for (const rol of ['scoreboard', 'screen']) for (const m of maqueta.mallas[rol] || []) m.visible = false;
    const letrero = crearLetrero(T, { ancho: 3.4, alto: 1.4, normal: [0, 0, 1], centro: [6.6, 2.4, META_Z + 0.05] }, { material: (map) => new T.MeshBasicMaterial({ map, toneMapped: false }) });
    escena.add(letrero.malla);
    {
        const rotular = () => letrero.dibujar((c, w, h) => {
            c.fillStyle = C.tinta; c.fillRect(0, 0, w, h);
            c.textAlign = 'center'; c.textBaseline = 'middle';
            c.fillStyle = '#ffffff'; textoAjustado(c, 'LA CANTERA', w / 2, h * 0.38, w * 0.88, { tam: h * 0.44 });
            c.fillStyle = C.amarillo; textoAjustado(c, 'FÚTBOL RÁPIDO', w / 2, h * 0.76, w * 0.88, { tam: h * 0.24 });
        });
        rotular();
        document.fonts?.load("italic 900 40px 'Saira Condensed'").then(rotular).catch(() => {});
    }
    // A lo largo: se ve de frente la portería completa, con el portero en ella
    maqueta.grupo.rotation.y = Math.PI / 2;
    poner(maqueta.grupo, 0, 0, META_Z + LINEA_META * ESCALA_CANCHA, ESCALA_CANCHA);
    const suelo = new T.Mesh(new T.CircleGeometry(120, 40), new T.MeshLambertMaterial({ color: '#7be35c' }));
    suelo.rotation.x = -Math.PI / 2;
    poner(suelo, 0, -2.2, 0);
    // Nubes gorditas
    const matNube = f.mat('#ffffff', { luz: 0.35, rugoso: 1 }), nubes = [];
    const nube = (x, y, z, k) => {
        const g = new T.Group();
        for (const [a, b, r] of [[0, 0, 1], [1, -0.15, 0.75], [-1, -0.12, 0.8], [0.45, 0.5, 0.7], [-0.5, 0.42, 0.6]]) { const m = new T.Mesh(f.bola(r, 16), matNube); m.position.set(a, b, 0); g.add(m); }
        poner(g, x, y, z, k); nubes.push(g);
    };
    [[-14, 9, -24, 1.6], [-3, 10.5, -30, 2], [9, 8.6, -22, 1.3], [19, 11, -30, 2.2], [-24, 7, -30, 1.8]].forEach(a => nube(...a));
    // Globo aerostático: un balón gigante con canasta
    const aero = new T.Group(), envoltura = f.crear('balon'); envoltura.scale.setScalar(1.7); envoltura.position.y = 2.4;
    aero.add(envoltura, pieza(f.caja(0.9, 0.6, 0.9), C.madera, [0, -0.35, 0]));
    for (const x of [-0.38, 0.38]) for (const z of [-0.38, 0.38]) aero.add(pieza(f.cil(0.03, 0.03, 1.1, 6), C.tinta, [x, 0.4, z], [], { borde: false }));
    poner(aero, 1.6, 5.4, -20, 0.8); flotar(aero, 0.5, 0.16, 0.12);
    // Globos de fiesta: se pueden reventar
    const globos = [];
    [[-7.2, 2.1, -8.6, C.coral], [-7.9, 2.9, -9, C.amarillo], [-6.6, 3, -9, C.celeste], [8.2, 2.4, -8.8, C.verde], [8.9, 3, -9, C.bermellon], [5.2, 3.6, -9, C.anil]].forEach(([x, y, z, c]) => {
        const g = poner(f.globo(c), x, y, z, 0.62); g.userData = { color: c, y, fuera: 0 }; globos.push(g); flotar(g, 0.18, 0.4);
    });

    // ------------------------------------------------------------ Confeti
    const N = 90, papel = new T.InstancedMesh(new T.PlaneGeometry(0.16, 0.1), new T.MeshBasicMaterial({ side: T.DoubleSide }), N), papeles = [];
    papel.frustumCulled = false; escena.add(papel);
    const aux = new T.Object3D(), tono = new T.Color(), COLORES = [C.rojo, C.amarillo, C.verde, C.celeste, C.coral, C.blanco];
    for (let i = 0; i < N; i++) { papeles.push({ t: 0, p: new T.Vector3(), v: new T.Vector3(), g: i }); papel.setColorAt(i, tono.set(COLORES[i % 6])); }
    function tronar(pos, cuantos = 26) {
        for (const q of papeles) {
            if (q.t > 0 || cuantos-- <= 0) continue;
            q.t = 1.6 + Math.random() * 0.8; q.p.copy(pos); q.v.set((Math.random() - 0.5) * 5, 2 + Math.random() * 4, (Math.random() - 0.5) * 4);
        }
    }

    // ------------------------------------------------------------ Tus jugadores
    const v = new T.Vector3();
    let vivos = [], firma = '', lista = [];
    const balon = f.crear('balon'); balon.scale.setScalar(0.24); balon.visible = false; escena.add(balon);
    const pase = { de: -1, a: -1, t: -2 };
    const rayo = new T.Raycaster(), punto = new T.Vector2();

    function armar() {
        for (const x of vivos) { x.j.liberar(); x.grupo.removeFromParent(); }
        vivos = lista.map((d, i) => {
            const cfg = p3d.conAspecto(p3d.configDesdeId(d.id, { uniforme: UNIFORMES[0], portero: d.portero, numero: d.dorsal || '' }), p3d.aspectoDe(d.categoria));
            const j = p3d.crearFutbolista(base, { ...cfg, cabeza: cfg.cabeza * 1.16, pose: 'relajado', expresion: d.herido ? 'seria' : cfg.expresion === 'seria' ? 'alegre' : cfg.expresion });
            const grupo = new T.Group(), color = COLOR_CAT[d.categoria] || COLOR_CAT.C, cuerpo = new T.Group();
            cuerpo.add(j.raiz);
            grupo.add(cuerpo, pieza(f.cil(0.62, 0.66, 0.05, 32), color, [0, 0.03, 0], [], { borde: false }));
            grupo.children[1].receiveShadow = true;
            const lugar = LUGARES[i] || LUGARES[1];
            grupo.position.set(lugar.x, 0, lugar.z); grupo.scale.setScalar(lugar.k);
            let corona = null;
            if (d.estrella) { corona = f.crear('corona'); corona.scale.setScalar(0.2); grupo.add(corona); }
            escena.add(grupo);
            return { j, grupo, cuerpo, corona, partes: p3d.articular(T, j), i, yaw: Math.atan2(-lugar.x, 12 - lugar.z) * 0.8, baile: d.portero ? 'guardia' : BAILES[i % BAILES.length], desde: -i * 1.3, brinco: 0 };
        });
        colocar();
        alListo();
    }
    /** Encuadra la portería y a los jugadores dentro del escenario, y pone el botón y la placa de cada quien. */
    function colocar() {
        const r = lienzo.getBoundingClientRect(), caja = escenario.getBoundingClientRect();
        if (!r.width || !caja.height) return;
        const foco = Math.min(caja.height * 2.85, caja.width * 1.39);
        camara.fov = 2 * Math.atan(r.height / 2 / foco) * 180 / Math.PI;
        camara.setViewOffset(r.width, r.height, r.width / 2 - (caja.left - r.left + caja.width / 2), r.height / 2 - (caja.top - r.top + caja.height * 0.5), r.width, r.height);
        camara.updateMatrixWorld();
        const enPantalla = (x, y, z) => { v.set(x, y, z).project(camara); return [(v.x + 1) / 2 * r.width + r.left - caja.left, (1 - v.y) / 2 * r.height + r.top - caja.top]; };
        vivos.forEach((x, i) => {
            const el = lista[i].el, { position: q, scale: k } = x.grupo;
            if (!el) return;
            const [px, pie] = enPantalla(q.x, 0, q.z), [, cabeza] = enPantalla(q.x, ALTO_JUGADOR * k.x, q.z), alto = pie - cabeza;
            Object.assign(el.style, { left: `${px - alto * 0.32}px`, top: `${cabeza}px`, width: `${alto * 0.64}px`, height: `${alto}px` });
        });
    }
    let ancho = 0, alto = 0;
    function ajustar() {
        const w = lienzo.clientWidth, h = lienzo.clientHeight;
        if (!w || !h || (w === ancho && h === alto)) return;
        ancho = w; alto = h;
        render.setPixelRatio(Math.min(devicePixelRatio || 1, alta ? 1.6 : 1));
        render.setSize(w, h, false);
        camara.aspect = w / h;
    }

    // ------------------------------------------------------------ Cada cuadro
    let t = 0;
    function avanzar(dt) {
        t += dt;
        for (const x of flotan) { x.o.position.y = x.y + Math.sin(t * ONDA * x.vel + x.fase) * x.amp; if (x.gira) x.o.rotation.y += dt * x.gira; }
        for (const [i, n] of nubes.entries()) { n.position.x += dt * (0.25 + i * 0.06); if (n.position.x > 34) n.position.x = -34; }
        for (const g of globos) if (g.userData.fuera > 0) { g.userData.fuera -= dt; if (g.userData.fuera <= 0) { g.visible = true; g.userData.nace = 0; } } else if (g.userData.nace < 1) { g.userData.nace = Math.min(1, g.userData.nace + dt * 2); g.scale.setScalar(0.62 * g.userData.nace); }
        vivos.forEach((x, i) => {
            if (!lista[i]?.portero && t - x.desde > 7) { x.desde = t; x.baile = BAILES[Math.floor(Math.random() * BAILES.length)]; }
            const p = poseBaile(lista[i]?.herido ? '' : x.baile, (t - x.desde) * (x.baile === 'molino' ? 0.7 : 0.95));
            if (x.brinco > 0) { x.brinco -= dt; p.y += Math.sin(Math.max(0, x.brinco) / 0.5 * Math.PI) * 0.7; }
            ponerPose(x.partes, x.cuerpo, p, { yBase: 0.05, yaw: x.yaw || 0 });
            if (x.corona) { x.corona.position.x = p.x; x.corona.position.y = ALTO_JUGADOR + 0.42 + p.y + Math.sin(t * 3) * 0.05; x.corona.rotation.y = t * 1.6; }
        });
        moverBalon(dt);
        let algo = false;
        papeles.forEach((q, i) => {
            if (q.t > 0) { algo = true; q.t -= dt; q.v.y -= 7 * dt; q.v.multiplyScalar(1 - dt * 0.9); q.p.addScaledVector(q.v, dt); aux.position.copy(q.p); aux.rotation.set(t * 5 + q.g, t * 3 + q.g, 0); aux.scale.setScalar(q.t > 0 ? 1 : 0); } else aux.scale.setScalar(0);
            aux.updateMatrix(); papel.setMatrixAt(i, aux.matrix);
        });
        if (algo || papel.userData.habia) papel.instanceMatrix.needsUpdate = true;
        papel.userData.habia = algo;
        // La cámara se mece un poco con el dedo o la inclinación (--px y --py los pone visual.js)
        const px = Number(document.documentElement.style.getPropertyValue('--px')) || 0;
        camara.position.x = px * 0.25; camara.updateMatrixWorld();
        for (const m of lamparas) m.emissiveIntensity = 0.7 + Math.sin(t * 3) * 0.3;
    }
    /** Se pasan el balón: uno lo patea, vuela y el otro brinca al recibirlo. */
    function moverBalon(dt) {
        if (vivos.length < 2) return;
        pase.t += dt;
        if (pase.t < 0) return;
        if (pase.de < 0) { pase.a = pase.a < 0 ? 0 : pase.a; pase.de = pase.a; do pase.a = Math.floor(Math.random() * vivos.length); while (pase.a === pase.de); vivos[pase.de].brinco = 0.5; pase.t = 0; balon.visible = true; }
        const a = vivos[pase.de]?.grupo, b = vivos[pase.a]?.grupo;
        if (!a || !b) { pase.de = -1; pase.a = 0; return; }
        const k = Math.min(1, pase.t / 1.5);
        balon.position.lerpVectors(a.position, b.position, k);
        balon.position.y = 0.5 + Math.sin(k * Math.PI) * 3.6 + (1 - Math.abs(k * 2 - 1)) * 0.4;
        balon.position.z += 0.5; balon.rotation.x += dt * 9; balon.rotation.z += dt * 4;
        if (k >= 1) { vivos[pase.a].brinco = 0.5; pase.de = -1; pase.t = -(0.6 + Math.random() * 1.2); }
    }
    const pintar = () => { render.render(escena, camara); };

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
        ajustar(); colocar();
        if (quieto) { avanzar(0.0001); pintar(); return; }
        if (!raf) { antes = performance.now(); raf = requestAnimationFrame(cuadro); }
    }
    const mide = new ResizeObserver(() => { if (seVe()) { ajustar(); colocar(); if (quieto) pintar(); } });
    mide.observe(lienzo); mide.observe(escenario);
    document.addEventListener('visibilitychange', andar);
    const vigia = new MutationObserver(andar); vigia.observe(pantalla, { attributes: true, attributeFilter: ['class'] });
    /** Tocar el fondo revienta globos. */
    const tocar = (e) => {
        if (e.target.closest('button, a, .gh-dock, .gh-top')) return;
        const r = lienzo.getBoundingClientRect();
        rayo.setFromCamera(punto.set((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2), camara);
        const g = globos.find(x => x.visible && rayo.intersectObject(x, true).length);
        if (!g) return;
        g.visible = false; g.userData.fuera = 4; tronar(g.position); sonar('boton');
        if (quieto) pintar();
    };
    pantalla.addEventListener('pointerdown', tocar);
    lienzo.addEventListener('webglcontextlost', (e) => { e.preventDefault(); if (muerto) return; destruir(); alCaer(); });
    /** Suelta todo (el teléfono quitó la tarjeta de video). */
    function destruir() {
        muerto = true; cancelAnimationFrame(raf); mide.disconnect(); vigia.disconnect();
        document.removeEventListener('visibilitychange', andar); pantalla.removeEventListener('pointerdown', tocar);
    }

    return {
        /** `nueva` = [{ id, portero, dorsal, categoria, estrella, herido, el }] (el = su botón). */
        jugadores(nueva) {
            lista = nueva;
            const s = nueva.map(d => `${d.id}|${d.portero}|${d.categoria}|${d.estrella}|${d.herido}`).join();
            ajustar();
            if (s !== firma) { firma = s; armar(); } else { colocar(); alListo(); }
            andar();
        },
        festejar() { vivos.forEach(x => { x.baile = 'brincos'; x.desde = t; }); tronar(new T.Vector3(0, 4, -1), 60); },
        /** Cuánto dibuja (para medir el rendimiento). */
        info: () => ({ ...render.info.render, ...render.info.memory }),
    };
}
