// Tiro maestro (Cancha Roja): 60 segundos para romper blancos en la portería. Se desliza el dedo hacia donde va el
// tiro y la curva del trazo le da efecto. El portero y la barrera se van complicando.
import { leerTrazo, vuelo, multiplo, limitar } from './fisica.js';
import { relojHtml } from './escenario.js';

const LINEA = 91, ANCHO = 3.28, ALTO = 3.2, SALIDA = { x: 0, y: 0.24, z: 12 };

export async function crear(m) {
    const { T, f } = m;
    m.cielo({ sombra: 13, sobre: [0, 0, 5] });
    await m.cancha('mini6', LINEA);
    for (const [x, z] of [[-15, -5], [15, -6], [-17, 9], [17, 10]]) m.palmera(x, z, 1.5);
    const portero = m.futbolista('portero-tiro', { camisa: '#ffd23f', short: '#122a5e', portero: true, numero: 1 });
    const pateador = m.futbolista(m.gente(1)[0]?.id || 'pateador', { camisa: '#2f8bff', yaw: Math.PI });
    const barrera = [0, 1, 2].map(i => { const p = m.futbolista(`barrera-${i}`, { camisa: '#ffffff', short: '#ff4757', numero: i + 2 }); p.grupo.visible = false; return p; });

    const balones = Array.from({ length: 5 }, () => { const o = f.crear('balon'); o.scale.setScalar(0.24); m.agregar(o); o.visible = false; return { o, vivo: false, estela: m.estela('#ffffff') }; });
    const listo = f.crear('balon'); listo.scale.setScalar(0.24); m.agregar(listo);
    const COLORES = ['#ffffff', '#ff4757', '#ffffff', '#ff4757'];
    const blancos = [0, 1, 2].map(() => {
        const g = new T.Group(), aros = [0.62, 0.45, 0.28, 0.13].map((r, i) => { const d = new T.Mesh(new T.CylinderGeometry(r, r, 0.06 + i * 0.02, 28), f.mat(COLORES[i], { luz: 0.25 })); d.rotation.x = Math.PI / 2; g.add(d); return d; });
        m.agregar(g);
        return { g, aros, x: 0, y: 1, vx: 0, sale: 0, oro: false, espera: 0 };
    });
    // La huella del dedo
    const huella = m.estela('#ffd23f', 18, 0.1);

    let reloj = 60, racha = 0, mejorRacha = 0, centros = 0, goles = 0, trazo = null, patada = 0, clavado = null, px = 0;
    const nivel = () => limitar((60 - reloj) / 60 + centros * 0.02, 0, 1.4);
    function poner(b, primero = false) {
        for (let k = 0; k < 12; k++) {
            b.x = (Math.random() - 0.5) * 2 * (ANCHO - 0.75); b.y = 0.75 + Math.random() * (ALTO - 1.5);
            if (blancos.every(o => o === b || o.espera > 0 || Math.hypot(o.x - b.x, o.y - b.y) > 1.35)) break;
        }
        b.oro = !primero && Math.random() < 0.16; b.vx = Math.random() < nivel() * 0.75 ? (Math.random() < 0.5 ? -1 : 1) * (0.6 + nivel()) : 0; b.sale = 0; b.espera = 0;
        b.aros.forEach((d, i) => { d.material = f.mat(b.oro ? (i % 2 ? '#ffffff' : '#ffbf1f') : COLORES[i], { luz: b.oro ? 0.5 : 0.25 }); });
    }
    blancos.forEach(b => poner(b, true));

    function tirar(a, { efecto, tiempo }) {
        const b = balones.find(x => !x.vivo);
        if (!b) return;
        Object.assign(b, { vivo: true, u: 0, a: { x: a.x, y: Math.max(0.24, a.y), z: 0 }, efecto, tiempo, cae: 0, listo: false }); b.o.visible = true; b.estela.limpiar(); b.estela.color(Math.abs(efecto) > 0.25 ? '#ffd23f' : '#ffffff');
        patada = 0.32; m.sonar('tiro'); m.vibrar(12);
        // El portero se avienta si alcanza a leer el tiro
        if (Math.random() < 0.42 + nivel() * 0.3) clavado = { x: limitar(a.x - efecto * 0.5, -2.4, 2.4), y: limitar(a.y - 0.8, 0, 1.5), t: 0, dur: tiempo };
    }
    function llegar(b) {
        const { x, y } = b.a, p = b.o.position;
        if (barrera[0].grupo.visible && b.tapado) return;
        const enMarco = Math.abs(x) < ANCHO - 0.1 && y < ALTO - 0.1;
        const quien = portero.grupo.position, ataja = enMarco && Math.hypot(quien.x - x, (quien.y + 0.85) - y) < (clavado ? 0.72 : 0.6);
        const dado = blancos.filter(o => !o.espera && Math.hypot(o.x - x, o.y - y) < 0.76).sort((q, w) => Math.hypot(q.x - x, q.y - y) - Math.hypot(w.x - x, w.y - y))[0];
        if (!enMarco && !dado) {
            const poste = Math.abs(x) < ANCHO + 0.25 && y < ALTO + 0.25;
            racha = 0; m.combo(0); m.sonar(poste ? 'poste' : 'boton'); m.flotante(poste ? '¡Poste!' : 'Afuera', p, 'malo'); if (poste) { m.sacudir(0.4); b.rebota = true; }
            return;
        }
        if (ataja && !dado) { racha = 0; m.combo(0); m.sonar('atajada'); m.flotante('¡Atajada!', p, 'malo'); b.rebota = true; return; }
        goles++;
        if (!dado) { m.puntos(50, p, 'Gol'); m.sonar('atajada'); racha = 0; m.combo(0); return; }
        const d = Math.hypot(dado.x - x, dado.y - y), centro = d < 0.24, vale = centro ? 200 : d < 0.46 ? 120 : 70;
        racha++; mejorRacha = Math.max(mejorRacha, racha);
        const total = vale * multiplo(racha, 3) * (dado.oro ? 3 : 1);
        m.combo(racha); m.puntos(total, p, centro ? '¡Centro!' : '', centro ? 'oro' : 'bien');
        m.tronar(new T.Vector3(dado.x, dado.y, 0.3), centro ? 34 : 18, { colores: dado.oro ? ['#ffbf1f', '#ffffff'] : ['#ff4757', '#ffffff', '#ffd23f'] });
        m.sonar(centro ? 'gol' : 'superListo'); m.sacudir(centro ? 0.55 : 0.25); m.impacto(centro ? 70 : 30); m.vibrar(centro ? 40 : 15);
        if (centro) { centros++; reloj = Math.min(75, reloj + 2); m.flotante('+2 s', { x: 70, y: 90 }, 'bien'); }
        dado.espera = 0.35; dado.g.scale.setScalar(0.001);
    }

    return {
        medida() { m.parado ? m.encuadrar([0, 3.1, 18.5], [0, 1.9, 0], 8.4, 9) : m.encuadrar([0, 2.7, 17.5], [0, 1.55, 0], 9, 6.6); },
        toque(fase, p) {
            if (fase === 'baja') trazo = [p];
            else if (fase === 'mueve' && trazo) { trazo.push(p); const q = m.enPlano(p, 'z', 9); if (q) huella.poner(q); } else if (fase === 'sube' && trazo) {
                trazo.push(p); const r = leerTrazo(trazo), a = r && m.enPlano(p, 'z', 0);
                trazo = null; huella.limpiar();
                if (a) tirar({ x: limitar(a.x, -7, 7), y: limitar(a.y, 0.24, 6) }, r);
            }
        },
        cuadro(dt, fin) {
            if (!fin) { reloj -= dt; m.estado(relojHtml(reloj)); if (reloj <= 0) m.terminar(); }
            if (!trazo) huella.poner(SALIDA, false);
            for (const b of blancos) {
                if (b.espera > 0) { b.espera -= dt; if (b.espera <= 0) poner(b); else continue; }
                b.sale = Math.min(1, b.sale + dt * 4); b.x += b.vx * dt; if (Math.abs(b.x) > ANCHO - 0.7) { b.vx = -Math.sign(b.x) * Math.abs(b.vx); b.x = Math.sign(b.x) * (ANCHO - 0.7); }
                b.g.position.set(b.x, b.y, -0.12); b.g.scale.setScalar(Math.max(0.001, b.sale * (1 + Math.sin(b.sale * Math.PI) * 0.35)));
            }
            const hay = 60 - reloj > 26;
            barrera.forEach((p, i) => { p.grupo.visible = hay; if (hay) { const x = Math.sin(m.t * 0.7) * 1.7 + (i - 1) * 0.62; p.grupo.position.set(x, 0, 5.2); p.pose({ y: Math.max(0, Math.sin(m.t * 3)) * 0.12, abreI: 0.1, abreD: 0.1 }); } });
            for (const b of balones) {
                if (!b.vivo) { b.estela.poner(b.o.position, false); continue; }
                if (b.u < 1) {
                    b.u = Math.min(1, b.u + dt / b.tiempo); const q = vuelo(SALIDA, b.a, b.u, b.efecto, 0.5); b.o.position.set(q.x, q.y, q.z);
                    if (hay && !b.tapado && Math.abs(q.z - 5.2) < 0.45 && q.y < 1.75 && barrera.some(p => Math.abs(p.grupo.position.x - q.x) < 0.42)) { b.tapado = true; b.u = 1; b.rebota = true; racha = 0; m.combo(0); m.flotante('¡Barrera!', b.o.position, 'malo'); m.sonar('atajada'); }
                    if (b.u >= 1) { llegar(b); b.vy = b.rebota ? 2 : -1; }
                } else {
                    b.cae += dt; b.vy -= 12 * dt; const o = b.o.position; o.y = Math.max(0.24, o.y + b.vy * dt);
                    o.z += (b.rebota ? 5 : o.z > -1.6 ? -5 : 0) * dt;
                    if (b.cae > 0.55) { b.vivo = false; b.tapado = b.rebota = false; b.o.visible = false; }
                }
                b.o.rotation.x -= dt * 16; b.o.rotation.y += dt * b.efecto * 20; b.estela.poner(b.o.position, b.u < 1);
            }
            listo.position.set(SALIDA.x, SALIDA.y, SALIDA.z); listo.visible = !balones.every(b => b.vivo);
            // Portero: baila de lado a lado y se avienta
            if (clavado) {
                clavado.t += dt; const k = Math.min(1, clavado.t / clavado.dur), e = k * k * (3 - 2 * k), lado = Math.sign(clavado.x - px) || 1;
                portero.grupo.position.set(px + (clavado.x - px) * e, clavado.y * e, 0.35);
                portero.pose({ ladeo: -lado * e * 1.15, hombroI: 2.7 * e, hombroD: 2.7 * e, codoI: 0.1, codoD: 0.1 });
                if (clavado.t > clavado.dur + 0.35) { px = limitar(clavado.x, -2, 2); clavado = null; }
            } else { px += (Math.sin(m.t * (1.1 + nivel())) * 1.9 - px) * Math.min(1, dt * 4); portero.grupo.position.set(px, 0, 0.35); portero.pose({ y: Math.abs(Math.sin(m.t * 7)) * 0.06, abreI: 0.9, abreD: 0.9, codoI: 0.5, codoD: 0.5, inclina: 0.15 }); }
            patada = Math.max(0, patada - dt); const k = patada / 0.32;
            pateador.grupo.position.set(-0.75, 0, SALIDA.z + 0.75); pateador.pose({ musloD: Math.sin(k * Math.PI) * 1.3, rodillaD: -0.3 * k, hombroI: k, hombroD: -k, y: Math.sin(m.t * 3) * 0.015 });
        },
        hechos: () => ({ centros, racha: mejorRacha, goles }),
    };
}
