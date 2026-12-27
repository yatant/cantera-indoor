// Corcholatas (Cancha Azul): futbol por turnos. Se jala una corcholata como resortera y se suelta. Gana quien meta
// 3 goles; hay 14 tiros por lado. El rival piensa con la misma física (fisica.js → tiroRival).
import { pasoDiscos, resortera, simularTiro, tiroRival, MESA } from './fisica.js';

const META = 3, TURNOS = 14, LUGARES = [[0, 21], [-7.5, 13.5], [7.5, 13.5], [-3.6, 6.5], [3.6, 6.5]];

export async function crear(m) {
    const { T, f } = m;
    m.cielo({ sombra: 30, sobre: [0, 0, 0], niebla: [90, 240] });
    const mesa = new T.Group(); m.escena.add(mesa);
    const c = await m.cancha('f7', 0); if (c) mesa.add(c.grupo);
    for (const [x, z] of [[-19, -20], [19, -20], [-19, 18], [19, 18]]) mesa.add(m.palmera(x, z, 1.8));

    /** Corcholata: disco con dientes y el número (o la estrella) arriba. */
    function corcholata(color, borde, numero) {
        const g = new T.Group(), r = 1.45;
        g.add(f.pieza(f.cil(r, r * 1.02, 0.5, 40), color, [0, 0.35, 0]), f.pieza(f.cil(r * 0.78, r * 0.78, 0.56, 32), '#ffffff', [0, 0.36, 0], [], { borde: false }));
        for (let i = 0; i < 20; i++) { const a = i / 20 * Math.PI * 2; g.add(f.pieza(f.caja(0.3, 0.42, 0.2, 0.06, 0.03), borde, [Math.cos(a) * r, 0.28, Math.sin(a) * r], [0, -a + Math.PI / 2, 0], { borde: false })); }
        const n = m.letrero(String(numero), 1.5, 1.5, { fondo: '#ffffff', tinta: color }); n.rotation.x = -Math.PI / 2; n.position.y = 0.66; n.scale.setScalar(0.75);
        g.add(n); g.userData.numero = n;
        return m.sombras(g);
    }
    const discos = [], dibujos = [];
    for (const eq of [0, 1]) LUGARES.forEach((_, i) => { discos.push({ x: 0, z: 0, vx: 0, vz: 0, r: 1.45, m: 1, eq, balon: false }); dibujos.push(corcholata(eq ? '#2459e6' : '#ff4757', eq ? '#1a3fa8' : '#c81f33', i + 1)); });
    discos.push({ x: 0, z: 0, vx: 0, vz: 0, r: 0.85, m: 0.42, eq: -1, balon: true }); dibujos.push(f.crear('balon')); dibujos[10].scale.setScalar(0.85);
    dibujos.forEach(d => { mesa.add(d); m.sombras(d); });
    const balon = discos[10];
    // Aro bajo las corcholatas que se pueden mover, línea de tiro y flecha de fuerza
    const aros = LUGARES.map(() => { const a = new T.Mesh(new T.RingGeometry(1.6, 1.95, 32), new T.MeshBasicMaterial({ color: '#ffd23f', transparent: true, depthWrite: false })); a.rotation.x = -Math.PI / 2; mesa.add(a); return a; });
    const puntitos = Array.from({ length: 22 }, () => { const p = new T.Mesh(new T.CircleGeometry(0.24, 12), new T.MeshBasicMaterial({ color: '#ffffff', transparent: true, depthWrite: false })); p.rotation.x = -Math.PI / 2; p.position.y = 0.12; p.visible = false; mesa.add(p); return p; });
    const liga = new T.Mesh(new T.BoxGeometry(1, 0.12, 1), new T.MeshBasicMaterial({ color: '#ff4757', transparent: true, opacity: 0.85 })); liga.visible = false; mesa.add(liga);

    let turno = 0, tiros = [TURNOS, TURNOS], goles = [0, 0], rueda = false, jala = null, espera = 0.6, saque = 0, tocado = false, ultimoToco = 0;
    function acomodar() { for (let i = 0; i < 10; i++) { const [x, z] = LUGARES[i % 5], s = i < 5 ? 1 : -1; Object.assign(discos[i], { x: x * s, z: z * s, vx: 0, vz: 0 }); } Object.assign(balon, { x: 0, z: 0, vx: 0, vz: 0 }); }
    acomodar();
    const mundo = (d, y = 1) => mesa.localToWorld(new T.Vector3(d.x, y, d.z));
    const ficha = () => m.estado(`<span class="ar-marcador"><b class="mio">${goles[0]}</b><i>${turno ? 'Le toca al rival' : 'Tu tiro'} · ${tiros[0]}</i><b class="suyo">${goles[1]}</b></span>`);
    function suelto(i, t) { discos[i].vx = t.vx; discos[i].vz = t.vz; rueda = true; tocado = false; tiros[turno]--; m.sonar('tiro'); m.vibrar(15); }
    function gol(lado) {
        const mio = lado < 0;
        goles[mio ? 0 : 1]++; rueda = false; saque = 1.7; turno = mio ? 1 : 0;
        const p = mundo({ x: 0, z: lado * MESA.z }, 2);
        m.tronar(p, 90, { fuerza: 2.4, colores: mio ? ['#ff4757', '#ffffff', '#ffd23f'] : ['#2459e6', '#ffffff'] }); m.sacudir(1); m.camaraLenta(0.35, 0.5); m.vibrar(mio ? 90 : 40);
        if (mio) { m.puntos(500, p, '¡Gol!', 'oro'); m.sonar('gol'); m.aviso('¡Gol!', 'grande'); } else { m.sonar('golContra'); m.aviso('Gol del rival', 'malo'); }
    }
    function revisar() {
        const [a, b] = goles;
        if (a >= META || b >= META || (tiros[0] <= 0 && tiros[1] <= 0)) {
            if (a > b) { const extra = 300 + (a >= META ? tiros[0] * 60 : 0); m.puntos(extra, { x: m.ancho / 2, y: m.alto * 0.62 }, 'Ganaste', 'oro'); }
            m.terminar(a > b ? '¡Ganaste!' : a < b ? 'Ganó el rival' : 'Empate', a >= b);
            return true;
        }
        if (tiros[turno] <= 0) turno = 1 - turno;   // a quien ya no le quedan tiros no se le espera
        return false;
    }
    /** Un balón parado en la esquina no lo alcanza nadie: regresa al centro (o al hueco más cercano). */
    function sacarDeEsquina() {
        if (Math.abs(balon.x) < MESA.x - 2.6 || Math.abs(balon.z) < MESA.z - 2.6) return;
        const hueco = [0, 4, -4, 8, -8].find(x => discos.slice(0, 10).every(d => Math.hypot(d.x - x, d.z) > d.r + balon.r + 0.2)) ?? 0;
        Object.assign(balon, { x: hueco, z: 0, vx: 0, vz: 0 }); m.sonar('silbato'); m.flotante('Balón al centro', mundo(balon, 2), 'oro');
    }
    function apuntar() {
        const t = jala && resortera(jala.x, jala.z); puntitos.forEach(p => { p.visible = false; }); liga.visible = !!t;
        if (!t) return;
        const d = discos[jala.i], l = Math.min(9, Math.hypot(jala.x, jala.z)), nx = -jala.x / Math.hypot(jala.x, jala.z), nz = -jala.z / Math.hypot(jala.x, jala.z);
        const lejos = 3 + t.fuerza * 21;
        puntitos.forEach((p, i) => { const u = 1.9 + i * 1.05; let x = d.x + nx * u, z = d.z + nz * u; if (u > lejos || Math.abs(z) > MESA.z) return; if (Math.abs(x) > MESA.x) x = Math.sign(x) * (2 * MESA.x - Math.abs(x)); p.position.x = x; p.position.z = z; p.visible = true; p.material.opacity = 1 - u / lejos * 0.7; });
        liga.position.set(d.x - nx * l / 2, 0.15, d.z - nz * l / 2); liga.scale.set(0.35 + t.fuerza * 0.7, 1, l); liga.rotation.y = Math.atan2(nx, nz); liga.material.color.set(t.fuerza > 0.8 ? '#ff4757' : t.fuerza > 0.45 ? '#ffd23f' : '#2fd65b');
    }
    const enMesa = (p) => { const q = m.enPlano(p, 'y', 0.5); return q && mesa.worldToLocal(q); };
    return {
        medida() { mesa.rotation.y = m.parado ? 0 : -Math.PI / 2; dibujos.slice(0, 10).forEach(d => { d.userData.numero.rotation.z = m.parado ? 0 : Math.PI / 2; }); m.parado ? m.encuadrar([0, 56, 25], [0, 0, 1.5], 31.5, 56) : m.encuadrar([0, 47, 27], [0, 0, 0.5], 56, 31); },
        toque(fase, p) {
            if (turno || rueda || saque > 0) { jala = null; return; }
            const q = enMesa(p); if (!q) return;
            if (fase === 'baja') { const cerca = discos.slice(0, 5).map((d, i) => ({ i, l: Math.hypot(d.x - q.x, d.z - q.z) })).sort((a, b) => a.l - b.l)[0]; if (cerca.l < 3.4) jala = { i: cerca.i, x: 0, z: 0, x0: q.x, z0: q.z }; } else if (jala) { jala.x = q.x - jala.x0; jala.z = q.z - jala.z0; if (fase === 'sube') { const t = resortera(jala.x, jala.z), i = jala.i; jala = null; if (t) suelto(i, t); } }
            apuntar();
        },
        cuadro(dt, fin) {
            ficha();
            if (saque > 0) { saque -= dt; const o = balon; o.z += o.vz * dt * 0.2; if (saque <= 0 && !fin && !revisar()) { acomodar(); espera = 0.7; } } else if (rueda) {
                const r = pasoDiscos(discos, dt);
                for (const [i, j, v] of r.choques) if (v > 3) {
                    const conBalon = j === 10, x = (discos[i].x + discos[j].x) / 2, z = (discos[i].z + discos[j].z) / 2;
                    if (m.t - ultimoToco > 0.05) { m.sonar(conBalon ? 'pase' : 'robo'); ultimoToco = m.t; }
                    if (v > 14) { m.sacudir(Math.min(0.55, v / 50)); m.tronar(mundo({ x, z }, 0.8), 6); }
                    if (conBalon && !turno && !tocado) { tocado = true; m.puntos(25, mundo(balon), ''); }
                }
                if (r.gol) gol(r.gol); else if (r.quietos) { rueda = false; turno = 1 - turno; espera = 0.55; if (!fin && !revisar()) sacarDeEsquina(); }
            } else if (!fin && turno) { espera -= dt; if (espera <= 0) { const t = tiroRival(discos, { error: goles[1] > goles[0] ? 0.16 : goles[0] > goles[1] ? 0.05 : 0.1, intentos: m.alta ? 40 : 24 }); suelto(t.i, t); } }
            discos.forEach((d, i) => {
                const o = dibujos[i], v = Math.hypot(d.vx, d.vz); o.position.set(d.x, d.balon ? 0.85 : 0, d.z);
                if (d.balon) { o.rotation.x += d.vz * dt / 0.85; o.rotation.z -= d.vx * dt / 0.85; } else o.rotation.y += v * dt * 0.05;
            });
            aros.forEach((a, i) => { const si = !turno && !rueda && saque <= 0 && !fin; a.visible = si; a.position.set(discos[i].x, 0.1, discos[i].z); a.scale.setScalar(1 + Math.sin(m.t * 5) * 0.05); a.material.opacity = jala ? (jala.i === i ? 1 : 0.15) : 0.75; });
            if (!jala) { liga.visible = false; puntitos.forEach(p => { p.visible = false; }); }
        },
        hechos: () => ({ goles: goles[0], ganados: goles[0] > goles[1] ? 1 : 0 }),
        // Para revisar la jugada desde las pruebas del navegador
        depurar: { discos, simularTiro },
    };
}
