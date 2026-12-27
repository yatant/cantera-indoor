// Tochito, en la Cancha Azul (fútbol 7): carrera sin fin con el balón de tochito. Tres carriles, rivales que quieren tu bandera, costales para
// saltar y barras para barrerse. Cada 100 yardas es anotación y todo va más rápido.
import { rapidezTochito, filaTochito, limitar } from './fisica.js';
import { vidasHtml, poseCorrer } from './escenario.js';

const CARRIL = 2.3, LEJOS = -78, YARDA = 1.09;

export async function crear(m) {
    const { T, f } = m;
    m.cielo({ sombra: 15, sobre: [0, 0, -4], niebla: [45, 105] });
    const suelo = (w, d, color, y, x = 0, z = -40) => { const p = new T.Mesh(new T.BoxGeometry(w, 0.2, d), new T.MeshLambertMaterial({ color })); p.position.set(x, y - 0.1, z); p.receiveShadow = true; m.escena.add(p); return p; };
    suelo(60, 190, '#79dd58', -0.12); suelo(9.4, 190, '#2f7bff', 0);
    for (const s of [-1, 1]) suelo(0.22, 190, '#ffffff', 0.02, s * 4.6);
    const franjas = Array.from({ length: 10 }, (_, i) => suelo(9.2, 10, '#4c92ff', 0.01, 0, 10 - i * 20)), rayas = Array.from({ length: 20 }, (_, i) => suelo(9.2, 0.2, '#ffffff', 0.025, 0, 10 - i * 10));
    // Gradas con gente a los lados
    const gradas = new T.Group(), tonos = ['#ff4757', '#ffffff', '#ffd23f', '#2f8bff', '#2fd65b'], N = m.alta ? 260 : 110;
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { const g = new T.Mesh(new T.BoxGeometry(1.7, 0.9 + i * 0.9, 190), f.mat(i % 2 ? '#2459e6' : '#3478ff')); g.position.set(s * (7.6 + i * 1.7), 0.35 + i * 0.45, -40); m.escena.add(g); }
    const publico = new T.InstancedMesh(new T.CapsuleGeometry(0.3, 0.45, 3, 8), new T.MeshLambertMaterial(), N), aux = new T.Object3D(), tono = new T.Color(); publico.frustumCulled = false;
    const quien = Array.from({ length: N }, (_, i) => ({ s: i % 2 ? 1 : -1, f: i % 3, z: Math.random() * 100, g: Math.random() * 6 })); quien.forEach((_, i) => publico.setColorAt(i, tono.set(tonos[i % 5]))); gradas.add(publico); m.escena.add(gradas);
    const palmas = Array.from({ length: 8 }, (_, i) => { const p = m.palmera(i % 2 ? 14 : -14, -i * 12, 1.7); p.position.y = -0.2; return p; });
    const postes = new T.Group(), meta = m.letrero('ANOTACIÓN', 9, 1.6, { fondo: '#ff4757' }); meta.position.y = 5.6; postes.add(...[-1, 1].map(s => f.pieza(f.cil(0.16, 0.16, 7, 10), '#ffd23f', [s * 4.7, 3.5, 0])), meta); m.agregar(postes);
    const zona = suelo(9.2, 7, '#ff4757', 0.03, 0, 0);

    const yo = m.futbolista(m.gente(1)[0]?.id || 'tochito-yo', { camisa: '#ff4757', yaw: Math.PI });
    const ovoide = f.pieza(f.bola(0.2, 16), '#a5552a', [0.33, 1.02, -0.1]); ovoide.scale.set(0.75, 0.75, 1.3); yo.grupo.add(ovoide);
    const banderas = [-1, 0, 1].map(s => { const b = f.pieza(f.caja(0.09, 0.42, 0.04, 0.02, 0.01), '#ffd23f', [s * 0.24, 0.62, 0.22]); yo.grupo.add(b); return b; });
    const escudo = new T.Mesh(new T.SphereGeometry(1, 20, 14), new T.MeshBasicMaterial({ color: '#38d6ff', transparent: true, opacity: 0.3, depthWrite: false })); escudo.position.y = 0.85; yo.grupo.add(escudo);
    // Piezas que se reciclan
    const rivales = Array.from({ length: m.alta ? 8 : 6 }, (_, i) => { const p = m.futbolista(`rival-tochito-${i}`, { camisa: '#ffffff', numero: 20 + i }); p.grupo.visible = false; return { tipo: 'rival', o: p.grupo, p, libre: true }; });
    const varios = (tipo, n, crear) => Array.from({ length: n }, () => { const o = crear(); m.agregar(o); o.visible = false; return { tipo, o, libre: true }; });
    const costales = varios('costal', 6, () => { const g = new T.Group(); g.add(f.pieza(f.cil(0.36, 0.36, 1.9, 20), '#ff5a3f', [0, 0.38, 0], [0, 0, Math.PI / 2]), ...[-0.55, 0.55].map(x => f.pieza(f.cil(0.38, 0.38, 0.2, 20), '#ffffff', [x, 0.38, 0], [0, 0, Math.PI / 2], { borde: false }))); return g; });
    const barras = varios('barra', 6, () => { const g = new T.Group(); g.add(f.pieza(f.caja(2.1, 0.75, 0.26, 0.12, 0.06), '#ffbf1f', [0, 1.62, 0]), ...[-0.98, 0.98].map(x => f.pieza(f.cil(0.08, 0.08, 1.9, 8), '#ffffff', [x, 0.95, 0])), ...[-0.6, 0, 0.6].map(x => f.pieza(f.caja(0.26, 0.77, 0.28, 0.02, 0.01), '#122a5e', [x, 1.62, 0], [0, 0, 0.4], { borde: false }))); return g; });
    const monedas = varios('moneda', 34, () => { const o = f.crear('moneda'); o.scale.setScalar(0.36); return o; });
    const extras = ['iman', 'escudo', 'doble'].map(q => { const o = f.crear({ iman: 'rayo', escudo: 'escudo', doble: 'estrella' }[q]); o.scale.setScalar(0.62); m.agregar(o); o.visible = false; return { tipo: 'extra', que: q, o, libre: true }; });
    const TODOS = [...rivales, ...costales, ...barras, ...monedas, ...extras];

    let carril = 1, x = 0, y = 0, vy = 0, barrida = 0, dist = 0, vidas = 3, intocable = 0, sigue = 26, anota = 100, anotaciones = 0, tropiezo = 0, dedo = null, tiempos = { iman: 0, doble: 0 }, protegido = false, seguidas = 0, recogidas = 0, pendientes = 0;
    const NOMBRES = { iman: 'Imán', escudo: 'Escudo', doble: 'Puntos dobles' };
    const doble = () => (tiempos.doble > 0 ? 2 : 1);
    function poner(lista, c, z, extra = {}) { const q = lista.find(k => k.libre); if (!q) return; Object.assign(q, { libre: false, c, x: (c - 1) * CARRIL, z, y: 0, visto: false, vx: 0, ...extra }); q.o.visible = true; return q; }
    function sembrar(z) {
        const yardas = dist / YARDA, fila = filaTochito(yardas);
        fila.forEach((t, c) => { if (t) poner({ rival: rivales, costal: costales, barra: barras }[t], c, z); });
        const camino = fila.findIndex(t => !t), c = camino < 0 ? 1 : camino;
        const salto = fila[c] === 'costal';
        if (Math.random() < 0.8) for (let i = 0; i < 6; i++) poner(monedas, c, z + 5 - i * 1.7, { y: 0.8 + (salto ? Math.sin(i / 5 * Math.PI) * 1.4 : 0) });
        if (Math.random() < 0.13) { const q = extras.filter(e => e.libre)[Math.floor(Math.random() * 3)]; if (q) poner([q], Math.floor(Math.random() * 3), z - 7, { y: 1 }); }
    }
    function mover(d) { const n = limitar(carril + d, 0, 2); if (n !== carril) { carril = n; m.sonar('boton'); } }
    function saltar() { if (y <= 0.01) { vy = 8.6; barrida = 0; m.sonar('pase'); } }
    function barrerse() { if (y > 0.01) vy = -16; barrida = 0.62; m.sonar('robo'); }
    function choque(q) {
        const p = new T.Vector3(x, 1.2, 0); seguidas = 0; m.combo(0);
        if (protegido) { protegido = false; intocable = 1; m.sonar('hielo'); m.flotante('¡Escudo!', p, 'bien'); m.tronar(p, 24, { colores: ['#38d6ff', '#ffffff'] }); m.sacudir(0.5); return; }
        vidas--; intocable = 1.6; tropiezo = 0.6; m.sonar('golContra'); m.vibrar(110); m.sacudir(1); m.impacto(110); m.tronar(p, 18, { colores: ['#ffd23f'] }); m.flotante(q.tipo === 'rival' ? '¡Te quitaron una bandera!' : '¡Cuidado!', p, 'malo');
        if (vidas <= 0) { m.camaraLenta(0.4, 0.8); m.terminar('¡Sin banderas!'); }
    }
    return {
        medida() { m.parado ? m.encuadrar([0, 4.9, 8], [0, 1.3, -4], 9.4, 11.5) : m.encuadrar([0, 3.9, 7.4], [0, 1.5, -5], 16, 7.6); },
        toque(fase, p) {
            if (fase === 'baja') dedo = { ...p, usado: false };
            else if (fase === 'mueve' && dedo) { const dx = p.x - dedo.x, dy = p.y - dedo.y; if (Math.max(Math.abs(dx), Math.abs(dy)) < 26) return; if (Math.abs(dx) > Math.abs(dy)) mover(Math.sign(dx)); else if (dy < 0) saltar(); else barrerse(); dedo = { ...p, usado: true }; } else if (fase === 'sube') dedo = null;
        },
        tecla(k, abajo) { if (!abajo) return; if (k === 'arrowleft') mover(-1); if (k === 'arrowright') mover(1); if (k === 'arrowup' || k === ' ') saltar(); if (k === 'arrowdown') barrerse(); },
        cuadro(dt, fin) {
            const yardas = dist / YARDA; tropiezo = Math.max(0, tropiezo - dt);
            const v = fin ? Math.max(0, rapidezTochito(yardas) * 0.25) : rapidezTochito(yardas) * (tropiezo > 0 ? 0.45 : 1), avance = v * dt; dist += avance;
            m.estado(`${vidasHtml(vidas, 3, 'fa-flag')}<span class="ar-dato">${Math.floor(yardas)} yd</span>${tiempos.iman > 0 ? '<i class="fa-solid fa-bolt ar-mini"></i>' : ''}${tiempos.doble > 0 ? '<b class="ar-mini">×2</b>' : ''}`);
            pendientes += avance / YARDA * 5 * doble(); if (pendientes >= 1 && !fin) { m.puntos(Math.floor(pendientes)); pendientes %= 1; }
            for (const k of ['iman', 'doble']) tiempos[k] = Math.max(0, tiempos[k] - dt); intocable = Math.max(0, intocable - dt);
            const correr = (o, cada, n) => { o.position.z += avance; if (o.position.z > 14) o.position.z -= cada * n; };
            franjas.forEach(o => correr(o, 20, 10)); rayas.forEach(o => correr(o, 10, 20)); palmas.forEach(o => correr(o, 12, 8));
            const hasta = -(anota * YARDA - dist); postes.position.z = zona.position.z = hasta; postes.visible = zona.visible = hasta > -95;
            if (hasta > 0 && !fin) { anotaciones++; anota += 100; m.puntos(400 * anotaciones * doble(), new T.Vector3(0, 3, -3), '¡Anotación!', 'oro'); m.aviso('¡Anotación!', 'grande'); m.sonar('gol'); m.tronar(new T.Vector3(0, 3, -3), 80, { fuerza: 1.5 }); m.sacudir(0.6); if (vidas < 3 && anotaciones % 2 === 0) { vidas++; m.flotante('+1 bandera', { x: 80, y: 90 }, 'bien'); } }
            // Movimiento propio
            x += ((carril - 1) * CARRIL - x) * (1 - Math.exp(-dt * 15)); vy -= 25 * dt; y = Math.max(0, y + vy * dt); if (y <= 0) vy = Math.max(0, vy); barrida = Math.max(0, barrida - dt);
            yo.grupo.position.set(x, y, 0); yo.yaw = Math.PI - ((carril - 1) * CARRIL - x) * 0.22;
            yo.pose(barrida > 0 ? { inclina: -1.15, y: -0.55, musloI: 1.3, musloD: 0.9, rodillaI: -0.1, rodillaD: -0.9, hombroI: 0.6, hombroD: 0.6 } : y > 0.05 ? { musloI: 1.1, rodillaI: -1.2, musloD: -0.4, rodillaD: -0.8, hombroI: 2, hombroD: 0.5, inclina: 0.1 } : { ...poseCorrer(dist * 0.32), hombroD: 0.5, codoD: 1.9 });
            ovoide.visible = barrida <= 0; yo.grupo.visible = intocable <= 0 || Math.floor(m.t * 14) % 2 === 0; banderas.forEach((b, i) => { b.visible = i < vidas; b.rotation.x = 0.5 + Math.sin(m.t * 16 + i) * 0.25; }); escudo.visible = protegido; escudo.scale.setScalar(1 + Math.sin(m.t * 5) * 0.04);
            m.cam.pos.x += (x * 0.45 - m.cam.pos.x) * Math.min(1, dt * 6); m.cam.mira.x = m.cam.pos.x * 0.8;
            // Lo que viene
            sigue -= avance; if (sigue <= 0 && !fin) { sembrar(LEJOS); sigue = Math.max(11.5, 19 - yardas / 130) + v * 0.32; }
            for (const q of TODOS) {
                if (q.libre) continue;
                q.z += avance; if (q.z > 9) { q.libre = true; q.o.visible = false; continue; }
                if (q.tipo === 'rival') {
                    // Algunos rivales se cambian de carril al verte venir
                    if (!q.visto && q.z > -26) { q.visto = true; if (yardas > 180 && Math.random() < 0.28) { const n = q.c + (Math.random() < 0.5 ? -1 : 1); if (n >= 0 && n <= 2 && !TODOS.some(k => k !== q && !k.libre && k.c === n && k.tipo !== 'moneda' && Math.abs(k.z - q.z) < 6) && TODOS.filter(k => !k.libre && k.tipo === 'rival' && Math.abs(k.z - q.z) < 6).length < 2) q.c = n; } }
                    q.x += ((q.c - 1) * CARRIL - q.x) * Math.min(1, dt * 4); q.p.pose({ inclina: 0.35, abreI: 1.1, abreD: 1.1, hombroI: 0.9, hombroD: 0.9, codoI: 0.3, codoD: 0.3, y: Math.abs(Math.sin(m.t * 9 + q.c)) * 0.08, musloI: Math.sin(m.t * 9) * 0.3, musloD: -Math.sin(m.t * 9) * 0.3 });
                }
                if (q.tipo === 'moneda') { if (tiempos.iman > 0 && q.z > -14) { q.x += (x - q.x) * Math.min(1, dt * 9); q.y += (y + 0.9 - q.y) * Math.min(1, dt * 9); } q.o.rotation.y = m.t * 4; } if (q.tipo === 'extra') q.o.rotation.y = m.t * 3;
                q.o.position.set(q.x, q.y, q.z);
                if (fin || Math.abs(q.z) > 0.75 + avance / 2) { if (!fin && q.tipo === 'rival' && q.z > 0.8 && !q.paso) { q.paso = true; if (Math.abs(q.x - x) < 2.6 && Math.abs(q.x - x) > 0.9 && Math.abs((carril - 1) * CARRIL - x) > 0.5) { seguidas++; m.puntos(75 * doble(), new T.Vector3(x, 2, 0), '¡Quiebre!', 'oro'); m.sonar('superListo'); m.camaraLenta(0.55, 0.15); m.combo(seguidas, 'quiebres'); } } continue; }
                const lado = Math.abs(q.x - x);
                if (q.tipo === 'moneda') { if (lado < 0.95 && Math.abs(q.y - y - 0.8) < 1.1) { q.libre = true; q.o.visible = false; recogidas++; m.puntos(25 * doble(), recogidas % 3 ? null : new T.Vector3(x, y + 1.8, 0), '', 'bien'); m.sonar('boton'); } } else if (q.tipo === 'extra') { if (lado < 1) { q.libre = true; q.o.visible = false; if (q.que === 'escudo') protegido = true; else tiempos[q.que] = 9; m.flotante(NOMBRES[q.que], new T.Vector3(x, 2.2, 0), 'oro'); m.sonar('poderDef'); m.tronar(new T.Vector3(x, 1.4, 0), 20); } } else if (intocable <= 0 && lado < (q.tipo === 'rival' ? 0.85 : 1.3)) { const libra = q.tipo === 'costal' ? y > 0.55 : q.tipo === 'barra' ? barrida > 0 : y > 1.3; if (!libra) choque(q); else if (!q.paso) { q.paso = true; m.puntos(40 * doble(), new T.Vector3(x, y + 2, 0), '', 'bien'); } }
            }
            for (const q of TODOS) if (q.libre) q.paso = false;
            quien.forEach((q, i) => { q.z += avance; if (q.z > 12) q.z -= 100; aux.position.set(q.s * (7.6 + q.f * 1.7), 1.25 + q.f * 0.9 + Math.abs(Math.sin(m.t * 6 + q.g)) * 0.28, q.z); aux.updateMatrix(); publico.setMatrixAt(i, aux.matrix); }); publico.instanceMatrix.needsUpdate = true;
        },
        hechos: () => ({ yardas: Math.floor(dist / YARDA), anotaciones, monedas: recogidas }),
    };
}
