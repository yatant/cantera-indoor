// Copa Cantera: materiales de juguete para las maquetas del complejo (/modelos/cancha-*.glb y la de pádel),
// los mismos en la pantalla de inicio (complejo3d.js) y en los minijuegos (arcade/escenario.js).
export const PISOS = Object.freeze({
    rapido: ['#35c247', '#43d555'], mini6: ['#f0374a', '#ff4b5c'], f7: ['#2a72f0', '#3a86ff'], padelAzul: ['#1c7df0'], padelNegra: ['#26304a'],
});
const COLOR_ROL = { base: '#24407c', line: '#ffffff', goal: '#ffffff', mast: '#dfe9ff', glass: '#bfe9ff', scoreboard: '#122a5e', screen: '#122a5e' };
const VER = { net: 0.55, glass: 0.24, fence: 0.5 };

/** Regresa `material(rol, color)` para cargarModelo o armarPadel. `lampara` = cuánto brillan las lámparas (0 a 2). */
export function materialesVivos(T, pisos, lampara = 0) {
    let n = 0;
    return (rol, color) => {
        const c = rol === 'floor' ? pisos[n++ % pisos.length] : COLOR_ROL[rol] || color;
        const m = new T.MeshStandardMaterial({ color: c, roughness: rol === 'floor' ? 0.95 : 0.6 });
        if (VER[rol]) { m.transparent = true; m.opacity = VER[rol]; m.depthWrite = false; }
        if (rol === 'lamp') { m.color.set('#fff6cf'); m.emissive.set('#ffe58a'); m.emissiveIntensity = 0.4 + lampara; }
        return m;
    };
}
/** Cielo en degradado para `escena.background`. */
export function texturaCielo(T, colores) {
    const c = document.createElement('canvas'); c.width = 4; c.height = 256;
    const t = c.getContext('2d'), g = t.createLinearGradient(0, 0, 0, 256);
    colores.forEach((k, i) => g.addColorStop(i / (colores.length - 1), k));
    t.fillStyle = g; t.fillRect(0, 0, 4, 256);
    const x = new T.CanvasTexture(c); x.colorSpace = T.SRGBColorSpace;
    return x;
}
/** Nube de bolas (radio ~1). */
export function nube(T, f, material) {
    const g = new T.Group();
    for (const [a, b, r] of [[0, 0, 1], [1, -0.15, 0.75], [-1, -0.12, 0.8], [0.45, 0.5, 0.7], [-0.5, 0.42, 0.6]]) { const m = new T.Mesh(f.bola(r, 14), material); m.position.set(a, b, 0); g.add(m); }
    return g;
}
