// Copa Cantera: jugadores estilo 16 bits, gorditos tipo chibi (dibujo original). Cada cuadro se
// arma en una cuadrícula chiquita de píxeles —de lado mirando a la derecha para el partido, o de
// frente / de espaldas para los penales— con sombreado por zonas y contorno oscuro automático.
// Luego se suaviza con Scale2x (dos veces: 4 × más grande, orillas redondeadas sin perder colores)
// y se pinta con suavizado, así no se ve pixeleado.
// Lógica pura (sin canvas): devuelve los píxeles RGBA. dibujo.js y penalesVista.js los convierten
// con `aImagen`. Pruebas en scripts/juego.test.mjs.

export const ANCHO_SPRITE = 28;
export const ALTO_SPRITE = 32;
/** Centro de los pies en la cuadrícula: x al centro del cuerpo, y debajo de la suela. */
export const PIE_X = 13.5;
export const PIE_Y = 31;
/** Píxeles del pie a lo alto del pelo (para escalar al alto del jugador en pantalla). */
export const ALTO_JUGADOR_PX = 26;
/** Cuántas veces se aplica Scale2x antes de pintar (2 → 4 × más grande). */
export const PASES_SUAVIZADO = 2;

const CONTORNO = [22, 16, 26, 255];
const OJO = '#1a1020', BOCA = '#9b2c2c', BOTA = '#1d1d24', CACHETE = '#f08a8a';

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

function lienzo(w = ANCHO_SPRITE, h = ALTO_SPRITE) { return { w, h, d: new Uint8ClampedArray(w * h * 4) }; }
function lleno(L, x, y) { return x >= 0 && y >= 0 && x < L.w && y < L.h && L.d[(y * L.w + x) * 4 + 3] > 0; }
function px(L, x, y, c) {
    x = Math.floor(x); y = Math.floor(y);
    if (x < 0 || y < 0 || x >= L.w || y >= L.h || !c) return;
    const i = (y * L.w + x) * 4;
    L.d[i] = c[0]; L.d[i + 1] = c[1]; L.d[i + 2] = c[2]; L.d[i + 3] = 255;
}
function borrar(L, x, y) { if (x >= 0 && y >= 0 && x < L.w && y < L.h) L.d[(y * L.w + x) * 4 + 3] = 0; }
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

/**
 * Scale2x (EPX): duplica el tamaño redondeando las orillas diagonales sin inventar colores nuevos.
 * Aplicado `veces` veces; el resultado se pinta con suavizado y ya no se ve pixeleado.
 */
export function suavizar(p, veces = PASES_SUAVIZADO) {
    let actual = p;
    for (let v = 0; v < veces; v++) {
        const { w, h } = actual;
        const ent = new Uint32Array(actual.d.buffer.slice(actual.d.byteOffset, actual.d.byteOffset + actual.d.byteLength));
        const sal = new Uint32Array(w * 2 * h * 2);
        const en = (x, y, def) => (x < 0 || y < 0 || x >= w || y >= h ? def : ent[y * w + x]);
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
            const P = ent[y * w + x];
            const A = en(x, y - 1, P), B = en(x + 1, y, P), C = en(x - 1, y, P), D = en(x, y + 1, P);
            const o = (y * 2) * (w * 2) + x * 2;
            sal[o] = C === A && C !== D && A !== B ? A : P;
            sal[o + 1] = A === B && A !== C && B !== D ? B : P;
            sal[o + w * 2] = D === C && D !== B && C !== A ? C : P;
            sal[o + w * 2 + 1] = B === D && B !== A && D !== C ? D : P;
        }
        actual = { w: w * 2, h: h * 2, d: new Uint8ClampedArray(sal.buffer) };
    }
    return actual;
}

