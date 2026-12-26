/**
 * Escena 3D de /estreno: las cinco canchas de noche. El balón vuela de una a otra según el desplazamiento y,
 * donde cae, se prenden las lámparas. El fútbol usa las maquetas de la portada (/modelos/cancha-*.glb); las de
 * pádel se arman aquí. No lee nada de Firestore.
 *
 * Batería: no dibuja con la pestaña oculta ni cuando otra sección tapa la escena, y si el teléfono va lento
 * baja la resolución. Con «reducir movimiento» la cámara pasa de una cancha a otra sin vuelo ni partículas.
 */
import { cargarTres } from '../juego/tres.js';
import { cargarModelo } from '../public-index/modelo3d.js';
import { crearLetrero, textoAjustado } from '../public-index/visor3d.js';
import { PLANO, TERRENO, armarComplejo } from './complejo.js';
import { limitar, mezclar, suave, avance, enTramo, parabola, distanciaPara, parpadeo } from './recorrido.js';

const FOV = 32, SUELO = -9;

/** Orden del recorrido. `az`/`el`: desde dónde se mira (horizontal; en vertical manda `azV`). */
const CANCHAS = [
    { id: 'rapido', tam: [104, 66], medio: [108, 62, 74], color: 0x22c55e, letrero: ['Cancha Verde', 'Fútbol rápido'], az: 0, azV: 0.42, el: 0.36 },
    { id: 'mini6', tam: [104, 68], medio: [68, 50, 104], color: 0xf0484c, letrero: ['Cancha Roja', '6 vs 6'], az: 0.72, azV: 0.5, el: 0.62 },
    { id: 'f7', tam: [112, 78], medio: [112, 50, 78], color: 0x3b82f6, letrero: ['Cancha Azul', '7 vs 7'], az: -0.36, azV: -0.55, el: 0.74 },
    { id: 'azul', tam: [70, 40], medio: [45, 22, 26], color: 0x38bdf8, piso: 0x0a5fd0, az: 0.45, azV: 0.7, el: 0.5 },
    { id: 'negra', tam: [70, 40], medio: [45, 22, 26], color: 0xd9f24b, piso: 0x1b2028, az: 0.5, azV: 0.75, el: 0.6 },
].map(c => ({ ...c, ...PLANO[c.id], y: 8 * (PLANO[c.id].escala - 1) }));
const PRIMERA_PADEL = 3;

