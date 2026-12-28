// Juego gacha: la portería del duelo en 3D (gacha/duelo.js). Un portero de verdad, el mismo modelo del partido, se
// carga hacia el lado de la pista, se lanza cuando eliges y el balón vuela a su esquina. Es solo el dibujo: los toques
// y las reglas siguen en duelo.js. Si no hay 3D o tarda, se queda el portero dibujado (SVG).
import { cargarTres } from '../tres.js';
import { construir, luces, COLOR as C } from '../objetos3d.js';
import { poseBaile, ponerPose } from '../poses3d.js';

const MITAD = 4.05, ALTO = 2.45;      // de la portería, en metros
export const X_LADO = Object.freeze([-2.75, 0, 2.75]);
/** Dónde termina el balón según la zona (0..2): las esquinas van arriba y el centro a media altura. */
export const destinoBalon = (zona) => ({ x: X_LADO[zona] ?? 0, y: zona === 1 ? 1.5 : 1.75, z: -0.35 });
/** Lugar del balón en el vuelo `k` (0 a 1): sale de enfrente, sube en curva y se hace chico al alejarse. */
export function vueloBalon(k, zona) {
    const d = destinoBalon(zona), e = 1 - (1 - k) ** 2;
    return { x: d.x * e, y: 0.3 + (d.y - 0.3) * e + Math.sin(k * Math.PI) * 0.35, z: 1.9 + (d.z - 1.9) * e };
}
/** Pose del portero: en guardia y cargado hacia `lado` (−1, 0, 1); con `k` > 0 se va lanzando (1 = estirado). */
export function posePortero(t, lado, k = 0) {
    const p = poseBaile('guardia', t), a = Math.min(1, Math.max(0, k)), e = 1 - (1 - a) ** 3;
    p.x = p.x * 0.18 * (1 - a) + lado * (0.7 + e * 1.35);
    p.ladeo = -lado * (0.26 + e * 0.98);
    if (!a) return p;
    const arriba = 2.3 * e;
    return {
        ...p, y: p.y * (1 - e) + (lado ? Math.sin(a * Math.PI * 0.8) * 0.55 : Math.sin(a * Math.PI) * 0.45),
        abreI: p.abreI + (arriba - p.abreI) * e, abreD: p.abreD + (arriba - p.abreD) * e, codoI: p.codoI * (1 - e), codoD: p.codoD * (1 - e),
        musloI: p.musloI * (1 - e), musloD: p.musloD * (1 - e) + e * 0.5, rodillaI: p.rodillaI * (1 - e), rodillaD: p.rodillaD * (1 - e) - e * 0.9,
    };
}

let listo = null;   // la escena se arma una vez por partido y se presta a cada duelo
export function prepararPorteria() {
    listo ??= armar().catch((e) => { console.warn('Duelo: se queda el portero dibujado', e); return null; });
    return listo;
}
/** Suelta el WebGL al terminar el partido. */
export function soltarPorteria() {
    const p = listo; listo = null;
    p?.then(e => e?.liberar());
}