// Cabezas de 10 × 9 mirando a la derecha. H pelo, h brillo del pelo, S piel, s piel en sombra
// (oreja), W brillo del ojo, E ojo, R cachete, M boca, . vacío.
const CABEZAS = [
    ['...HHHH...', '.HHHHhhHH.', 'HHHHHHHhHH', 'HHHHHHHHHH', 'HHHHSSSSSS', 'HHsSSSWESS', 'HHsSSSEESS', '.HSSSRSSMS', '..SSSSSSS.'],  // corto
    ['.H.H.H.H..', 'HHHHHHHHH.', 'HHHHHhhHHH', 'HHHHHHHHHS', 'HHHSSSSSSS', 'HHsSSSWESS', 'HSsSSSEESS', '.SSSSRSSMS', '..SSSSSSS.'],  // parado
    ['...HHHH...', '.HHHhhHHH.', 'HHHHHHHHHH', 'HHHHHHHHHH', 'HHHHHSSSSS', 'HHHsSSWESS', 'HHHsSSEESS', 'HHHSSRSSMS', 'HH..SSSSS.'],  // largo
    ['..........', '...HHHH...', '.HHHHhHHH.', 'HHHHHHHSSS', 'HHHSSSSSSS', 'HHsSSSWESS', 'HSsSSSEESS', '.SSSSRSSMS', '..SSSSSSS.'],  // rapado
    ['.HHHHHHH..', 'HHHHhhHHH.', 'HHHHHHHHHH', 'HHHHHHHHHH', 'HHHHHSSSSS', 'HHHsSSWESS', 'HHHsSSEESS', '.HSSSRSSMS', '..SSSSSSS.'],  // esponjado
];
export const PEINADOS = CABEZAS.length;
const CABEZA_FRENTE = ['...HHHH...', '.HHHhhHHH.', 'HHHHHHHHHH', 'HHHHHHHHHH', 'HSSSSSSSSH', 'sSWESSWESs', 'SSEESSEESS', '.SRSMMSRS.', '..SSSSSS..'];
const CABEZA_ESPALDAS = ['...HHHH...', '.HHHhhHHH.', 'HHHHHHHHHH', 'HHHHHHHHHH', 'HHHHHHHHHH', 'sHHHHHHHHs', 'HHHHHHHHHH', '.HHHHHHHH.', '...SSSS...'];

/** Cara según lo que pasa: ojos cerrados y boca abierta al festejar, mirada chueca si lo tumban. */
function conCara(filas, cara) {
    const f = filas.map(r => r.split(''));
    const y = f.findIndex(r => r.includes('W'));
    if (y < 0) return f;
    const x = f[y].indexOf('W');
    const boca = f[y + 2].indexOf('M');
    if (cara === 'feliz') {
        f[y][x] = 'E'; f[y][x + 1] = 'E'; f[y + 1][x] = 'S'; f[y + 1][x + 1] = 'S';
        if (boca >= 0) { f[y + 2][boca - 1] = 'M'; f[y + 3][boca] = 'M'; }
    } else if (cara === 'mareado') {
        f[y][x] = 'S'; f[y][x + 1] = 'E'; f[y + 1][x] = 'E'; f[y + 1][x + 1] = 'S';
    } else if (cara === 'grito' && boca >= 0) {
        f[y + 3][boca] = 'M';
    }
    return f;
}

function cabeza(L, filas, x0, y0, col) {
    const mapa = { H: col.pelo, h: col.peloBrillo, S: col.piel, s: col.pielSombra, W: [255, 255, 255, 255], E: rgb(OJO), M: rgb(BOCA), R: col.cachete };
    filas.forEach((fila, j) => fila.forEach((c, i) => { if (mapa[c]) px(L, x0 + i, y0 + j, mapa[c]); }));
}

