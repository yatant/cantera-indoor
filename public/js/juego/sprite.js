// Copa Cantera: jugadores en pixel art estilo 16 bits (dibujo original). Cada cuadro se arma en una
// cuadrícula chiquita de píxeles —de lado mirando a la derecha para el partido, o de frente / de
// espaldas para los penales— con sombreado por zonas y contorno oscuro automático.
// Lógica pura (sin canvas): devuelve los píxeles RGBA. dibujo.js y penalesVista.js los pintan
// escalados sin suavizar (`aImagen`). Pruebas en scripts/juego.test.mjs.

export const ANCHO_SPRITE = 28;
export const ALTO_SPRITE = 32;
/** Centro de los pies en la cuadrícula: x al centro del cuerpo, y debajo de la suela. */
export const PIE_X = 13.5;
export const PIE_Y = 31;
/** Píxeles del pie a lo alto del pelo (para escalar al alto del jugador en pantalla). */
export const ALTO_JUGADOR_PX = 30;

const CONTORNO = [22, 16, 26, 255];
const OJO = '#1a1020', BOCA = '#9b2c2c', BOTA = '#1d1d24';

function rgb(hex) {
    if (!/^#[0-9a-f]{6}$/i.test(hex || '')) return [128, 128, 128, 255];
    const n = parseInt(hex.slice(1), 16);
    return [n >> 16, (n >> 8) & 255, n & 255, 255];
}

/** f < 1 oscurece; f > 1 aclara hacia blanco. */
function tono(c, f) {
    if (f <= 1) return [Math.round(c[0] * f), Math.round(c[1] * f), Math.round(c[2] * f), 255];
    const a = f - 1;
    return [Math.round(c[0] + (255 - c[0]) * a), Math.round(c[1] + (255 - c[1]) * a), Math.round(c[2] + (255 - c[2]) * a), 255];
}

function lienzo() { return { w: ANCHO_SPRITE, h: ALTO_SPRITE, d: new Uint8ClampedArray(ANCHO_SPRITE * ALTO_SPRITE * 4) }; }
function lleno(L, x, y) { return x >= 0 && y >= 0 && x < L.w && y < L.h && L.d[(y * L.w + x) * 4 + 3] > 0; }
function px(L, x, y, c) {
    x = Math.floor(x); y = Math.floor(y);
    if (x < 0 || y < 0 || x >= L.w || y >= L.h || !c) return;
    const i = (y * L.w + x) * 4;
    L.d[i] = c[0]; L.d[i + 1] = c[1]; L.d[i + 2] = c[2]; L.d[i + 3] = 255;
}
function rect(L, x, y, w, h, c) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) px(L, x + i, y + j, c); }

/** Línea gruesa de `a` a `b` (grosor en píxeles), para brazos y piernas. */
function trazo(L, a, b, grosor, c) {
    const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) * 2));
    const m = (grosor - 1) / 2;
    for (let s = 0; s <= n; s++) {
        const t = s / n;
        const x = a.x + (b.x - a.x) * t - m, y = a.y + (b.y - a.y) * t - m;
        for (let j = 0; j < grosor; j++) for (let i = 0; i < grosor; i++) px(L, x + i, y + j, c);
    }
}
function punto(o, ang, largo) { return { x: o.x + Math.sin(ang) * largo, y: o.y + Math.cos(ang) * largo }; }

/**
 * Pega `capa` sobre `dest` con contorno: los huecos vecinos (arriba, abajo, lados) de la capa se
 * vuelven contorno. Con `encima` el contorno también tapa lo que ya había (líneas internas entre
 * partes, como el brazo de enfrente sobre la camisa); sin él solo se marca la silueta.
 */
function pegar(dest, capa, encima) {
    const borde = [];
    for (let y = 0; y < capa.h; y++) for (let x = 0; x < capa.w; x++) {
        if (lleno(capa, x, y)) continue;
        if (lleno(capa, x - 1, y) || lleno(capa, x + 1, y) || lleno(capa, x, y - 1) || lleno(capa, x, y + 1)) borde.push([x, y]);
    }
    for (let i = 0; i < capa.d.length; i += 4) if (capa.d[i + 3]) dest.d.set(capa.d.subarray(i, i + 4), i);
    for (const [x, y] of borde) if (encima || !lleno(dest, x, y)) px(dest, x, y, CONTORNO);
}

