// Copa Cantera: estadio 3D (cancha con sus líneas y logo, paredes con publicidad, tribuna con
// público que brinca en los goles, techo con reflectores, porterías con red, muralla del súper,
// cielo y lluvia o nieve). Recibe la librería Three.js como parámetro.
import { ANCHO, LARGO, POSTE_IZQ, POSTE_DER, RADIO_AREA, ALTO_ARCO } from './cancha.js';
import { SUPER, MURALLA } from './superpoderes.js';
import { PALETAS } from './dibujo.js';
import { aMundo } from './vista3d.js';

const PX_METRO = 24;          // resolución de la textura de la cancha
const ORILLA = 4;             // metros de piso detrás de cada portería (hasta la pared)
const PIEL = ['#f1c27d', '#e0ac69', '#c68642', '#8d5524', '#ffdbac'];
const ROPA = ['#d22a2d', '#ffffff', '#facc15', '#2563eb', '#16a34a', '#ef4444', '#e5e7eb', '#111827', '#38bdf8', '#d22a2d'];
const CHARCOS = [[6, 9, 1.6], [22, 15, 1.2], [11, 30, 1.9], [25, 37, 1.4], [16, 22, 1.1], [4, 41, 1.3], [19, 5, 1.0]];
/** Estadio de fiesta: color oscuro de siempre → color de juguete. */
const COLOR_FIESTA = { '#151a24': '#8fe07a', '#1b1f2a': '#2f7bff', '#202634': '#ff4757', '#262d3d': '#2fc95a', '#232a39': '#ffd23f', '#2a3142': '#ffd23f' };
const PALETAS_FIESTA = {
    despejado: { cielo: ['#2a94ff', '#b9f0ff'], pasto: ['#48c944', '#5fdc50'], luces: 1 },
    lluvia: { cielo: ['#5a8fe0', '#b7d3ff'], pasto: ['#35b04a', '#45c257'], luces: 1 },
    nieve: { cielo: ['#7cc0ff', '#f1fbff'], pasto: ['#6fcf8a', '#86dd9c'], luces: 1 },
    atardecer: { cielo: ['#3a7bff', '#ffe9a6'], pasto: ['#58c73f', '#70d84c'], luces: 0.8 },
};
const LOGO = typeof Image !== 'undefined' ? Object.assign(new Image(), { src: '/icons/logo.svg' }) : {};

/** Generador de números fijo (para que el público y el pasto salgan igual siempre). */
function azarFijo(semilla) {
    let s = semilla;
    return () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
}

