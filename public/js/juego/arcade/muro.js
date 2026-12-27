// Muro de cristal (Pádel Negra): rompe-bloques con raqueta. Entre más bloques rompas sin que la bola regrese, más
// valen. De los bloques con estrella caen cápsulas: multibola, raqueta grande, bola de fuego y vida.
import { reboteRaqueta, tocaBloque, nivelMuro, multiplo, limitar } from './fisica.js';
import { vidasHtml } from './escenario.js';

const LX = 4.85, FONDO = -9.75, RZ = 7.4, R = 0.2, COLS = 8, W = 1.16, D = 0.62, Y = 0.55;
const FILAS = ['#ff4757', '#ffbf1f', '#2fd65b', '#38bdf8', '#2f8bff', '#ffffff', '#ff6a70'];
const PREMIOS = { bolas: ['#ffffff', 'Multibola'], grande: ['#2fd65b', 'Raqueta grande'], fuego: ['#ff5a3f', 'Bola de fuego'], vida: ['#ff4757', '+1 vida'] };

export async function crear(m) {
    const { T, f } = m;
    m.cielo({ sombra: 13, sobre: [0, 0, 0] });
    m.padel('padelNegra');
    m.escena.traverse(o => { if (o.isMesh && Math.abs(o.position.x) < 1 && o.parent?.children.length > 40 && o.position.y > 1) o.visible = false; });   // sin red: aquí estorba
    for (const [x, z] of [[-10, -9], [10, -9], [-11, 3], [11, 3]]) m.palmera(x, z, 1.3);
    const raqueta = new T.Group(); raqueta.add(f.pieza(f.caja(2, 0.6, 0.42, 0.18, 0.07), '#ffd23f', [0, 0, 0]), f.pieza(f.caja(1.5, 0.64, 0.46, 0.1, 0.04), '#ff4757', [0, 0, 0], [], { borde: false })); m.agregar(raqueta);
    const geo = f.caja(W * 0.92, 0.8, D * 0.88, 0.14, 0.07);
    let bloques = [], bolas = [], capsulas = [], nivel = 0, vidas = 3, racha = 0, mejorRacha = 0, rotos = 0, x = 0, fx = 0, grande = 0, fuego = 0, entre = 0, teclas = {}, golpe = 0, pegada = null;
    const media = () => (grande > 0 ? 1.55 : 1);
    const rapidez = () => Math.min(17, 9.5 + nivel * 0.55 + Math.min(3, rotos * 0.012));
    function pasar() {
        nivel++; bloques.forEach(q => q.o.removeFromParent());
        bloques = nivelMuro(nivel, COLS).map(q => {
            const o = f.pieza(geo, q.tipo === 'duro' ? '#a9b7d0' : FILAS[q.f % 7], [], [], { luz: 0.12 });
            if (q.tipo === 'sorpresa') { const e = f.estrella(0.3, '#ffd23f', 0.14); e.position.set(0, 0.42, 0.1); e.rotation.x = -1; o.add(e); }
            m.agregar(o); return { ...q, o, x: (q.c - (COLS - 1) / 2) * (W + 0.04), z: -8.6 + q.f * (D + 0.12), w: W * 0.92, d: D * 0.88, sale: -(q.f * 0.07 + q.c * 0.025) };
        });
        bolas.forEach(quitar); bolas = []; nueva(); m.aviso(`Nivel ${nivel}`, 'grande'); m.sonar('superListo');
    }
    function quitar(b) { b.o.removeFromParent(); b.estela.malla.removeFromParent(); }
    function nueva(de = null, a = 0) {
        const o = f.pieza(f.bola(R, 16), '#d9f24b', [], [], { luz: 0.5 }); m.agregar(o);
        const b = { o, estela: m.estela('#e9ff70', 8, 0.15), x: de ? de.x : x, z: de ? de.z : RZ - 0.5, vx: 0, vz: 0 };
        if (de) Object.assign(b, { vx: Math.sin(a) * rapidez(), vz: -Math.cos(a) * rapidez() }); else pegada = { b, t: 1.1 };
        bolas.push(b); return b;
    }
    const V = (q, y = 1) => new T.Vector3(q.x, y, q.z);
    function romper(q) {
        q.golpes--; m.sonar('pase');
        if (q.golpes > 0) { q.o.material = f.mat('#ffd23f', { luz: 0.2 }); q.tiembla = 0.2; return; }
        bloques.splice(bloques.indexOf(q), 1); q.o.removeFromParent(); rotos++; racha++; mejorRacha = Math.max(mejorRacha, racha);
        m.combo(racha, 'seguidos'); m.puntos(40 * multiplo(racha, 3, 8), V(q), '', racha > 5 ? 'oro' : 'bien'); m.tronar(V(q), 9, { colores: [FILAS[q.f % 7], '#ffffff'] }); m.sacudir(Math.min(0.5, 0.12 + racha * 0.03)); m.vibrar(8); if (racha > 3) m.sonar('boton');
        if (q.tipo === 'sorpresa') { const tipo = ['bolas', 'grande', 'fuego', 'bolas', vidas < 3 ? 'vida' : 'grande'][Math.floor(Math.random() * 5)], o = f.pieza(f.caja(0.95, 0.5, 0.5, 0.24, 0.05), PREMIOS[tipo][0], [], [], { luz: 0.3 }); m.agregar(o); capsulas.push({ tipo, o, x: q.x, z: q.z }); }
        if (!bloques.length) { m.puntos(500 * nivel, { x: m.ancho / 2, y: m.alto * 0.4 }, '¡Muro limpio!', 'oro'); m.sonar('gol'); m.tronar(new T.Vector3(0, 2, -4), 70, { fuerza: 1.6 }); m.camaraLenta(0.4, 0.5); entre = 1.1; }
    }
    function premio(c) {
        m.puntos(100, V(c), PREMIOS[c.tipo][1], 'oro'); m.sonar('poderDef');
        if (c.tipo === 'bolas') bolas.slice(0, 3).forEach(b => { if (pegada?.b === b) return; const a = Math.atan2(b.vx, -b.vz); nueva(b, a + 0.35); nueva(b, a - 0.35); });
        if (c.tipo === 'grande') grande = 12; if (c.tipo === 'fuego') { fuego = 7; m.sonar('tiroFuego'); } if (c.tipo === 'vida') vidas = Math.min(3, vidas + 1);
    }
    const soltar = () => { if (!pegada) return; Object.assign(pegada.b, reboteRaqueta((Math.random() - 0.5) * 0.7, rapidez())); pegada = null; m.sonar('tiro'); };
    pasar();
    return {
        medida() { m.parado ? m.encuadrar([0, 17, 13.5], [0, 0, -0.9], 11.3, 20.5) : m.encuadrar([0, 16, 13], [0, 0, -0.4], 14, 17.2); },
        toque(fase, p) { const q = m.enPlano(p, 'z', RZ) || m.enPlano(p, 'y', Y), r = m.enPlano(p, 'y', Y); fx = limitar((r || q)?.x ?? fx, -LX, LX); if (fase === 'sube') soltar(); },
        tecla(k, abajo) { teclas[k] = abajo; if (k === ' ' && abajo) soltar(); },
        cuadro(dt, fin) {
            m.estado(vidasHtml(vidas, 3)); grande = Math.max(0, grande - dt); fuego = Math.max(0, fuego - dt); golpe = Math.max(0, golpe - dt * 5);
            fx = limitar(fx + ((teclas.arrowright ? 1 : 0) - (teclas.arrowleft ? 1 : 0)) * dt * 13, -LX + media(), LX - media()); x += (fx - x) * (1 - Math.exp(-dt * 26));
            raqueta.position.set(x, Y, RZ + golpe * 0.2); raqueta.scale.set(media() * (1 + golpe * 0.12), 1 - golpe * 0.15, 1); raqueta.rotation.z = (x - fx) * 0.12;
            for (const q of bloques) { q.sale = Math.min(1, q.sale + dt * 3.4); const s = Math.max(0.001, q.sale); q.tiembla = Math.max(0, (q.tiembla || 0) - dt); q.o.position.set(q.x + Math.sin(m.t * 70) * q.tiembla * 0.3, Y + (1 - s) * 5, q.z); q.o.scale.setScalar(s); }
            if (entre > 0) { entre -= dt; if (entre <= 0 && !fin) pasar(); }
            if (pegada) { pegada.b.x = x; pegada.b.z = RZ - 0.5; pegada.t -= dt; if (pegada.t <= 0 && !fin) soltar(); }
            for (const b of [...bolas]) {
                const pasos = 3; for (let k = 0; k < pasos && !fin && entre <= 0 && pegada?.b !== b; k++) {
                    const h = dt / pasos; b.x += b.vx * h; b.z += b.vz * h;
                    if (Math.abs(b.x) > LX - R && b.x * b.vx > 0) { b.vx *= -1; m.sonar('boton'); } if (b.z < FONDO + R && b.vz < 0) { b.vz *= -1; m.sonar('atajada'); }
                    // Que nunca se quede rebotando de lado
                    if (Math.abs(b.vz) < rapidez() * 0.22) b.vz = (Math.sign(b.vz) || 1) * rapidez() * 0.24;
                    if (b.vz > 0 && b.z > RZ - 0.42 && b.z < RZ + 0.3 && Math.abs(b.x - x) < media() + R + 0.08) { Object.assign(b, reboteRaqueta((b.x - x) / media(), rapidez())); b.z = RZ - 0.44; golpe = 1; m.sonar('tiro'); m.vibrar(10); if (bolas.length === 1 || racha > 12) { racha = 0; m.combo(0); } }
                    for (const q of bloques) { const e = tocaBloque(b, q, R); if (!e) continue; if (fuego <= 0 || q.golpes > 1) { if (e === 'x') b.vx = Math.abs(b.vx) * Math.sign(b.x - q.x || 1); else b.vz = Math.abs(b.vz) * Math.sign(b.z - q.z || 1); } romper(q); break; }
                }
                b.o.position.set(b.x, Y, b.z); b.estela.color(fuego > 0 ? '#ff5a3f' : '#e9ff70'); b.o.material = f.mat(fuego > 0 ? '#ff5a3f' : '#d9f24b', { luz: 0.6 }); b.estela.poner(b.o.position);
                if (b.z > 9.8) { quitar(b); bolas.splice(bolas.indexOf(b), 1); }
            }
            if (!bolas.length && !fin && entre <= 0) { vidas--; racha = 0; m.combo(0); m.sonar('golContra'); m.sacudir(0.9); m.vibrar(90); if (vidas <= 0) m.terminar('¡Se acabó!'); else { m.aviso(vidas === 1 ? 'Última vida' : 'Te quedan 2', 'malo'); nueva(); } }
            for (const c of [...capsulas]) { c.z += dt * 4.6; c.o.position.set(c.x, Y + 0.2, c.z); c.o.rotation.x += dt * 3; const toma = Math.abs(c.z - RZ) < 0.5 && Math.abs(c.x - x) < media() + 0.45; if (toma && !fin) premio(c); if (toma || c.z > 9.6) { c.o.removeFromParent(); capsulas.splice(capsulas.indexOf(c), 1); } }
        },
        hechos: () => ({ bloques: rotos, racha: mejorRacha }),
    };
}