// Cabezas de 8 × 8 mirando a la derecha. H pelo, h brillo del pelo, S piel, s piel en sombra
// (oreja), W blanco del ojo, E pupila, M boca, . vacío.
const CABEZAS = [
    ['..HHHH..', '.HHHhhH.', 'HHHHHHHH', 'HHHSSSSS', 'HHsSSWES', 'HHSSSSSS', '.HSSSSMS', '..SSSSS.'],   // corto
    ['.H.H.H..', 'HHHHHHH.', 'HHHhhHHH', 'HHHSSSSS', 'HHsSSWES', 'HSSSSSSS', '.SSSSSMS', '..SSSSS.'],   // parado
    ['..HHHH..', '.HHhhHH.', 'HHHHHHHH', 'HHHHSSSS', 'HHHsSWES', 'HHHSSSSS', 'HHHSSSMS', 'HH.SSSS.'],   // largo
    ['........', '..HHHH..', '.HHhHHH.', 'HHHSSSSS', 'HHsSSWES', 'HSSSSSSS', '.SSSSSMS', '..SSSSS.'],   // rapado
    ['.HHHHH..', 'HHHhHHH.', 'HHHHHHHH', 'HHHHSSSS', 'HHHsSWES', 'HHHSSSSS', '.HSSSSMS', '..SSSSS.'],   // esponjado
];
export const PEINADOS = CABEZAS.length;
const CABEZA_FRENTE = ['..HHHH..', '.HHhhHH.', 'HHHHHHHH', 'HSSSSSSH', 'sSESSESs', 'SSSSSSSS', '.SSMMSS.', '..SSSS..'];
const CABEZA_ESPALDAS = ['..HHHH..', '.HHhhHH.', 'HHHHHHHH', 'HHHHHHHH', 'sHHHHHHs', 'HHHHHHHH', '.HHHHHH.', '..SSSS..'];

/** Cara según lo que pasa: ojos cerrados y boca abierta al festejar, mirada perdida si lo tumban. */
function conCara(filas, cara) {
    const f = filas.map(r => r.split(''));
    const ojo = f[4].indexOf('W');
    if (ojo < 0) return f;
    if (cara === 'feliz') { f[4][ojo] = 'E'; f[4][ojo + 1] = 'E'; f[6][ojo] = 'M'; f[6][ojo + 1] = 'M'; }
    else if (cara === 'mareado') { f[4][ojo] = 'E'; f[4][ojo + 1] = 'W'; f[6][ojo + 1] = 'S'; f[6][ojo] = 'M'; }
    else if (cara === 'grito') { f[7][ojo + 1] = 'M'; }
    return f;
}

function cabeza(L, filas, x0, y0, col) {
    const mapa = { H: col.pelo, h: col.peloBrillo, S: col.piel, s: col.pielSombra, W: [255, 255, 255, 255], E: rgb(OJO), M: rgb(BOCA) };
    filas.forEach((fila, j) => fila.forEach((c, i) => { if (mapa[c]) px(L, x0 + i, y0 + j, mapa[c]); }));
}

function colores(o) {
    const piel = rgb(o.piel), pelo = rgb(o.pelo), camisa = rgb(o.camisa);
    return {
        piel, pielSombra: tono(piel, 0.8), pelo, peloBrillo: tono(pelo, 1.35),
        camisa, camisaSombra: tono(camisa, 0.75), camisaBrillo: tono(camisa, 1.2),
        short: rgb(o.short), shortSombra: tono(rgb(o.short), 0.75),
        medias: rgb(o.medias || o.camisa), franja: o.franja ? rgb(o.franja) : null,
        mano: o.guantes ? [248, 250, 252, 255] : piel, bota: rgb(BOTA),
    };
}