export function crearEstadio(T, escena, modelos, calidadAlta) {
    const raiz = new T.Group();
    escena.add(raiz);
    const mat = modelos.mat;
    const pos = (x, y, z = 0) => new T.Vector3(...aMundo(x, y, z));

    // ------------------------------------------------------------- Cancha (textura dibujada)
    const largoTex = LARGO + ORILLA * 2;
    const lienzo = document.createElement('canvas');
    lienzo.width = largoTex * PX_METRO; lienzo.height = ANCHO * PX_METRO;
    const texCancha = new T.CanvasTexture(lienzo);
    texCancha.colorSpace = T.SRGBColorSpace;
    let climaPintado = null;
    let deFiesta = false;     // de día y con colores de juguete (gacha)
    let pastoPropio = null;   // canchas azul y roja del gacha (cancha.js → CANCHAS)

    /** Pinta el pasto, las franjas, las líneas y el logo para el clima dado. */
    function pintarCancha(clima) {
        climaPintado = clima;
        const pal = (deFiesta ? PALETAS_FIESTA : PALETAS)[clima] || PALETAS.despejado;
        const t = lienzo.getContext('2d');
        const W = lienzo.width, H = lienzo.height, m = PX_METRO;
        // En la textura: u (horizontal) = LARGO - y + ORILLA (como se ve en pantalla), v = x
        const U = (y) => (LARGO - y + ORILLA) * m, V = (x) => x * m;
        const colorPasto = pastoPropio || pal.pasto;
        t.fillStyle = colorPasto[0]; t.fillRect(0, 0, W, H);
        for (let i = 0; i < 12; i += 2) {
            t.fillStyle = colorPasto[1];
            const y0 = i * LARGO / 12, y1 = (i + 1) * LARGO / 12;
            t.fillRect(U(y1), 0, U(y0) - U(y1), H);
        }
        for (let i = 0; i < 6; i += 2) { t.fillStyle = 'rgba(255,255,255,.035)'; t.fillRect(0, V(i * ANCHO / 6), W, V(ANCHO / 6)); }
        // Ruido del pasto
        const rnd = azarFijo(11);
        for (let n = 0; n < 9000; n++) {
            t.fillStyle = rnd() < 0.5 ? 'rgba(0,0,0,.06)' : 'rgba(255,255,255,.04)';
            t.fillRect(rnd() * W, rnd() * H, 2, 2 + rnd() * 3);
        }
        if (clima === 'nieve') {
            t.fillStyle = 'rgba(241,245,249,.5)'; t.fillRect(0, 0, W, H);
            for (let n = 0; n < 900; n++) {
                t.fillStyle = rnd() < 0.7 ? 'rgba(255,255,255,.35)' : 'rgba(34,90,40,.25)';
                t.beginPath(); t.ellipse(rnd() * W, rnd() * H, 2 + rnd() * 10, 2 + rnd() * 6, rnd() * 3, 0, Math.PI * 2); t.fill();
            }
            for (const [x, y, r] of [[ANCHO / 2, LARGO / 2, 6], [ANCHO / 2, 4, 4.5], [ANCHO / 2, LARGO - 4, 4.5]]) {
                const g = t.createRadialGradient(U(y), V(x), 0, U(y), V(x), r * m);
                g.addColorStop(0, 'rgba(43,138,55,.5)'); g.addColorStop(1, 'rgba(43,138,55,0)');
                t.fillStyle = g; t.fillRect(U(y) - r * m, V(x) - r * m, r * m * 2, r * m * 2);
            }
        }
        if (clima === 'lluvia') {
            for (const [x, y, r] of CHARCOS) {
                t.fillStyle = 'rgba(30,41,59,.4)';
                t.beginPath(); t.ellipse(U(y), V(x), r * m, r * m * 0.7, 0, 0, Math.PI * 2); t.fill();
                t.fillStyle = 'rgba(255,250,220,.18)';
                t.beginPath(); t.ellipse(U(y) - r * m * 0.2, V(x) - r * m * 0.25, r * m * 0.45, r * m * 0.15, 0, 0, Math.PI * 2); t.fill();
            }
        }
        // Logo en el círculo central
        if (LOGO.complete && LOGO.naturalWidth) {
            t.globalAlpha = 0.16;
            t.drawImage(LOGO, U(LARGO / 2) - 3.2 * m, V(ANCHO / 2) - 3.2 * m, 6.4 * m, 6.4 * m);
            t.globalAlpha = 1;
        }
        // Líneas de cal
        t.strokeStyle = clima === 'nieve' ? 'rgba(147,197,253,.95)' : 'rgba(255,255,255,.92)';
        t.lineWidth = 0.12 * m;
        t.strokeRect(U(LARGO), V(0) + t.lineWidth / 2, U(0) - U(LARGO), V(ANCHO) - t.lineWidth);
        t.beginPath(); t.moveTo(U(LARGO / 2), 0); t.lineTo(U(LARGO / 2), H); t.stroke();
        t.beginPath(); t.arc(U(LARGO / 2), V(ANCHO / 2), 4 * m, 0, Math.PI * 2); t.stroke();
        t.beginPath(); t.arc(U(0), V(ANCHO / 2), RADIO_AREA * m, Math.PI / 2, Math.PI * 1.5); t.stroke();
        t.beginPath(); t.arc(U(LARGO), V(ANCHO / 2), RADIO_AREA * m, -Math.PI / 2, Math.PI / 2); t.stroke();
        t.fillStyle = t.strokeStyle;
        for (const y of [LARGO / 2, 5, LARGO - 5]) { t.beginPath(); t.arc(U(y), V(ANCHO / 2), 0.16 * m, 0, Math.PI * 2); t.fill(); }
        texCancha.needsUpdate = true;
    }
    if (LOGO.addEventListener) LOGO.addEventListener('load', () => climaPintado && pintarCancha(climaPintado));

    const cancha = new T.Mesh(new T.PlaneGeometry(largoTex, ANCHO), new T.MeshLambertMaterial({ map: texCancha }));
    cancha.rotation.x = -Math.PI / 2;
    cancha.receiveShadow = true;
    raiz.add(cancha);
    // Piso de afuera (pasillos), más oscuro
    const afuera = new T.Mesh(new T.PlaneGeometry(200, 200), mat('#151a24'));
    afuera.rotation.x = -Math.PI / 2;
    afuera.position.y = -0.02;
    afuera.receiveShadow = true;
    raiz.add(afuera);

    // ------------------------------------------------------------- Paredes con publicidad
    const texAnuncios = (() => {
        const c = document.createElement('canvas');
        c.width = 2048; c.height = 64;
        const t = c.getContext('2d');
        for (let n = 0; n < 8; n++) {
            t.fillStyle = n % 2 ? '#d22a2d' : '#facc15';
            t.fillRect(n * 256 + 6, 6, 244, 52);
            t.fillStyle = n % 2 ? '#ffffff' : '#111111';
            t.font = "italic 900 34px 'Saira Condensed', Saira, sans-serif";
            t.textAlign = 'center'; t.textBaseline = 'middle';
            t.fillText(n % 2 ? 'CANTERA INDOOR' : 'COPA CANTERA', n * 256 + 128, 34);
        }
        const tex = new T.CanvasTexture(c);
        tex.colorSpace = T.SRGBColorSpace;
        tex.wrapS = T.RepeatWrapping;
        return tex;
    })();
    function pared(x0, y0, x1, y1, alto, opaca = true) {
        const largo = Math.hypot(x1 - x0, y1 - y0);
        const g = new T.Group();
        const caja = new T.Mesh(new T.BoxGeometry(largo, alto, 0.2),
            opaca ? mat('#1b1f2a') : new T.MeshLambertMaterial({ color: '#141822', transparent: true, opacity: 0.55 }));
        caja.position.y = alto / 2;
        caja.receiveShadow = true;
        g.add(caja);
        const borde = new T.Mesh(new T.BoxGeometry(largo, 0.06, 0.24), mat('#d22a2d'));
        borde.position.y = alto;
        g.add(borde);
        if (opaca) {
            const tex = texAnuncios.clone();
            tex.repeat.set(largo / 64, 1);
            tex.needsUpdate = true;
            const anuncio = new T.Mesh(new T.PlaneGeometry(largo, alto * 0.62), new T.MeshBasicMaterial({ map: tex }));
            anuncio.position.set(0, alto * 0.5, 0.105);
            g.add(anuncio);
        }
        const a = pos(x0, y0), b = pos(x1, y1);
        g.position.set((a.x + b.x) / 2, 0, (a.z + b.z) / 2);
        g.rotation.y = -Math.atan2(b.z - a.z, b.x - a.x);
        raiz.add(g);
        return g;
    }
    pared(-0.1, LARGO + ORILLA, -0.1, -ORILLA, 1.2);                 // fondo (de cara a la cámara)
    pared(ANCHO + 0.1, -ORILLA, ANCHO + 0.1, LARGO + ORILLA, 0.7, false); // la de enfrente, translúcida
    pared(ANCHO, LARGO + ORILLA, 0, LARGO + ORILLA, 1.2);            // detrás de la portería izquierda
    pared(0, -ORILLA, ANCHO, -ORILLA, 1.2);                          // detrás de la portería derecha

    // ------------------------------------------------------------- Tribuna, techo y reflectores
    const gradas = new T.Group();
    raiz.add(gradas);
    for (let fila = 0; fila < 5; fila++) {
        const x = -1.2 - fila * 0.9, z = 1.25 + fila * 0.62;
        const escalon = new T.Mesh(new T.BoxGeometry(LARGO + 16, z, 0.9), mat(fila % 2 ? '#202634' : '#262d3d'));
        const c = pos(x - 0.45, LARGO / 2);
        escalon.position.set(c.x, z / 2, c.z);
        escalon.receiveShadow = true;
        gradas.add(escalon);
    }
    // Gradas detrás de cada portería (más bajitas)
    for (const lado of [-1, 1]) {
        for (let fila = 0; fila < 3; fila++) {
            const z = 1.25 + fila * 0.62;
            const escalon = new T.Mesh(new T.BoxGeometry(0.9, z, ANCHO + 4), mat(fila % 2 ? '#202634' : '#262d3d'));
            escalon.position.set(lado * (LARGO / 2 + ORILLA + 0.8 + fila * 0.9), z / 2, 0);
            gradas.add(escalon);
        }
    }
    const techo = new T.Mesh(new T.BoxGeometry(LARGO + 20, 0.5, 6.4), mat('#0b0e15'));
    const ct = pos(-3.8, LARGO / 2);
    techo.position.set(ct.x, 7.65, ct.z);
    raiz.add(techo);
    const bordeTecho = new T.Mesh(new T.BoxGeometry(LARGO + 20, 0.08, 0.1), mat('#d22a2d'));
    bordeTecho.position.set(ct.x, 7.38, pos(-0.6, 0).z);
    raiz.add(bordeTecho);
    const columnas = [];
    for (let u = -8; u <= LARGO + 8; u += 14) {
        const col = new T.Mesh(new T.CylinderGeometry(0.12, 0.14, 7.4, 8), mat('#232a39'));
        const c = pos(-1.0, u);
        col.position.set(c.x, 3.7, c.z);
        raiz.add(col);
        columnas.push(col);
    }
    // Reflectores: caja con focos que brillan y un halo
    const texHalo = (() => {
        const c = document.createElement('canvas');
        c.width = c.height = 128;
        const t = c.getContext('2d');
        const g = t.createRadialGradient(64, 64, 0, 64, 64, 64);
        g.addColorStop(0, 'rgba(255,250,220,.9)'); g.addColorStop(0.2, 'rgba(255,250,220,.35)'); g.addColorStop(1, 'rgba(255,250,220,0)');
        t.fillStyle = g; t.fillRect(0, 0, 128, 128);
        return new T.CanvasTexture(c);
    })();
    const halos = [], deTecho = [];
    for (const u of [-4, LARGO / 2, LARGO + 4]) {
        const c = pos(-1.4, u, 7.1);
        const caja = new T.Mesh(new T.BoxGeometry(1.6, 0.55, 0.3), mat('#2a3142'));
        caja.position.copy(c);
        raiz.add(caja);
        const focos = new T.Mesh(new T.BoxGeometry(1.4, 0.38, 0.02), new T.MeshBasicMaterial({ color: '#fffbe6' }));
        focos.position.set(c.x, c.y, c.z + 0.16);
        raiz.add(focos);
        deTecho.push(caja, focos);
        const halo = new T.Sprite(new T.SpriteMaterial({ map: texHalo, transparent: true, depthWrite: false, blending: T.AdditiveBlending }));
        halo.position.set(c.x, c.y, c.z + 0.3);
        halo.scale.setScalar(9);
        raiz.add(halo);
        halos.push(halo);
    }

    // ------------------------------------------------------------- Público (instancias)
    const gente = [];
    const rnd = azarFijo(7);
    for (let fila = 0; fila < 5; fila++) {
        for (let u = -6; u < LARGO + 6; u += 0.62) {
            if (rnd() < 0.12) continue;
            const c = pos(-1.6 - fila * 0.9, u + rnd() * 0.3, 1.25 + fila * 0.62);
            gente.push({ x: c.x, y: c.y, z: c.z, fase: rnd() * Math.PI * 2, ropa: ROPA[Math.floor(rnd() * ROPA.length)], piel: PIEL[Math.floor(rnd() * PIEL.length)], giro: 0 });
        }
    }
    for (const lado of [-1, 1]) {
        for (let fila = 0; fila < 3; fila++) {
            for (let x = -1; x < ANCHO + 1; x += 0.62) {
                if (rnd() < 0.2) continue;
                gente.push({
                    x: lado * (LARGO / 2 + ORILLA + 0.8 + fila * 0.9), y: 1.25 + fila * 0.62, z: x - ANCHO / 2,
                    fase: rnd() * Math.PI * 2, ropa: ROPA[Math.floor(rnd() * ROPA.length)], piel: PIEL[Math.floor(rnd() * PIEL.length)], giro: -lado * Math.PI / 2,
                });
            }
        }
    }
    const cuerpos = new T.InstancedMesh(new T.BoxGeometry(0.34, 0.45, 0.24), new T.MeshLambertMaterial(), gente.length);
    const cabezas = new T.InstancedMesh(new T.SphereGeometry(0.13, 8, 6), new T.MeshLambertMaterial(), gente.length);
    const color = new T.Color();
    gente.forEach((p, i) => {
        cuerpos.setColorAt(i, color.set(p.ropa));
        cabezas.setColorAt(i, color.set(p.piel));
    });
    raiz.add(cuerpos, cabezas);
    const auxiliar = new T.Object3D();
    function moverPublico(reloj, euforia) {
        const brinco = Math.min(1, euforia);
        gente.forEach((p, i) => {
            const salto = brinco * Math.max(0, Math.sin(reloj * 9 + p.fase)) * 0.35 + Math.sin(reloj * 1.6 + p.fase) * 0.02;
            auxiliar.position.set(p.x, p.y + 0.23 + salto, p.z);
            auxiliar.rotation.set(0, p.giro, 0);
            auxiliar.updateMatrix();
            cuerpos.setMatrixAt(i, auxiliar.matrix);
            auxiliar.position.y += 0.33;
            auxiliar.updateMatrix();
            cabezas.setMatrixAt(i, auxiliar.matrix);
        });
        cuerpos.instanceMatrix.needsUpdate = true;
        cabezas.instanceMatrix.needsUpdate = true;
    }
    moverPublico(0, 0);

    // ------------------------------------------------------------- Porterías con red
    const matRed = new T.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.5 });
    const matTela = new T.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.08, side: T.DoubleSide, depthWrite: false });
    function porteria(yLinea, afuera) {
        const g = new T.Group();
        const fondo = 1.6, altoFondo = ALTO_ARCO * 0.8;
        const blanco = mat('#f1f5f9');
        const poste = new T.CylinderGeometry(0.06, 0.06, ALTO_ARCO, 10);
        for (const x of [POSTE_IZQ, POSTE_DER]) {
            const m = new T.Mesh(poste, blanco);
            const c = pos(x, yLinea, ALTO_ARCO / 2);
            m.position.copy(c);
            m.castShadow = true;
            g.add(m);
        }
        const travesano = new T.Mesh(new T.CylinderGeometry(0.06, 0.06, POSTE_DER - POSTE_IZQ + 0.12, 10), blanco);
        travesano.rotation.x = Math.PI / 2;
        travesano.position.copy(pos(ANCHO / 2, yLinea, ALTO_ARCO));
        travesano.castShadow = true;
        g.add(travesano);
        // La red: se infla hacia afuera después de un gol (escala desde la línea de gol)
        const red = new T.Group();
        red.position.copy(pos(ANCHO / 2, yLinea));
        g.add(red);
        const hx = -afuera;   // en X del mundo, hacia afuera de la cancha (y crece hacia X negativa)
        const lineas = [];
        const ancho = POSTE_DER - POSTE_IZQ;
        const z0 = -ancho / 2, z1 = ancho / 2;
        for (let i = 0; i <= 14; i++) {
            const z = z0 + ancho * i / 14;
            lineas.push(hx * fondo, 0, z, hx * fondo, altoFondo, z, hx * fondo, altoFondo, z, 0, ALTO_ARCO, z);
        }
        for (let h = 0; h <= 7; h++) {
            const y = altoFondo * h / 7;
            lineas.push(hx * fondo, y, z0, hx * fondo, y, z1);
            for (const z of [z0, z1]) lineas.push(0, Math.min(ALTO_ARCO, y * 1.25), z, hx * fondo, y, z);
        }
        for (let i = 1; i < 4; i++) {
            const f = i / 4, alto = ALTO_ARCO * (1 - 0.2 * f);
            for (const z of [z0, z1]) lineas.push(hx * fondo * f, 0, z, hx * fondo * f, alto, z);
            lineas.push(hx * fondo * f, alto, z0, hx * fondo * f, alto, z1);
        }
        const geoRed = new T.BufferGeometry();
        geoRed.setAttribute('position', new T.Float32BufferAttribute(lineas, 3));
        red.add(new T.LineSegments(geoRed, matRed));
        // Tela casi transparente (fondo, techo y lados) para que se vea "llena"
        const tela = (puntos) => {
            const gt = new T.BufferGeometry();
            gt.setAttribute('position', new T.Float32BufferAttribute(puntos, 3));
            gt.setIndex([0, 1, 2, 0, 2, 3]);
            red.add(new T.Mesh(gt, matTela));
        };
        tela([hx * fondo, 0, z0, hx * fondo, 0, z1, hx * fondo, altoFondo, z1, hx * fondo, altoFondo, z0]);
        tela([0, ALTO_ARCO, z0, 0, ALTO_ARCO, z1, hx * fondo, altoFondo, z1, hx * fondo, altoFondo, z0]);
        for (const z of [z0, z1]) tela([0, 0, z, 0, ALTO_ARCO, z, hx * fondo, altoFondo, z, hx * fondo, 0, z]);
        // Postes de atrás
        for (const z of [z0, z1]) {
            const m = new T.Mesh(new T.CylinderGeometry(0.03, 0.03, altoFondo, 6), mat('#cbd5e1'));
            m.position.set(hx * fondo, altoFondo / 2, z);
            red.add(m);
        }
        raiz.add(g);
        return { g, red, yLinea };
    }
    const porterias = [porteria(0, -1), porteria(LARGO, 1)];

    // ------------------------------------------------------------- Muralla (súper)
    function muralla(eq) {
        const g = new T.Group();
        const y = eq === 0 ? LARGO - MURALLA.distancia : MURALLA.distancia;
        const x0 = POSTE_IZQ - MURALLA.margen, x1 = POSTE_DER + MURALLA.margen;
        const filas = 4, cols = 7, ancho = (x1 - x0) / cols, alto = MURALLA.alto / filas;
        const ladrillo = new T.BoxGeometry(0.35, alto * 0.92, ancho * 0.94);
        for (let f = 0; f < filas; f++) {
            for (let c = 0; c < cols; c++) {
                const m = new T.Mesh(ladrillo, mat((f + c) % 3 ? '#a8a29e' : '#78716c'));
                const p = pos(x0 + ancho * (c + 0.5 + (f % 2 ? -0.25 : 0)), y, alto * (f + 0.5));
                m.position.copy(p);
                m.castShadow = true;
                g.add(m);
            }
        }
        g.visible = false;
        raiz.add(g);
        return g;
    }
    const murallas = [muralla(0), muralla(1)];

    // ------------------------------------------------------------- Cielo, estrellas y sol
    const lienzoCielo = document.createElement('canvas');
    lienzoCielo.width = 4; lienzoCielo.height = 256;
    const texCielo = new T.CanvasTexture(lienzoCielo);
    texCielo.colorSpace = T.SRGBColorSpace;
    escena.background = texCielo;
    const estrellas = (() => {
        const p = [];
        const r = azarFijo(3);
        for (let n = 0; n < 160; n++) p.push(-70 + r() * 140, 9 + r() * 16, -40 - r() * 10);
        const g = new T.BufferGeometry();
        g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
        return new T.Points(g, new T.PointsMaterial({ color: '#ffffff', size: 1.6, sizeAttenuation: false, transparent: true, opacity: 0.55 }));
    })();
    raiz.add(estrellas);
    const sol = new T.Sprite(new T.SpriteMaterial({ map: texHalo, color: '#ffb36b', transparent: true, depthWrite: false, blending: T.AdditiveBlending }));
    sol.position.set(26, 8, -46);
    sol.scale.setScalar(34);
    raiz.add(sol);

    // ------------------------------------------------------------- Luces
    const hemi = new T.HemisphereLight('#dbe7ff', '#1d3b22', 1.1);
    escena.add(hemi);
    // Reflectores del techo un poco a la derecha: la sombra cae en diagonal hacia la cámara
    const DESFASE_LUZ = 9;
    const luz = new T.DirectionalLight('#fff8e7', 2.2);
    luz.position.set(DESFASE_LUZ, 20, -13);
    luz.castShadow = true;
    luz.shadow.mapSize.set(1024, 1024);
    Object.assign(luz.shadow.camera, { left: -20, right: 20, top: 18, bottom: -18, near: 1, far: 70 });
    luz.shadow.bias = -0.0008;
    escena.add(luz, luz.target);

    // ------------------------------------------------------------- Lluvia y nieve
    const CAJA = { ancho: 44, alto: 16, fondo: 34 };
    const gotas = (() => {
        const n = 500, p = new Float32Array(n * 6), r = azarFijo(5);
        for (let i = 0; i < n; i++) {
            const x = (r() - 0.5) * CAJA.ancho, y = r() * CAJA.alto, z = (r() - 0.5) * CAJA.fondo;
            p.set([x, y, z, x + 0.12, y + 0.7, z], i * 6);
        }
        const g = new T.BufferGeometry();
        g.setAttribute('position', new T.BufferAttribute(p, 3));
        const m = new T.LineSegments(g, new T.LineBasicMaterial({ color: '#cbd5e1', transparent: true, opacity: 0.4 }));
        m.frustumCulled = false;
        return m;
    })();
    const copos = (() => {
        const n = 700, p = new Float32Array(n * 3), r = azarFijo(9);
        for (let i = 0; i < n; i++) p.set([(r() - 0.5) * CAJA.ancho, r() * CAJA.alto, (r() - 0.5) * CAJA.fondo], i * 3);
        const g = new T.BufferGeometry();
        g.setAttribute('position', new T.BufferAttribute(p, 3));
        const m = new T.Points(g, new T.PointsMaterial({ color: '#ffffff', size: 0.17, transparent: true, opacity: 0.85 }));
        m.frustumCulled = false;
        return m;
    })();
    raiz.add(gotas, copos);

    function precipitar(dt, centroX, reloj, alta) {
        gotas.position.x = copos.position.x = centroX;
        if (gotas.visible) {
            const a = gotas.geometry.attributes.position;
            const n = alta ? a.count / 2 : Math.floor(a.count / 6);
            gotas.geometry.setDrawRange(0, n * 2);
            for (let i = 0; i < n; i++) {
                let y = a.getY(i * 2) - 24 * dt;
                let x = a.getX(i * 2) - 5 * dt;
                if (y < 0) { y += CAJA.alto; x = (Math.random() - 0.5) * CAJA.ancho; }
                a.setXYZ(i * 2, x, y, a.getZ(i * 2));
                a.setXYZ(i * 2 + 1, x + 0.12, y + 0.7, a.getZ(i * 2));
            }
            a.needsUpdate = true;
        }
        if (copos.visible) {
            const a = copos.geometry.attributes.position;
            const n = alta ? a.count : Math.floor(a.count / 3);
            copos.geometry.setDrawRange(0, n);
            for (let i = 0; i < n; i++) {
                let y = a.getY(i) - (1.2 + (i % 7) * 0.2) * dt;
                const x = a.getX(i) + Math.sin(reloj * 1.5 + i) * 0.6 * dt;
                if (y < 0) y += CAJA.alto;
                a.setXYZ(i, x, y, a.getZ(i));
            }
            a.needsUpdate = true;
        }
    }

    /** Colores propios del pasto (canchas azul y roja del gacha); null = los del clima. */
    function pasto(colores = null) {
        if (String(colores) === String(pastoPropio)) return;
        pastoPropio = colores;
        if (climaPintado) pintarCancha(climaPintado);
    }

    /**
     * Estadio de fiesta (juego gacha): de día y con colores de juguete. Cambia los materiales oscuros por vivos,
     * quita el techo y pone nubes, globos y objetos gigantes detrás de la tribuna. `f` = construir(T) de objetos3d.js.
     */
    const decorado = [];
    function fiesta(f) {
        if (deFiesta) return;
        deFiesta = true;
        const cambio = new Map(Object.entries(COLOR_FIESTA).map(([a, b]) => [mat(a), mat(b)]));
        raiz.traverse(o => { if (o.isMesh && cambio.has(o.material)) o.material = cambio.get(o.material); });
        techo.visible = bordeTecho.visible = false;
        for (const o of [...deTecho, ...columnas, ...halos]) o.visible = false;
        const poner = (o, x, y, z, k, giro = 0) => { o.position.set(x, y, z); o.scale.setScalar(k); o.traverse(m => { m.castShadow = false; }); raiz.add(o); decorado.push({ o, y, giro, fase: x }); };
        const nube = () => { const g = new T.Group(); for (const [a, b, r] of [[0, 0, 1], [1, -0.15, 0.75], [-1, -0.12, 0.8], [0.4, 0.5, 0.7]]) { const m = new T.Mesh(f.bola(r, 14), f.mat('#ffffff', { luz: 0.4, rugoso: 1 })); m.position.set(a, b, 0); g.add(m); } return g; };
        for (const [x, y, k] of [[-22, 11.5, 1.7], [-7, 13, 2.2], [9, 11.8, 1.6], [24, 13, 2.1]]) poner(nube(), x, y, -24, k);
        const z = -ANCHO / 2 - 8;
        poner(f.crear('trofeo'), -11, 6.6, z, 1.7, 0.5); poner(f.crear('balon'), 0, 6.9, z, 1.5, 0.6); poner(f.crear('estrella'), 11, 6.6, z, 1.5, 0.5);
        ['#ff4b55', '#ffd23f', '#3fc6ff', '#3ddc62', '#ff4b55', '#3478ff'].forEach((c, i) => poner(f.globo(c), [-17.5, -15.8, -5.6, 5.6, 16, 17.7][i], 6.4 + (i % 2) * 0.8, z + 0.6, 0.95));
        climaActual = null;
    }

    /** Ajusta cielo, luces, pasto y clima. */
    let climaActual = null;
    function clima(c, alta) {
        if (c === climaActual) return;
        climaActual = c;
        const pal = (deFiesta ? PALETAS_FIESTA : PALETAS)[c] || (deFiesta ? PALETAS_FIESTA : PALETAS).despejado;
        const t = lienzoCielo.getContext('2d');
        const g = t.createLinearGradient(0, 0, 0, 256);
        g.addColorStop(0, pal.cielo[0]); g.addColorStop(1, pal.cielo[1]);
        t.fillStyle = g; t.fillRect(0, 0, 4, 256);
        texCielo.needsUpdate = true;
        pintarCancha(c);
        const tarde = c === 'atardecer';
        sol.visible = tarde;
        estrellas.visible = c === 'despejado' && alta && !deFiesta;
        luz.color.set(tarde ? '#ffb070' : '#fff8e7');
        luz.position.set(tarde ? 30 : DESFASE_LUZ, tarde ? 9 : 20, tarde ? -10 : -13);
        luz.intensity = (tarde ? 2.4 : 2.2) * (c === 'nieve' ? 0.95 : 1);
        hemi.intensity = 0.75 + 0.35 * pal.luces;
        hemi.color.set(tarde ? '#ffd2a8' : c === 'nieve' ? '#e2ecff' : '#dbe7ff');
        if (deFiesta) { hemi.intensity = 1.9; hemi.groundColor.set('#8fdc7a'); }
        for (const h of halos) h.material.opacity = Math.min(1, 0.35 + 0.6 * pal.luces);
        gotas.visible = c === 'lluvia';
        copos.visible = c === 'nieve';
    }

    function calidad(alta) {
        luz.castShadow = alta;
        estrellas.visible = climaActual === 'despejado' && alta && !deFiesta;
        for (const h of halos) h.visible = alta && !deFiesta;
    }
    calidad(calidadAlta);

    /** Mueve lo que cambia en cada cuadro. */
    function actualizar({ dt, reloj, euforia, red, partido, centroX, alta }) {
        if (alta || euforia > 0) moverPublico(reloj, euforia);
        for (const d of decorado) { d.o.position.y = d.y + Math.sin(reloj * 1.7 + d.fase) * 0.2 + Math.max(0, Math.sin(reloj * 9 + d.fase)) * Math.min(1, euforia) * 0.7; if (d.giro) d.o.rotation.y += dt * d.giro * (1 + euforia * 5); }
        for (const p of porterias) {
            const inflado = red && red.y === p.yLinea ? Math.sin((1 - red.t / 0.7) * Math.PI) * 0.8 : 0;
            p.red.scale.x = 1 + inflado / 1.6;
        }
        (partido.super || []).forEach((s, eq) => {
            const m = murallas[eq];
            if (!m) return;
            const activa = s && s.t > 0 && s.poder === 'muralla';
            m.visible = activa;
            if (activa) {
                const dura = SUPER.muralla.duracion;
                m.scale.y = Math.max(0.01, Math.min(1, (dura - s.t) / 0.35) * Math.min(1, s.t / 0.35));
            }
        });
        precipitar(dt, centroX, reloj, alta);
        // La sombra sigue a la cámara para que se vea nítida donde está la jugada
        luz.target.position.set(centroX, 0, 0);
        const off = climaActual === 'atardecer' ? 30 : DESFASE_LUZ;
        luz.position.x = centroX + off;
    }

    return { clima, calidad, actualizar, luz, pasto, fiesta };
}
