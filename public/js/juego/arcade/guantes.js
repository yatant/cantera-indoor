// Guantes de acero (Cancha Verde): estás en la portería. Los guantes siguen el dedo y hay que llegar a donde se
// cierra el aro. Balones de fuego, con curva y de oro; las bombas se dejan pasar. Tres vidas.
import { vuelo, multiplo, limitar } from './fisica.js';
import { vidasHtml, poseCorrer } from './escenario.js';

const LINEA = 91.5, TIPOS = {
    normal: { color: '#ffffff', vale: 100, tiempo: 1 }, curva: { color: '#3fc6ff', vale: 150, tiempo: 1.05 },
    fuego: { color: '#ff5a3f', vale: 200, tiempo: 0.68 }, oro: { color: '#ffbf1f', vale: 500, tiempo: 0.9 }, bomba: { color: '#122a5e', vale: 0, tiempo: 1.05 },
};

export async function crear(m) {
    const { T, f } = m;
    m.cielo({ sombra: 14, sobre: [0, 0, 8] });
    await m.cancha('rapido', LINEA);
    const marco = new T.Group(), tubo = (w, h, x, y) => marco.add(f.pieza(f.caja(w, h, 0.16, 0.05, 0.03), '#ffffff', [x, y, 0]));
    tubo(0.16, 3.1, -3.55, 1.5); tubo(0.16, 3.1, 3.55, 1.5); tubo(7.26, 0.16, 0, 3.05); m.agregar(marco);
    // Lo que queda más cerca que la cámara no se dibuja: este pasto tapa ese hueco abajo de la pantalla
    const pasto = new T.Mesh(new T.PlaneGeometry(40, 16), new T.MeshBasicMaterial({ color: '#35c95a', side: T.DoubleSide })); pasto.position.set(0, -8.05, -0.3); m.escena.add(pasto);
    const nombres = m.gente(3), tiradores = [-4.5, 0, 4.5].map((x, i) => { const p = m.futbolista(nombres[i]?.id || `tirador-${i}`, { camisa: ['#ff4757', '#2f8bff', '#ffd23f'][i], short: '#ffffff', yaw: Math.PI, numero: 9 + i }); p.grupo.position.set(x, 0, 17.6); return { p, x, t: 9 }; });
    const guante = (s) => { const g = new T.Group(); g.add(f.pieza(f.caja(0.4, 0.42, 0.2, 0.12, 0.05), '#ff4757', [0, 0, 0]), f.pieza(f.caja(0.32, 0.18, 0.18, 0.06, 0.03), '#122a5e', [0, -0.29, 0]), ...[-0.14, -0.045, 0.05, 0.145].map((x, i) => f.pieza(f.caja(0.085, 0.25, 0.14, 0.04, 0.03), '#ffffff', [x, 0.29 + (i % 3 ? 0.03 : 0), 0])), f.pieza(f.caja(0.1, 0.22, 0.14, 0.04, 0.03), '#ffffff', [s * 0.24, 0.1, 0], [0, 0, -s * 0.7])); m.agregar(g); return g; };
    const manos = [guante(-1), guante(1)], mano = { x: 0, y: 1.3, fx: 0, fy: 1.3, golpe: 0 };
    const balones = Array.from({ length: 5 }, () => {
        const o = f.crear('balon'), bomba = f.crear('calavera'), aro = new T.Mesh(new T.TorusGeometry(0.42, 0.045, 8, 32), new T.MeshBasicMaterial({ color: '#fff', transparent: true, depthWrite: false })), fijo = new T.Mesh(new T.RingGeometry(0.36, 0.42, 32), new T.MeshBasicMaterial({ color: '#fff', transparent: true, opacity: 0.55, side: T.DoubleSide, depthWrite: false }));
        o.scale.setScalar(0.25); bomba.scale.setScalar(0.3); m.agregar(o, bomba); m.escena.add(aro, fijo);
        return { o, bomba, aro, fijo, vivo: false, estela: m.estela('#fff', 9, 0.15) };
    });
    let vidas = 3, racha = 0, mejorRacha = 0, atajadas = 0, lanzados = 0, falta = 0.8, alcance = 3, teclas = {};
    const ritmo = () => Math.min(1, lanzados / 75);

    function lanzar() {
        const b = balones.find(x => !x.vivo); if (!b) return;
        lanzados++;
        const r = Math.random(), k = ritmo();
        const tipo = lanzados < 4 ? 'normal' : r < 0.1 + k * 0.1 ? 'bomba' : r < 0.17 + k * 0.1 ? 'oro' : r < 0.34 + k * 0.2 ? 'fuego' : r < 0.55 + k * 0.15 ? 'curva' : 'normal';
        const q = tiradores[Math.floor(Math.random() * 3)], t = TIPOS[tipo];
        q.t = 0;
        // Que se pueda alcanzar: no cruza toda la portería entre un balón y otro
        const x = limitar(mano.x + (Math.random() - 0.5) * 2 * (1.6 + k * 2.4), -alcance, alcance);
        Object.assign(b, { vivo: true, tipo, u: 0, de: { x: q.x, y: 0.25, z: 16.6 }, a: { x, y: 0.45 + Math.random() * 2.1, z: 0.15 }, efecto: tipo === 'curva' ? (Math.random() < 0.5 ? -1 : 1) * 0.9 : 0, tiempo: t.tiempo * (1.45 - k * 0.65), tras: 0 });
        b.o.visible = tipo !== 'bomba'; b.bomba.visible = tipo === 'bomba'; b.estela.color(t.color); b.estela.limpiar(); b.aro.material.color.set(tipo === 'bomba' ? '#ff2d2d' : t.color); b.fijo.material.color.copy(b.aro.material.color); b.aro.visible = b.fijo.visible = true;
        m.sonar(tipo === 'fuego' ? 'tiroFuego' : 'tiro');
    }
    function perder(texto, p) { vidas--; racha = 0; m.combo(0); m.flotante(texto, p, 'malo'); m.sacudir(0.9); m.vibrar(120); if (vidas <= 0) m.terminar('¡Se acabó!'); }
    function llegar(b) {
        const p = new T.Vector3(b.a.x, b.a.y, 0.2), d = Math.hypot(mano.x - b.a.x, mano.y - b.a.y), toca = d < 0.82, t = TIPOS[b.tipo];
        b.aro.visible = b.fijo.visible = false;
        if (b.tipo === 'bomba') {
            if (toca) { m.sonar('gigante'); m.tronar(p, 40, { colores: ['#122a5e', '#ff4757', '#ffd23f'] }); perder('¡Era bomba!', p); b.tras = 1; } else { m.puntos(50, p, 'Bien vista', 'bien'); b.tras = 0.5; b.v = [0, 0, -9]; }
            return;
        }
        if (!toca) { m.sonar('golContra'); perder('¡Gol!', p); b.tras = 0.5; b.v = [0, 0, -9]; return; }
        const perfecta = d < 0.34;
        atajadas++; racha++; mejorRacha = Math.max(mejorRacha, racha); mano.golpe = 1;
        m.combo(racha); m.puntos(t.vale * multiplo(racha, 6) * (perfecta ? 1.5 : 1), p, perfecta ? '¡Perfecta!' : '', perfecta || b.tipo === 'oro' ? 'oro' : 'bien');
        m.sonar(perfecta ? 'poderDef' : 'atajada'); m.vibrar(20); m.sacudir(perfecta ? 0.4 : 0.2); m.impacto(b.tipo === 'fuego' || perfecta ? 55 : 0); m.tronar(p, perfecta ? 20 : 8, { colores: [t.color, '#ffffff'] });
        if (b.tipo === 'oro' && vidas < 3) { vidas++; m.flotante('+1 vida', { x: 70, y: 90 }, 'bien'); }
        if (racha === 20) { m.aviso('¡Muralla!', 'grande'); m.sonar('victoria'); }
        b.tras = 0.6; b.v = [(b.a.x - mano.x) * 8 + (Math.random() - 0.5) * 5, 5, 9];
    }
    return {
        medida() {
            // Parado sobra alto: la cámara sube y mira hacia abajo para ver más cancha y menos cielo
            if (m.parado) m.encuadrar([0, 3.6, -5.2], [0, 1, 0], 5, 4); else m.encuadrar([0, 1.75, -5.2], [0, 1.5, 0], 7.7, 3.9);
            m.camara.near = 4.7; m.camara.updateProjectionMatrix();       // lo que está detrás de la portería no tapa
            alcance = Math.min(3.1, 5.2 * Math.tan(m.camara.fov * Math.PI / 360) * m.camara.aspect - 0.45);
        },
        toque(fase, p) { const q = m.enPlano(p, 'z', 0); if (q) { mano.fx = limitar(q.x, -3.3, 3.3); mano.fy = limitar(q.y + (p.dedo ? 0.35 : 0), 0.3, 2.9); } },
        tecla(k, abajo) { teclas[k] = abajo; },
        cuadro(dt, fin) {
            m.estado(vidasHtml(vidas, 3));
            // La cámara ve hacia la cancha: la derecha de la pantalla es x negativa
            mano.fx = limitar(mano.fx + ((teclas.arrowleft ? 1 : 0) - (teclas.arrowright ? 1 : 0)) * dt * 9, -3.3, 3.3); mano.fy = limitar(mano.fy + ((teclas.arrowup ? 1 : 0) - (teclas.arrowdown ? 1 : 0)) * dt * 7, 0.3, 2.9);
            const k = 1 - Math.exp(-dt * 24); mano.x += (mano.fx - mano.x) * k; mano.y += (mano.fy - mano.y) * k; mano.golpe = Math.max(0, mano.golpe - dt * 5);
            manos.forEach((g, i) => { const s = i ? 1 : -1; g.position.set(mano.x + s * 0.27, mano.y, 0.1 - mano.golpe * 0.3); g.rotation.set(0, 0, -s * 0.12 + (mano.fx - mano.x) * 0.3); g.scale.setScalar(1 + mano.golpe * 0.25); });
            if (!fin) { falta -= dt; if (falta <= 0) { lanzar(); falta = 1.35 - ritmo() * 0.72; if (lanzados > 20 && Math.random() < 0.18) falta *= 0.45; } }
            for (const b of balones) {
                const o = b.tipo === 'bomba' ? b.bomba : b.o;
                if (!b.vivo) { b.o.visible = b.bomba.visible = b.aro.visible = b.fijo.visible = false; b.estela.poner(b.o.position, false); continue; }
                if (b.u < 1) {
                    b.u = Math.min(1, b.u + dt / b.tiempo); const q = vuelo(b.de, b.a, b.u, b.efecto, 0.9); o.position.set(q.x, q.y, q.z);
                    b.fijo.position.set(b.a.x, b.a.y, 0.12); b.aro.position.copy(b.fijo.position); b.aro.scale.setScalar(1 + (1 - b.u) * 3.2); b.aro.material.opacity = 0.25 + b.u * 0.75;
                    if (b.u >= 1 && !fin) llegar(b);
                } else { b.tras -= dt; if (b.v) { b.v[1] -= 12 * dt; o.position.x += b.v[0] * dt; o.position.y = Math.max(0.25, o.position.y + b.v[1] * dt); o.position.z += b.v[2] * dt; } if (b.tras <= 0 || b.tras === 1 || fin) { b.vivo = false; b.v = null; } }
                o.rotation.x += dt * 14; b.estela.poner(o.position, b.u < 1);
            }
            for (const q of tiradores) { q.t += dt; const e = q.t < 0.4 ? Math.sin(q.t / 0.4 * Math.PI) : 0; q.p.pose(e ? { musloD: e * 1.4, hombroI: e, hombroD: -e } : { ...poseCorrer(m.t * 1.6 + q.x, 0.3), inclina: 0 }); }
        },
        hechos: () => ({ atajadas, racha: mejorRacha }),
    };
}