/** Pierna de lado: muslo de piel, media hasta el tobillo y bota hacia adelante. */
function piernaLado(L, cadera, ang, doblez, col, f) {
    const rodilla = punto(cadera, ang, 5);
    const pie = punto(rodilla, ang - doblez, 5);
    trazo(L, cadera, rodilla, 2, tono(col.piel, f));
    trazo(L, punto(rodilla, ang - doblez, 1), pie, 2, tono(col.medias, f));
    const bx = Math.floor(pie.x) - 1, by = Math.floor(pie.y);
    rect(L, bx, by, 3, 2, tono(col.bota, f));
    px(L, bx + 3, by + 1, tono(col.bota, f));
    if (col.franja && f === 1) px(L, bx + 1, by, col.franja);
}

/** Brazo de lado: manga, antebrazo y mano (guante blanco el portero). */
function brazoLado(L, hombro, ang, angA, col, f, mangaLarga) {
    const codo = punto(hombro, ang, 3);
    const mano = punto(codo, angA, 3);
    trazo(L, codo, mano, 2, tono(mangaLarga ? col.camisa : col.piel, f));
    trazo(L, hombro, codo, 2, tono(col.camisa, f));
    px(L, codo.x, codo.y, tono(mangaLarga ? col.camisa : col.franja || col.camisaSombra, f));
    trazo(L, mano, mano, 2, f === 1 ? col.mano : tono(col.mano, 0.85));
}

/**
 * Jugador de lado, mirando a la derecha (para la izquierda se pinta en espejo).
 * o: { piel, pelo, peinado, camisa, short, medias, franja, guantes,
 *      cuadro: 0..7 de la carrera (-1 parado), pose: 'normal'|'arriba'|'barrera'|'juntas',
 *      cara: 'normal'|'feliz'|'mareado'|'grito' }
 */
export function spriteLado(o) {
    const col = colores(o);
    const corre = o.cuadro >= 0 ? 1 : 0;
    const fase = corre ? (o.cuadro / 8) * Math.PI * 2 : 0;
    const bote = corre && (o.cuadro % 4 === 1 || o.cuadro % 4 === 2) ? -1 : 0;
    const juntas = o.pose === 'juntas' || o.pose === 'barrera';
    const cadera = 20 + bote, hombroY = 11.5 + bote;

    const capas = [];
    const brazo = (n) => {
        const L = lienzo();
        let ang = o.pose === 'arriba' ? Math.PI * (n ? 1.25 : 0.75) : -Math.sin(fase + n * Math.PI) * 0.9 * corre + 0.15;
        let angA = o.pose === 'arriba' ? ang : ang + 0.55 * corre + 0.1;
        if (o.pose === 'barrera') { ang = n ? 0.45 : 0.55; angA = -0.7; }
        brazoLado(L, { x: n ? 12 : 13.5, y: hombroY }, ang, angA, col, n ? 0.78 : 1, o.guantes);
        return L;
    };
    const pierna = (n) => {
        const L = lienzo();
        const ang = juntas ? (n ? -0.12 : 0.2) : Math.sin(fase + n * Math.PI) * 0.8 * corre;
        const doblez = juntas ? 0.1 : Math.max(0, -Math.cos(fase + n * Math.PI)) * 1.0 * corre + 0.05;
        piernaLado(L, { x: n ? 12 : 14.5, y: cadera }, ang, doblez, col, n ? 0.78 : 1);
        return L;
    };
    const cuerpo = () => {
        const L = lienzo();
        // Short
        rect(L, 10, cadera - 3, 7, 3, col.short);
        rect(L, 10, cadera - 3, 1, 3, col.shortSombra);
        rect(L, 10, cadera - 1, 7, 1, col.shortSombra);
        // Camisa con hombros redondos, sombra atrás, brillo adelante, franja y cuello
        const top = 10 + bote;
        rect(L, 10, top, 7, cadera - 3 - top, col.camisa);
        L.d[(top * L.w + 10) * 4 + 3] = 0; L.d[(top * L.w + 16) * 4 + 3] = 0;
        rect(L, 10, top + 1, 1, cadera - 4 - top, col.camisaSombra);
        rect(L, 11, top + 1, 1, cadera - 4 - top, tono(col.camisa, 0.88));
        rect(L, 15, top + 2, 1, 3, col.camisaBrillo);
        if (col.franja) rect(L, 11, top + 3, 6, 1, col.franja);
        rect(L, 13, top, 3, 1, col.franja || col.camisaSombra);
        // Cuello y cabeza
        rect(L, 13, top - 1, 2, 1, col.pielSombra);
        const filas = conCara(CABEZAS[((o.peinado || 0) % PEINADOS + PEINADOS) % PEINADOS], o.cara);
        cabeza(L, filas, 10, top - 9, col);
        return L;
    };

    capas.push([brazo(1), false], [pierna(1), false], [pierna(0), true], [cuerpo(), true], [brazo(0), true]);
    const final = lienzo();
    for (const [capa, encima] of capas) pegar(final, capa, encima);
    return final;
}

