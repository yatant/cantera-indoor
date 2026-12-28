// Pádel (Pádel Azul): partido a 7 puntos con las paredes de cristal en juego. Se arrastra para moverse, el golpe es
// automático y la bola sale hacia donde te vas moviendo. Cada golpe carga el remate.
import { PADEL, golpePadel, tiempoSobreRed, pasoPadel, dondePegar, limitar } from './fisica.js';

const META = 7, ALCANCE = 1.25;

export async function crear(m) {
    const { T, f } = m;
    m.cielo({ sombra: 14, sobre: [0, 0, 0] });
    m.padel('padelAzul');
    for (const [x, z] of [[-10, -9], [10, -9], [-11, 4], [11, 4]]) m.palmera(x, z, 1.3);
    const g = m.gente(2), yo = m.futbolista(g[0]?.id || 'padel-yo', { camisa: '#ff4757', yaw: Math.PI, tam: 1.15 }), el = m.futbolista(g[1]?.id || 'padel-rival', { camisa: '#2459e6', tam: 1.15 });
    const pala = (color) => { const p = new T.Group(); p.add(f.pieza(f.cil(0.24, 0.24, 0.07, 24), color, [0, 0.42, 0], [Math.PI / 2, 0, 0]), f.pieza(f.cil(0.035, 0.035, 0.24, 8), '#ffffff', [0, 0.1, 0])); m.agregar(p); return p; };
    const palas = [pala('#ffd23f'), pala('#38d6ff')];
    const bola = f.pieza(f.bola(0.15, 16), '#d9f24b', [], [], { luz: 0.4 }); m.agregar(bola);
    const estela = m.estela('#e9ff70', 12, 0.12);
    const marca = new T.Mesh(new T.RingGeometry(0.28, 0.42, 28), new T.MeshBasicMaterial({ color: '#ffd23f', transparent: true, depthWrite: false })); marca.rotation.x = -Math.PI / 2; m.escena.add(marca);
    const remate = m.boton('Remate', 'fa-bolt', () => activar());

    const b = { x: 0, y: 1, z: 7, vx: 0, vy: 0, vz: 0, piques: 0 };
    const J = [{ x: 0, z: 7, tx: 0, tz: 7, golpe: 0, p: yo, lado: 1, vx: 0, vz: 0 }, { x: 0, z: -7, tx: 0, tz: -7, golpe: 0, p: el, lado: -1, vx: 0, vz: 0 }];
    let puntos = [0, 0], viene = 0, viva = false, pausa = 1.1, saca = 0, carga = 0, armado = false, golpes = 0, largo = 0, falla = false, donde = null, dedo = null, teclas = {};
    const nivel = () => limitar(puntos[0] / 7 * 0.7 + golpes * 0.015, 0, 1);
    function activar() { if (carga >= 1) { armado = true; m.sonar('superListo'); m.flotante('¡Listo!', yo.grupo.position.clone().setY(2.2), 'oro'); } }
    function pegar(q, i) {
        const rival = -q.lado; let x, z, t;
        if (i === 0) {
            x = limitar(q.vx * 0.62 + (Math.random() - 0.5) * 1.6, -4.1, 4.1); z = rival * limitar(6.6 - q.vz * 0.35, 3.4, 8.8); t = 1.12;
            if (armado) { armado = false; carga = 0; t = 0.62; x = (el.grupo.position.x > 0 ? -1 : 1) * (2.6 + Math.random() * 1.4); z = rival * 7.4; m.camaraLenta(0.35, 0.28); m.impacto(90); m.sacudir(0.8); m.sonar('super'); m.flotante('¡Remate!', yo.grupo.position.clone().setY(2.3), 'oro'); estela.color('#ff4757'); } else { carga = Math.min(1, carga + 0.2); estela.color('#e9ff70'); }
            golpes++; m.puntos(15, null); if (golpes === 12) { m.aviso('¡Qué peloteo!', 'grande'); m.puntos(150, yo.grupo.position.clone().setY(2.3), 'Peloteo', 'oro'); }
        } else {
            const lejos = yo.grupo.position.x > 0 ? -1 : 1, k = nivel();
            x = limitar(lejos * Math.random() * (1.2 + k * 3) + (Math.random() - 0.5) * 1.5, -4.2, 4.2); z = rival * (5 + Math.random() * 3.4); t = 1.3 - k * 0.32; golpes++; estela.color('#ffffff');
        }
        largo = Math.max(largo, golpes);
        t = tiempoSobreRed(b, x, z, t); Object.assign(b, golpePadel(b, x, z, t), { piques: 0 });
        q.golpe = 1; viene = 1 - i; donde = dondePegar(b, J[viene].lado); m.sonar('pase'); m.vibrar(i ? 0 : 14); m.tronar(new T.Vector3(b.x, b.y, b.z), 5, { colores: ['#d9f24b'], fuerza: 0.5 });
        // El rival a veces no alcanza: más fácil al principio y si le tiraste lejos o con remate
        if (viene === 1) falla = Math.random() < 0.05 + Math.max(0, Math.hypot(donde.x - J[1].x, donde.z - J[1].z) / Math.max(0.3, donde.t) - 5.5) * 0.18 + (t < 0.75 ? 0.35 : 0);
    }
    function punto(i, texto) {
        if (!viva) return;
        viva = false; puntos[i]++; saca = i; pausa = 1.5;
        const p = new T.Vector3(b.x, Math.max(1, b.y), b.z);
        if (i === 0) { m.puntos(200, p, texto, 'oro'); m.sonar('gol'); m.tronar(p, 34); m.vibrar(50); } else { m.flotante(texto, p, 'malo'); m.sonar('golContra'); }
        m.sacudir(0.5);
        if (puntos[i] >= META) { if (!i) m.puntos(500, { x: m.ancho / 2, y: m.alto * 0.62 }, 'Partido', 'oro'); m.terminar(i ? 'Ganó el rival' : '¡Ganaste!', !i); }
    }
    function sacar() {
        golpes = 0; viva = true; const q = J[saca]; q.x = q.tx = (Math.random() - 0.5) * 3; q.z = q.tz = q.lado * 7; Object.assign(b, { x: q.x, y: 1.1, z: q.z - q.lado * 0.3, piques: 0 }); q.vx = q.vz = 0; pegar(q, saca);
    }
    return {
        medida() { m.parado ? m.encuadrar([0, 13.5, 16.5], [0, 0.3, 0.9], 12.2, 18) : m.encuadrar([0, 8.6, 17.5], [0, 0.4, 0.4], 15, 9.6); },
        toque(fase, p) {
            if (fase === 'baja') dedo = { p, x: J[0].tx, z: J[0].tz };
            else if (fase === 'mueve' && dedo) { const a = m.enPlano(dedo.p, 'y', 0), q = m.enPlano(p, 'y', 0); if (a && q) { J[0].tx = limitar(dedo.x + (q.x - a.x) * 1.35, -4.6, 4.6); J[0].tz = limitar(dedo.z + (q.z - a.z) * 1.35, 0.9, 9.5); } } else if (fase === 'sube' && dedo) { if (Math.hypot(p.x - dedo.p.x, p.y - dedo.p.y) < 10 && p.t - dedo.p.t < 250) activar(); dedo = null; }
        },
        tecla(k, abajo) { if (k === ' ' && abajo) activar(); teclas[k] = abajo; },
        cuadro(dt, fin) {
            m.estado(`<span class="ar-marcador"><b class="mio">${puntos[0]}</b><i>a ${META}</i><b class="suyo">${puntos[1]}</b></span>`); remate.listo(carga >= 1 && !armado, carga);
            if (!viva && !fin) { pausa -= dt; if (pausa <= 0) sacar(); }
            // Tú: con teclas o dedo; si no tocas nada, camina solo hacia la bola (despacio)
            const tx = (teclas.arrowright ? 1 : 0) - (teclas.arrowleft ? 1 : 0), tz = (teclas.arrowdown ? 1 : 0) - (teclas.arrowup ? 1 : 0), a = J[0];
            if (tx || tz) { a.tx = limitar(a.x + tx * 1.6, -4.6, 4.6); a.tz = limitar(a.z + tz * 1.6, 0.9, 9.5); } else if (viva && viene === 0 && donde) { const k = Math.min(1, dt * (dedo ? 1.1 : 2.2)); a.tx += (donde.x - a.tx) * k; a.tz += (donde.z + 0.3 - a.tz) * k; }
            const c = J[1];
            if (viva && viene === 1 && donde) { c.tx = donde.x + (falla ? (donde.x > c.x ? -1.9 : 1.9) : 0); c.tz = donde.z - 0.25; } else { c.tx = 0; c.tz = -6.5; }
            J.forEach((q, i) => {
                const dx = q.tx - q.x, dz = q.tz - q.z, l = Math.hypot(dx, dz), v = Math.min(l * 12, i ? 5.6 + nivel() * 2.2 : 8.2); q.vx = l > 0.02 ? dx / l * v : 0; q.vz = l > 0.02 ? dz / l * v : 0; q.x += q.vx * dt; q.z += q.vz * dt; q.golpe = Math.max(0, q.golpe - dt * 3.4);
                const s = Math.min(1, v / 5), e = Math.sin(q.golpe * Math.PI); q.p.grupo.position.set(q.x, 0, q.z);
                q.p.pose({ ...(s > 0.15 ? poseLado(m.t, s) : { y: Math.abs(Math.sin(m.t * 5)) * 0.03 }), hombroD: 0.5 + e * 2.1, codoD: 0.5 - e * 0.4, abreD: 0.5, giro: e * 0.6 * -q.lado });
                const mano = palas[i]; mano.position.set(q.x + q.lado * 0.55, 0.95 + e * 0.55, q.z - q.lado * (0.3 + e * 0.35)); mano.rotation.set(-q.lado * (0.5 + e), 0, -q.lado * (0.7 - e));
            });
            if (viva) {
                for (let k = 0; k < 2 && viva; k++) {
                    const que = pasoPadel(b, dt / 2);
                    if (que === 'red') punto(viene, viene ? 'A la red' : 'Red del rival');
                    else if (que === 'pared') { m.sonar('atajada'); if (!b.piques) { /* directo a la pared: se perdona, sigue viva */ } } else if (que === 'piso') { b.piques++; m.sonar('pase'); if (b.piques > 1) punto(1 - viene, viene ? '¡Punto!' : 'Doble pique'); }
                    const q = J[viene];
                    if (viva && b.z * q.lado > 0.2 && b.y < 2.3 && Math.hypot(b.x - q.x, b.z - q.z) < ALCANCE && (b.piques === 1 ? b.vy < 1.2 || Math.abs(b.z) > 8.6 : Math.abs(q.z) < 4 && b.piques === 0) && !(viene && falla)) pegar(q, viene);
                }
            } else pasoPadel(b, dt);
            bola.position.set(b.x, b.y, b.z); bola.rotation.x += dt * 9; estela.poner(bola.position, viva);
            marca.visible = viva && viene === 0 && b.piques === 0 && !!donde; if (marca.visible) { marca.position.set(donde.pique.x, 0.03, donde.pique.z); marca.scale.setScalar(1.2 + Math.sin(m.t * 12) * 0.2); }
        },
        hechos: () => ({ ganados: puntos[0], peloteo: largo }),
    };
}
function poseLado(t, s) { const k = Math.sin(t * 15) * s; return { y: Math.abs(k) * 0.06, musloI: k * 0.7, musloD: -k * 0.7, rodillaI: -0.4 * s, rodillaD: -0.4 * s, inclina: 0.12 }; }
