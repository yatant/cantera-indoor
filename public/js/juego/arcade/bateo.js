// Jonrón (Caja de bateo): 12 lanzamientos. Hay que tocar justo cuando la pelota llega al aro; el momento decide
// hacia dónde sale y qué tan lejos. La zona que brilla vale doble y la bola 12 es de oro.
import { batazo, multiplo } from './fisica.js';

const TOTAL = 12, LANZA = -17, ALTO = 1.15;
const CLASES = { recta: { t: 0.86, texto: 'Recta', color: '#ffffff' }, humo: { t: 0.62, texto: 'De humo', color: '#ff5a3f' }, curva: { t: 1.02, texto: 'Curva', color: '#3fc6ff' }, cambio: { t: 1.4, texto: 'Cambio', color: '#2fd65b' }, sube: { t: 0.95, texto: 'Tirabuzón', color: '#ffd23f' } };

export async function crear(m) {
    const { T, f } = m;
    m.cielo({ sombra: 16, sobre: [0, 0, -6], niebla: [110, 300] });
    const disco = (r, color, y, z = 0, x = 0, seg = 40, giro = 0) => { const o = new T.Mesh(new T.CylinderGeometry(r, r, 0.1, seg), new T.MeshLambertMaterial({ color })); o.position.set(x, y - 0.05, z); o.rotation.y = giro; o.receiveShadow = true; m.escena.add(o); return o; };
    disco(140, '#5bd04a', 0, -30, 0, 60); disco(4.6, '#d8904f', 0.03); disco(3.2, '#d8904f', 0.05, LANZA);
    const cuadro = disco(26, '#d8904f', 0.02, -19, 0, 4, 0); cuadro.scale.set(0.74, 1, 0.74); disco(20, '#5bd04a', 0.035, -19, 0, 4, 0).scale.set(0.72, 1, 0.72); disco(3.2, '#d8904f', 0.05, LANZA);
    const cajon = (w, h, d, c, x, y, z) => { const o = f.pieza(f.caja(w, h, d, 0.05, 0.03), c, [x, y, z], [], { borde: false }); m.agregar(o); return o; };
    cajon(0.6, 0.06, 0.6, '#ffffff', 0, 0.06, 0); for (const [x, z] of [[18.5, -19], [-18.5, -19], [0, -37.6]]) cajon(0.9, 0.2, 0.9, '#ffffff', x, 0.12, z);
    // Rayas de foul, barda con zonas y gradas
    for (const s of [-1, 1]) { const r = new T.Mesh(new T.BoxGeometry(0.16, 0.03, 105), new T.MeshBasicMaterial({ color: '#ffffff' })); r.position.set(s * 37, 0.06, -37); r.rotation.y = -s * Math.PI / 4; m.escena.add(r); }
    const RADIO = 95, zonas = [-1, 0, 1].map((k) => { const mt = new T.MeshStandardMaterial({ color: '#2459e6', emissive: '#ffd23f', emissiveIntensity: 0, side: T.DoubleSide }); const o = new T.Mesh(new T.CylinderGeometry(RADIO, RADIO, 5, 14, 1, true, Math.PI + -k * 0.52 - 0.255, 0.51), mt); o.position.y = 2.5; m.escena.add(o); return { o, k }; });
    const letras = zonas.map(({ k }) => { const l = m.letrero(['IZQUIERDA', 'CENTRO', 'DERECHA'][k + 1], 24, 4); l.position.set(Math.sin(k * 0.52) * (RADIO - 1), 2.6, -Math.cos(k * 0.52) * (RADIO - 1)); l.rotation.y = -k * 0.52; m.escena.add(l); return l; });
    for (let i = 0; i < 4; i++) { const g = new T.Mesh(new T.CylinderGeometry(RADIO + 4 + i * 5, RADIO + 4 + i * 5, 5 + i * 3.4, 40, 1, true, Math.PI - 0.95, 1.9), new T.MeshLambertMaterial({ color: i % 2 ? '#ff6a70' : '#3478ff', side: T.DoubleSide })); g.position.y = 4 + i * 2.2; m.escena.add(g); }
    const N = m.alta ? 320 : 140, publico = new T.InstancedMesh(new T.SphereGeometry(1.25, 8, 6), new T.MeshLambertMaterial(), N), aux = new T.Object3D(), tono = new T.Color(), quien = Array.from({ length: N }, (_, i) => ({ a: (Math.random() - 0.5) * 1.75, f: i % 4, g: Math.random() * 6 })); publico.frustumCulled = false; quien.forEach((_, i) => publico.setColorAt(i, tono.set(['#ff4757', '#ffffff', '#ffd23f', '#2f8bff', '#2fd65b'][i % 5]))); m.escena.add(publico);
    // Jaula, jugadores, bate, pelota y aro
    for (const x of [-5, 5]) for (const z of [-9, 1]) cajon(0.16, 6, 0.16, '#dfe9ff', x * 1.4, 3, z);
    const g = m.gente(2), bateador = m.futbolista(g[0]?.id || 'bateador', { camisa: '#ff4757', yaw: Math.PI / 2, tam: 1.12 }), lanzador = m.futbolista(g[1]?.id || 'lanzador', { camisa: '#2459e6', tam: 1.1 });
    bateador.grupo.position.set(-1.05, 0, 0.15); lanzador.grupo.position.set(0, 0.1, LANZA);
    const bate = new T.Group(); bate.add(f.pieza(f.cil(0.085, 0.045, 1.25, 14), '#d08a45', [0, 0.62, 0])); m.agregar(bate);
    const pelota = f.pieza(f.bola(0.15, 18), '#ffffff', [], [], { luz: 0.35 }); m.agregar(pelota); const estela = m.estela('#ffffff', 14, 0.12);
    const aro = new T.Mesh(new T.TorusGeometry(0.34, 0.035, 8, 36), new T.MeshBasicMaterial({ color: '#ffd23f', transparent: true, depthWrite: false })), fijo = new T.Mesh(new T.RingGeometry(0.3, 0.36, 36), new T.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.8, depthWrite: false })); m.escena.add(aro, fijo);
    const sombra = new T.Mesh(new T.CircleGeometry(0.5, 16), new T.MeshBasicMaterial({ color: '#0c2047', transparent: true, opacity: 0.35, depthWrite: false })); sombra.rotation.x = -Math.PI / 2; m.escena.add(sombra);

    let n = 0, fase = 'espera', t = 0.9, tiro = null, golpe = null, swing = 0, racha = 0, mejorRacha = 0, jonrones = 0, lejos = 0, zona = 1, vistos = [0, 0, 0];
    const casa = { pos: null, mira: null };
    function otra() {
        n++; zona = Math.floor(Math.random() * 3); const nombres = Object.keys(CLASES), clase = n < 3 ? 'recta' : nombres[Math.floor(Math.random() * nombres.length)];
        tiro = { clase, ...CLASES[clase], oro: n === TOTAL, x: (Math.random() - 0.5) * 0.4, y: ALTO + (Math.random() - 0.5) * 0.4, movio: false }; tiro.t *= 1 - n * 0.012; fase = 'prepara'; t = 0; estela.limpiar(); estela.color(tiro.oro ? '#ffbf1f' : tiro.color); pelota.material = f.mat(tiro.oro ? '#ffbf1f' : '#ffffff', { luz: 0.4 });
        if (tiro.oro) m.aviso('Bola de oro: vale triple', 'grande');
    }
    function abanicar() {
        if (fase !== 'vuela' || tiro.movio) return;
        tiro.movio = true; swing = 1; m.sonar('robo');
        const r = batazo(t - tiro.t); if (r.tipo === 'strike') return;
        const p = pelota.position.clone(); golpe = { ...r, t: 0, de: p, dura: r.tipo === 'foul' ? 1.3 : 1.3 + r.distancia / 75 }; fase = 'batazo'; t = 0;
        const bueno = r.tipo === 'jonron'; m.sonar(bueno ? 'super' : 'tiro'); m.impacto(bueno ? 130 : 60); m.sacudir(bueno ? 1.1 : 0.5); m.vibrar(bueno ? 80 : 30); m.tronar(p, bueno ? 30 : 10); if (bueno) { m.camaraLenta(0.4, 0.35); m.flotante('¡Se va, se va…!', p, 'oro'); }
    }
    function strike() { racha = 0; m.combo(0); m.sonar('silbato'); m.flotante(tiro.movio ? 'Strike' : 'La dejaste pasar', new T.Vector3(0, 1.7, 0), 'malo'); fase = 'espera'; t = 0.9; }
    function caer() {
        const p = pelota.position;
        if (golpe.tipo === 'foul') { racha = 0; m.combo(0); m.flotante('Foul', { x: m.ancho / 2, y: m.alto * 0.4 }, 'malo'); } else {
            const sector = golpe.angulo < -0.26 ? 0 : golpe.angulo > 0.26 ? 2 : 1, brilla = sector === zona, hr = golpe.tipo === 'jonron'; racha++; mejorRacha = Math.max(mejorRacha, racha); lejos = Math.max(lejos, golpe.distancia); if (hr) jonrones++; vistos[sector]++;
            const vale = (golpe.distancia * 2 + (hr ? 200 : 0)) * (brilla ? 2 : 1) * (tiro.oro ? 3 : 1) * (1 + (multiplo(racha, 3, 3) - 1) * 0.5);
            m.combo(racha); m.puntos(vale, { x: m.ancho / 2, y: m.alto * 0.42 }, `${golpe.distancia} m`, hr ? 'oro' : 'bien');
            if (hr) { m.aviso(brilla ? '¡Jonrón doble!' : '¡Jonrón!', 'grande'); m.sonar('gol'); m.tronar(p, 110, { fuerza: 4 }); } else m.sonar('superListo');
        }
        fase = 'regresa'; t = 0.85;
    }
    return {
        medida() { m.parado ? m.encuadrar([1.2, 2.5, 6.8], [0, 1.6, -3], 5.4, 8) : m.encuadrar([1.5, 2.3, 6], [0, 1.6, -3], 9, 5); casa.pos = m.cam.pos.clone(); casa.mira = m.cam.mira.clone(); },
        toque(fase) { if (fase === 'baja') abanicar(); },
        tecla(k, abajo) { if (k === ' ' && abajo) abanicar(); },
        cuadro(dt, fin) {
            m.estado(`<span class="ar-dato"><i class="fa-solid fa-baseball"></i> ${Math.max(0, TOTAL - n)}</span>`); t += fase === 'espera' || fase === 'regresa' ? -dt : dt; swing = Math.max(0, swing - dt * 2.6);
            if (fase === 'espera' && t <= 0 && !fin) { if (n >= TOTAL) m.terminar('¡Fin del turno!'); else otra(); }
            else if (fase === 'prepara' && t > 0.8) { fase = 'vuela'; t = 0; m.sonar('pase'); if (n > 2) m.flotante(tiro.texto, new T.Vector3(0, 3, LANZA)); }
            else if (fase === 'vuela') {
                const u = t / tiro.t, curva = tiro.clase === 'curva' ? Math.sin(u * Math.PI) * 1.5 : tiro.clase === 'sube' ? Math.sin(u * 13) * 0.3 * (1 - u) : 0; pelota.position.set(tiro.x * u + curva, 1.75 + (tiro.y - 1.75) * u + (tiro.clase === 'cambio' ? 1.5 : 0.35) * 4 * u * (1 - u), LANZA + 0.6 - (LANZA + 0.6) * u);
                if (t > tiro.t + 0.2) strike();
            } else if (fase === 'batazo') {
                golpe.t += dt; const u = Math.min(1, golpe.t / golpe.dura), d = golpe.distancia * u; pelota.position.set(golpe.de.x + Math.sin(golpe.angulo) * d, golpe.de.y * (1 - u) + 4 * u * (1 - u) * (6 + golpe.distancia * 0.2) + (golpe.tipo === 'jonron' ? u * 6 : 0.1), golpe.de.z - Math.cos(golpe.angulo) * d); if (u >= 1) caer();
            } else if (fase === 'regresa' && t <= 0) { fase = 'espera'; t = 0.45; estela.limpiar(); }
            const vuela = fase === 'vuela', fuera = fase === 'batazo' || fase === 'regresa'; pelota.visible = vuela || fuera; pelota.scale.setScalar(fuera ? 1 + Math.min(5, golpe.distancia * Math.min(1, golpe.t / golpe.dura) / 14) : 1); pelota.rotation.x += dt * 18; estela.poner(pelota.position, vuela || fase === 'batazo');
            sombra.visible = pelota.visible; sombra.position.set(pelota.position.x, 0.08, pelota.position.z);
            fijo.visible = aro.visible = vuela && !tiro.movio; if (vuela) { fijo.position.set(tiro.x, tiro.y, 0); aro.position.copy(fijo.position); const u = t / tiro.t; aro.scale.setScalar(Math.max(0.3, 1 + (1 - u) * 3.4)); aro.material.color.set(Math.abs(t - tiro.t) < 0.05 ? '#2fd65b' : '#ffd23f'); }
            zonas.forEach(({ o }, i) => { const si = i === zona && fase !== 'espera'; o.material.emissiveIntensity = si ? 0.7 + Math.sin(m.t * 7) * 0.25 : 0; letras[i].visible = true; });
            // La cámara sigue los batazos
            const k = Math.min(1, dt * (fuera ? 3 : 5)), p = pelota.position; if (fase === 'batazo' && golpe.tipo !== 'foul') { m.cam.pos.lerp(aux.position.set(casa.pos.x + p.x * 0.35, 3.5 + p.y * 0.35, casa.pos.z + p.z * 0.42), k); m.cam.mira.lerp(p, k * 1.6); } else if (fase !== 'regresa') { m.cam.pos.lerp(casa.pos, k); m.cam.mira.lerp(casa.mira, k); }
            // Cuerpos
            const e = Math.sin(Math.min(1, (1 - swing) * 1.7) * Math.PI / 2) * (swing > 0 ? 1 : 0), listo = Math.sin(m.t * 4) * 0.05; bateador.pose({ giro: -0.35 + e * 1.5, hombroI: 1.35, hombroD: 1.35, codoI: 0.9 - e * 0.7, codoD: 0.9 - e * 0.7, abreI: -0.25, abreD: -0.25, musloI: 0.25 + e * 0.2, rodillaI: -0.4, musloD: 0.05, rodillaD: -0.35, inclina: 0.1, y: listo * 0.4 - 0.05 });
            const giro = -2.5 + e * 3.3; bate.position.set(-0.78, 1.15 + listo * 0.4, 0.15 - 0.05); bate.rotation.set(0, 0, 0); bate.rotation.order = 'YXZ'; bate.rotation.y = -giro + Math.PI; bate.rotation.x = -(0.5 + e * 1.05);
            const w = fase === 'prepara' ? t / 0.8 : vuela && t < 0.3 ? 1 + t / 0.3 : 0; lanzador.pose(w ? { hombroD: w < 1 ? w * 3 : 3 - (w - 1) * 2.4, codoD: w < 1 ? 1.2 : 0.2, musloI: Math.sin(Math.min(2, w) * Math.PI / 2) * 1.3, rodillaI: -0.9, inclina: w > 1 ? 0.45 : -0.15 } : { y: Math.sin(m.t * 3) * 0.02 });
            quien.forEach((q, i) => { const r = RADIO + 4 + q.f * 5, a = q.a, salta = fase === 'regresa' && golpe?.tipo === 'jonron' ? 2.4 : 0.35; aux.position.set(Math.sin(a) * r, 7.6 + q.f * 3.9 + Math.abs(Math.sin(m.t * 7 + q.g)) * salta, -Math.cos(a) * r); aux.updateMatrix(); publico.setMatrixAt(i, aux.matrix); }); publico.instanceMatrix.needsUpdate = true;
        },
        hechos: () => ({ jonrones, lejos, racha: mejorRacha }),
    };
}