/**
 * Jugador de frente (portero de los penales) o de espaldas (el que tira).
 * o: { ...colores, espaldas, brazos: 0 (abajo) a 1 (arriba), patada }
 */
export function spriteFrente(o) {
    const col = colores(o);
    const capas = [];
    const brazos = lienzo();
    const subir = Math.max(0, Math.min(1, o.brazos || 0));
    for (const lado of [-1, 1]) {
        const ang = lado * (0.25 + subir * 2.2);
        const hombro = { x: lado < 0 ? 9.5 : 17.5, y: 11.5 };
        const codo = { x: hombro.x + Math.sin(ang) * 3, y: hombro.y + Math.cos(ang) * 3 };
        const mano = { x: codo.x + Math.sin(ang) * 3, y: codo.y + Math.cos(ang) * 3 };
        trazo(brazos, codo, mano, 2, o.guantes ? col.camisa : col.piel);
        trazo(brazos, hombro, codo, 2, col.camisa);
        trazo(brazos, mano, mano, 2, col.mano);
    }
    const piernas = lienzo();
    for (const lado of [-1, 1]) {
        const x = lado < 0 ? 11 : 15;
        const alza = o.patada && lado > 0 ? 4 : 0;
        rect(piernas, x, 20, 2, 4, col.piel);
        rect(piernas, x, 24, 2, 5 - alza, col.medias);
        rect(piernas, x + (lado < 0 ? -1 : 0), 29 - alza, 3, 2, col.bota);
    }
    const cuerpo = lienzo();
    rect(cuerpo, 10, 17, 8, 3, col.short);
    rect(cuerpo, 10, 19, 8, 1, col.shortSombra);
    rect(cuerpo, 10, 10, 8, 7, col.camisa);
    cuerpo.d[(10 * cuerpo.w + 10) * 4 + 3] = 0; cuerpo.d[(10 * cuerpo.w + 17) * 4 + 3] = 0;
    rect(cuerpo, 10, 11, 1, 6, col.camisaSombra);
    rect(cuerpo, 17, 11, 1, 6, col.camisaSombra);
    if (col.franja && !(o.espaldas && o.numero)) rect(cuerpo, 11, 13, 6, 1, col.franja);
    if (o.espaldas && o.numero) {
        // Un 9 de píxeles en la espalda
        const nueve = ['NNN', 'N.N', 'NNN', '..N', 'NNN'];
        const c = rgb(o.numero);
        nueve.forEach((f, j) => f.split('').forEach((ch, i) => { if (ch === 'N') px(cuerpo, 13 + i, 11 + j, c); }));
    } else rect(cuerpo, 12, 10, 4, 1, col.franja || col.camisaSombra);
    rect(cuerpo, 13, 9, 2, 1, col.pielSombra);
    cabeza(cuerpo, (o.espaldas ? CABEZA_ESPALDAS : CABEZA_FRENTE).map(r => r.split('')), 10, 1, col);
    capas.push([piernas, false], [cuerpo, true], [brazos, true]);
    const final = lienzo();
    for (const [capa, encima] of capas) pegar(final, capa, encima);
    return final;
}

/** Convierte los píxeles en un canvas (solo en el navegador) para pintarlo con drawImage. */
export function aImagen(p) {
    const c = document.createElement('canvas');
    c.width = p.w; c.height = p.h;
    c.getContext('2d').putImageData(new ImageData(p.d, p.w, p.h), 0, 0);
    return c;
}
