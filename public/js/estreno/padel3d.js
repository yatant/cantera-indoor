/**
 * Cancha de pádel de 20 × 10 m a 6.5 unidades por metro, hecha con piezas (no hay archivo de modelo).
 * La usan /estreno (escena.js) y Copa Cantera (el complejo y los minijuegos de pádel).
 */
export const PADEL_POR_METRO = 6.5;

function texturaReja(T) {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const t = c.getContext('2d');
    t.strokeStyle = 'rgba(200,212,225,.85)'; t.lineWidth = 5;
    t.strokeRect(0, 0, 64, 64);
    const x = new T.CanvasTexture(c);
    x.colorSpace = T.SRGBColorSpace;
    x.wrapS = x.wrapT = T.RepeatWrapping;
    return x;
}

/** `piso` = color de la superficie; `material(rol, color)` regresa el material de cada parte. */
export function armarPadel(T, piso, material) {
    const reja = texturaReja(T);
    const g = new T.Group();
    const caja3 = (rol, color, w, h, d, x, y, z) => {
        const m = new T.Mesh(new T.BoxGeometry(w, h, d), material(rol, new T.Color(color)));
        m.position.set(x, y, z);
        g.add(m);
        return m;
    };
    caja3('base', 0x24522b, 150, 6, 86, 0, -5, 0);
    caja3('floor', piso, 130, 2, 65, 0, -1, 0);
    const raya = (w, d, x, z) => caja3('line', 0xffffff, w, 0.3, d, x, 0.1, z);
    raya(1, 65, -45, 0); raya(1, 65, 45, 0); raya(90, 1, 0, 0);
    // Red
    const red = caja3('net', 0xc9d4e0, 0.5, 6, 65, 0, 3, 0);
    red.material.opacity = 0.45;
    caja3('line', 0xffffff, 0.9, 0.9, 65, 0, 6.2, 0);
    for (const z of [-33, 33]) caja3('mast', 0x39424e, 1.4, 7, 1.4, 0, 3.5, z);
    // Cristales del fondo y de las esquinas
    const cristal = (w, h, d, x, z) => {
        caja3('glass', 0xa9d8f2, w, h, d, x, h / 2, z);
        caja3('mast', 0x39424e, w > 1 ? w : 1, 0.8, d > 1 ? d : 1, x, h, z);
    };
    const poste = (x, z, h) => caja3('mast', 0x39424e, 1.3, h, 1.3, x, h / 2, z);
    for (const s of [-1, 1]) {
        cristal(0.4, 20, 65, s * 65, 0);
        for (const z of [-32.5, -16.2, 0, 16.2, 32.5]) poste(s * 65, z, 26);
        for (const l of [-1, 1]) {
            cristal(13, 20, 0.4, s * 58.5, l * 32.5);
            cristal(13, 13, 0.4, s * 45.5, l * 32.5);
            poste(s * 52, l * 32.5, 20); poste(s * 39, l * 32.5, 20); poste(s * 7, l * 32.5, 20);
        }
    }
    // Rejas: arriba del fondo y a los lados; en medio queda la puerta
    const malla = (w, h, x, y, z, giro) => {
        const t = reja.clone();
        t.repeat.set(w / 2.6, h / 2.6);
        const m = material('fence', new T.Color(0xffffff));
        m.map = t; m.transparent = true; m.opacity = 0.5; m.depthWrite = false; m.side = T.DoubleSide;
        const p = new T.Mesh(new T.PlaneGeometry(w, h), m);
        p.position.set(x, y, z); p.rotation.y = giro;
        g.add(p);
    };
    for (const s of [-1, 1]) {
        malla(65, 6, s * 65, 23, 0, Math.PI / 2);
        for (const l of [-1, 1]) malla(32, 20, s * 23, 10, l * 32.5, 0);
    }
    // Lámparas
    for (const x of [-40, 40]) for (const z of [-37, 37]) {
        caja3('mast', 0x39424e, 1.6, 44, 1.6, x, 20, z);
        caja3('lamp', 0xfff0c2, 9, 1.6, 4, x, 42, z * 0.94);
    }
    return g;
}