export async function montarEscena(caja, { quieto = false, alPerder } = {}) {
    const T = await cargarTres();
    if (!T) return null;
    const render = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    let nitidez = Math.min(devicePixelRatio || 1, matchMedia('(pointer: coarse)').matches ? 1.5 : 1.75);
    render.setPixelRatio(nitidez);
    render.toneMapping = T.ACESFilmicToneMapping;
    render.toneMappingExposure = 1.15;
    caja.append(render.domElement);

    const NOCHE = new T.Color(0x05070a);
    const escena = new T.Scene();
    escena.background = NOCHE.clone();
    escena.fog = new T.Fog(NOCHE.clone(), 500, 1700);
    const camara = new T.PerspectiveCamera(FOV, 1, 2, 4000);
    const cielo = new T.HemisphereLight(0xdfe9ff, 0x2a3038, 1.35);
    const sol = new T.DirectionalLight(0xfff4dc, 2.1);
    sol.position.set(-140, 260, 190);
    escena.add(cielo, sol);

    /* ---------- Texturas dibujadas ---------- */
    const lienzo = (w, h, f) => {
        const c = document.createElement('canvas');
        c.width = w; c.height = h; f(c.getContext('2d'), w, h);
        const t = new T.CanvasTexture(c);
        t.colorSpace = T.SRGBColorSpace;
        return t;
    };
    const halo = lienzo(128, 128, (c) => {
        const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
        g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.18, 'rgba(255,255,255,.55)');
        g.addColorStop(0.5, 'rgba(255,255,255,.12)'); g.addColorStop(1, 'rgba(255,255,255,0)');
        c.fillStyle = g; c.fillRect(0, 0, 128, 128);
    });
    const reja = lienzo(64, 64, (c) => {
        c.strokeStyle = 'rgba(200,212,225,.85)'; c.lineWidth = 5;
        c.strokeRect(0, 0, 64, 64);
    });
    reja.wrapS = reja.wrapT = T.RepeatWrapping;

    const suelo = new T.Mesh(new T.PlaneGeometry(5000, 5000), new T.MeshStandardMaterial({ color: 0x080b10, roughness: 1 }));
    suelo.rotation.x = -Math.PI / 2;
    suelo.position.y = SUELO;
    escena.add(suelo);

    /* ---------- Cancha de pádel: 20 × 10 m a 6.5 unidades por metro ---------- */
    function armarPadel(piso, material) {
        const g = new T.Group();
        const caja3 = (rol, color, w, h, d, x, y, z) => {
            const m = new T.Mesh(new T.BoxGeometry(w, h, d), material(rol, new T.Color(color)));
            m.position.set(x, y, z);
            g.add(m);
            return m;
        };
        caja3('base', 0x24522b, 150, 6, 86, 0, -5, 0);
        caja3('floor', piso, 130, 2, 65, 0, -1, 0);
        const raya = (w, d, x, z) => caja3('line', 0xffffff, w, 0.3, d, x, 0.1, z);
        raya(1, 65, -45, 0); raya(1, 65, 45, 0); raya(90, 1, 0, 0);
        // Red
        const red = caja3('net', 0xc9d4e0, 0.5, 6, 65, 0, 3, 0);
        red.material.opacity = 0.45;
        caja3('line', 0xffffff, 0.9, 0.9, 65, 0, 6.2, 0);
        for (const z of [-33, 33]) caja3('mast', 0x39424e, 1.4, 7, 1.4, 0, 3.5, z);
        // Cristales del fondo y de las esquinas
        const cristal = (w, h, d, x, z) => {
            caja3('glass', 0xa9d8f2, w, h, d, x, h / 2, z);
            caja3('mast', 0x39424e, w > 1 ? w : 1, 0.8, d > 1 ? d : 1, x, h, z);
        };
        const poste = (x, z, h) => caja3('mast', 0x39424e, 1.3, h, 1.3, x, h / 2, z);
        for (const s of [-1, 1]) {
            cristal(0.4, 20, 65, s * 65, 0);
            for (const z of [-32.5, -16.2, 0, 16.2, 32.5]) poste(s * 65, z, 26);
            for (const l of [-1, 1]) {
                cristal(13, 20, 0.4, s * 58.5, l * 32.5);
                cristal(13, 13, 0.4, s * 45.5, l * 32.5);
                poste(s * 52, l * 32.5, 20); poste(s * 39, l * 32.5, 20); poste(s * 7, l * 32.5, 20);
            }
        }
        // Rejas: arriba del fondo y a los lados; en medio queda la puerta
        const malla = (w, h, x, y, z, giro) => {
            const t = reja.clone();
            t.repeat.set(w / 2.6, h / 2.6);
            const m = material('fence', new T.Color(0xffffff));
            m.map = t; m.transparent = true; m.opacity = 0.5; m.depthWrite = false; m.side = T.DoubleSide;
            const p = new T.Mesh(new T.PlaneGeometry(w, h), m);
            p.position.set(x, y, z); p.rotation.y = giro;
            g.add(p);
        };
        for (const s of [-1, 1]) {
            malla(65, 6, s * 65, 23, 0, Math.PI / 2);
            for (const l of [-1, 1]) malla(32, 20, s * 23, 10, l * 32.5, 0);
        }
        // Lámparas
        for (const x of [-40, 40]) for (const z of [-37, 37]) {
            caja3('mast', 0x39424e, 1.6, 44, 1.6, x, 20, z);
            caja3('lamp', 0xfff0c2, 9, 1.6, 4, x, 42, z * 0.94);
        }
        return g;
    }

    /* ---------- Montaje de cada cancha con su resplandor y sus haces ---------- */
    const haloMat = (color, op) => new T.SpriteMaterial({ map: halo, color, transparent: true, opacity: op, blending: T.AdditiveBlending, depthWrite: false, fog: false });
    const geoHaz = (() => {
        const g = new T.CylinderGeometry(3, 46, 1, 28, 1, true);
        const n = g.attributes.position.count, col = new Float32Array(n * 3);
        for (let i = 0; i < n; i++) col.fill(g.attributes.position.getY(i) > 0 ? 1 : 0, i * 3, i * 3 + 3);
        g.setAttribute('color', new T.BufferAttribute(col, 3));
        return g;
    })();

    const listas = CANCHAS.map(() => null);
    function preparar(i, grupo, materiales, pantalla) {
        const def = CANCHAS[i], raiz = new T.Group();
        raiz.position.set(def.x, def.y, def.z);
        raiz.rotation.y = def.giro;
        raiz.scale.setScalar(def.escala);
        raiz.add(grupo);
        escena.add(raiz);

        const color = new T.Color(def.color);
        const charco = new T.Mesh(new T.PlaneGeometry(def.tam[0] * 3.6, def.tam[1] * 4), new T.MeshBasicMaterial({ map: halo, color, transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false, fog: false }));
        charco.rotation.x = -Math.PI / 2;
        charco.position.y = -7.1;
        raiz.add(charco);

        const padel = i >= PRIMERA_PADEL;
        const lx = padel ? 40 : def.tam[0] - 2, lz = padel ? 35 : def.tam[1] - 4, ly = padel ? 41 : 55;
        const lamparas = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sz]) => {
            const desde = new T.Vector3(sx * lx, ly, sz * lz), hasta = new T.Vector3(sx * lx * 0.32, -2, sz * lz * 0.2);
            const foco = new T.Sprite(haloMat(0xfff0cc, 0));
            foco.position.copy(desde);
            foco.scale.setScalar(padel ? 34 : 54);
            const haz = new T.Mesh(geoHaz, new T.MeshBasicMaterial({ color: 0xffefcf, vertexColors: true, transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, fog: false }));
            const dir = desde.clone().sub(hasta);
            haz.position.copy(desde).add(hasta).multiplyScalar(0.5);
            haz.scale.set(padel ? 0.6 : 1, dir.length(), padel ? 0.6 : 1);
            haz.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), dir.normalize());
            raiz.add(foco, haz);
            return { foco, haz };
        });

        const onda = new T.Mesh(new T.RingGeometry(0.9, 1, 72), new T.MeshBasicMaterial({ color, transparent: true, opacity: 0, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide }));
        onda.rotation.x = -Math.PI / 2;
        onda.position.y = 1.5;
        raiz.add(onda);

        let letrero = null;
        if (pantalla) {
            letrero = crearLetrero(T, pantalla, { material: (map) => new T.MeshBasicMaterial({ map, toneMapped: false }) });
            const pintar = () => letrero.dibujar((c, w, h) => {
                c.fillStyle = '#0b0f14'; c.fillRect(0, 0, w, h);
                c.textAlign = 'center'; c.textBaseline = 'middle';
                c.fillStyle = '#fff'; textoAjustado(c, def.letrero[0].toUpperCase(), w / 2, h * 0.36, w * 0.88, { tam: h * 0.42 });
                c.fillStyle = '#fcd34d'; textoAjustado(c, def.letrero[1].toUpperCase(), w / 2, h * 0.75, w * 0.88, { tam: h * 0.34 });
            });
            pintar();
            document.fonts?.load("italic 900 40px 'Saira Condensed'").then(pintar).catch(() => {});
            grupo.add(letrero.malla);
        }
        listas[i] = { def, materiales, charco, lamparas, onda, letrero, prendida: false, desde: 0, luz: -1 };
    }
    const complejo = armarComplejo(T, SUELO);
    escena.add(complejo.grupo);

    const materialesDe = (lista) => (rol, color) => {
        const m = new T.MeshStandardMaterial({ color, roughness: rol === 'floor' ? 0.92 : 0.6 });
        if (rol === 'net' || rol === 'glass') { m.transparent = true; m.opacity = rol === 'net' ? 0.5 : 0.2; m.depthWrite = false; }
        if (rol === 'lamp') m.emissive.set(0xffe9ad);
        m.userData = { base: color.clone(), lampara: rol === 'lamp' };
        lista.push(m);
        return m;
    };
    const cargarFutbol = async (i) => {
        const mats = [];
        const { grupo, pantalla } = await cargarModelo(T, `cancha-${CANCHAS[i].id}`, materialesDe(mats));
        preparar(i, grupo, mats, pantalla);
    };
    for (let i = PRIMERA_PADEL; i < CANCHAS.length; i++) {
        const mats = [];
        preparar(i, armarPadel(CANCHAS[i].piso, materialesDe(mats)), mats);
    }
    await cargarFutbol(0);
    // Las otras dos llegan mientras se ve la entrada; si una falla, el recorrido sigue sin ella
    const resto = Promise.allSettled([cargarFutbol(1), cargarFutbol(2)]);

    /* ---------- Balón de fútbol y pelota de pádel ---------- */
    const balon = (() => {
        const g = new T.SphereGeometry(5, 72, 48), p = g.attributes.position, col = new Float32Array(p.count * 3);
        const f = (1 + Math.sqrt(5)) / 2, picos = [];
        for (const a of [-1, 1]) for (const b of [-f, f]) picos.push([0, a, b], [a, b, 0], [b, 0, a]);
        const v = new T.Vector3(), q = picos.map(x => new T.Vector3(...x).normalize());
        for (let i = 0; i < p.count; i++) {
            v.fromBufferAttribute(p, i).normalize();
            const c = Math.max(...q.map(k => k.dot(v))) > 0.945 ? 0.02 : 0.95;
            col.set([c, c, c], i * 3);
        }
        g.setAttribute('color', new T.BufferAttribute(col, 3));
        return new T.Mesh(g, new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.4 }));
    })();
    const pelota = new T.Group();
    {
        pelota.add(new T.Mesh(new T.SphereGeometry(3.1, 40, 28), new T.MeshStandardMaterial({ color: 0xcdea2a, roughness: 0.85, emissive: 0x5c6e08 })));
        const pts = [];
        for (let i = 0; i <= 90; i++) {
            const a = i / 90 * Math.PI * 2;
            pts.push(new T.Vector3(Math.cos(a) + 0.35 * Math.cos(3 * a), Math.sin(a) - 0.35 * Math.sin(3 * a), 1.2 * Math.sin(2 * a)).normalize().multiplyScalar(3.12));
        }
        pelota.add(new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts, true), 120, 0.17, 6, true), new T.MeshBasicMaterial({ color: 0xffffff })));
    }
    const brillo = new T.Sprite(haloMat(0xffffff, 0.5));
    brillo.scale.setScalar(34);
    escena.add(balon, pelota, brillo);

    const N_ESTELA = 34;
    const estela = Array.from({ length: N_ESTELA }, (_, k) => {
        const s = new T.Sprite(haloMat(0xffffff, 0));
        s.scale.setScalar(mezclar(16, 3, k / N_ESTELA));
        escena.add(s);
        return s;
    });

    /** Dónde va el balón en el avance [p]. Después de la última cancha sube y se pierde en el cielo. */
    const lugar = (p, v = new T.Vector3()) => {
        const i = Math.min(CANCHAS.length - 1, Math.floor(p)), t = p - i, a = CANCHAS[i], b = CANCHAS[i + 1];
        const r = p >= PRIMERA_PADEL - 0.5 ? 3.1 : 5;
        if (!b) return v.set(mezclar(a.x, TERRENO.x, t), a.y + r + t * t * 420, mezclar(a.z, TERRENO.z, t));
        const alto = 70 + Math.hypot(b.x - a.x, b.z - a.z) * 0.16;
        return v.set(mezclar(a.x, b.x, t), mezclar(a.y, b.y, t) + r + parabola(t, alto), mezclar(a.z, b.z, t));
    };

    /* ---------- Polvo en la luz y cohetes del final ---------- */
    const puntos = (n, tam, op) => {
        const g = new T.BufferGeometry();
        g.setAttribute('position', new T.BufferAttribute(new Float32Array(n * 3), 3));
        g.setAttribute('color', new T.BufferAttribute(new Float32Array(n * 3), 3));
        const m = new T.Points(g, new T.PointsMaterial({ size: tam, map: halo, vertexColors: true, transparent: true, opacity: op, blending: T.AdditiveBlending, depthWrite: false, fog: false }));
        m.frustumCulled = false;
        escena.add(m);
        return m;
    };
    const N_POLVO = quieto ? 0 : 260, polvo = puntos(Math.max(1, N_POLVO), 3.2, 0.5);
    {
        const p = polvo.geometry.attributes.position, c = polvo.geometry.attributes.color;
        for (let i = 0; i < N_POLVO; i++) {
            p.setXYZ(i, (Math.random() - 0.5) * 720, Math.random() * 110, (Math.random() - 0.5) * 540);
            const b = 0.3 + Math.random() * 0.7;
            c.setXYZ(i, b, b * 0.93, b * 0.78);
        }
    }
    const COHETES = 7, CHISPAS = 110, fuegos = puntos(COHETES * CHISPAS, 26, 1);
    fuegos.visible = false;
    const cohetes = Array.from({ length: COHETES }, (_, k) => ({ vida: 9, espera: k * 0.35, vel: new Float32Array(CHISPAS * 3), color: new T.Color() }));
    function lanzar(k) {
        const h = cohetes[k], def = CANCHAS[Math.floor(Math.random() * CANCHAS.length)], p = fuegos.geometry.attributes.position;
        const x = def.x + (Math.random() - 0.5) * 120, y = 120 + Math.random() * 90, z = def.z + (Math.random() - 0.5) * 90;
        h.vida = 0; h.espera = 0.3 + Math.random() * 1.5; h.color.set(def.color);
        for (let i = 0; i < CHISPAS; i++) {
            const a = Math.random() * Math.PI * 2, u = Math.random() * 2 - 1, r = Math.sqrt(1 - u * u), v = 105 + Math.random() * 45;
            h.vel.set([Math.cos(a) * r * v, u * v, Math.sin(a) * r * v], i * 3);
            p.setXYZ(k * CHISPAS + i, x, y, z);
        }
    }
    function moverFuegos(dt, activo) {
        const p = fuegos.geometry.attributes.position, c = fuegos.geometry.attributes.color;
        let alguno = false;
        cohetes.forEach((h, k) => {
            h.vida += dt;
            if (h.vida > 2 + h.espera && activo) lanzar(k);
            const b = Math.pow(limitar(1 - h.vida / 1.9), 1.6), freno = Math.exp(-1.5 * dt);
            if (b > 0) alguno = true;
            for (let i = 0; i < CHISPAS; i++) {
                const j = i * 3, n = k * CHISPAS + i;
                h.vel[j] *= freno; h.vel[j + 1] = h.vel[j + 1] * freno - 26 * dt; h.vel[j + 2] *= freno;
                p.setXYZ(n, p.getX(n) + h.vel[j] * dt, p.getY(n) + h.vel[j + 1] * dt, p.getZ(n) + h.vel[j + 2] * dt);
                const chispa = b * (0.7 + 0.3 * Math.sin(h.vida * 30 + i));
                c.setXYZ(n, (h.color.r + 0.15) * 2.4 * chispa, (h.color.g + 0.15) * 2.4 * chispa, (h.color.b + 0.15) * 2.4 * chispa);
            }
        });
        fuegos.visible = alguno;
        p.needsUpdate = c.needsUpdate = true;
    }

    /* ---------- Cámara ---------- */
    let ancho = 1, alto = 1, vertical = false;
    const pose = (i, h) => {
        const aspecto = ancho / alto, giro = (h - 0.5) * (quieto ? 0 : 0.22);
        if (i >= CANCHAS.length) {                                   // vista aérea de todo el complejo
            const az = giro, el = vertical ? 0.86 : 0.78;
            const d = distanciaPara(TERRENO.medio, { az, el, fov: FOV, aspecto, fx: 0.98, fy: vertical ? 0.6 : 0.58 });
            return armarPose(TERRENO.x, TERRENO.z, az, el, d, 0, vertical ? 0.15 : 0.18);
        }
        const c = CANCHAS[i], portada = i === 0;
        const az = (vertical ? c.azV : c.az) + giro, el = c.el;
        const d = distanciaPara(c.medio, { az, el, fov: FOV, aspecto, fx: vertical ? 1.02 : portada ? 0.74 : 0.6, fy: vertical ? 0.56 : portada ? 0.66 : 0.8 });
        return armarPose(c.x, c.z, az, el, d, vertical || portada ? 0 : -0.17, vertical ? 0.17 : portada ? 0.15 : 0);
    };
    const armarPose = (x, z, az, el, d, ox, oy) => ({
        ojo: new T.Vector3(x + Math.sin(az) * Math.cos(el) * d, 10 + Math.sin(el) * d, z + Math.cos(az) * Math.cos(el) * d),
        mira: new T.Vector3(x, 10, z), ox, oy,
    });
    const mira = new T.Vector3(), bola = new T.Vector3(), tinte = new T.Color(), aux = new T.Color();

    /* ---------- Un cuadro ---------- */
    let tramos = [{ ini: 0, fin: 1 }], yMeta = 0, y = 0, p = 0, reloj = 0, empezo = false, inicio = 0, abierta = 0;
    function dibujar(dt) {
        reloj += dt;
        y = quieto ? yMeta : y + (yMeta - y) * (1 - Math.exp(-16 * dt));
        p = avance(y, tramos);
        if (quieto) p = Math.round(p);
        const i = Math.floor(p), t = p - i, e = suave(t);
        const a = pose(i, tramos[i] ? enTramo(y, tramos[i]) : 0.5);
        if (t > 0) {
            const b = pose(i + 1, 0);
            a.ojo.lerp(b.ojo, e); a.ojo.y += Math.sin(Math.PI * t) * 46;
            a.mira.lerp(b.mira, e);
            a.ox = mezclar(a.ox, b.ox, e); a.oy = mezclar(a.oy, b.oy, e);
        }
        lugar(p, bola);
        mira.copy(a.mira).lerp(bola, i < CANCHAS.length - 1 ? Math.sin(Math.PI * t) * 0.6 : 0);
        camara.position.copy(a.ojo);
        camara.lookAt(mira);
        camara.setViewOffset(ancho, alto, a.ox * ancho, a.oy * alto, ancho, alto);

        // Balón: gira al volar; en reposo da botecitos
        const esPelota = p >= PRIMERA_PADEL - 0.5, bote = quieto || t > 0 ? 0 : Math.abs(Math.sin(reloj * 2.6)) * (esPelota ? 9 : 4);
        bola.y += bote;
        balon.visible = !esPelota; pelota.visible = esPelota && p < 4.95; brillo.visible = p < 4.95;
        for (const m of [balon, pelota]) { m.position.copy(bola); m.rotation.set(p * 14 + reloj * 0.5, p * 5, 0); }
        const crece = 1 + 0.7 * Math.sin(Math.PI * t);
        balon.scale.setScalar(crece); pelota.scale.setScalar(crece * 0.95);
        brillo.position.copy(bola);
        brillo.material.color.set(esPelota ? 0xd9f24b : 0xffffff);
        brillo.material.opacity = (0.16 + 0.5 * Math.sin(Math.PI * t)) * (empezo ? 1 : 0);
        estela.forEach((s, k) => {
            const q = p - (k + 1) * 0.011;
            const op = t > 0 && q > i && !quieto ? (1 - k / N_ESTELA) * 0.5 * Math.min(1, (1 - t) * 6) : 0;
            s.visible = op > 0;
            if (op) { lugar(q, s.position); s.material.opacity = op; s.material.color.copy(brillo.material.color); }
        });

        // Bodega: se abre al prender la verde, se cierra al irse y se abre otra vez para no tapar la azul y en la vista aérea
        const debeAbrir = empezo && (quieto || reloj - inicio > 1) ? Math.max(1 - limitar((p - 0.45) / 0.35), limitar((p - 4.45) / 0.4), limitar(2.2 - Math.abs(p - 2) * 3)) : 0;
        abierta = quieto ? debeAbrir : abierta + (debeAbrir - abierta) * (1 - Math.exp(-2.6 * dt));
        complejo.abrirBodega(debeAbrir === 1 && abierta > 0.985 ? 1 : debeAbrir === 0 && abierta < 0.01 ? 0 : abierta);
        complejo.verPared(Math.abs(p - 2) > 0.55);
        const aerea = limitar(p - (CANCHAS.length - 1));
        complejo.iluminar(0.13 + 0.5 * aerea);

        // Luces de cada cancha
        tinte.setRGB(0, 0, 0);
        listas.forEach((c, k) => {
            if (!c) return;
            const debe = empezo && p > k - 0.12;
            if (debe !== c.prendida) { c.prendida = debe; c.desde = reloj; }
            const pasa = reloj - c.desde;
            let suma = 0;
            c.lamparas.forEach((l, j) => {
                const b = quieto ? Number(c.prendida) : c.prendida ? parpadeo(pasa - j * 0.17) : Math.max(0, (l.b || 0) - dt * 3);
                l.b = b; suma += b;
                l.foco.visible = l.haz.visible = b > 0.01;
            });
            // La cancha que se está viendo manda: las demás bajan la luz para que el texto se lea; en la vista aérea, todas
            const foco = Math.max(limitar(1 - Math.abs(p - k)), limitar(p - (CANCHAS.length - 1)));
            const fuerza = 0.16 + 0.84 * foco, luz = suma / 4 * fuerza;
            for (const l of c.lamparas) { l.foco.material.opacity = l.b * 0.95 * fuerza; l.haz.material.opacity = l.b * 0.085 * fuerza; }
            if (luz !== c.luz) {
                c.luz = luz;
                for (const m of c.materiales) {
                    m.color.copy(m.userData.base).multiplyScalar(0.045 + 0.955 * luz);
                    if (m.userData.lampara) m.emissiveIntensity = 0.04 + luz * 2.8;
                }
                c.charco.material.opacity = luz * 0.36;
                c.letrero?.malla.material.color.setScalar(0.05 + 0.95 * luz);
            }
            const o = c.prendida && !quieto ? limitar(pasa / 1.3) : 1;
            c.onda.visible = o < 1;
            if (o < 1) { c.onda.scale.setScalar(8 + suave(o) * 190); c.onda.material.opacity = (1 - o) * 0.8; }
            const cerca = limitar(1 - Math.abs(p - k)) * luz;
            tinte.add(aux.set(c.def.color).multiplyScalar(cerca * 0.055));
        });
        escena.background.copy(NOCHE).add(tinte);
        escena.fog.color.copy(escena.background);
        const lejos = camara.position.distanceTo(mira);
        escena.fog.near = lejos * 1.15; escena.fog.far = lejos * 3.2;

        if (!quieto) {
            polvo.position.y = Math.sin(reloj * 0.2) * 8;
            polvo.rotation.y = reloj * 0.008;
            polvo.material.opacity = empezo ? 0.45 : 0;
            if (p > 4.6 || fuegos.visible) moverFuegos(dt, p > 4.85);
        }
        render.render(escena, camara);
    }

    /** Dibuja todo una vez, también lo escondido, para que la tarjeta lo tenga listo: si no, cada cancha da un tirón al aparecer. */
    function calentar() {
        const antes = [];
        escena.traverse(o => { antes.push([o, o.visible, o.frustumCulled]); o.visible = true; o.frustumCulled = false; });
        render.render(escena, camara);
        for (const [o, v, f] of antes) { o.visible = v; o.frustumCulled = f; }
        dibujar(0.001);
    }

    /* ---------- Ciclo ---------- */
    let vivo = true, tapada = false, id = 0, antes = 0, lentos = 0;
    const cuadro = (ahora) => {
        id = 0;
        if (!vivo || tapada || document.hidden) return;
        const real = (ahora - antes) / 1000;
        antes = ahora;
        dibujar(Math.min(0.05, Math.max(0.001, real)));
        // Más de 15 cuadros seguidos por debajo de ~35 por segundo: baja la resolución
        lentos = real > 0.028 && real < 0.5 ? lentos + 1 : Math.max(0, lentos - 2);
        if (lentos > 15 && nitidez > 0.8) { nitidez = Math.max(0.8, nitidez * 0.75); render.setPixelRatio(nitidez); render.setSize(ancho, alto, false); lentos = 0; }
        if (!quieto) seguir();
    };
    const seguir = () => { if (vivo && !id) id = requestAnimationFrame(cuadro); };
    const reanudar = () => { antes = performance.now(); seguir(); };
    const medir = () => {
        ancho = caja.clientWidth || 1; alto = caja.clientHeight || 1;
        vertical = ancho / alto < 0.95;
        render.setSize(ancho, alto, false);
        camara.aspect = ancho / alto;
        camara.updateProjectionMatrix();
        seguir();
    };
    new ResizeObserver(medir).observe(caja);
    document.addEventListener('visibilitychange', reanudar);
    render.domElement.addEventListener('webglcontextlost', () => { vivo = false; render.domElement.remove(); alPerder?.(); });
    medir();
    calentar();
    resto.then(() => { if (vivo) { calentar(); reanudar(); } });

    return {
        /** Prende la primera cancha: arranca la entrada. */
        empezar() { empezo = true; inicio = reloj; reanudar(); },
        ponerTramos(t) { tramos = t; seguir(); },
        desplazar(nueva) { yMeta = nueva; seguir(); },
        /** Otra sección tapa la escena por completo: no hay nada que dibujar. */
        tapar(si) { if (si !== tapada) { tapada = si; if (!si) reanudar(); } },
    };
}