function colores(o) {
    const piel = rgb(o.piel), pelo = rgb(o.pelo), camisa = rgb(o.camisa);
    const r = rgb(CACHETE);
    return {
        piel, pielSombra: tono(piel, 0.8), pelo, peloBrillo: tono(pelo, 1.35),
        cachete: [Math.round((piel[0] + r[0]) / 2), Math.round((piel[1] + r[1]) / 2), Math.round((piel[2] + r[2]) / 2), 255],
        camisa, camisaSombra: tono(camisa, 0.75), camisaBrillo: tono(camisa, 1.2),
        short: rgb(o.short), shortSombra: tono(rgb(o.short), 0.75),
        medias: rgb(o.medias || o.camisa), franja: o.franja ? rgb(o.franja) : null,
        mano: o.guantes ? [248, 250, 252, 255] : piel, bota: rgb(BOTA),
    };
}

/** Pierna de lado, corta y gordita: muslo de piel, media y bota redonda hacia adelante. */
function piernaLado(L, cadera, ang, doblez, col, f) {
    const rodilla = punto(cadera, ang, 3);
    const pie = punto(rodilla, ang - doblez, 3);
    trazo(L, cadera, rodilla, 3, tono(col.piel, f));
    trazo(L, punto(rodilla, ang - doblez, 0.8), pie, 3, tono(col.medias, f));
    const bx = Math.floor(pie.x) - 1, by = Math.floor(pie.y);
    rect(L, bx, by, 4, 2, tono(col.bota, f));
    px(L, bx + 4, by + 1, tono(col.bota, f));
    if (col.franja && f === 1) px(L, bx + 2, by, col.franja);
}

/** Bracito de lado: manga ancha, antebrazo y mano (guante blanco el portero). */
function brazoLado(L, hombro, ang, angA, col, f, mangaLarga) {
    const codo = punto(hombro, ang, 2.5);
    const mano = punto(codo, angA, 2.5);
    trazo(L, codo, mano, 2, tono(mangaLarga ? col.camisa : col.piel, f));
    trazo(L, hombro, codo, 2, tono(col.camisa, f));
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
    const cadera = 23 + bote, top = 14 + bote;

    const brazo = (n) => {
        const L = lienzo();
        let ang = o.pose === 'arriba' ? Math.PI * (n ? 1.3 : 0.62) : -Math.sin(fase + n * Math.PI) * 0.9 * corre + 0.1;
        let angA = o.pose === 'arriba' ? ang : ang + 0.55 * corre + 0.1;
        if (o.pose === 'barrera') { ang = n ? 0.45 : 0.55; angA = -0.7; }
        brazoLado(L, { x: n ? 11 : 14, y: top + 2 }, ang, angA, col, n ? 0.78 : 1, o.guantes);
        return L;
    };
    const pierna = (n) => {
        const L = lienzo();
        const ang = juntas ? (n ? -0.12 : 0.2) : Math.sin(fase + n * Math.PI) * 0.85 * corre;
        const doblez = juntas ? 0.1 : Math.max(0, -Math.cos(fase + n * Math.PI)) * 1.0 * corre + 0.05;
        piernaLado(L, { x: n ? 11.5 : 15, y: cadera }, ang, doblez, col, n ? 0.78 : 1);
        return L;
    };
    const cuerpo = () => {
        const L = lienzo();
        // Short abombado
        rect(L, 9, cadera - 3, 9, 3, col.short);
        rect(L, 9, cadera - 3, 1, 3, col.shortSombra);
        rect(L, 9, cadera - 1, 9, 1, col.shortSombra);
        borrar(L, 9, cadera - 1); borrar(L, 17, cadera - 1);
        // Camisa panzona: hombros redondos, pancita adelante, sombra atrás, brillo, franja y cuello
        const alto = cadera - 3 - top;
        rect(L, 9, top, 9, alto, col.camisa);
        rect(L, 18, top + 2, 1, alto - 2, col.camisa);
        borrar(L, 9, top); borrar(L, 17, top);
        rect(L, 9, top + 1, 1, alto - 1, col.camisaSombra);
        rect(L, 10, top + 1, 1, alto - 1, tono(col.camisa, 0.88));
        rect(L, 16, top + 1, 1, 2, col.camisaBrillo);
        if (col.franja) rect(L, 10, top + 3, 9, 1, col.franja);
        rect(L, 12, top, 4, 1, col.franja || col.camisaSombra);
        // Cabezota redonda, directo sobre los hombros
        const filas = conCara(CABEZAS[((o.peinado || 0) % PEINADOS + PEINADOS) % PEINADOS], o.cara);
        cabeza(L, filas, 9, top - 9, col);
        return L;
    };

    const final = lienzo();
    for (const [capa, encima] of [[brazo(1), false], [pierna(1), false], [pierna(0), true], [cuerpo(), true], [brazo(0), true]]) pegar(final, capa, encima);
    return final;
}