async function armar() {
    const T = await cargarTres();
    if (!T) return null;
    const p3d = await import('../personaje3d.js'), base = await p3d.cargarBase();
    const lienzo = document.createElement('canvas');
    lienzo.className = 'duelo-3d'; lienzo.setAttribute('aria-hidden', 'true');
    const render = new T.WebGLRenderer({ canvas: lienzo, antialias: true });
    render.outputColorSpace = T.SRGBColorSpace;
    const escena = new T.Scene(), camara = new T.PerspectiveCamera(30, 2.4, 0.1, 60), f = construir(T);
    escena.background = new T.Color('#7fd6ff');
    luces(T, escena);
    // Pasto a franjas, red y postes de juguete
    for (let k = 0; k < 7; k++) {
        const m = new T.Mesh(new T.PlaneGeometry(30, 1.6), f.mat(k % 2 ? '#46d653' : '#37c247', { rugoso: 1 }));
        m.rotation.x = -Math.PI / 2; m.position.set(0, 0, -3 + k * 1.6); escena.add(m);
    }
    const barda = new T.Mesh(new T.PlaneGeometry(40, 3), f.mat(C.azul, { rugoso: 1 })); barda.position.set(0, 1.5, -3.8); escena.add(barda);
    const puntos = [];
    for (let x = -MITAD; x <= MITAD + 0.01; x += MITAD / 11) puntos.push(x, 0, -1.4, x, ALTO, -1.1);
    for (let y = 0.27; y <= ALTO; y += 0.27) puntos.push(-MITAD, y, -1.35, MITAD, y, -1.35);
    const lineas = new T.BufferGeometry(); lineas.setAttribute('position', new T.Float32BufferAttribute(puntos, 3));
    const red = new T.LineSegments(lineas, new T.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.7 }));
    escena.add(red);
    for (const s of [-1, 1]) escena.add(f.pieza(f.cil(0.09, 0.09, ALTO, 16), C.blanco, [s * MITAD, ALTO / 2, 0]));
    escena.add(f.pieza(f.cil(0.09, 0.09, MITAD * 2 + 0.18, 16), C.blanco, [0, ALTO, 0], [0, 0, Math.PI / 2]));
    const sombra = (r) => { const m = new T.Mesh(new T.CircleGeometry(r, 24), new T.MeshBasicMaterial({ color: '#14532d', transparent: true, opacity: 0.35 })); m.rotation.x = -Math.PI / 2; m.position.y = 0.02; escena.add(m); return m; };
    const sPortero = sombra(0.55), sBalon = sombra(0.24);
    const balon = f.crear('balon'); escena.add(balon);
    const cuerpo = new T.Group(); escena.add(cuerpo);
    let portero = null, quien = '', turno = 0;

    return {
        /**
         * Muestra el duelo en `caja`. `portero`: { id, uniforme, dorsal }. Regresa { elegir(zonaBalon, zonaPortero), quitar() }.
         */
        poner(caja, { tipo, pista, portero: datos = {} }) {
            const mio = ++turno, clave = JSON.stringify(datos);
            if (clave !== quien) {
                portero?.j.liberar(); portero?.j.raiz.removeFromParent();
                const cfg = p3d.configDesdeId(datos.id || 'portero', { uniforme: datos.uniforme || {}, portero: true, numero: datos.dorsal || '' });
                const j = p3d.crearFutbolista(base, { ...cfg, cabeza: cfg.cabeza * 1.16, pose: 'relajado', expresion: 'picara' });
                cuerpo.add(j.raiz); portero = { j, partes: p3d.articular(T, j) }; quien = clave;
            }
            caja.appendChild(lienzo); caja.classList.add('con-3d');
            const quieto = matchMedia('(prefers-reduced-motion: reduce)').matches;
            const t0 = performance.now();
            let tiro = 0, zonaBalon = pista, zonaPortero = tipo === 'tirar' ? pista : 1, ancho = 0, alto = 0;
            const paso = (t) => {
                if (mio !== turno || !lienzo.isConnected) return;
                requestAnimationFrame(paso);
                const w = caja.clientWidth, h = caja.clientHeight;
                if (w && h && (w !== ancho || h !== alto)) {
                    ancho = w; alto = h;
                    render.setPixelRatio(Math.min(2, devicePixelRatio || 1)); render.setSize(w, h, false);
                    camara.aspect = w / h; camara.position.set(0, 1.55, 9.4);
                    // Los tres botones miden un tercio cada uno: la portería llena todo el ancho
                    camara.fov = 2 * Math.atan(Math.max(MITAD * 1.06 / camara.aspect, 1.42) / 9.4) * 180 / Math.PI;
                    camara.lookAt(0, 1.18, 0); camara.updateProjectionMatrix();
                }
                const s = quieto ? 0 : (t - t0) / 1000, k = tiro ? Math.min(1, (t - tiro) / 340) : 0;
                const pose = posePortero(s * 1.5, zonaPortero - 1, k);
                ponerPose(portero.partes, cuerpo, pose, { escala: 1 });
                sPortero.position.x = pose.x;
                // Antes del tiro del rival, el balón se asoma hacia donde apunta
                const asoma = tipo === 'atajar' && !tiro ? (Math.sin(s * 6) * 0.5 + 0.5) * 0.16 : 0;
                const b = vueloBalon(tiro ? k : asoma, tiro ? zonaBalon : pista);
                balon.position.set(b.x, b.y, b.z); balon.scale.setScalar(0.26); balon.rotation.set(-s * 3 - k * 12, 0, s + k * 6);
                sBalon.position.set(b.x, 0.02, b.z);
                red.position.z = k > 0.9 ? -Math.sin(Math.min(1, (t - tiro - 306) / 160) * Math.PI) * 0.25 : 0;
                render.render(escena, camara);
            };
            requestAnimationFrame(paso);
            return {
                elegir(zb, zp) { zonaBalon = zb; zonaPortero = zp; tiro = performance.now(); },
                quitar() { if (mio === turno) { turno++; lienzo.remove(); } },
            };
        },
        liberar() { turno++; portero?.j.liberar(); lienzo.remove(); render.dispose(); render.forceContextLoss?.(); },
    };
}
