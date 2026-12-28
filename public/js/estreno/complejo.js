/**
 * Lo que rodea a las canchas en /estreno, según el plano del complejo (visto desde la calle, el frente es +z):
 * atrás la roja (vertical), el pasillo y la azul; al frente las dos de pádel, las oficinas y la bodega de la
 * verde. Medidas a ~3.9 unidades por metro, la escala de las maquetas de fútbol. Solo geometría simple.
 */

/** Dónde va cada cancha: centro, giro (radianes) y escala de su maqueta. */
export const PLANO = {
    rapido: { x: 75, z: 118, giro: 0, escala: 1 },
    mini6: { x: -165, z: -116, giro: Math.PI / 2, escala: 1 },
    f7: { x: 60, z: -84, giro: 0, escala: 1 },
    negra: { x: -185, z: 72, giro: 0, escala: 0.62 },
    azul: { x: -185, z: 140, giro: 0, escala: 0.62 },
};
/** Terreno completo: centro y medias medidas. */
export const TERRENO = { x: -31, z: -19, medio: [226, 60, 222] };

const PALMAS = [
    [-268, 190, 1], [-272, 95, 0.85], [-270, 0, 1.1], [-274, -95, 0.9], [-268, -190, 1.05], [-262, -250, 0.9],
    [-150, -258, 1], [-40, -256, 0.85], [70, -254, 1.1], [165, -250, 0.95], [212, -200, 1], [216, -95, 0.85],
    [212, 0, 1.05], [216, 105, 0.9], [-225, 216, 0.8], [-150, 218, 0.9], [-108, 214, 0.75],
];

/** Palmeras: un tronco y nueve hojas dobladas, repetidos por instancias. `lista` = [[x, z, tamaño]]; regresa sus dos mallas. */
export function palmeras(T, lista, suelo, matTronco, matHoja) {
    const HOJAS = 9, tronco = new T.InstancedMesh(new T.CylinderGeometry(1.3, 2.2, 1, 7), matTronco, lista.length);
    const g = new T.PlaneGeometry(1, 1, 1, 6), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
        const t = p.getY(i) + 0.5, lado = p.getX(i);
        p.setXYZ(i, lado * 7 * Math.sin(Math.PI * Math.min(0.97, t * 0.85 + 0.12)), 6 * t - 17 * t * t - Math.abs(lado) * 3, 22 * t);
    }
    g.computeVertexNormals();
    const hojas = new T.InstancedMesh(g, matHoja, lista.length * HOJAS);
    const o = new T.Object3D();
    lista.forEach(([x, z, k], i) => {
        const alto = 42 * k;
        o.rotation.set(0, 0, 0); o.scale.set(1, alto, 1); o.position.set(x, suelo + alto / 2, z); o.updateMatrix();
        tronco.setMatrixAt(i, o.matrix);
        for (let j = 0; j < HOJAS; j++) {
            o.position.set(x, suelo + alto, z); o.rotation.set(0, j / HOJAS * Math.PI * 2 + i, 0); o.scale.setScalar(k); o.updateMatrix();
            hojas.setMatrixAt(i * HOJAS + j, o.matrix);
        }
    });
    return [tronco, hojas];
}