/**
 * Jugador de frente (portero de los penales) o de espaldas (el que tira).
 * o: { ...colores, espaldas, numero, brazos: 0 (abajo) a 1 (arriba), patada }
 */
export function spriteFrente(o) {
    const col = colores(o);
    const brazos = lienzo();
    const subir = Math.max(0, Math.min(1, o.brazos || 0));
    for (const lado of [-1, 1]) {
        const ang = lado * (0.3 + subir * 2.2);
        const hombro = { x: lado < 0 ? 8.5 : 18.5, y: 15.5 };
        const codo = punto(hombro, ang, 2.5);
        const mano = punto(codo, ang, 2.5);
        trazo(brazos, codo, mano, 2, o.guantes ? col.camisa : col.piel);
        trazo(brazos, hombro, codo, 3, col.camisa);
        trazo(brazos, mano, mano, o.guantes ? 3 : 2, col.mano);
    }
    const piernas = lienzo();
    for (const lado of [-1, 1]) {
        const x = lado < 0 ? 10 : 15;
        const alza = o.patada && lado > 0 ? 3 : 0;
        rect(piernas, x, 23, 3, 3, col.piel);
        rect(piernas, x, 26, 3, 3 - alza, col.medias);
        rect(piernas, x + (lado < 0 ? -1 : 0), 29 - alza, 4, 2, col.bota);
    }
    const cuerpo = lienzo();
    rect(cuerpo, 9, 20, 10, 3, col.short);
    rect(cuerpo, 9, 22, 10, 1, col.shortSombra);
    rect(cuerpo, 9, 14, 10, 6, col.camisa);
    borrar(cuerpo, 9, 14); borrar(cuerpo, 18, 14);
    rect(cuerpo, 9, 15, 1, 5, col.camisaSombra);
    rect(cuerpo, 18, 15, 1, 5, col.camisaSombra);
    if (o.espaldas && o.numero) {
        // Un 9 de píxeles en la espalda
        const c = rgb(o.numero);
        ['NNN', 'N.N', 'NNN', '..N', 'NNN'].forEach((f, j) => f.split('').forEach((ch, i) => { if (ch === 'N') px(cuerpo, 13 + i, 15 + j, c); }));
    } else {
        if (col.franja) rect(cuerpo, 10, 17, 8, 1, col.franja);
        rect(cuerpo, 12, 14, 4, 1, col.franja || col.camisaSombra);
    }
    cabeza(cuerpo, (o.espaldas ? CABEZA_ESPALDAS : CABEZA_FRENTE).map(r => r.split('')), 9, 5, col);
    const final = lienzo();
    for (const [capa, encima] of [[piernas, false], [cuerpo, true], [brazos, true]]) pegar(final, capa, encima);
    return final;
}

/**
 * Convierte los píxeles en un canvas suavizado (solo en el navegador). Se pinta con
 * drawImage(img, x, y, ANCHO_SPRITE, ALTO_SPRITE) con imageSmoothingEnabled = true.
 */
export function aImagen(p) {
    const s = suavizar(p);
    const c = document.createElement('canvas');
    c.width = s.w; c.height = s.h;
    c.getContext('2d').putImageData(new ImageData(s.d, s.w, s.h), 0, 0);
    return c;
}
