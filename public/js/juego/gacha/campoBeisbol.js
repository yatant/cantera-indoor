// Juego gacha: el campo de béisbol del reto diario. Hace lo mismo que dibujo.js / dibujo3d.js para el partido por turnos
// (vistaTurnos.js lo usa igual: dibujar, flotante, polvo, sacudir, gol…), pero con diamante, barda y jardín. En 3D usa el
// escenario de los minijuegos (arcade/escenario.js); sin 3D o con la vista clásica lo pinta plano en el mismo canvas.
// Los lugares (metros, home en 0,0 y el jardín hacia −y) los da deportes.js → lugarBeisbol.
import { montarEscenario, poseCorrer } from '../arcade/escenario.js';
import { DIAMANTE } from './deportes.js';

const limitar = (v, a, b) => Math.max(a, Math.min(b, v));

/** `canvas`: el del partido (el mundo 3D se pone encima); `en3d`: si se usa el 3D; `mini`: gráficos ligeros. */
export function crearCampoBeisbol({ canvas, en3d, mini = false }) {
    let vista = null, colores = [], muerto = false, plano = !en3d, e3 = null, mundo = null, sacudida = 0, letras = [], t = 0;
    const caja = document.createElement('div');
    caja.className = 'campo-beis';
    caja.innerHTML = '<div class="cb-mundo"></div><div class="ar-flotantes"></div>';
    canvas.after(caja);
    if (en3d) {
        const suelto = () => document.createElement('span');
        const ui = { puntos: suelto(), izq: suelto(), combo: suelto(), aviso: suelto(), botones: suelto(), flotantes: caja.lastElementChild };
        montarEscenario({ caja: caja.firstElementChild, ui, calidad: () => (mini ? 'baja' : 'alta'), alTerminar: () => {} })
            .then(async (e) => { if (!e) { plano = true; return; } if (muerto) return e.destruir(); e3 = e; await e.preparar((m) => armarMundo(m, () => vista, colores, (q) => { mundo = q; })); if (!muerto) e.empezar(); })
            .catch((x) => { console.error(x); e3?.destruir(); e3 = null; mundo = null; plano = true; });
    }

    // ------------------------------------------------------------ Vista plana
    const g = canvas.getContext('2d');
    function ajustar() {
        const r = canvas.getBoundingClientRect(), k = Math.min(2, devicePixelRatio || 1);
        if (!r.width) return;
        canvas.width = Math.round(r.width * k); canvas.height = Math.round(r.height * k);
    }
    /** Del campo a la pantalla: lo de atrás se ve más junto. */
    const aPantalla = (x, y, z = 0) => { const W = canvas.width, H = canvas.height, p = limitar((y + 40) / 44, 0, 1.1), k = 0.62 + 0.38 * p; return { x: W / 2 + x * W / 52 * k, y: H * (0.17 + 0.72 * p ** 1.15) - z * H / 32, k }; };
    function trazo(puntos, relleno, linea = null, ancho = 3) {
        g.beginPath(); puntos.forEach(([x, y], i) => { const p = aPantalla(x, y); if (i) g.lineTo(p.x, p.y); else g.moveTo(p.x, p.y); });
        if (relleno) { g.closePath(); g.fillStyle = relleno; g.fill(); }
        if (linea) { g.strokeStyle = linea; g.lineWidth = ancho; g.stroke(); }
    }
    function pintarPlano(dt) {
        const W = canvas.width, H = canvas.height, u = H / 390, sx = sacudida > 0 ? (Math.random() - 0.5) * 8 * u : 0;
        g.setTransform(1, 0, 0, 1, sx, 0);
        g.fillStyle = '#7fd6ff'; g.fillRect(-10, 0, W + 20, H); g.fillStyle = '#2459e6'; g.fillRect(-10, H * 0.13, W + 20, H * 0.07); g.fillStyle = '#5bd04a'; g.fillRect(-10, H * 0.19, W + 20, H);
        trazo([[0, 3], [12, -9], [0, -21], [-12, -9]], '#d8904f'); trazo([[0, -2.4], [6.6, -9], [0, -15.6], [-6.6, -9]], '#5bd04a');
        for (const s of [-1, 1]) trazo([[0, 0], [s * 30, -30]], null, '#ffffff', 3 * u);
        for (const b of [DIAMANTE.home, ...DIAMANTE.bases]) trazo([[b.x, b.y - 0.7], [b.x + 0.7, b.y], [b.x, b.y + 0.7], [b.x - 0.7, b.y]], '#ffffff');
        for (const j of [...vista.jugadores].sort((a, b) => a.y - b.y)) {
            const p = aPantalla(j.x, j.y), r = 12 * u * p.k, c = colores[j.eq] || {};
            g.fillStyle = 'rgba(12,32,71,.25)'; g.beginPath(); g.ellipse(p.x, p.y + r * 0.3, r, r * 0.4, 0, 0, 7); g.fill();
            g.fillStyle = c.camisa || '#fff'; g.strokeStyle = '#0c2047'; g.lineWidth = 2.5 * u; g.beginPath(); g.roundRect(p.x - r * 0.7, p.y - r * 1.6, r * 1.4, r * 1.8, r * 0.5); g.fill(); g.stroke();
            g.fillStyle = '#e8b48c'; g.beginPath(); g.arc(p.x, p.y - r * 2.1, r * 0.72, 0, 7); g.fill(); g.stroke();
        }
        const b = vista.balon, q = aPantalla(b.x, b.y, b.z);
        g.fillStyle = '#ffffff'; g.lineWidth = 2 * u; g.beginPath(); g.arc(q.x, q.y - 12 * u, 6 * u, 0, 7); g.fill(); g.stroke();
        letras = letras.filter(l => (l.vida -= dt) > 0);
        g.textAlign = 'center'; g.font = `900 ${20 * u}px 'Saira Condensed', Saira, sans-serif`; g.lineWidth = 5 * u;
        for (const l of letras) { const p = aPantalla(l.x, l.y); g.fillStyle = l.color || '#ffffff'; g.strokeText(l.texto, p.x, p.y - (50 + (1.3 - l.vida) * 26) * u); g.fillText(l.texto, p.x, p.y - (50 + (1.3 - l.vida) * 26) * u); }
    }
    ajustar();

    return {
        get tresd() { return !!mundo; },
        ajustar, centrar(v) { vista = v; }, completa() {}, fiesta() {}, pasto() {}, estiloBalon() {}, calidad() {},
        dibujar(v, dt, uniformes) {
            vista = v; t += dt; sacudida = Math.max(0, sacudida - dt);
            uniformes?.forEach((c, i) => { colores[i] = c; });
            if (plano && !muerto) pintarPlano(dt);
        },
        /** En pausa el 3D también se detiene. */
        pausar(si) { e3?.pausar(si); },
        flotante(x, y, texto, valor, color = null) { if (mundo) mundo.letra(x, y, texto, color === '#fde047' || color === '#fde68a' ? 'oro' : valor < 0 ? 'malo' : 'bien'); else letras.push({ x, y, texto, color, vida: 1.3 }); },
        superPoder({ x, y }) { mundo?.tronar(x, y, 26); },
        polvo(x, y) { mundo?.tronar(x, y, 5, ['#d8904f', '#f2c48d']); },
        sacudir(s = 0.3) { sacudida = s; mundo?.sacudir(s * 2); },
        gol(eq, b) { mundo?.tronar(b.x, b.y, eq === 0 ? 100 : 30); },
        destruir() { muerto = true; e3?.destruir(); e3 = null; mundo = null; caja.remove(); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, canvas.width, canvas.height); },
    };
}