/** Regresa { grupo, iluminar(k), abrirBodega(a) }: [k] de 0 a 1 es la luz del terreno; [a], cuánto se abre la bodega. */
export function armarComplejo(T, suelo) {
    const grupo = new T.Group(), mats = [], techo = [], traseras = [];
    const material = (color, extra = {}) => {
        const m = new T.MeshStandardMaterial({ color, roughness: 0.9, ...extra });
        m.userData.base = m.color.clone();
        mats.push(m);
        return m;
    };
    const M = {
        tierra: material(0x5b4835), pasto: material(0x2c6b2f), piso: material(0x8f9499), asfalto: material(0x33373d), muro: material(0x8a8f95),
        lamina: material(0x9aa5b1, { roughness: 0.55, side: T.DoubleSide }), claro: material(0xd9d4c8), acero: material(0x4b5662),
        hoja: material(0x2f7d38, { side: T.DoubleSide }), tronco: material(0x7a5c3c),
    };
    const caja = (mat, w, h, d, x, y, z) => {
        const m = new T.Mesh(new T.BoxGeometry(w, h, d), mat);
        m.position.set(x, suelo + y + h / 2, z);
        grupo.add(m);
        return m;
    };
    const losa = (mat, x0, x1, z0, z1, y = 0.4) => caja(mat, x1 - x0, y, z1 - z0, (x0 + x1) / 2, 0, (z0 + z1) / 2);

    // Terreno, pasto, pasillo y calle
    losa(M.tierra, -256, 194, -240, 203, 0.2);
    losa(M.pasto, -250, -92, -236, 0); losa(M.pasto, -66, 188, -181, 0); losa(M.pasto, -238, -132, 40, 174);
    losa(M.piso, -94, -66, -236, 24, 0.6); losa(M.piso, -94, -38, 24, 44, 0.6); losa(M.piso, -66, -38, 44, 214, 0.6);
    losa(M.asfalto, -330, 260, 214, 262, 0.3);

    // Barda; al frente solo del lado del pádel, la bodega es la otra fachada
    caja(M.muro, 3, 13, 443, -256, 0, -18.5); caja(M.muro, 3, 13, 280, 194, 0, -100); caja(M.muro, 450, 13, 3, -31, 0, -240);
    caja(M.muro, 180, 13, 3, -166, 0, 203);

    // Gradas mirando a las canchas de atrás
    const gradas = (x0, x1, z) => { for (let i = 0; i < 4; i++) caja(M.muro, x1 - x0, 3 + i * 3, 4, (x0 + x1) / 2, 0, z + i * 4); };
    gradas(-240, -100, 6); gradas(-20, 118, 6);

    // Letreros
    const letras = [];
    const letrero = (texto, w, h, x, y, z, fondo, tinta = '#fff') => {
        const c = document.createElement('canvas');
        c.height = 128; c.width = Math.round(128 * w / h);
        const t = new T.CanvasTexture(c);
        t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4;
        const pintar = () => {
            const g = c.getContext('2d');
            g.fillStyle = fondo; g.fillRect(0, 0, c.width, 128);
            g.fillStyle = tinta; g.textAlign = 'center'; g.textBaseline = 'middle';
            g.font = "italic 900 92px 'Saira Condensed', 'Saira', sans-serif";
            g.fillText(texto, c.width / 2, 70, c.width * 0.9);
            t.needsUpdate = true;
        };
        pintar();
        document.fonts?.load("italic 900 40px 'Saira Condensed'").then(pintar).catch(() => {});
        const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map: t, toneMapped: false }));
        m.position.set(x, suelo + y, z);
        letras.push(m.material);
        grupo.add(m);
    };

    // Oficinas (entre el pádel y la bodega) y arco de entrada
    caja(M.claro, 48, 17, 38, -103, 0, 146); caja(M.lamina, 53, 2, 44, -103, 17, 146);
    letrero('OFICINAS', 34, 7, -103, 12.5, 165.3, '#14532d');
    caja(M.claro, 6, 30, 6, -72, 0, 206); caja(M.claro, 6, 30, 6, -32, 0, 206); caja(M.claro, 48, 11, 6, -52, 28, 206);
    letrero('LA CANTERA', 42, 9, -52, 33.5, 209.3, '#a31c1f');

    grupo.add(...palmeras(T, PALMAS, suelo, M.tronco, M.hoja));

    // Bodega de la cancha verde: la lámina del techo y de los lados que tapan se hace transparente al abrir
    {
        const { x, z } = PLANO.rapido, X = 113, Z0 = z - 80, Z1 = z + 76, ALERO = 66, CUMBRE = 90;
        const fondo = Z1 - Z0, cz = (Z0 + Z1) / 2;
        const laminaDe = () => { const m = material(0x9aa5b1, { roughness: 0.55, transparent: true, side: T.DoubleSide }); techo.push(m); return m; };
        const frente = laminaDe(), lados = laminaDe(), arriba = laminaDe(), viga = laminaDe();
        viga.userData.base.set(0x4b5662);
        const pared = (mat, w, h, d, px, y, pz) => { const m = caja(mat, w, h, d, px, y, pz); m.userData.sube = true; return m; };
        traseras.push(caja(M.lamina, X * 2, ALERO, 1.5, x, 0, Z0));
        pared(frente, X * 2, ALERO, 1.5, x, 0, Z1);
        pared(lados, 1.5, ALERO, fondo, x - X, 0, cz); pared(lados, 1.5, ALERO, fondo, x + X, 0, cz);
        const largo = Math.hypot(X, CUMBRE - ALERO), inclina = Math.atan2(CUMBRE - ALERO, X);
        for (const s of [-1, 1]) {
            const m = pared(arriba, largo + 5, 1.5, fondo + 8, x + s * X / 2, (ALERO + CUMBRE) / 2, cz);
            m.rotation.z = -s * inclina;
        }
        // Triángulo de la fachada, hasta la cumbre
        const pico = new T.Shape([new T.Vector2(-X, 0), new T.Vector2(X, 0), new T.Vector2(0, CUMBRE - ALERO)]);
        for (const [mat, pz] of [[frente, Z1], [M.lamina, Z0]]) {
            const m = new T.Mesh(new T.ShapeGeometry(pico), mat);
            m.position.set(x, suelo + ALERO, pz);
            m.userData.sube = mat === frente;
            if (mat !== frente) traseras.push(m);
            grupo.add(m);
        }
        // Costillas de la lámina y armaduras de acero
        for (let i = -10; i <= 10; i++) pared(frente, 1, ALERO, 2.6, x + i * 11, 0, Z1);
        for (let i = 0; i <= 4; i++) {
            const pz = Z0 + fondo * i / 4;
            for (const s of [-1, 1]) {
                caja(M.acero, 2.4, ALERO, 2.4, x + s * (X - 1), 0, pz);
                const v = pared(viga, largo, 2, 2, x + s * X / 2, (ALERO + CUMBRE) / 2 - 2, pz);
                v.rotation.z = -s * inclina;
            }
        }
        grupo.userData.moviles = grupo.children.filter(m => m.userData.sube).map(m => ({ m, y: m.position.y }));
    }

    let luzAntes = -1, abiertaAntes = -1;
    return {
        grupo,
        iluminar(k) {
            if (Math.abs(k - luzAntes) < 0.002) return;
            luzAntes = k;
            for (const m of mats) m.color.copy(m.userData.base).multiplyScalar(techo.includes(m) ? Math.max(k, 0.34) : k);
            for (const m of letras) m.color.setScalar(Math.min(1, 0.12 + k * 1.3));
        },
        /** La pared de atrás estorba al ver la azul: ahí se quita. */
        verPared(si) { for (const m of traseras) m.visible = si; },
        abrirBodega(a) {
            if (a === abiertaAntes) return;
            abiertaAntes = a;
            for (const m of techo) { m.opacity = 1 - a; m.depthWrite = a < 0.02; }
            for (const { m, y } of grupo.userData.moviles) { m.position.y = y + a * a * 90; m.visible = a < 0.99; }
        },
    };
}
