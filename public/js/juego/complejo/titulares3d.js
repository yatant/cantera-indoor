// Copa Cantera: tus 6 titulares, vivos en la Cancha Verde del complejo. Bailan, saludan y se pasan el balón; el de más
// poder trae corona y el lesionado se queda quieto. Son los mismos futbolistas de los partidos (personaje3d.js).
import { BAILES, COLOR_CAT, poseBaile, ponerPose } from '../poses3d.js';
import { lugarDe } from './lugares.js';

const TAM = 12, ALTO = 2.24;      // son de juguete: se ven grandes desde todo el complejo
/** Lugar de cada titular (0 = portero) respecto al centro de la cancha. */
const LUGAR = [[-62, -4], [-28, -26], [-28, 26], [4, 0], [36, -24], [36, 24]];

/** Regresa { poner(lista), avanzar(dt, frente), festejar() }; `lista` = [{ id, portero, dorsal, categoria, estrella, herido }]. */
export async function crearTitulares(T, f, escena) {
    const p3d = await import('../personaje3d.js');
    const [base, { UNIFORMES }] = await Promise.all([p3d.cargarBase(), import('../dibujo.js')]);
    const { x: cx, z: cz } = lugarDe('verde');
    const balon = f.crear('balon'); balon.scale.setScalar(3); balon.visible = false; escena.add(balon);
    let vivos = [], firma = '', t = 0;
    const pase = { de: 0, a: 1, t: -1 };
    function poner(lista) {
        const nueva = lista.map(d => `${d.id}|${d.categoria}|${d.estrella}|${d.herido}`).join();
        if (nueva === firma) return;
        firma = nueva;
        for (const v of vivos) { v.j.liberar(); v.grupo.removeFromParent(); }
        vivos = lista.slice(0, LUGAR.length).map((d, i) => {
            const cfg = p3d.conAspecto(p3d.configDesdeId(d.id, { uniforme: UNIFORMES[0], portero: d.portero, numero: d.dorsal || '' }), p3d.aspectoDe(d.categoria));
            const j = p3d.crearFutbolista(base, { ...cfg, cabeza: cfg.cabeza * 1.16, pose: 'relajado', expresion: d.herido ? 'seria' : cfg.expresion === 'seria' ? 'alegre' : cfg.expresion });
            const grupo = new T.Group(), cuerpo = new T.Group();
            cuerpo.add(j.raiz);
            grupo.add(cuerpo, f.pieza(f.cil(0.66, 0.7, 0.08, 28), COLOR_CAT[d.categoria] || COLOR_CAT.C, [0, 0.04, 0], [], { borde: false }));
            grupo.position.set(cx + LUGAR[i][0], 0.4, cz + LUGAR[i][1]); grupo.scale.setScalar(TAM);
            let corona = null;
            if (d.estrella) { corona = f.crear('corona'); corona.scale.setScalar(0.24); grupo.add(corona); }
            escena.add(grupo);
            return { j, grupo, cuerpo, corona, herido: d.herido, partes: p3d.articular(T, j), baile: BAILES[i % BAILES.length], desde: -i * 1.3, brinco: 0 };
        });
        Object.assign(pase, { de: 0, a: 1, t: -1 }); balon.visible = false;
    }
    function avanzar(dt, frente = 0) {
        t += dt;
        for (const v of vivos) {
            if (t - v.desde > 6) { v.desde = t; v.baile = BAILES[Math.floor(Math.random() * BAILES.length)]; }
            v.grupo.rotation.y = frente;         // siempre de cara a la cámara
            const p = poseBaile(v.herido ? '' : v.baile, (t - v.desde) * 0.9);
            if (v.brinco > 0) { v.brinco -= dt; p.y += Math.sin(Math.max(0, v.brinco) / 0.5 * Math.PI) * 0.6; }
            ponerPose(v.partes, v.cuerpo, p, { yBase: 0.08 });
            if (v.corona) { v.corona.position.set(p.x, ALTO + 0.42 + p.y, 0); v.corona.rotation.y = t * 1.6; }
        }
        if (vivos.length < 2) return;
        pase.t += dt / 1.3;
        if (pase.t < 0) return;
        if (!balon.visible) { balon.visible = true; vivos[pase.de].brinco = 0.5; }
        const a = vivos[pase.de].grupo.position, b = vivos[pase.a].grupo.position, k = Math.min(1, pase.t);
        balon.position.lerpVectors(a, b, k); balon.position.y = 8 + Math.sin(k * Math.PI) * 26; balon.position.z += 5;
        balon.rotation.x += dt * 9;
        if (k < 1) return;
        vivos[pase.a].brinco = 0.5; pase.de = pase.a; pase.t = -0.4 - Math.random();
        do pase.a = Math.floor(Math.random() * vivos.length); while (pase.a === pase.de);
    }
    return { poner, avanzar, festejar() { for (const v of vivos) { v.baile = 'brincos'; v.desde = t; } } };
}