/** El estadio y los jugadores en 3D. `leer()` = lo que se ve ahora (vista de vistaTurnos.js); `listo(api)` cuando ya está. */
async function armarMundo(m, leer, colores, listo) {
    const { T, f } = m;
    m.cielo({ sombra: 22, sobre: [0, 0, -11], niebla: [90, 260] });
    const disco = (r, color, y, x, z, seg = 40) => { const o = new T.Mesh(new T.CylinderGeometry(r, r, 0.1, seg), new T.MeshLambertMaterial({ color })); o.position.set(x, y - 0.05, z); o.receiveShadow = true; m.escena.add(o); return o; };
    disco(90, '#5bd04a', 0, 0, -20, 60);
    for (let i = 0; i < 4; i++) disco(33.4 - i * 7, i % 2 ? '#5bd04a' : '#67da55', 0.006 + i * 0.004, 0, 0, 56);
    disco(13.4, '#d8904f', 0.03, 0, -9, 4); disco(7.6, '#5bd04a', 0.045, 0, -9, 4); disco(2.9, '#d8904f', 0.06, 0, 0.2); disco(1.7, '#d8904f', 0.12, DIAMANTE.loma.x, DIAMANTE.loma.y);
    const cajon = (w, h, d, c, x, y, z, giro = 0) => { const o = f.pieza(f.caja(w, h, d, 0.05, 0.03), c, [x, y, z], [0, giro, 0], { borde: false }); m.agregar(o); return o; };
    cajon(0.7, 0.06, 0.7, '#ffffff', 0, 0.08, 0, Math.PI / 4);
    const cojines = DIAMANTE.bases.map(b => cajon(0.95, 0.2, 0.95, '#ffffff', b.x, 0.14, b.y, Math.PI / 4));
    for (const s of [-1, 1]) { const r = new T.Mesh(new T.BoxGeometry(0.16, 0.03, 33), new T.MeshBasicMaterial({ color: '#ffffff' })); r.position.set(s * 11.8, 0.07, -11.8); r.rotation.y = -s * Math.PI / 4; m.escena.add(r); cajon(0.22, 6.5, 0.22, '#ffbf1f', s * 23.4, 3.2, -23.4); }
    // Barda, letreros y gradas con gente
    const arco = (r, alto, y, color) => { const o = new T.Mesh(new T.CylinderGeometry(r, r, alto, 44, 1, true, Math.PI - 0.82, 1.64), new T.MeshLambertMaterial({ color, side: T.DoubleSide })); o.position.y = y; m.escena.add(o); return o; };
    arco(DIAMANTE.barda, 2, 1, '#2459e6'); arco(DIAMANTE.barda - 0.02, 0.22, 2.05, '#ffd23f');
    ['IZQUIERDO', 'CENTRAL', 'DERECHO'].forEach((texto, i) => { const a = (i - 1) * 0.5, l = m.letrero(texto, 7.4, 1.25, { fondo: '#2459e6' }); l.position.set(Math.sin(a) * (DIAMANTE.barda - 0.25), 1.02, -Math.cos(a) * (DIAMANTE.barda - 0.25)); l.rotation.y = -a; m.escena.add(l); });
    for (let i = 0; i < 3; i++) arco(36 + i * 3, 3 + i * 1.6, 1.8 + i * 1.3, i % 2 ? '#ff6a70' : '#3478ff');
    const N = m.alta ? 210 : 90, publico = new T.InstancedMesh(new T.SphereGeometry(0.62, 8, 6), new T.MeshLambertMaterial(), N), aux = new T.Object3D(), tono = new T.Color();
    const quien = Array.from({ length: N }, (_, i) => ({ a: (Math.random() - 0.5) * 1.56, f: i % 3, g: Math.random() * 6 }));
    publico.frustumCulled = false; quien.forEach((_, i) => publico.setColorAt(i, tono.set(['#ff4757', '#ffffff', '#ffd23f', '#2f8bff', '#2fd65b'][i % 5]))); m.escena.add(publico);

    // Jugadores con gorra y guante, bate, pelota y sombra
    const gente = leer().jugadores.map((j) => {
        const u = colores[j.eq] || {}, p = m.futbolista(j.s?.id || `${j.eq}-${j.i}`, { camisa: u.camisa || (j.eq ? '#2459e6' : '#d22a2d'), short: u.short || '#ffffff', medias: u.medias || u.camisa || '#ffffff', numero: j.dorsal || j.i + 1, tam: 1.45 });
        const guante = f.pieza(f.bola(0.24, 12), '#9a5a2c', [], [], { borde: false }); guante.scale.set(1, 1.15, 0.6); m.agregar(guante);
        return { j, p, guante };
    });
    const bate = new T.Group(); bate.add(f.pieza(f.cil(0.12, 0.06, 1.6, 14), '#d08a45', [0, 0.8, 0])); m.agregar(bate); bate.rotation.order = 'YXZ';
    const pelota = f.pieza(f.bola(0.2, 16), '#ffffff', [], [], { luz: 0.35 }); m.agregar(pelota);
    const estela = m.estela('#ffffff', 14, 0.14), sombra = new T.Mesh(new T.CircleGeometry(0.34, 16), new T.MeshBasicMaterial({ color: '#0c2047', transparent: true, opacity: 0.35, depthWrite: false })); sombra.rotation.x = -Math.PI / 2; m.escena.add(sombra);
    const marca = new T.Mesh(new T.RingGeometry(0.75, 0.95, 32), new T.MeshBasicMaterial({ color: '#ffd23f', transparent: true, opacity: 0.9, depthWrite: false })); marca.rotation.x = -Math.PI / 2; m.escena.add(marca);
    const casa = { pos: new T.Vector3(0, 10, 11.5), mira: new T.Vector3(0, 0, -8.6) }, va = new T.Vector3();

    listo({
        letra: (x, y, texto, clase) => m.flotante(texto, new T.Vector3(x, 2.6, y), clase),
        tronar: (x, y, n, c) => m.tronar(new T.Vector3(x, 1.2, y), n, c ? { colores: c, fuerza: 0.5 } : { fuerza: 1.4 }),
        sacudir: (k) => m.sacudir(k),
    });
    return {
        medida() { m.encuadrar(casa.pos.toArray(), casa.mira.toArray(), m.parado ? 24 : 27, 16); },
        cuadro(dt) {
            const v = leer(); if (!v?.beis) return;
            const b = v.balon, e = v.beis, swing = e.swing > 0 ? Math.sin(Math.min(1, (1 - e.swing) * 1.7) * Math.PI / 2) : 0;
            for (const { j, p, guante } of gente) {
                const rapidez = Math.hypot(j.vx || 0, j.vy || 0), batea = j === e.bateador, tira = j === e.pitcher && e.lanza > 0;
                p.grupo.position.set(j.x, 0, j.y);
                if (rapidez > 0.8) { p.yaw = Math.atan2(j.vx, j.vy); p.pose(poseCorrer(j.carrera * 0.3)); }
                else if (batea) { p.yaw = Math.PI / 2; p.pose({ giro: -0.35 + swing * 1.5, hombroI: 1.35, hombroD: 1.35, codoI: 0.9 - swing * 0.7, codoD: 0.9 - swing * 0.7, abreI: -0.25, abreD: -0.25, musloI: 0.25 + swing * 0.2, rodillaI: -0.4, rodillaD: -0.35, inclina: 0.1, y: Math.sin(m.t * 4) * 0.02 - 0.05 }); }
                else {
                    p.yaw = Math.atan2(j.dir.x, j.dir.y);
                    const w = tira ? 1 - e.lanza : 0;
                    if (tira) p.pose({ hombroD: w < 0.55 ? w * 5.4 : 3 - (w - 0.55) * 6, codoD: w < 0.55 ? 1.2 : 0.2, musloI: Math.sin(Math.min(1, w * 1.4) * Math.PI) * 1.3, rodillaI: -0.9, inclina: w > 0.55 ? 0.45 : -0.15 });
                    else if (j.estirada > 0) p.pose({ hombroI: 2.9, hombroD: 2.4, codoI: 0.1, y: Math.sin(Math.min(1, j.estirada / 0.7) * Math.PI) * 0.5, musloI: 0.6, rodillaI: -1 });
                    else if (j.celebra) p.pose({ hombroI: 2.8, hombroD: 2.8, y: Math.abs(Math.sin(m.t * 9 + j.i)) * 0.3 });
                    else p.pose(j.eq === e.eq ? { y: Math.abs(Math.sin(m.t * 3 + j.i)) * 0.03 } : { inclina: 0.3, musloI: 0.6, musloD: 0.6, rodillaI: -0.9, rodillaD: -0.9, y: -0.14, hombroI: 0.7, hombroD: 0.7, codoI: 0.7, codoD: 0.7 });
                }
                guante.visible = j.eq !== e.eq;
                if (guante.visible) { const c = Math.cos(p.yaw), s = Math.sin(p.yaw), alto = j.estirada > 0 ? 3 : 1.15; guante.position.set(j.x + c * 0.5 + s * 0.5, alto, j.y - s * 0.5 + c * 0.5); }
            }
            bate.visible = !!e.bateador && !(Math.hypot(e.bateador.vx || 0, e.bateador.vy || 0) > 0.8);
            if (bate.visible) { bate.position.set(e.bateador.x + 0.36, 1.5, e.bateador.y - 0.05); bate.rotation.y = 2.5 - swing * 3.3 + Math.PI; bate.rotation.x = -(0.5 + swing * 1.05); }
            pelota.position.set(b.x, Math.max(0.2, b.z + 0.2), b.y); pelota.rotation.x += dt * 14; estela.poner(pelota.position, Math.hypot(b.vx, b.vy) > 5);
            sombra.position.set(b.x, 0.1, b.y);
            marca.visible = e.eq === 0 && !!e.bateador; if (marca.visible) { marca.position.set(e.bateador.x, 0.13, e.bateador.y); marca.scale.setScalar(1 + Math.sin(m.t * 6) * 0.08); }
            cojines.forEach((c, i) => { c.scale.y = 1 + (e.corredores.length > i ? 0.5 + Math.sin(m.t * 6) * 0.2 : 0); });
            // La cámara acompaña los batazos largos
            const lejos = limitar((-b.y - 16) / 24, 0, 1) * (e.vuela ? 1 : 0), k = Math.min(1, dt * 3.2);
            m.cam.pos.lerp(va.set(casa.pos.x + b.x * 0.35 * lejos, casa.pos.y - lejos * 1.2, casa.pos.z - lejos * 11), k); m.cam.mira.lerp(va.set(b.x * 0.6 * lejos, casa.mira.y + lejos * 2.2, casa.mira.z - lejos * 12), k);
            quien.forEach((q, i) => { const r = 36 + q.f * 3; aux.position.set(Math.sin(q.a) * r, 3.7 + q.f * 2.1 + Math.abs(Math.sin(m.t * 6 + q.g)) * (v.fase === 'gol' ? 1.2 : 0.18), -Math.cos(q.a) * r); aux.updateMatrix(); publico.setMatrixAt(i, aux.matrix); });
            publico.instanceMatrix.needsUpdate = true;
        },
    };
}
