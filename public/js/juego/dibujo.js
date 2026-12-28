// Copa Cantera: dibuja el partido en un canvas con vista lateral en perspectiva (cancha horizontal,
// un poco inclinada) y cámara que sigue al balón. El equipo del participante ataca a la derecha.
// Solo lee el estado de motor.js (o una vista de repeticion.js); no lo cambia.
import { ANCHO, LARGO, POSTE_IZQ, POSTE_DER, RADIO_AREA, ALTO_ARCO } from './cancha.js';
import { PODERES, ESCALA_GIGANTE, PODERES_DEFENSA, defensaActiva, GUANTE, CARGA_DEFENSA, ENFRIAMIENTO_DEFENSA } from './poderes.js';
import { puntoHueco } from './ia.js';
import { SUPER, ESCALA_COLOSO, ESCALA_BARRIDA, MURALLA } from './superpoderes.js';
import { spriteLado, aImagen, PIE_X, PIE_Y, ALTO_JUGADOR_PX, ANCHO_SPRITE, ALTO_SPRITE, PEINADOS } from './sprite.js';
import { nuevoArbitro, moverArbitro } from './arbitro.js';
import { festejoDe, poseFestejo } from './festejos.js';

const LOGO = typeof Image !== 'undefined' ? Object.assign(new Image(), { src: '/icons/logo.svg' }) : {};

/** Oscurece un color #rrggbb (factor < 1) para dar volumen a brazos y piernas de atrás. */
function oscurecer(hex, f) {
    if (f >= 1 || !/^#[0-9a-f]{6}$/i.test(hex)) return hex;
    const n = parseInt(hex.slice(1), 16);
    const c = (v) => Math.round(v * f).toString(16).padStart(2, '0');
    return `#${c(n >> 16)}${c((n >> 8) & 255)}${c(n & 255)}`;
}

const VISTA_LARGO = 22;     // metros de cancha que se ven a lo ancho de la pantalla
/** Acercamiento según la cámara elegida en la pausa (cerca se ven más grandes; lejos, más cancha). */
export const ZOOM_CAMARA = { normal: 1, cerca: 1.28, lejos: 0.78 };
const INCLINACION = 0.42;   // cuánto se "aplasta" la profundidad (vista de lado)
const COLORES = {
    pasto1: '#2b8a37', pasto2: '#33a043', linea: 'rgba(255,255,255,.9)', pared: '#1b1f2a',
    paredBorde: '#d22a2d', red: 'rgba(255,255,255,.55)', sombra: 'rgba(0,0,0,.28)',
};

/** Colores de cada equipo: 0 = participante; rivales por nivel. */
export const UNIFORMES = [
    { camisa: '#d22a2d', short: '#ffffff', medias: '#d22a2d', numero: '#ffffff', portero: '#facc15', franja: '#ffffff' },
    { camisa: '#16a34a', short: '#14532d', medias: '#ffffff', numero: '#ffffff', portero: '#38bdf8' },
    { camisa: '#2563eb', short: '#1e3a8a', medias: '#1e3a8a', numero: '#ffffff', portero: '#ef4444', franja: '#93c5fd' },
    { camisa: '#0891b2', short: '#083344', medias: '#083344', numero: '#ffffff', portero: '#22c55e' },
    { camisa: '#111827', short: '#111827', medias: '#facc15', numero: '#facc15', portero: '#ef4444', franja: '#facc15' },
    { camisa: '#facc15', short: '#ffffff', medias: '#facc15', numero: '#111827', portero: '#0ea5e9', franja: '#111827' },
];
const PIEL = ['#f1c27d', '#e0ac69', '#c68642', '#8d5524', '#ffdbac'];
const PELO = ['#1f1308', '#3b2414', '#5a3a1e', '#111111', '#7a5230'];
const COLORES_PUBLICO = ['#d22a2d', '#ffffff', '#facc15', '#2563eb', '#16a34a', '#ef4444', '#e5e7eb', '#111827', '#38bdf8', '#d22a2d'];

/**
 * Colores de cada clima (clima.js): cielo de arriba y de abajo, pasto, tinte de toda la pantalla y
 * qué tanto brillan los reflectores.
 */
export const PALETAS = {
    despejado: { cielo: ['#05070c', '#161b26'], pasto: ['#2b8a37', '#33a043'], tinte: null, luces: 1 },
    lluvia: { cielo: ['#030407', '#151a22'], pasto: ['#21732d', '#288535'], tinte: 'rgba(40,64,96,.16)', luces: 1.15 },
    nieve: { cielo: ['#1b2433', '#3b4759'], pasto: ['#3f7d47', '#478a50'], tinte: 'rgba(219,234,254,.08)', luces: 0.9 },
    atardecer: { cielo: ['#10244d', '#e8564a'], pasto: ['#3a8a32', '#43993a'], tinte: 'rgba(255,120,100,.10)', luces: 0.55 },
};
/** Charcos fijos en la cancha cuando llueve (x, y en metros y tamaño). */
const CHARCOS = [[6, 9, 1.6], [22, 15, 1.2], [11, 30, 1.9], [25, 37, 1.4], [16, 22, 1.1], [4, 41, 1.3], [19, 5, 1.0]];

/** Público de la tribuna (fijo para que no "parpadee"): posición a lo largo, fila y colores. */
function crearPublico() {
    let s = 7;
    const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    const gente = [];
    for (let fila = 0; fila < 5; fila++) {
        for (let u = -6; u < LARGO + 6; u += 0.62) {
            if (rnd() < 0.12) continue;
            gente.push({
                y: u + rnd() * 0.3, fila, ropa: COLORES_PUBLICO[Math.floor(rnd() * COLORES_PUBLICO.length)],
                piel: PIEL[Math.floor(rnd() * PIEL.length)], fase: rnd() * Math.PI * 2, bandera: rnd() < 0.04,
            });
        }
    }
    return gente;
}
const PUBLICO = crearPublico();

/**
 * Gajos del balón: 12 pentágonos (en los vértices de un icosaedro) con sus 5 esquinas, en
 * coordenadas del balón. Cada cuadro se giran con la orientación del balón y se pintan los de enfrente.
 */
export const PENTAGONOS = (() => {
    const f = (1 + Math.sqrt(5)) / 2;
    const vs = [[0, 1, f], [0, -1, f], [0, 1, -f], [0, -1, -f], [1, f, 0], [-1, f, 0], [1, -f, 0], [-1, -f, 0],
        [f, 0, 1], [-f, 0, 1], [f, 0, -1], [-f, 0, -1]];
    const norm = (v) => { const m = Math.hypot(...v); return v.map(c => c / m); };
    const cruz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    return vs.map(v0 => {
        const v = norm(v0);
        const u = norm(cruz(v, Math.abs(v[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0]));
        const w = cruz(v, u);
        const esquinas = Array.from({ length: 5 }, (_, k) => {
            const a = k * Math.PI * 2 / 5;
            return norm(v.map((c, i) => c + 0.4 * (Math.cos(a) * u[i] + Math.sin(a) * w[i])));
        });
        return { centro: v, esquinas };
    });
})();

/** Gira la matriz de orientación `m` (3×3, por filas) `az` rad en z (pantalla) y `ax` en x. */
export function girarOrientacion(m, az, ax) {
    const cz = Math.cos(az), sz = Math.sin(az), cx = Math.cos(ax), sx = Math.sin(ax);
    // R = Rz · Rx;  m' = R · m
    const R = [[cz, -sz * cx, sz * sx], [sz, cz * cx, -cz * sx], [0, sx, cx]];
    const r = [0, 1, 2].map(i => [0, 1, 2].map(j => R[i][0] * m[0][j] + R[i][1] * m[1][j] + R[i][2] * m[2][j]));
    // Re-ortonormaliza de vez en cuando para que no se deforme con los redondeos
    const n0 = Math.hypot(...r[0]); r[0] = r[0].map(c => c / n0);
    const d = r[0][0] * r[1][0] + r[0][1] * r[1][1] + r[0][2] * r[1][2];
    r[1] = r[1].map((c, i) => c - d * r[0][i]);
    const n1 = Math.hypot(...r[1]); r[1] = r[1].map(c => c / n1);
    r[2] = [r[0][1] * r[1][2] - r[0][2] * r[1][1], r[0][2] * r[1][0] - r[0][0] * r[1][2], r[0][0] * r[1][1] - r[0][1] * r[1][0]];
    return r;
}

/**
 * `capa` (opcional, la usa dibujo3d.js): { proyectar(x, y, z) → {x, y, k}, escala() } con la cámara
 * 3D. Con ella este canvas solo pinta, transparente, los efectos y avisos encima del mundo 3D (no
 * pinta la cancha, el estadio, los cuerpos de los jugadores, el balón ni el árbitro).
 */
export function crearDibujo(canvas, capa = null) {
    const ctx = canvas.getContext('2d');
    const estado = {
        camU: LARGO / 2, camY: 0, ancho: 0, alto: 0, dpr: 1, flotantes: [], estela: [], sacudida: 0,
        zoom: 1, particulas: [], euforia: 0, red: null, destello: 0, reloj: 0, textura: null,
        colorDestello: '255,255,255', aura: null, rayos: [], ondas: [], escarcha: 0, temblor: 0, flashes: [],
        acercar: 1, calidad: 'alta', meteoros: [], grietas: [], orientacion: [[1, 0, 0], [0, 1, 0], [0, 0, 1]], trazo: [],
        balonEstilo: { base: '#ffffff', sombra: '#c9d2de', parches: ['#111111'] },
        zoomCamara: 1, completa: false, pasto: null, clima: 'despejado', gotas: [], copos: [], salpicaduras: [], marcas: [],
        arbitro: nuevoArbitro(), tGol: -9, textNieve: null,
    };
    const paleta = () => PALETAS[estado.clima] || PALETAS.despejado;
    const alta = () => estado.calidad !== 'baja';
    const COLOR_MANDO = ['#facc15', '#22d3ee'];     // marcador del jugador 1 (amarillo) y del 2 (cian)

    function ajustar() {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const r = canvas.getBoundingClientRect();
        estado.ancho = r.width; estado.alto = r.height; estado.dpr = dpr;
        canvas.width = Math.round(r.width * dpr);
        canvas.height = Math.round(r.height * dpr);
    }

    /** Textura de pasto con ruido (se crea una vez y se usa como patrón). */
    function texturaPasto() {
        if (estado.textura !== null) return estado.textura;
        try {
            const c = document.createElement('canvas');
            c.width = c.height = 96;
            const t = c.getContext('2d');
            for (let i = 0; i < 900; i++) {
                t.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,255,.05)' : 'rgba(0,0,0,.07)';
                t.fillRect(Math.random() * 96, Math.random() * 96, 1 + Math.random() * 1.5, 1 + Math.random() * 2.5);
            }
            estado.textura = ctx.createPattern(c, 'repeat');
        } catch { estado.textura = false; }
        return estado.textura;
    }

    /**
     * Escala (px por metro) y posiciones de las líneas de fondo y frente en pantalla. Se ve como el
     * 75 % de la profundidad: la cámara también sube y baja con el balón para que los jugadores
     * se vean grandes. En la repetición se acerca (zoom).
     */
    function geometria() {
        if (capa) return { s: capa.escala(), yLejos: 0, yCerca: 0 };
        const { ancho, alto } = estado;
        // Cancha completa (partido por turnos del gacha): se ve todo el largo, sin zoom ni cámara que siga
        const s = estado.completa
            ? Math.min(ancho / (LARGO + 7), (alto * 0.62) / (ANCHO * INCLINACION))
            : Math.min(ancho / VISTA_LARGO, (alto * 0.86) / (ANCHO * INCLINACION * 0.75)) * estado.zoom * estado.zoomCamara;
        const altoCancha = ANCHO * INCLINACION * s;
        const sobra = alto - altoCancha - 70;
        const yLejos = sobra > 0 ? 50 + sobra * 0.5 : 50;
        return { s, yLejos, yCerca: yLejos + altoCancha };
    }

    /** Proyecta un punto de la cancha (x lateral, y a lo largo, z altura) a la pantalla. */
    function proyectar(g, x, y, z = 0) {
        if (capa) return capa.proyectar(x, y, z);
        const d = x / ANCHO;                       // 0 = lado lejano, 1 = lado cercano
        const k = g.s * (0.8 + 0.2 * d);
        const u = LARGO - y;                       // a la derecha ataca el participante
        return {
            x: estado.ancho / 2 + (u - estado.camU) * k,
            y: g.yLejos + (g.yCerca - g.yLejos) * (d * (0.8 + 0.2 * d)) - z * k - estado.camY,
            k,
        };
    }

    function moverCamara(partido, dt) {
        if (estado.completa) { estado.camU = LARGO / 2; estado.camY = 0; return; }
        // En el festejo la cámara sigue al que anotó
        const autor = partido.fase === 'gol' && partido.autorGol !== null && partido.autorGol !== undefined ? partido.jugadores[partido.autorGol] : null;
        const b = autor ? { x: autor.x, y: autor.y, vx: 0, vy: 0 } : partido.balon;
        const objetivo = LARGO - b.y + (b.vy ? -b.vy * 0.12 : 0);
        const g = geometria();
        const mitad = (estado.ancho / g.s) / 2;
        const min = Math.min(mitad - 2.5, LARGO / 2), max = Math.max(LARGO - mitad + 2.5, LARGO / 2);
        const meta = Math.max(min, Math.min(max, objetivo));
        estado.camU += (meta - estado.camU) * Math.min(1, dt * 5);
        // Arriba y abajo: el balón cerca del centro, sin mostrar de más
        const d = b.x / ANCHO;
        const yBalon = g.yLejos + (g.yCerca - g.yLejos) * (d * (0.8 + 0.2 * d));
        const maxY = Math.max(0, g.yCerca + 40 - estado.alto);
        const metaY = Math.max(0, Math.min(maxY, yBalon - estado.alto * 0.55));
        estado.camY += (metaY - estado.camY) * Math.min(1, dt * 4);
    }

    function poligono(g, puntos, relleno) {
        ctx.beginPath();
        puntos.forEach(([x, y, z], i) => {
            const p = proyectar(g, x, y, z || 0);
            if (i) ctx.lineTo(p.x, p.y); else ctx.moveTo(p.x, p.y);
        });
        ctx.closePath();
        ctx.fillStyle = relleno;
        ctx.fill();
    }

    function linea(g, puntos, ancho = 2, color = COLORES.linea) {
        ctx.beginPath();
        puntos.forEach(([x, y, z], i) => {
            const p = proyectar(g, x, y, z || 0);
            if (i) ctx.lineTo(p.x, p.y); else ctx.moveTo(p.x, p.y);
        });
        ctx.strokeStyle = color;
        ctx.lineWidth = ancho;
        ctx.stroke();
    }

    function arco(g, cx, cy, r, a0, a1, pasos = 28) {
        const pts = [];
        for (let i = 0; i <= pasos; i++) {
            const a = a0 + (a1 - a0) * i / pasos;
            pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
        }
        return pts;
    }

    /** Tribuna con público detrás de la pared del fondo; brinca cuando hay gol. */
    function tribuna(g) {
        const fondo = proyectar(g, 0, 0, 0);
        const pal = paleta();
        const cielo = ctx.createLinearGradient(0, 0, 0, Math.max(1, fondo.y));
        cielo.addColorStop(0, pal.cielo[0]);
        cielo.addColorStop(1, pal.cielo[1]);
        ctx.fillStyle = cielo;
        ctx.fillRect(0, 0, estado.ancho, fondo.y);
        if (estado.clima === 'atardecer') {
            // Sol que se mete detrás del estadio (se mueve poquito con la cámara)
            const sx = estado.ancho * 0.7 - (estado.camU - LARGO / 2) * g.s * 0.08, sy = fondo.y * 0.55;
            const sol = ctx.createRadialGradient(sx, sy, 0, sx, sy, g.s * 9);
            sol.addColorStop(0, 'rgba(255,237,180,.95)');
            sol.addColorStop(0.08, 'rgba(255,214,102,.75)');
            sol.addColorStop(0.4, 'rgba(239,68,68,.18)');
            sol.addColorStop(1, 'rgba(239,68,68,0)');
            ctx.fillStyle = sol;
            ctx.fillRect(0, 0, estado.ancho, fondo.y);
        } else if (alta()) {
            // Estrellas (o nubes de lluvia y nieve, más apagadas)
            const nublado = estado.clima !== 'despejado';
            for (let n = 0; n < 40; n++) {
                const x0 = ((n * 97.3 + 13) % 100) / 100 * estado.ancho - estado.camU * g.s * 0.05;
                const x = ((x0 % estado.ancho) + estado.ancho) % estado.ancho;
                const y = ((n * 53.7 + 7) % 100) / 100 * fondo.y * 0.6;
                ctx.fillStyle = `rgba(255,255,255,${nublado ? 0.05 : 0.25 + 0.25 * Math.sin(estado.reloj * 2 + n)})`;
                ctx.fillRect(x, y, 1.5, 1.5);
            }
        }
        // Techo del estadio con su estructura (vigas en zigzag) y columnas
        poligono(g, [[-7, -10, 7.4], [-7, LARGO + 10, 7.4], [-0.6, LARGO + 10, 7.9], [-0.6, -10, 7.9]], '#0b0e15');
        poligono(g, [[-0.6, -10, 7.9], [-0.6, LARGO + 10, 7.9], [-0.6, LARGO + 10, 7.3], [-0.6, -10, 7.3]], '#1c2230');
        linea(g, [[-0.6, -10, 7.3], [-0.6, LARGO + 10, 7.3]], 2, COLORES.paredBorde);
        if (alta()) {
            const viga = [];
            for (let u = -10, n = 0; u <= LARGO + 10; u += 2, n++) viga.push([-0.6, u, n % 2 ? 7.35 : 7.85]);
            linea(g, viga, 1, 'rgba(148,163,184,.35)');
        }
        for (let u = -8; u <= LARGO + 8; u += 14) linea(g, [[-1.2, u, 1.2], [-0.8, u, 7.3]], 3, '#232a39');
        // Gradas
        for (let fila = 4; fila >= 0; fila--) {
            const x = -1.2 - fila * 0.9, z = 1.25 + fila * 0.62;
            poligono(g, [[x - 0.9, -8, z + 0.62], [x - 0.9, LARGO + 8, z + 0.62], [x, LARGO + 8, z], [x, -8, z]], fila % 2 ? '#202634' : '#262d3d');
        }
        // Público (de atrás hacia adelante)
        const brinco = Math.min(1, estado.euforia);
        const vistaU0 = estado.camU - estado.ancho / g.s, vistaU1 = estado.camU + estado.ancho / g.s;
        for (let i = alta() ? PUBLICO.length - 1 : -1; i >= 0; i--) {
            const p = PUBLICO[i];
            const u = LARGO - p.y;
            if (u < vistaU0 - 2 || u > vistaU1 + 2) continue;
            const x = -1.6 - p.fila * 0.9;
            const salto = brinco * Math.max(0, Math.sin(estado.reloj * 9 + p.fase)) * 0.35
                + Math.sin(estado.reloj * 1.6 + p.fase) * 0.02;
            const q = proyectar(g, x, p.y, 1.3 + p.fila * 0.62 + salto);
            const k = q.k;
            ctx.fillStyle = p.ropa;
            ctx.fillRect(q.x - 0.17 * k, q.y - 0.42 * k, 0.34 * k, 0.42 * k);
            ctx.fillStyle = p.piel;
            ctx.beginPath(); ctx.arc(q.x, q.y - 0.52 * k, 0.12 * k, 0, Math.PI * 2); ctx.fill();
            if (brinco > 0.2 || p.bandera) {
                // Brazos arriba (y alguna bandera)
                ctx.strokeStyle = p.piel; ctx.lineWidth = Math.max(1, 0.06 * k);
                ctx.beginPath(); ctx.moveTo(q.x - 0.15 * k, q.y - 0.4 * k); ctx.lineTo(q.x - 0.24 * k, q.y - 0.75 * k);
                ctx.moveTo(q.x + 0.15 * k, q.y - 0.4 * k); ctx.lineTo(q.x + 0.24 * k, q.y - 0.75 * k); ctx.stroke();
                if (p.bandera) {
                    const ondea = Math.sin(estado.reloj * 4 + p.fase) * 0.05 * k;
                    ctx.fillStyle = '#d22a2d';
                    ctx.fillRect(q.x + 0.24 * k, q.y - 1.05 * k + ondea, 0.5 * k, 0.32 * k);
                    ctx.fillStyle = '#fff';
                    ctx.fillRect(q.x + 0.24 * k, q.y - 0.95 * k + ondea, 0.5 * k, 0.1 * k);
                }
            }
        }
        // Flashes de cámaras en la tribuna (muchos más en los goles)
        if (alta() && Math.random() < (brinco > 0 ? 0.9 : 0.06)) {
            const p = PUBLICO[Math.floor(Math.random() * PUBLICO.length)];
            estado.flashes.push({ y: p.y, fila: p.fila, t: 0.12 });
        }
        estado.flashes = estado.flashes.filter(f => (f.t -= 1 / 60) > 0);
        for (const f of estado.flashes) {
            const q = proyectar(g, -1.6 - f.fila * 0.9, f.y, 1.9 + f.fila * 0.62);
            const fl = ctx.createRadialGradient(q.x, q.y, 0, q.x, q.y, 0.6 * q.k);
            fl.addColorStop(0, 'rgba(255,255,255,.95)');
            fl.addColorStop(1, 'rgba(255,255,255,0)');
            ctx.fillStyle = fl;
            ctx.fillRect(q.x - 0.6 * q.k, q.y - 0.6 * q.k, 1.2 * q.k, 1.2 * q.k);
        }
        // Luces del estadio colgadas del techo, con halo y destello en cruz
        for (const u of [-4, LARGO / 2, LARGO + 4]) {
            const q = proyectar(g, -1.4, u, 7.1);
            const radio = g.s * 7 * pal.luces;
            const luz = ctx.createRadialGradient(q.x, q.y, 0, q.x, q.y, radio);
            luz.addColorStop(0, `rgba(255,250,220,${0.24 * pal.luces})`);
            luz.addColorStop(1, 'rgba(255,250,220,0)');
            ctx.fillStyle = luz;
            ctx.fillRect(q.x - radio, q.y - radio, radio * 2, radio * 2);
            ctx.fillStyle = '#2a3142';
            ctx.fillRect(q.x - 0.75 * q.k, q.y - 0.3 * q.k, 1.5 * q.k, 0.55 * q.k);
            for (let n = 0; n < 3; n++) {
                ctx.fillStyle = '#fffbe6';
                ctx.fillRect(q.x - 0.65 * q.k + n * 0.45 * q.k, q.y - 0.22 * q.k, 0.38 * q.k, 0.36 * q.k);
            }
            if (alta()) {
                ctx.save();
                ctx.globalCompositeOperation = 'lighter';
                const tit = 0.85 + 0.15 * Math.sin(estado.reloj * 3 + u);
                for (const [w, h] of [[radio * 1.1, 1.2 * q.k * 0.06 + 1], [1.2 * q.k * 0.06 + 1, radio * 0.55]]) {
                    const cruz = ctx.createRadialGradient(q.x, q.y, 0, q.x, q.y, Math.max(w, h));
                    cruz.addColorStop(0, `rgba(255,250,220,${0.5 * pal.luces * tit})`);
                    cruz.addColorStop(1, 'rgba(255,250,220,0)');
                    ctx.fillStyle = cruz;
                    ctx.fillRect(q.x - w, q.y - h, w * 2, h * 2);
                }
                ctx.restore();
            }
        }
    }

    /** Capa de nieve: blanco translúcido con manchas blancas y huecos donde se ve el pasto (se crea una vez). */
    function texturaNieve() {
        if (estado.textNieve !== null) return estado.textNieve;
        try {
            const c = document.createElement('canvas');
            c.width = c.height = 128;
            const t = c.getContext('2d');
            t.fillStyle = 'rgba(241,245,249,.42)';
            t.fillRect(0, 0, 128, 128);
            for (let i = 0; i < 260; i++) {
                const blanco = Math.random() < 0.7;
                t.fillStyle = blanco ? 'rgba(255,255,255,.35)' : 'rgba(34,90,40,.25)';
                t.beginPath(); t.ellipse(Math.random() * 128, Math.random() * 128, 1 + Math.random() * 5, 1 + Math.random() * 3, Math.random() * 3, 0, Math.PI * 2); t.fill();
            }
            estado.textNieve = ctx.createPattern(c, 'repeat');
        } catch { estado.textNieve = false; }
        return estado.textNieve;
    }

    /** Charcos con brillo de los reflectores y anillos de las gotas que caen. */
    function charcos(g) {
        for (const [x, y, r] of CHARCOS) {
            const c0 = proyectar(g, x, y);
            const rx = Math.abs(proyectar(g, x, y + r).x - c0.x), ry = Math.abs(proyectar(g, x + r * 0.7, y).y - c0.y);
            if (c0.x + rx < 0 || c0.x - rx > estado.ancho) continue;
            ctx.fillStyle = 'rgba(30,41,59,.36)';
            ctx.beginPath(); ctx.ellipse(c0.x, c0.y, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = 'rgba(255,250,220,.22)';
            ctx.beginPath(); ctx.ellipse(c0.x - rx * 0.2, c0.y - ry * 0.35, rx * 0.45, ry * 0.15, 0, 0, Math.PI * 2); ctx.fill();
            if (alta()) {
                ctx.strokeStyle = 'rgba(226,232,240,.35)'; ctx.lineWidth = 1;
                for (let n = 0; n < 2; n++) {
                    const f = (estado.reloj * 1.3 + n * 0.5 + x * 0.1) % 1;
                    const ax = c0.x + Math.sin(x + n * 3 + Math.floor(estado.reloj * 1.3 + n * 0.5)) * rx * 0.5;
                    ctx.globalAlpha = 1 - f;
                    ctx.beginPath(); ctx.ellipse(ax, c0.y, rx * 0.25 * f + 1, ry * 0.25 * f + 0.5, 0, 0, Math.PI * 2); ctx.stroke();
                }
                ctx.globalAlpha = 1;
            }
        }
    }

    /** Raspones que dejan las barridas en el pasto (se van borrando en unos segundos). */
    function marcasPasto(g) {
        if (!estado.marcas.length) return;
        const color = estado.clima === 'nieve' ? '58,110,64' : '92,64,30';
        for (const m of estado.marcas) {
            const q = proyectar(g, m.x, m.y);
            ctx.fillStyle = `rgba(${color},${0.3 * Math.min(1, m.t / 2)})`;
            ctx.beginPath(); ctx.ellipse(q.x, q.y, 0.32 * q.k, 0.1 * q.k, 0, 0, Math.PI * 2); ctx.fill();
        }
    }

    /** Sombra suave (se desvanece hacia la orilla) en el piso; con gráficos ligeros, una elipse sólida. */
    function sombraSuave(x, y, rx, ry, a = 0.32) {
        if (rx <= 0 || ry <= 0) return;
        if (!alta()) {
            ctx.fillStyle = `rgba(0,0,0,${a * 0.85})`;
            ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
            return;
        }
        ctx.save();
        ctx.translate(x, y); ctx.scale(1, ry / rx);
        const s = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
        s.addColorStop(0, `rgba(0,0,0,${a * 1.25})`);
        s.addColorStop(0.6, `rgba(0,0,0,${a * 0.8})`);
        s.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = s;
        ctx.beginPath(); ctx.arc(0, 0, rx, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
    }

    function cancha(g) {
        tribuna(g);
        // Pared del fondo con publicidad
        poligono(g, [[0, -4, 0], [0, LARGO + 4, 0], [0, LARGO + 4, 1.2], [0, -4, 1.2]], COLORES.pared);
        for (let n = 0, u = -2; u < LARGO + 2; u += 8, n++) {
            const a = proyectar(g, 0, u + 0.6, 0.25), b = proyectar(g, 0, u + 7.4, 0.95);
            if (a.x < -10 || b.x > estado.ancho + 10) continue;
            ctx.fillStyle = n % 2 ? 'rgba(210,42,45,.85)' : 'rgba(250,204,21,.85)';
            ctx.fillRect(b.x, b.y, a.x - b.x, a.y - b.y);
            if (a.x - b.x > 60) {
                ctx.fillStyle = n % 2 ? '#fff' : '#111';
                ctx.font = `italic 900 ${Math.round((a.y - b.y) * 0.7)}px 'Saira Condensed', Saira, sans-serif`;
                ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
                ctx.fillText(n % 2 ? 'CANTERA INDOOR' : 'COPA CANTERA', (a.x + b.x) / 2, (a.y + b.y) / 2 + 1);
            }
        }
        linea(g, [[0, -4, 1.2], [0, LARGO + 4, 1.2]], 3, COLORES.paredBorde);
        // Pasto con franjas, textura y luz al centro
        const pasto = [[0, -3], [ANCHO, -3], [ANCHO, LARGO + 3], [0, LARGO + 3]];
        const pal = paleta();
        const colorPasto = estado.pasto || pal.pasto;   // canchas azul y roja del gacha (cancha.js → CANCHAS)
        poligono(g, pasto, colorPasto[0]);
        const franjas = 12;
        for (let i = 0; i < franjas; i += 2) {
            const y0 = i * LARGO / franjas, y1 = (i + 1) * LARGO / franjas;
            poligono(g, [[0, y0], [ANCHO, y0], [ANCHO, y1], [0, y1]], colorPasto[1]);
        }
        if (alta()) {
            // Las franjas se ven más claras hacia la cámara (luz de frente)
            const lejos = proyectar(g, 0, LARGO / 2), cerca = proyectar(g, ANCHO, LARGO / 2);
            const frente = ctx.createLinearGradient(0, lejos.y, 0, cerca.y);
            frente.addColorStop(0, 'rgba(0,0,0,.10)');
            frente.addColorStop(1, 'rgba(255,255,255,.05)');
            poligono(g, pasto, frente);
        }
        // Corte del pasto a cuadros (franjas a lo ancho más claras)
        for (let i = 0; i < (alta() ? 6 : 0); i += 2) {
            const x0 = i * ANCHO / 6, x1 = (i + 1) * ANCHO / 6;
            poligono(g, [[x0, -3], [x1, -3], [x1, LARGO + 3], [x0, LARGO + 3]], 'rgba(255,255,255,.035)');
        }
        // Textura: pasto, o la capa de nieve con manchas ya incluida (una sola pasada, que es lo que
        // más cuesta pintar sobre toda la cancha)
        const nevado = estado.clima === 'nieve';
        const tex = alta() && (nevado ? texturaNieve() : texturaPasto());
        if (tex) poligono(g, pasto, tex);
        else if (nevado) poligono(g, pasto, 'rgba(241,245,249,.42)');
        if (nevado && alta()) {
            // Se ve el pasto donde pisan más: el centro y las áreas
            for (const [x, y, r] of [[ANCHO / 2, LARGO / 2, 6], [ANCHO / 2, 4, 4.5], [ANCHO / 2, LARGO - 4, 4.5]]) {
                const c0 = proyectar(g, x, y), rx = Math.abs(proyectar(g, x, y + r).x - c0.x), ry = Math.abs(proyectar(g, x + r, y).y - c0.y);
                const pisado = ctx.createRadialGradient(c0.x, c0.y, 0, c0.x, c0.y, rx);
                pisado.addColorStop(0, 'rgba(43,138,55,.45)');
                pisado.addColorStop(1, 'rgba(43,138,55,0)');
                ctx.save(); ctx.translate(c0.x, c0.y); ctx.scale(1, ry / rx); ctx.translate(-c0.x, -c0.y);
                ctx.fillStyle = pisado; ctx.beginPath(); ctx.arc(c0.x, c0.y, rx, 0, Math.PI * 2); ctx.fill();
                ctx.restore();
            }
        }
        if (estado.clima === 'lluvia') charcos(g);
        marcasPasto(g);
        // Sombra de las porterías en el pasto
        for (const [yl, af] of [[0, -1], [LARGO, 1]]) {
            poligono(g, [[POSTE_IZQ, yl], [POSTE_DER, yl], [POSTE_DER + 1.2, yl + af * 1.8], [POSTE_IZQ + 1.2, yl + af * 1.8]], 'rgba(0,0,0,.18)');
        }
        const c = proyectar(g, ANCHO * 0.45, LARGO - estado.camU);
        const brillo = ctx.createRadialGradient(c.x, c.y, 0, c.x, c.y, estado.ancho * 0.7);
        brillo.addColorStop(0, 'rgba(255,255,230,.10)');
        brillo.addColorStop(1, 'rgba(0,0,0,.14)');
        poligono(g, pasto, brillo);
        // Conos de luz de los reflectores sobre la cancha
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (const u of alta() ? [6, LARGO / 2, LARGO - 6] : []) {
            poligono(g, [[-2, u - 1.5, 7], [-2, u + 1.5, 7], [ANCHO, u + 7, 0], [ANCHO, u - 7, 0]], 'rgba(255,250,220,.025)');
            poligono(g, [[ANCHO * 0.2, u - 4.5], [ANCHO * 0.2, u + 4.5], [ANCHO * 0.85, u + 6.5], [ANCHO * 0.85, u - 6.5]], 'rgba(255,250,220,.03)');
        }
        ctx.restore();
        // Líneas de cal (con un brillo suave alrededor en gráficos altos)
        const lineas = [
            [[0, 0], [ANCHO, 0], [ANCHO, LARGO], [0, LARGO], [0, 0]], [[0, LARGO / 2], [ANCHO, LARGO / 2]],
            arco(g, ANCHO / 2, LARGO / 2, 4, 0, Math.PI * 2, 40), arco(g, ANCHO / 2, 0, RADIO_AREA, 0, Math.PI),
            arco(g, ANCHO / 2, LARGO, RADIO_AREA, Math.PI, Math.PI * 2),
        ];
        if (alta()) for (const l of lineas) linea(g, l, 6, 'rgba(255,255,255,.07)');
        for (const l of lineas) linea(g, l, 2, estado.clima === 'nieve' ? 'rgba(147,197,253,.95)' : COLORES.linea);
        for (const [x, y] of [[ANCHO / 2, LARGO / 2], [ANCHO / 2, 5], [ANCHO / 2, LARGO - 5]]) {
            const p = proyectar(g, x, y);
            ctx.fillStyle = COLORES.linea;
            ctx.beginPath(); ctx.ellipse(p.x, p.y, 3, 2, 0, 0, Math.PI * 2); ctx.fill();
        }
    }

    /** Cuánto se infla la red de la portería en `yLinea` (después de un gol). */
    function inflado(yLinea) {
        const r = estado.red;
        if (!r || r.y !== yLinea) return 0;
        return Math.sin((1 - r.t / 0.7) * Math.PI) * 0.8;
    }

    function porteria(g, yLinea, haciaAfuera, frente) {
        const fondo = yLinea + haciaAfuera * (1.6 + inflado(yLinea));
        const izq = POSTE_IZQ, der = POSTE_DER;
        if (!frente) {
            // Red del fondo y laterales (se dibujan antes que los jugadores)
            poligono(g, [[izq, fondo, 0], [der, fondo, 0], [der, fondo, ALTO_ARCO * 0.8], [izq, fondo, ALTO_ARCO * 0.8]], 'rgba(255,255,255,.12)');
            // Techo de la red y lateral del fondo, con malla más fina en gráficos altos
            poligono(g, [[izq, yLinea, ALTO_ARCO], [der, yLinea, ALTO_ARCO], [der, fondo, ALTO_ARCO * 0.8], [izq, fondo, ALTO_ARCO * 0.8]], 'rgba(255,255,255,.06)');
            poligono(g, [[izq, yLinea, 0], [izq, yLinea, ALTO_ARCO], [izq, fondo, ALTO_ARCO * 0.8], [izq, fondo, 0]], 'rgba(255,255,255,.07)');
            const cols = alta() ? 14 : 8, filas = alta() ? 7 : 4;
            for (let i = 0; i <= cols; i++) {
                const x = izq + (der - izq) * i / cols;
                linea(g, [[x, fondo, 0], [x, fondo, ALTO_ARCO * 0.8], [x, yLinea, ALTO_ARCO]], 1, COLORES.red);
            }
            for (let h = 0; h <= filas; h++) {
                const z = ALTO_ARCO * 0.8 * h / filas;
                linea(g, [[izq, fondo, z], [der, fondo, z]], 1, COLORES.red);
                linea(g, [[izq, yLinea, z * 1.25], [izq, fondo, z]], 1, 'rgba(255,255,255,.3)');
            }
            for (let i = 1; i < 4; i++) {
                const f = i / 4, yy = yLinea + (fondo - yLinea) * f;
                linea(g, [[izq, yy, 0], [izq, yy, ALTO_ARCO * (1 - 0.2 * f)]], 1, 'rgba(255,255,255,.3)');
                linea(g, [[izq, yy, ALTO_ARCO * (1 - 0.2 * f)], [der, yy, ALTO_ARCO * (1 - 0.2 * f)]], 1, 'rgba(255,255,255,.25)');
            }
            linea(g, [[izq, yLinea, ALTO_ARCO], [izq, fondo, ALTO_ARCO * 0.8], [izq, fondo, 0]], 1.5, COLORES.red);
            poste(g, [[izq, yLinea, 0], [izq, yLinea, ALTO_ARCO], [der, yLinea, ALTO_ARCO]]);
            return;
        }
        // Lateral de enfrente (se ve a través)
        poligono(g, [[der, yLinea, 0], [der, yLinea, ALTO_ARCO], [der, fondo, ALTO_ARCO * 0.8], [der, fondo, 0]], 'rgba(255,255,255,.05)');
        for (let h = 1; h <= (alta() ? 7 : 4); h++) {
            const z = ALTO_ARCO * 0.8 * h / (alta() ? 7 : 4);
            linea(g, [[der, yLinea, z * 1.25], [der, fondo, z]], 1, 'rgba(255,255,255,.22)');
        }
        linea(g, [[der, yLinea, ALTO_ARCO], [der, fondo, ALTO_ARCO * 0.8], [der, fondo, 0]], 1.5, COLORES.red);
        poste(g, [[der, yLinea, 0], [der, yLinea, ALTO_ARCO]]);
    }

    /** Poste redondo: sombra, cuerpo y brillo (en nieve, con un poco de nieve encima). */
    function poste(g, pts) {
        linea(g, pts, 7.5, '#475569');
        linea(g, pts, 5, '#cbd5e1');
        linea(g, pts, 2.2, '#ffffff');
        if (estado.clima === 'nieve' && pts.length > 2) linea(g, [[pts[1][0], pts[1][1], pts[1][2] + 0.06], [pts[2][0], pts[2][1], pts[2][2] + 0.06]], 3, '#f8fafc');
    }

    function paredCercana(g) {
        poligono(g, [[ANCHO, -4, 0], [ANCHO, LARGO + 4, 0], [ANCHO, LARGO + 4, 0.7], [ANCHO, -4, 0.7]], 'rgba(20,24,34,.55)');
        linea(g, [[ANCHO, -4, 0.7], [ANCHO, LARGO + 4, 0.7]], 3, COLORES.paredBorde);
        const p = proyectar(g, ANCHO, 0);
        ctx.fillStyle = '#0f1218';
        ctx.fillRect(0, p.y + 2, estado.ancho, estado.alto - p.y);
    }

    // Caché de sprites ya armados (por colores, cuadro de carrera, pose y cara)
    const sprites = new Map();
    function spriteDe(o) {
        const clave = Object.values(o).join('|');
        let img = sprites.get(clave);
        if (!img) {
            if (sprites.size > 600) sprites.clear();
            img = aImagen(spriteLado(o));
            sprites.set(clave, img);
        }
        return img;
    }

    function jugador(g, j, partido, uniformes, enBanca = false) {
        const p = proyectar(g, j.x, j.y);
        const k = p.k;
        const u = uniformes[j.eq];
        const guante = !enBanca && j.rol === 'portero' && defensaActiva(partido.defensa?.[j.eq], 'guante');
        const sp = partido.super?.[j.eq];
        const conS = !enBanca && sp && sp.t > 0 && sp.autor === j.i ? sp.poder : null;
        const colorS = conS ? SUPER[conS].color : null;
        // `s.tamano`: portero gigante de los jefes de la historia (×2)
        const tamano = (guante ? GUANTE.escala : 1) * (conS === 'coloso' ? ESCALA_COLOSO : j.barridaGigante ? ESCALA_BARRIDA : 1) * (j.s?.tamano || 1);
        // En 3D la altura en pantalla sale de proyectar la cabeza (la cámara ve desde arriba)
        const H = capa ? Math.max(4, p.y - proyectar(g, j.x, j.y, 1.8 * tamano).y) : 1.8 * k * tamano;
        // Mirando a la derecha o a la izquierda (el Tornado gira sin parar)
        const lado = conS === 'tornado' ? (Math.sin(estado.reloj * 34) > 0 ? 1 : -1) : -j.dir.y >= 0 ? 1 : -1;
        const rapidez = enBanca ? 0 : Math.hypot(j.vx, j.vy);
        const corre = Math.min(1, rapidez / 6);
        const fase = j.carrera * 2.3;
        const portero = j.rol === 'portero';
        const camisa = portero ? u.portero : u.camisa;
        const piel = PIEL[(j.slot + j.eq * 2) % PIEL.length];
        const pelo = PELO[(j.slot * 3 + j.eq) % PELO.length];
        const peinado = (j.slot * 2 + j.eq) % PEINADOS;

        if (enBanca) ctx.globalAlpha = 0.6;
        // Sombras: una fuerte abajo y, con gráficos altos, dos tenues por los reflectores de los lados
        if (alta() && !capa) {
            ctx.fillStyle = 'rgba(0,0,0,.12)';
            for (const lado2 of [-1, 1]) {
                ctx.save();
                ctx.translate(p.x + lado2 * 0.45 * k * (H / (1.8 * k)), p.y - 0.02 * k);
                ctx.rotate(lado2 * 0.25);
                ctx.beginPath(); ctx.ellipse(0, 0, 0.75 * k * (H / (1.8 * k)), 0.13 * k, 0, 0, Math.PI * 2); ctx.fill();
                ctx.restore();
            }
        }
        const tam = H / (1.8 * k);
        if (estado.clima === 'atardecer' && !enBanca && !capa) {
            // Atardecer: sombra larga hacia la izquierda (el sol está atrás a la derecha)
            ctx.save();
            ctx.translate(p.x - 0.75 * k * tam, p.y + 0.05 * k);
            ctx.rotate(-0.12);
            sombraSuave(0, 0, 1.15 * k * tam, 0.2 * k, 0.26);
            ctx.restore();
        }
        if (!capa) sombraSuave(p.x + 0.12 * k, p.y, 0.6 * k * tam, 0.19 * k, 0.3);
        if (alta() && !enBanca && j.barrida > 0 && Math.random() < 0.6) {
            // Raspón en el pasto
            estado.marcas.push({ x: j.x, y: j.y, t: 5 });
            if (estado.marcas.length > 240) estado.marcas.shift();
        }
        if (alta() && !enBanca && rapidez > 6.5 && Math.random() < 0.18) {
            // Polvito de los tacos al correr fuerte
            estado.particulas.push({ x: j.x, y: j.y, z: 0.05, vx: -j.vx * 0.08 + (Math.random() - 0.5), vy: -j.vy * 0.08 + (Math.random() - 0.5), vz: 1 + Math.random(), vida: 0.35, color: Math.random() < 0.5 ? 'rgba(134,239,172,.8)' : 'rgba(120,90,44,.7)', tam: 0.06 });
        }
        if (guante) {
            // Guante gigante: aro dorado que palpita
            ctx.strokeStyle = `rgba(251,191,36,${0.55 + 0.35 * Math.sin(estado.reloj * 10)})`;
            ctx.lineWidth = Math.max(2, k * 0.1);
            ctx.beginPath(); ctx.ellipse(p.x, p.y, 0.95 * k, 0.34 * k, 0, 0, Math.PI * 2); ctx.stroke();
        }
        if (conS) {
            // Aura del súper: brillo del color del poder que palpita
            const pulso = 0.75 + 0.25 * Math.sin(estado.reloj * 12);
            const aura = ctx.createRadialGradient(p.x, p.y - 0.5 * H, 0.1 * H, p.x, p.y - 0.5 * H, 0.95 * H * pulso);
            aura.addColorStop(0, `${colorS}88`);
            aura.addColorStop(1, `${colorS}00`);
            ctx.fillStyle = aura;
            ctx.fillRect(p.x - H, p.y - 1.6 * H, 2 * H, 2 * H);
            ctx.strokeStyle = colorS; ctx.lineWidth = Math.max(2, k * 0.09);
            ctx.beginPath(); ctx.ellipse(p.x, p.y, 0.8 * H / 1.8, 0.3 * H / 1.8, 0, 0, Math.PI * 2); ctx.stroke();
            if (conS === 'tornado') {
                // Remolino: anillos que giran y suben
                ctx.save();
                ctx.lineWidth = Math.max(1.5, k * 0.06);
                for (let n = 0; n < 5; n++) {
                    const f = ((estado.reloj * 1.6 + n / 5) % 1);
                    const r = (0.5 + f * 0.9) * k * 1.4;
                    ctx.strokeStyle = `rgba(217,249,157,${0.7 * (1 - f)})`;
                    ctx.beginPath(); ctx.ellipse(p.x, p.y - f * H * 1.1, r, r * 0.32, 0, estado.reloj * 9 + n, estado.reloj * 9 + n + Math.PI * 1.3); ctx.stroke();
                }
                ctx.restore();
            }
        }
        const sprintEq = j.eq ? partido.sprint2 : partido.sprint;
        if (j.controlado && !enBanca) {
            ctx.strokeStyle = COLOR_MANDO[j.eq] || '#facc15';
            ctx.lineWidth = Math.max(2, k * 0.08);
            ctx.beginPath(); ctx.ellipse(p.x, p.y, 0.68 * k, 0.26 * k, 0, 0, Math.PI * 2); ctx.stroke();
            // Líneas de velocidad al correr
            if (sprintEq && rapidez > 3) {
                ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = Math.max(1, k * 0.04);
                for (let n = 0; n < 3; n++) {
                    const yy = p.y - (0.3 + n * 0.25) * H;
                    const largo = (0.4 + ((estado.reloj * 6 + n * 0.37) % 1) * 0.7) * k;
                    const dx = Math.sign(j.vy) || -lado;   // atrás de hacia donde corre en pantalla
                    ctx.beginPath(); ctx.moveTo(p.x + dx * 0.35 * k, yy); ctx.lineTo(p.x + dx * (0.35 * k + largo), yy); ctx.stroke();
                }
            }
        }

        // Pose: inclinación al correr, barrida, estirada, cabezazo, barrera, en el piso o festejando
        let giro = lado * corre * 0.14, alzado = 0, brazosArriba = false, piernasJuntas = false, manosAdelante = false, escalaY = 1, volteo = 1, piesQuietos = false;
        if (enBanca) piernasJuntas = true;
        else if (j.barrida > 0) { giro = lado * 1.25; piernasJuntas = true; }
        else if (j.estirada > 0) { giro = (j.ladoEstirada >= 0 ? 1 : -1) * 1.35; alzado = 0.55 * k; brazosArriba = true; piernasJuntas = true; }
        else if (j.cabeza > 0) { alzado = Math.sin(j.cabeza / 0.35 * Math.PI) * 0.55 * k; giro = lado * 0.3; piernasJuntas = true; }
        else if (j.aturdido > 0.45 && !j.congelado) { giro = lado * 1.5; piernasJuntas = true; }
        else if (j.celebra > 0 && partido.fase === 'gol') {
            brazosArriba = true;
            if (j.i === partido.autorGol) {
                // Festejo propio de cada jugador (festejos.js): avión, de rodillas, voltereta o bailecito
                const f = poseFestejo(festejoDe(j.s?.id ?? j.nombre), Math.max(0, estado.reloj - estado.tGol), rapidez > 1);
                giro = lado * f.giro; alzado = f.alzado * k; brazosArriba = f.brazos; piernasJuntas = !f.brazos;
                escalaY = f.escalaY; piesQuietos = f.piesQuietos;
                if (f.cambiaLado) volteo = -1;
            }
        } else if (j.barrera) { manosAdelante = true; piernasJuntas = true; }
        else if (j.entrando > 0) giro = lado * 0.35;

        const electro = j.electrocutado > 0 && !enBanca;
        if (electro) {
            // Electrocutado: brillo eléctrico detrás del cuerpo
            const brillo = ctx.createRadialGradient(p.x, p.y - 0.5 * H, 0, p.x, p.y - 0.5 * H, 0.9 * H);
            brillo.addColorStop(0, 'rgba(250,240,120,.55)');
            brillo.addColorStop(1, 'rgba(96,165,250,0)');
            ctx.fillStyle = brillo;
            ctx.fillRect(p.x - H, p.y - 1.5 * H, 2 * H, 2 * H);
        }
        // Cuerpo (sprite); en 3D lo pinta dibujo3d.js
        if (!capa) cuerpoSprite();
        function cuerpoSprite() {
            ctx.save();
            ctx.translate(p.x + (electro ? (Math.random() - 0.5) * 0.12 * k : 0), p.y - alzado);
            ctx.rotate(giro);
            // Sprite estilo 16 bits gordito (sprite.js), suavizado; en espejo si mira a la izquierda
            const pose = brazosArriba ? 'arriba' : manosAdelante ? 'barrera' : piernasJuntas ? 'juntas' : 'normal';
            // Corriendo mueve los pies, también con los brazos arriba (festejando el gol)
            const cuadro = corre > 0.2 && (pose === 'normal' || pose === 'arriba') && !piesQuietos
                ? Math.floor((((fase / (Math.PI * 2)) % 1) + 1) % 1 * 8) : -1;
            const cara = brazosArriba && !j.estirada ? 'feliz'
                : j.aturdido > 0.45 && !j.congelado ? 'mareado'
                : j.barrida > 0 || j.cabeza > 0 || j.estirada > 0 ? 'grito' : 'normal';
            const img = spriteDe({ piel, pelo, peinado, camisa, short: portero ? oscurecer(camisa, 0.55) : u.short,
                medias: portero ? camisa : u.medias, franja: portero ? null : u.franja, guantes: portero, cuadro, pose, cara });
            const esc = H / ALTO_JUGADOR_PX;
            ctx.imageSmoothingEnabled = true;
            ctx.imageSmoothingQuality = 'high';
            if (estado.clima === 'lluvia' && alta() && !enBanca && alzado < 0.05 * k && Math.abs(giro) < 0.6) {
                // Reflejo en el pasto mojado (de cabeza y tenue)
                ctx.save();
                ctx.globalAlpha = 0.16;
                ctx.imageSmoothingQuality = 'low';
                ctx.scale(lado * volteo * esc, -esc * 0.55);
                ctx.drawImage(img, -PIE_X, -PIE_Y, ANCHO_SPRITE, ALTO_SPRITE);
                ctx.restore();
            }
            ctx.scale(lado * volteo * esc, esc * escalaY);
            ctx.drawImage(img, -PIE_X, -PIE_Y, ANCHO_SPRITE, ALTO_SPRITE);
            ctx.restore();
            if ((conS === 'turbo' || j.barridaGigante) && rapidez > 2) {
                // Turbo y barrida gigante: copias transparentes detrás (estela de velocidad)
                const atras = proyectar(g, j.x - j.vx * 0.045, j.y - j.vy * 0.045);
                for (let n = 3; n >= 1; n--) {
                    ctx.save();
                    ctx.globalAlpha = 0.28 / n;
                    ctx.translate(p.x + (atras.x - p.x) * n, p.y - alzado + (atras.y - p.y) * n);
                    ctx.rotate(giro);
                    ctx.scale(lado * esc, esc);
                    ctx.drawImage(img, -PIE_X, -PIE_Y, ANCHO_SPRITE, ALTO_SPRITE);
                    ctx.restore();
                }
            }
        }
        ctx.globalAlpha = 1;
        if (conS === 'escudo') {
            // Burbuja dorada con brillo
            const r = 0.62 * H;
            const cy = p.y - 0.5 * H;
            const burbuja = ctx.createRadialGradient(p.x - r * 0.3, cy - r * 0.35, r * 0.1, p.x, cy, r);
            burbuja.addColorStop(0, 'rgba(255,255,255,.35)');
            burbuja.addColorStop(0.7, 'rgba(250,204,21,.12)');
            burbuja.addColorStop(1, 'rgba(250,204,21,.45)');
            ctx.fillStyle = burbuja;
            ctx.beginPath(); ctx.arc(p.x, cy, r, 0, Math.PI * 2); ctx.fill();
            ctx.strokeStyle = `rgba(253,224,71,${0.6 + 0.3 * Math.sin(estado.reloj * 8)})`;
            ctx.lineWidth = Math.max(2, k * 0.07);
            ctx.stroke();
        }

        // Congelado: bloque de hielo con brillo, escarcha en el piso y segundos que faltan
        if (j.congelado > 0) {
            ctx.fillStyle = 'rgba(224,242,254,.55)';
            ctx.beginPath(); ctx.ellipse(p.x, p.y, 0.75 * k, 0.28 * k, 0, 0, Math.PI * 2); ctx.fill();
            const x0 = p.x - 0.34 * H, y0 = p.y - 1.08 * H, w = 0.68 * H, h = 1.1 * H;
            const hielo = ctx.createLinearGradient(x0, y0, x0 + w, y0 + h);
            hielo.addColorStop(0, 'rgba(219,234,254,.65)');
            hielo.addColorStop(0.5, 'rgba(147,197,253,.35)');
            hielo.addColorStop(1, 'rgba(96,165,250,.55)');
            ctx.fillStyle = hielo;
            ctx.strokeStyle = 'rgba(240,249,255,.95)';
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.moveTo(x0 + w * 0.1, y0); ctx.lineTo(x0 + w * 0.85, y0 + h * 0.03); ctx.lineTo(x0 + w, y0 + h * 0.3);
            ctx.lineTo(x0 + w * 0.95, y0 + h); ctx.lineTo(x0 + w * 0.05, y0 + h * 0.98); ctx.lineTo(x0, y0 + h * 0.2); ctx.closePath();
            ctx.fill(); ctx.stroke();
            ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.lineWidth = Math.max(1, 0.03 * H);
            ctx.beginPath(); ctx.moveTo(x0 + w * 0.2, y0 + h * 0.1); ctx.lineTo(x0 + w * 0.32, y0 + h * 0.45); ctx.stroke();
            ctx.beginPath(); ctx.moveTo(x0 + w * 0.75, y0 + h * 0.55); ctx.lineTo(x0 + w * 0.82, y0 + h * 0.8); ctx.stroke();
            if (j.congelado > 0.8) etiquetaEfecto(p, H, k, `❄ ${Math.ceil(j.congelado)}`, '#bfdbfe');
        }
        if (electro) {
            // Rayos que le brincan por el cuerpo y cuenta regresiva
            ctx.save();
            ctx.lineCap = 'round';
            for (let n = 0; n < 3; n++) {
                ctx.strokeStyle = n % 2 ? 'rgba(253,224,71,.95)' : 'rgba(191,219,254,.95)';
                ctx.lineWidth = Math.max(1.2, 0.035 * H);
                ctx.beginPath();
                let x = p.x + (Math.random() - 0.5) * 0.5 * H, y = p.y - Math.random() * 0.2 * H;
                ctx.moveTo(x, y);
                for (let s = 0; s < 5; s++) { x += (Math.random() - 0.5) * 0.35 * H; y -= 0.2 * H; ctx.lineTo(x, y); }
                ctx.stroke();
            }
            ctx.restore();
            etiquetaEfecto(p, H, k, `⚡ ${Math.ceil(j.electrocutado)}`, '#fde047');
        }

        // Tarjeta que le sacaron (sube sobre su cabeza)
        if (j.tarjeta) {
            const sube = (2.2 - j.tarjeta.t) * 0.25 * k;
            const tw = 0.32 * k, th = 0.45 * k;
            ctx.save();
            ctx.translate(p.x, p.y - H - 0.7 * k - sube);
            ctx.rotate(0.15);
            ctx.fillStyle = j.tarjeta.color === 'roja' ? '#ef4444' : '#facc15';
            ctx.strokeStyle = 'rgba(0,0,0,.6)'; ctx.lineWidth = 1.5;
            ctx.fillRect(-tw / 2, -th / 2, tw, th); ctx.strokeRect(-tw / 2, -th / 2, tw, th);
            ctx.restore();
        }

        if (enBanca) {
            ctx.font = `800 ${Math.max(10, Math.round(k * 0.26))}px Saira, sans-serif`;
            ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
            ctx.fillStyle = '#fca5a5';
            ctx.fillText(`${Math.ceil(j.fuera)} s`, p.x, p.y - H - 0.1 * k);
            return;
        }

        // Marcador del controlado, energía y barra de carga del tiro (con el color de su poder)
        if (j.controlado) {
            const top = p.y - H - 0.3 * k;
            ctx.fillStyle = COLOR_MANDO[j.eq] || '#facc15';
            ctx.beginPath();
            ctx.moveTo(p.x, top + 0.18 * k); ctx.lineTo(p.x - 0.16 * k, top - 0.06 * k); ctx.lineTo(p.x + 0.16 * k, top - 0.06 * k);
            ctx.fill();
            ctx.font = `700 ${Math.max(10, Math.round(k * 0.28))}px Saira, sans-serif`;
            ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
            ctx.fillStyle = 'rgba(0,0,0,.55)';
            const nombre = corto(j.nombre);
            const w = ctx.measureText(nombre).width + 10;
            ctx.fillRect(p.x - w / 2, top - 0.1 * k - Math.max(12, k * 0.34), w, Math.max(12, k * 0.34));
            ctx.fillStyle = '#fff';
            ctx.fillText(nombre, p.x, top - 0.12 * k);
            // Energía (verde → rojo); solo se ve si no está llena
            if (j.energia < 0.99) {
                const ew = 0.9 * k, eh = Math.max(3, 0.08 * k), ex = p.x - ew / 2, ey = p.y + 0.22 * k;
                ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.fillRect(ex - 1, ey - 1, ew + 2, eh + 2);
                ctx.fillStyle = j.energia > 0.5 ? '#4ade80' : j.energia > 0.2 ? '#facc15' : '#ef4444';
                ctx.fillRect(ex, ey, ew * j.energia, eh);
            }
            const carga = j.eq ? partido.cargaTiro2 : partido.cargaTiro;
            if (carga !== null && carga !== undefined && partido.balon.dueno === j.i) {
                const nivel = Math.min(1, carga / 0.9);
                const poder = PODERES[j.poder] || PODERES.fuego;
                const bw = 1.4 * k, bh = Math.max(6, 0.16 * k), bx = p.x - bw / 2, by = p.y + 0.4 * k;
                ctx.fillStyle = 'rgba(0,0,0,.65)'; ctx.fillRect(bx - 1, by - 1, bw + 2, bh + 2);
                ctx.fillStyle = nivel > 0.95 ? poder.color : nivel > 0.6 ? '#facc15' : '#4ade80';
                ctx.fillRect(bx, by, bw * nivel, bh);
                if (nivel > 0.95) {
                    ctx.font = `800 ${Math.max(11, Math.round(k * 0.3))}px 'Saira Condensed', Saira, sans-serif`;
                    ctx.textBaseline = 'top';
                    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.7)';
                    ctx.strokeText(poder.nombre.toUpperCase(), p.x, by + bh + 2);
                    ctx.fillStyle = poder.color;
                    ctx.fillText(poder.nombre.toUpperCase(), p.x, by + bh + 2);
                }
            }
            // Barra del poder defensivo (mantener Entrada sin el balón)
            const cargaD = j.eq ? partido.cargaDef2 : partido.cargaDef;
            if (cargaD !== null && cargaD !== undefined && partido.balon.dueno !== j.i) {
                const def = partido.defensa?.[j.eq];
                const pd = PODERES_DEFENSA[j.poderDef] || PODERES_DEFENSA.guante;
                const espera = def && def.enfriamiento > 0;
                const nivel = espera ? 1 - def.enfriamiento / ENFRIAMIENTO_DEFENSA : Math.min(1, cargaD / CARGA_DEFENSA);
                const bw = 1.4 * k, bh = Math.max(6, 0.16 * k), bx = p.x - bw / 2, by = p.y + 0.4 * k;
                ctx.fillStyle = 'rgba(0,0,0,.65)'; ctx.fillRect(bx - 1, by - 1, bw + 2, bh + 2);
                ctx.fillStyle = espera ? '#6b7280' : nivel > 0.95 ? pd.color : '#93c5fd';
                ctx.fillRect(bx, by, bw * Math.max(0, nivel), bh);
                const texto = espera ? `${pd.nombre} en ${Math.ceil(def.enfriamiento)} s` : nivel > 0.95 ? pd.nombre : '';
                if (texto) {
                    ctx.font = `800 ${Math.max(11, Math.round(k * 0.3))}px 'Saira Condensed', Saira, sans-serif`;
                    ctx.textAlign = 'center'; ctx.textBaseline = 'top';
                    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.7)';
                    ctx.strokeText(texto.toUpperCase(), p.x, by + bh + 2);
                    ctx.fillStyle = espera ? '#d1d5db' : pd.color;
                    ctx.fillText(texto.toUpperCase(), p.x, by + bh + 2);
                }
            }
        }
    }

    /** Árbitro (arbitro.js): uniforme rosa; levanta la tarjeta mientras se ve sobre el amonestado. */
    function arbitro(g, partido) {
        const a = estado.arbitro;
        const p = proyectar(g, a.x, a.y);
        const k = p.k, H = 1.8 * k;
        const amonestado = partido.jugadores.find(j => j.tarjeta && j.tarjeta.t > 1);
        sombraSuave(p.x + 0.12 * k, p.y, 0.6 * k, 0.19 * k, 0.28);
        const rapidez = Math.hypot(a.vx, a.vy);
        const cuadro = !amonestado && rapidez > 1.2 ? Math.floor((((a.carrera * 2.3 / (Math.PI * 2)) % 1) + 1) % 1 * 8) : -1;
        const lado = amonestado ? (amonestado.y < a.y ? 1 : -1) : a.dir >= 0 ? 1 : -1;
        const img = spriteDe({ piel: PIEL[2], pelo: PELO[3], peinado: 1, camisa: '#facc15', short: '#111111', medias: '#111111',
            franja: '#111111', guantes: false, cuadro, pose: amonestado ? 'arriba' : 'normal', cara: amonestado ? 'grito' : 'normal' });
        const esc = H / ALTO_JUGADOR_PX;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(lado * Math.min(1, rapidez / 6) * 0.12);
        ctx.imageSmoothingEnabled = true;
        ctx.scale(lado * esc, esc);
        ctx.drawImage(img, -PIE_X, -PIE_Y, ANCHO_SPRITE, ALTO_SPRITE);
        ctx.restore();
        if (amonestado) {
            const tw = 0.3 * k, th = 0.42 * k;
            ctx.save();
            ctx.translate(p.x + lado * 0.15 * k, p.y - H - 0.35 * k);
            ctx.rotate(-0.12 * lado);
            ctx.fillStyle = amonestado.tarjeta.color === 'roja' ? '#ef4444' : '#facc15';
            ctx.strokeStyle = 'rgba(0,0,0,.6)'; ctx.lineWidth = 1.5;
            ctx.fillRect(-tw / 2, -th / 2, tw, th); ctx.strokeRect(-tw / 2, -th / 2, tw, th);
            ctx.restore();
        }
    }

    /** Mira del tiro que carga una persona: dónde va a llegar (o el globo de la vaselina). */
    function mira(g, partido, eq) {
        const m = eq ? partido.mira2 : partido.mira;
        const carga = eq ? partido.cargaTiro2 : partido.cargaTiro;
        const j = partido.jugadores[eq ? partido.controlado2 : partido.controlado];
        if (!m || carga === null || carga === undefined || !j || partido.balon.dueno !== j.i) return;
        const yMeta = j.eq === 0 ? 0 : LARGO;
        const nivel = Math.min(1, carga / 0.9);
        const color = nivel > 0.95 ? (PODERES[j.poder] || PODERES.fuego).color : COLOR_MANDO[eq] || '#facc15';
        const z = m.vaselina ? ALTO_ARCO * 0.7 : 0.35 + nivel * 0.9;
        const q = proyectar(g, m.x, yMeta, z);
        ctx.save();
        ctx.strokeStyle = color; ctx.fillStyle = color;
        ctx.lineWidth = Math.max(2, q.k * 0.07);
        if (m.vaselina) {
            // Globo punteado desde el balón
            const b = partido.balon;
            ctx.setLineDash([5, 6]);
            ctx.lineDashOffset = -estado.reloj * 30;
            ctx.beginPath();
            for (let n = 0; n <= 16; n++) {
                const t = n / 16;
                const a = proyectar(g, b.x + (m.x - b.x) * t, b.y + (yMeta - b.y) * t, 4 * 3.2 * t * (1 - t) + z * t);
                if (n) ctx.lineTo(a.x, a.y); else ctx.moveTo(a.x, a.y);
            }
            ctx.stroke();
            ctx.setLineDash([]);
        }
        const r = (0.38 + 0.08 * Math.sin(estado.reloj * 10)) * q.k;
        ctx.globalAlpha = 0.9;
        ctx.beginPath(); ctx.arc(q.x, q.y, r, 0, Math.PI * 2); ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(q.x - r * 1.5, q.y); ctx.lineTo(q.x - r * 0.5, q.y); ctx.moveTo(q.x + r * 0.5, q.y); ctx.lineTo(q.x + r * 1.5, q.y);
        ctx.moveTo(q.x, q.y - r * 1.5); ctx.lineTo(q.x, q.y - r * 0.5); ctx.moveTo(q.x, q.y + r * 0.5); ctx.lineTo(q.x, q.y + r * 1.5);
        ctx.stroke();
        ctx.beginPath(); ctx.arc(q.x, q.y, Math.max(2, r * 0.18), 0, Math.PI * 2); ctx.fill();
        ctx.restore();
    }

    /** Lluvia (rayitas y salpicaduras) o nieve (copos que flotan) sobre toda la pantalla. */
    function precipitacion(g, dt) {
        const cuantos = alta() ? 1 : 0.35;
        if (estado.clima === 'lluvia') {
            const meta = Math.round(100 * cuantos);
            while (estado.gotas.length < meta) estado.gotas.push({ x: Math.random() * (estado.ancho + 80) - 40, y: Math.random() * estado.alto, v: 650 + Math.random() * 350, l: 10 + Math.random() * 14 });
            if (estado.gotas.length > meta) estado.gotas.length = meta;
            ctx.save();
            ctx.strokeStyle = 'rgba(203,213,225,.38)'; ctx.lineWidth = 1;
            ctx.beginPath();
            for (const d of estado.gotas) {
                d.y += d.v * dt; d.x -= d.v * 0.22 * dt;
                if (d.y > estado.alto) { d.y = -d.l; d.x = Math.random() * (estado.ancho + 80) - 40 + 40; }
                ctx.moveTo(d.x, d.y); ctx.lineTo(d.x + d.l * 0.22, d.y - d.l);
            }
            ctx.stroke();
            // Salpicaduras en el piso, en metros de cancha (siguen a la cámara)
            if (Math.random() < 0.9 * cuantos) {
                const u = estado.camU + (Math.random() - 0.5) * estado.ancho / g.s;
                estado.salpicaduras.push({ x: Math.random() * ANCHO, y: LARGO - u, t: 0.3 });
            }
            estado.salpicaduras = estado.salpicaduras.filter(q => (q.t -= dt) > 0);
            ctx.strokeStyle = 'rgba(226,232,240,.5)';
            for (const q of estado.salpicaduras) {
                const c0 = proyectar(g, q.x, q.y);
                const f = 1 - q.t / 0.3;
                ctx.globalAlpha = 1 - f;
                ctx.beginPath(); ctx.ellipse(c0.x, c0.y, (0.05 + 0.25 * f) * c0.k, (0.02 + 0.09 * f) * c0.k, 0, 0, Math.PI * 2); ctx.stroke();
            }
            ctx.restore();
        } else if (estado.clima === 'nieve') {
            const meta = Math.round(110 * cuantos);
            while (estado.copos.length < meta) estado.copos.push({ x: Math.random() * estado.ancho, y: Math.random() * estado.alto, r: 1 + Math.random() * 2.6, v: 25 + Math.random() * 45, fase: Math.random() * 6 });
            if (estado.copos.length > meta) estado.copos.length = meta;
            // Todos los copos en un solo trazo (cuadritos: mucho más barato que un círculo por copo)
            ctx.fillStyle = 'rgba(255,255,255,.8)';
            ctx.beginPath();
            for (const c of estado.copos) {
                c.y += c.v * dt * (0.6 + c.r / 3);
                c.x += Math.sin(estado.reloj * 1.5 + c.fase) * 18 * dt;
                if (c.y > estado.alto + 4) { c.y = -4; c.x = Math.random() * estado.ancho; }
                ctx.rect(c.x - c.r * 0.8, c.y - c.r * 0.8, c.r * 1.6, c.r * 1.6);
            }
            ctx.fill();
        }
    }

    /** Cámara lenta dramática del final: barras de cine, tinte frío y letrero. */
    function camaraLenta(lento) {
        const f = Math.min(1, (1 - lento) / 0.6);
        if (f <= 0.02) return;
        const barra = estado.alto * 0.07 * f;
        ctx.fillStyle = `rgba(15,23,42,${0.18 * f})`;
        ctx.fillRect(0, 0, estado.ancho, estado.alto);
        ctx.fillStyle = '#000';
        ctx.fillRect(0, 0, estado.ancho, barra);
        ctx.fillRect(0, estado.alto - barra, estado.ancho, barra);
        ctx.globalAlpha = f;
        ctx.font = "italic 900 16px 'Saira Condensed', Saira, sans-serif";
        ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
        ctx.fillStyle = '#facc15';
        ctx.fillText('CÁMARA LENTA', estado.ancho - 18, estado.alto - barra / 2);
        ctx.globalAlpha = 1;
    }

    /** Lodazal en el piso (abajo de los jugadores). */
    function lodazal(g, d) {
        const radio = PODERES_DEFENSA.lodo.radio;
        const p = proyectar(g, d.x, d.y);
        const rx = Math.abs(proyectar(g, d.x, d.y + radio).x - p.x), ry = Math.abs(proyectar(g, d.x + radio, d.y).y - p.y);
        ctx.save();
        ctx.globalAlpha = Math.min(1, d.t / 0.6, (PODERES_DEFENSA.lodo.duracion - d.t) / 0.3 + 0.2);
        const lodo = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, rx);
        lodo.addColorStop(0, '#4a2e10'); lodo.addColorStop(0.8, '#6b4519'); lodo.addColorStop(1, '#7c5223');
        ctx.fillStyle = lodo;
        ctx.beginPath(); ctx.ellipse(p.x, p.y, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = 'rgba(40,24,8,.7)'; ctx.lineWidth = Math.max(2, rx * 0.04); ctx.stroke();
        // Brillo mojado
        ctx.fillStyle = 'rgba(255,236,200,.18)';
        ctx.beginPath(); ctx.ellipse(p.x - rx * 0.25, p.y - ry * 0.3, rx * 0.35, ry * 0.18, -0.2, 0, Math.PI * 2); ctx.fill();
        // Burbujas que se inflan y revientan
        for (let n = 0; n < 7; n++) {
            const a = n * 2.4, f = (estado.reloj * 0.8 + n * 0.37) % 1;
            const bx = p.x + Math.cos(a) * rx * 0.55, by = p.y + Math.sin(a) * ry * 0.55;
            ctx.strokeStyle = `rgba(214,170,110,${0.7 * (1 - f)})`;
            ctx.lineWidth = Math.max(1, rx * 0.02);
            ctx.beginPath(); ctx.arc(bx, by, Math.max(1.5, rx * 0.06 * f), 0, Math.PI * 2); ctx.stroke();
        }
        ctx.restore();
    }

    /** Muralla de ladrillos frente a la portería que protege el equipo `eq`. */
    function muralla(g, s, eq) {
        const y = eq === 0 ? LARGO - MURALLA.distancia : MURALLA.distancia;
        const x0 = POSTE_IZQ - MURALLA.margen, x1 = POSTE_DER + MURALLA.margen;
        const dura = SUPER.muralla.duracion;
        const sube = Math.min(1, (dura - s.t) / 0.35) * Math.min(1, s.t / 0.35);
        const alto = MURALLA.alto * sube;
        const filas = 4, cols = 7;
        for (let f = 0; f < filas; f++) {
            for (let c = 0; c < cols; c++) {
                const desfase = f % 2 ? 0.5 : 0;
                const a = x0 + (x1 - x0) * Math.max(0, (c - desfase) / cols), b = x0 + (x1 - x0) * Math.min(1, (c + 1 - desfase) / cols);
                const z0 = alto * f / filas, z1 = alto * (f + 1) / filas;
                poligono(g, [[a, y, z0], [b, y, z0], [b, y, z1], [a, y, z1]], (f + c) % 3 ? '#a8a29e' : '#78716c');
                linea(g, [[a, y, z0], [b, y, z0], [b, y, z1]], 1, 'rgba(41,37,36,.8)');
            }
        }
        linea(g, [[x0, y, alto], [x1, y, alto]], 3, '#e7e5e4');
    }

    /** Nube de la Bomba de humo (se pinta encima de los jugadores). */
    function humo(g, s) {
        const radio = SUPER.humo.radio;
        const dura = SUPER.humo.duracion;
        const fuerza = Math.min(1, (dura - s.t) / 0.3) * Math.min(1, s.t / 0.6);
        ctx.save();
        for (let n = 0; n < 14; n++) {
            const a = n * 2.39 + estado.reloj * 0.25 * (n % 2 ? 1 : -1);
            const d = radio * (0.25 + 0.6 * ((n * 0.37) % 1));
            const q = proyectar(g, s.x + Math.cos(a) * d, s.y + Math.sin(a) * d, 0.6 + (n % 3) * 0.5);
            const r = q.k * (1.3 + 0.4 * Math.sin(estado.reloj * 1.5 + n));
            const nube = ctx.createRadialGradient(q.x, q.y, 0, q.x, q.y, r);
            nube.addColorStop(0, `rgba(203,213,225,${0.55 * fuerza})`);
            nube.addColorStop(1, 'rgba(148,163,184,0)');
            ctx.fillStyle = nube;
            ctx.fillRect(q.x - r, q.y - r, r * 2, r * 2);
        }
        ctx.restore();
    }

    /** Meteoro que cae del cielo sobre un punto (súper sin balón). */
    function meteoroCayendo(g, m) {
        const p = proyectar(g, m.x, m.y, 0);
        const f = 1 - m.t / m.dura;            // 0 → arriba, 1 → en el piso
        const x = p.x + (1 - f) * 160, y = -40 + (p.y + 40) * f;
        const r = Math.max(8, p.k * 0.55);
        ctx.save();
        const cola = ctx.createLinearGradient(x, y, x + 120, y - 160);
        cola.addColorStop(0, 'rgba(255,214,102,.9)'); cola.addColorStop(1, 'rgba(244,63,94,0)');
        ctx.strokeStyle = cola; ctx.lineWidth = r * 1.4; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 120, y - 160); ctx.stroke();
        const bola = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, 1, x, y, r);
        bola.addColorStop(0, '#fff7ed'); bola.addColorStop(0.4, '#ff5a3f'); bola.addColorStop(1, '#8a1220');
        ctx.fillStyle = bola;
        ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
    }

    /** Grietas del terremoto en el piso. */
    function grieta(g, q) {
        const p = proyectar(g, q.x, q.y, 0);
        ctx.save();
        ctx.globalAlpha = Math.min(1, q.t / 0.4);
        ctx.strokeStyle = 'rgba(41,24,8,.85)'; ctx.lineWidth = Math.max(2, p.k * 0.08);
        ctx.beginPath();
        for (let n = 0; n < 6; n++) {
            const a = q.semilla * 6 + n * 1.05;
            ctx.moveTo(p.x, p.y);
            let x = p.x, y = p.y;
            for (let s2 = 0; s2 < 4; s2++) {
                x += Math.cos(a + Math.sin(s2 * 3 + n) * 0.6) * p.k * 0.9;
                y += Math.sin(a + Math.sin(s2 * 3 + n) * 0.6) * p.k * 0.35;
                ctx.lineTo(x, y);
            }
        }
        ctx.stroke();
        ctx.restore();
    }

    /** Imán: chispas en zigzag del que lo activó al balón. */
    function rayoIman(g, partido, d) {
        const autor = partido.jugadores[d.autor];
        if (!autor) return;
        const b = partido.balon;
        if (Math.hypot(b.x - autor.x, b.y - autor.y) > PODERES_DEFENSA.iman.radio) return;
        const a = proyectar(g, autor.x, autor.y, 0.9), c = proyectar(g, b.x, b.y, b.z);
        ctx.save();
        ctx.lineCap = 'round';
        for (const [color, ancho] of [['rgba(239,68,68,.45)', 6], ['rgba(254,202,202,.95)', 2]]) {
            ctx.strokeStyle = color; ctx.lineWidth = ancho;
            ctx.beginPath(); ctx.moveTo(a.x, a.y);
            for (let n = 1; n < 6; n++) {
                const t = n / 6;
                ctx.lineTo(a.x + (c.x - a.x) * t + (Math.random() - 0.5) * 10, a.y + (c.y - a.y) * t + (Math.random() - 0.5) * 10);
            }
            ctx.lineTo(c.x, c.y); ctx.stroke();
        }
        // Imán en herradura sobre la cabeza del que lo activó
        const autorP = proyectar(g, autor.x, autor.y);
        const r = Math.max(7, a.k * 0.3), ix = autorP.x, iy = autorP.y - autorP.k * 2.6 + Math.sin(estado.reloj * 8) * 2;
        ctx.lineCap = 'butt';
        const herradura = (ancho, rojo, punta) => {
            ctx.lineWidth = ancho;
            ctx.strokeStyle = rojo;
            ctx.beginPath(); ctx.arc(ix, iy, r, 0, Math.PI); ctx.stroke();
            ctx.strokeStyle = punta;
            ctx.beginPath(); ctx.moveTo(ix - r, iy + 0.5); ctx.lineTo(ix - r, iy - r * 0.7); ctx.moveTo(ix + r, iy + 0.5); ctx.lineTo(ix + r, iy - r * 0.7); ctx.stroke();
        };
        herradura(r * 0.75 + 4, '#1f1115', '#1f1115');
        herradura(r * 0.75, '#ef4444', '#e5e7eb');
        ctx.restore();
    }

    /** Letrero chico sobre la cabeza (segundos de congelado o electrocutado). */
    function etiquetaEfecto(p, H, k, texto, color) {
        ctx.font = `900 ${Math.max(11, Math.round(k * 0.32))}px 'Saira Condensed', Saira, sans-serif`;
        ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
        ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.7)';
        ctx.strokeText(texto, p.x, p.y - H - 0.15 * k);
        ctx.fillStyle = color;
        ctx.fillText(texto, p.x, p.y - H - 0.15 * k);
    }

    function linea2(a, b, ancho, color) {
        ctx.strokeStyle = color;
        ctx.lineWidth = ancho;
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }

    function redondeado(x, y, w, h, r) {
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h);
        ctx.fill();
    }

    /** Partículas que deja el balón según su poder. */
    function estelaPoder(poder, b, escala) {
        const rnd = Math.random;
        const agregar = (q) => estado.particulas.push({ x: b.x + (rnd() - 0.5) * 0.3 * escala, y: b.y + (rnd() - 0.5) * 0.3 * escala, z: b.z + 0.22 * escala, vx: 0, vy: 0, vz: 0, ...q });
        if (poder === 'fuego') {
            for (let n = 0; n < 2; n++) agregar({ vz: 1.5 + rnd() * 2, vida: 0.35 + rnd() * 0.3, color: rnd() < 0.5 ? '#ff4a35' : '#fde047', flota: true, tam: 0.12 });
        } else if (poder === 'hielo') {
            agregar({ vx: (rnd() - 0.5) * 2, vy: (rnd() - 0.5) * 2, vz: 0.5, vida: 0.7, color: rnd() < 0.5 ? '#ffffff' : '#bfdbfe', flota: true, tam: 0.1, copo: true });
        } else if (poder === 'rayo') {
            if (rnd() < 0.7) agregar({ vx: (rnd() - 0.5) * 6, vy: (rnd() - 0.5) * 6, vz: (rnd() - 0.5) * 4, vida: 0.18, color: rnd() < 0.5 ? '#fde047' : '#ffffff', flota: true, tam: 0.08 });
        } else if (poder === 'fantasma') {
            agregar({ vz: 0.4, vida: 0.6, color: 'rgba(191,219,254,.55)', flota: true, tam: 0.28 });
        } else if (poder === 'canon') {
            agregar({ vz: 0.6, vida: 0.6, color: rnd() < 0.5 ? 'rgba(120,120,120,.6)' : 'rgba(239,68,68,.7)', flota: true, tam: 0.2 });
        } else if (poder === 'chanfle') {
            agregar({ vz: 0, vida: 0.45, color: 'rgba(34,211,238,.7)', flota: true, tam: 0.1 });
        } else if (poder === 'meteoro') {
            for (let n = 0; n < 3; n++) agregar({ vz: 0.5 + rnd(), vida: 0.4 + rnd() * 0.4, color: ['#ff5a3f', '#fde047', '#f43f5e'][n], flota: true, tam: 0.16 + rnd() * 0.1 });
        } else if (poder === 'gigante') {
            if (b.z < 0.3) agregar({ vx: (rnd() - 0.5) * 3, vy: (rnd() - 0.5) * 3, vz: 1 + rnd() * 2, z: 0.05, vida: 0.5, color: rnd() < 0.5 ? '#7c5a2c' : '#4ade80', tam: 0.1 });
            if (rnd() < 0.5) agregar({ vz: 0.8, vida: 0.4, color: 'rgba(74,222,128,.6)', flota: true, tam: 0.16 });
        }
    }

    function balon(g, b, dt) {
        const efecto = b.efecto || (b.fuego ? { poder: 'fuego', t: 0 } : b.meteoro && b.tipo === 'tiro' ? { poder: 'meteoro', t: 0 } : null);
        const escala = efecto && efecto.poder === 'gigante' ? 1 + (ESCALA_GIGANTE - 1) * Math.min(1, efecto.t / 0.15) : 1;
        const piso = proyectar(g, b.x, b.y, 0);
        const p = proyectar(g, b.x, b.y, b.z + 0.22 * escala);
        const r = Math.max(3, 0.22 * p.k) * escala;
        const color = efecto ? (efecto.poder === 'meteoro' ? SUPER.meteoro.color : (PODERES[efecto.poder] || PODERES.fuego).color) : null;
        if (efecto) {
            estado.estela.push({ x: p.x, y: p.y, vida: 0.35, color, rayo: efecto.poder === 'rayo', r: r / escala });
            if (alta() || Math.random() < 0.3) estelaPoder(efecto.poder, b, escala);
        }
        // Desenfoque de movimiento cuando va muy rápido
        const veloz = Math.hypot(b.vx, b.vy);
        if (alta() && !capa && veloz > 16 && !(efecto && efecto.poder === 'fantasma')) {
            for (let n = 3; n >= 1; n--) {
                const q = proyectar(g, b.x - b.vx * 0.012 * n, b.y - b.vy * 0.012 * n, b.z + 0.22 * escala);
                ctx.globalAlpha = 0.12 * (4 - n);
                ctx.fillStyle = '#fff';
                ctx.beginPath(); ctx.arc(q.x, q.y, r, 0, Math.PI * 2); ctx.fill();
            }
            ctx.globalAlpha = 1;
        }
        estado.estela = estado.estela.filter(e => (e.vida -= dt) > 0);
        for (const e of estado.estela) {
            ctx.globalAlpha = Math.min(1, e.vida * 2.4);
            ctx.fillStyle = e.color;
            ctx.beginPath(); ctx.arc(e.x, e.y, (e.r || r) * (0.6 + e.vida * 2.4) * escala, 0, Math.PI * 2); ctx.fill();
            if (e.rayo) {
                ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5;
                ctx.beginPath(); ctx.moveTo(e.x - r * 2, e.y - r); ctx.lineTo(e.x, e.y + r); ctx.lineTo(e.x + r * 2, e.y - r); ctx.stroke();
            }
        }
        ctx.globalAlpha = 1;
        if (capa) return;   // el balón lo pinta el 3D; aquí solo su estela
        ctx.globalAlpha = efecto && efecto.poder === 'fantasma' && efecto.t > 0.08 && efecto.t < 0.5 ? 0.12 : 1;
        // Sombra: más chica y clara mientras más alto va
        const alto = Math.min(1, b.z / 3);
        if (escala > 1.2) {
            // Aura rosa del balón gigante
            const aura = ctx.createRadialGradient(p.x, p.y, r * 0.8, p.x, p.y, r * 1.9);
            aura.addColorStop(0, 'rgba(74,222,128,.45)');
            aura.addColorStop(1, 'rgba(74,222,128,0)');
            ctx.fillStyle = aura;
            ctx.fillRect(p.x - r * 2, p.y - r * 2, r * 4, r * 4);
        }
        sombraSuave(piso.x, piso.y, r * (1.2 - alto * 0.45), r * (0.5 - alto * 0.17), 0.3 - alto * 0.15);
        if (estado.clima === 'lluvia' && alta()) {
            // Reflejo del balón en el pasto mojado
            ctx.save();
            ctx.globalAlpha *= 0.18;
            ctx.fillStyle = estado.balonEstilo.base;
            ctx.beginPath(); ctx.ellipse(piso.x, piso.y + (piso.y - p.y) * 0.5 + r * 0.5, r * 0.9, r * 0.45, 0, 0, Math.PI * 2); ctx.fill();
            ctx.restore();
        }
        const estilo = estado.balonEstilo;
        // Gira de verdad: rodar a la derecha en pantalla gira en z; hacia el frente, en x
        estado.orientacion = girarOrientacion(estado.orientacion, -b.vy * dt / 0.22, -b.vx * dt / 0.22);
        ctx.fillStyle = estilo.base;
        ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fill();
        // Gajos (pentágonos) de enfrente, más chatos y oscuros hacia la orilla
        ctx.save();
        ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.clip();
        const m = estado.orientacion;
        const rot = (v) => [m[0][0] * v[0] + m[0][1] * v[1] + m[0][2] * v[2], m[1][0] * v[0] + m[1][1] * v[1] + m[1][2] * v[2], m[2][0] * v[0] + m[2][1] * v[1] + m[2][2] * v[2]];
        PENTAGONOS.forEach((pg, n) => {
            const c = rot(pg.centro);
            if (c[2] < -0.25) return;
            ctx.fillStyle = estilo.parches[n % estilo.parches.length];
            ctx.beginPath();
            pg.esquinas.forEach((e, k) => {
                const q = rot(e);
                const x = p.x + q[0] * r, y = p.y + q[1] * r;
                if (k) ctx.lineTo(x, y); else ctx.moveTo(x, y);
            });
            ctx.closePath(); ctx.fill();
        });
        // Volumen: sombra hacia abajo a la derecha y brillo del reflector arriba a la izquierda
        const vol = ctx.createRadialGradient(p.x - r * 0.35, p.y - r * 0.4, r * 0.05, p.x, p.y, r * 1.05);
        vol.addColorStop(0, 'rgba(255,255,255,.55)');
        vol.addColorStop(0.35, 'rgba(255,255,255,0)');
        vol.addColorStop(0.75, 'rgba(0,0,0,.12)');
        vol.addColorStop(1, 'rgba(0,0,0,.45)');
        ctx.fillStyle = vol;
        ctx.fillRect(p.x - r, p.y - r, r * 2, r * 2);
        // Brillo del reflector (punto de luz)
        ctx.fillStyle = 'rgba(255,255,255,.85)';
        ctx.beginPath(); ctx.ellipse(p.x - r * 0.38, p.y - r * 0.45, r * 0.2, r * 0.12, -0.5, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
        ctx.strokeStyle = 'rgba(0,0,0,.45)'; ctx.lineWidth = Math.max(1, r * 0.08);
        ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.stroke();
        ctx.globalAlpha = 1;
    }

    /** Estela blanca detrás de los tiros y pases fuertes (se va adelgazando). */
    function trazoBalon(g, b, dt) {
        const veloz = Math.hypot(b.vx, b.vy) > 15 && b.dueno === null;
        if (veloz) estado.trazo.push({ x: b.x, y: b.y, z: b.z + 0.22, vida: 0.22 });
        estado.trazo = estado.trazo.filter(t => (t.vida -= dt) > 0);
        if (estado.trazo.length < 2 || !alta()) return;
        ctx.save();
        ctx.lineCap = 'round';
        for (let n = 1; n < estado.trazo.length; n++) {
            const a = proyectar(g, estado.trazo[n - 1].x, estado.trazo[n - 1].y, estado.trazo[n - 1].z);
            const c = proyectar(g, estado.trazo[n].x, estado.trazo[n].y, estado.trazo[n].z);
            const f = estado.trazo[n].vida / 0.22;
            ctx.strokeStyle = `rgba(255,255,255,${0.45 * f})`;
            ctx.lineWidth = Math.max(1, 0.3 * c.k * f);
            ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(c.x, c.y); ctx.stroke();
        }
        ctx.restore();
    }

    /** Logo de la Cantera pintado en el círculo central, en perspectiva. */
    function logoCentral(g) {
        if (!LOGO.complete || !LOGO.naturalWidth) return;
        const izq = proyectar(g, ANCHO / 2, LARGO / 2 + 3.2), der = proyectar(g, ANCHO / 2, LARGO / 2 - 3.2);
        const arriba = proyectar(g, ANCHO / 2 - 3.2, LARGO / 2), abajo = proyectar(g, ANCHO / 2 + 3.2, LARGO / 2);
        ctx.globalAlpha = 0.32;
        ctx.drawImage(LOGO, izq.x, arriba.y, der.x - izq.x, abajo.y - arriba.y);
        ctx.globalAlpha = 1;
    }

    /** Flecha punteada en el piso hacia el compañero que recibiría el pase (o al hueco si lo carga). */
    function flechaPase(g, partido, eq = 0) {
        const j = partido.jugadores[eq ? partido.controlado2 : partido.controlado];
        const objetivo = eq ? partido.objetivoPase2 : partido.objetivoPase;
        if (!j || partido.balon.dueno !== j.i || objetivo === null || objetivo === undefined) return;
        const c = partido.jugadores[objetivo];
        if (!c) return;
        const cargaPase = eq ? partido.cargaPase2 : partido.cargaPase;
        const hueco = cargaPase !== null && cargaPase !== undefined && cargaPase >= 0.22;
        const meta = hueco ? puntoHueco(j, c) : c;
        const a = proyectar(g, j.x, j.y), b = proyectar(g, meta.x, meta.y);
        const color = hueco ? 'rgba(34,211,238,.9)' : 'rgba(250,204,21,.8)';
        ctx.save();
        ctx.setLineDash([6, 6]);
        ctx.lineDashOffset = -estado.reloj * 30;
        ctx.strokeStyle = color;
        ctx.lineWidth = Math.max(2, a.k * 0.07);
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
        ctx.setLineDash([]);
        const pulso = 0.5 + 0.15 * Math.sin(estado.reloj * 8);
        ctx.beginPath(); ctx.ellipse(b.x, b.y, pulso * b.k, pulso * 0.38 * b.k, 0, 0, Math.PI * 2); ctx.stroke();
        ctx.restore();
    }

    /** Si tu jugador queda fuera de la pantalla, una flecha amarilla en la orilla dice dónde está. */
    function indicadorFuera(g, partido, eq = 0) {
        const j = partido.jugadores[eq ? partido.controlado2 : partido.controlado];
        if (!j || j.fuera > 0) return;
        const p = proyectar(g, j.x, j.y);
        const margen = 26;
        const fuera = p.x < margen || p.x > estado.ancho - margen || p.y - 1.8 * p.k < 0 || p.y > estado.alto;
        if (!fuera) return;
        const x = Math.max(margen, Math.min(estado.ancho - margen, p.x));
        const y = Math.max(margen + 50, Math.min(estado.alto - margen - 30, p.y - 0.9 * p.k));
        const ang = Math.atan2(p.y - 0.9 * p.k - y, p.x - x);
        ctx.save();
        ctx.translate(x, y);
        ctx.fillStyle = 'rgba(0,0,0,.6)';
        ctx.beginPath(); ctx.arc(0, 0, 17, 0, Math.PI * 2); ctx.fill();
        ctx.rotate(ang);
        ctx.fillStyle = COLOR_MANDO[eq];
        ctx.beginPath(); ctx.moveTo(13, 0); ctx.lineTo(-6, -9); ctx.lineTo(-2, 0); ctx.lineTo(-6, 9); ctx.fill();
        ctx.restore();
        ctx.font = '700 11px Saira, sans-serif';
        const izquierda = x < estado.ancho / 2;
        ctx.textAlign = izquierda ? 'left' : 'right';
        ctx.textBaseline = 'middle';
        ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.6)';
        ctx.strokeText(corto(j.nombre), x + (izquierda ? 22 : -22), y);
        ctx.fillStyle = '#fde68a';
        ctx.fillText(corto(j.nombre), x + (izquierda ? 22 : -22), y);
    }

    /** Fútbol Loco: cajas sorpresa en la vista clásica (en 3D las pone dibujo3d.js). */
    function cajasLocas(g, partido) {
        for (const c of partido.loco.cajas) {
            const p = proyectar(g, c.x, c.y, 0.5 + (1 - Math.min(1, c.t / 0.5)) * 6), l = 0.95 * p.k;
            ctx.fillStyle = '#ffd92e'; ctx.strokeStyle = '#0c2047'; ctx.lineWidth = 3;
            ctx.fillRect(p.x - l / 2, p.y - l / 2, l, l); ctx.strokeRect(p.x - l / 2, p.y - l / 2, l, l);
            ctx.fillStyle = '#0c2047'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = `900 ${Math.round(l * 0.8)}px sans-serif`;
            ctx.fillText('?', p.x, p.y + 1);
        }
    }

    /** Radar con todos los jugadores (arriba al centro): ayuda a ver lo que queda fuera de cámara. */
    function radar(partido, uniformes) {
        const w = Math.min(150, estado.ancho * 0.2), h = w * ANCHO / LARGO;
        const x0 = estado.ancho / 2 - w / 2, y0 = 6;
        ctx.fillStyle = 'rgba(0,0,0,.45)';
        ctx.fillRect(x0 - 3, y0 - 3, w + 6, h + 6);
        ctx.strokeStyle = 'rgba(255,255,255,.5)'; ctx.lineWidth = 1;
        ctx.strokeRect(x0, y0, w, h);
        ctx.beginPath(); ctx.moveTo(x0 + w / 2, y0); ctx.lineTo(x0 + w / 2, y0 + h); ctx.stroke();
        const aR = (j) => ({ x: x0 + (LARGO - j.y) / LARGO * w, y: y0 + j.x / ANCHO * h });
        for (const j of partido.jugadores) {
            if (j.fuera > 0) continue;
            const p = aR(j);
            ctx.fillStyle = j.controlado ? COLOR_MANDO[j.eq] : uniformes[j.eq].camisa;
            ctx.beginPath(); ctx.arc(p.x, p.y, j.controlado ? 3 : 2.3, 0, Math.PI * 2); ctx.fill();
        }
        const pb = aR(partido.balon);
        ctx.fillStyle = '#fff';
        ctx.beginPath(); ctx.arc(pb.x, pb.y, 1.8, 0, Math.PI * 2); ctx.fill();
    }

    function flotantes(g, dt) {
        estado.flotantes = estado.flotantes.filter(f => (f.vida -= dt) > 0);
        for (const f of estado.flotantes) {
            const p = proyectar(g, f.x, f.y, 2.4 + (1.4 - f.vida) * 1.2);
            ctx.globalAlpha = Math.min(1, f.vida * 2);
            ctx.font = `800 ${Math.round(Math.max(12, g.s * 0.5))}px 'Saira Condensed', Saira, sans-serif`;
            ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
            ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.6)';
            ctx.strokeText(f.texto, p.x, p.y);
            ctx.fillStyle = f.color || (f.valor >= 0 ? '#facc15' : '#f87171');
            ctx.fillText(f.texto, p.x, p.y);
            ctx.globalAlpha = 1;
        }
    }

    /** Pedacitos de pasto (barridas, tiros fuertes) y confeti (gol tuyo), en metros de cancha. */
    function particulas(g, dt) {
        estado.particulas = estado.particulas.filter(q => (q.vida -= dt) > 0);
        for (const q of estado.particulas) {
            if (!q.flota) q.vz -= (q.confeti ? 2.5 : 18) * dt;
            if (q.confeti) q.vz = Math.max(q.vz, -2.2);
            q.x += q.vx * dt; q.y += q.vy * dt; q.z = Math.max(0, q.z + q.vz * dt);
            const p = proyectar(g, q.x, q.y, q.z);
            ctx.globalAlpha = Math.min(1, q.vida * 2);
            ctx.fillStyle = q.color;
            const t = Math.max(1.5, p.k * (q.tam || (q.confeti ? 0.14 : 0.08)));
            if (q.copo) {
                ctx.strokeStyle = q.color; ctx.lineWidth = Math.max(1, t * 0.25);
                ctx.beginPath();
                for (let a = 0; a < 3; a++) { const c = Math.cos(a * Math.PI / 3) * t, s = Math.sin(a * Math.PI / 3) * t; ctx.moveTo(p.x - c, p.y - s); ctx.lineTo(p.x + c, p.y + s); }
                ctx.stroke();
            } else if (q.flota) {
                ctx.beginPath(); ctx.arc(p.x, p.y, t, 0, Math.PI * 2); ctx.fill();
            } else if (q.confeti) {
                ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(q.vida * 8 + q.vx);
                ctx.fillRect(-t / 2, -t, t, t * 2); ctx.restore();
            } else ctx.fillRect(p.x - t / 2, p.y - t / 2, t, t);
        }
        ctx.globalAlpha = 1;
    }

    /** Rayo que cae del cielo (zigzag) sobre un punto de la cancha. */
    function rayoDelCielo(g, r) {
        const p = proyectar(g, r.x, r.y, 0);
        ctx.save();
        ctx.globalAlpha = Math.min(1, r.t * 4);
        ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        for (const [ancho, color] of [[9, 'rgba(147,197,253,.35)'], [4, 'rgba(253,224,71,.9)'], [1.6, '#ffffff']]) {
            ctx.strokeStyle = color; ctx.lineWidth = ancho;
            ctx.beginPath();
            let x = p.x + r.semilla * 40 - 20, y = -10;
            ctx.moveTo(x, y);
            const pasos = 9;
            for (let n = 1; n <= pasos; n++) {
                y = -10 + (p.y + 10) * n / pasos;
                x = n === pasos ? p.x : p.x + Math.sin(r.semilla * 50 + n * 2.3) * 22 * (1 - n / pasos);
                ctx.lineTo(x, y);
            }
            ctx.stroke();
        }
        // Destello en el piso
        const brillo = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, 2.5 * p.k);
        brillo.addColorStop(0, 'rgba(253,224,71,.8)');
        brillo.addColorStop(1, 'rgba(253,224,71,0)');
        ctx.fillStyle = brillo;
        ctx.beginPath(); ctx.ellipse(p.x, p.y, 2.5 * p.k, 1 * p.k, 0, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
    }

    /** Onda expansiva (cañonazo, balón gigante, aplastado) en el piso. */
    function onda(g, o) {
        const p = proyectar(g, o.x, o.y, 0);
        const avance = 1 - o.t / o.dura;
        const radio = (0.5 + avance * o.radio) * p.k;
        ctx.save();
        ctx.globalAlpha = Math.max(0, 1 - avance);
        ctx.strokeStyle = o.color; ctx.lineWidth = Math.max(2, 0.18 * p.k * (1 - avance));
        ctx.beginPath(); ctx.ellipse(p.x, p.y, radio, radio * 0.38, 0, 0, Math.PI * 2); ctx.stroke();
        ctx.restore();
    }

    /** Efectos sobre toda la pantalla: aura del poder en las orillas, escarcha y destellos. */
    function efectosPantalla(dt) {
        if (estado.aura) {
            estado.aura.t -= dt;
            if (estado.aura.t <= 0) estado.aura = null;
            else {
                const a = Math.min(1, estado.aura.t / 0.4) * 0.55;
                const v = ctx.createRadialGradient(estado.ancho / 2, estado.alto / 2, Math.min(estado.ancho, estado.alto) * 0.35,
                    estado.ancho / 2, estado.alto / 2, Math.max(estado.ancho, estado.alto) * 0.7);
                v.addColorStop(0, 'rgba(0,0,0,0)');
                v.addColorStop(1, estado.aura.color.replace('A', a.toFixed(2)));
                ctx.fillStyle = v;
                ctx.fillRect(0, 0, estado.ancho, estado.alto);
            }
        }
        if (estado.escarcha > 0) {
            estado.escarcha -= dt;
            const a = Math.min(1, estado.escarcha) * 0.5;
            ctx.save();
            ctx.globalAlpha = a;
            ctx.strokeStyle = '#e0f2fe'; ctx.lineWidth = 1.2;
            // Cristales en las esquinas
            for (const [cx, cy] of [[0, 0], [estado.ancho, 0], [0, estado.alto], [estado.ancho, estado.alto]]) {
                for (let n = 0; n < 7; n++) {
                    const ang = Math.atan2(estado.alto / 2 - cy, estado.ancho / 2 - cx) + (n - 3) * 0.22;
                    const largo = 40 + ((n * 37) % 50);
                    ctx.beginPath(); ctx.moveTo(cx, cy);
                    const x1 = cx + Math.cos(ang) * largo, y1 = cy + Math.sin(ang) * largo;
                    ctx.lineTo(x1, y1);
                    ctx.moveTo(cx + Math.cos(ang) * largo * 0.6, cy + Math.sin(ang) * largo * 0.6);
                    ctx.lineTo(cx + Math.cos(ang + 0.5) * largo * 0.8, cy + Math.sin(ang + 0.5) * largo * 0.8);
                    ctx.stroke();
                }
            }
            const v = ctx.createRadialGradient(estado.ancho / 2, estado.alto / 2, Math.min(estado.ancho, estado.alto) * 0.4,
                estado.ancho / 2, estado.alto / 2, Math.max(estado.ancho, estado.alto) * 0.7);
            v.addColorStop(0, 'rgba(224,242,254,0)');
            v.addColorStop(1, 'rgba(224,242,254,.7)');
            ctx.fillStyle = v;
            ctx.fillRect(0, 0, estado.ancho, estado.alto);
            ctx.restore();
        }
    }

    /** Barras de cine y letrero de repetición. */
    function marcoRepeticion() {
        const barra = estado.alto * 0.08;
        ctx.fillStyle = '#000';
        ctx.fillRect(0, 0, estado.ancho, barra);
        ctx.fillRect(0, estado.alto - barra, estado.ancho, barra);
        const x = 18, y = barra + 14;
        ctx.fillStyle = 'rgba(210,42,45,.92)';
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(x, y, 150, 30, 8); else ctx.rect(x, y, 150, 30);
        ctx.fill();
        ctx.fillStyle = Math.sin(estado.reloj * 6) > 0 ? '#fff' : 'rgba(255,255,255,.3)';
        ctx.beginPath(); ctx.arc(x + 16, y + 15, 5, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.font = "italic 900 19px 'Saira Condensed', Saira, sans-serif";
        ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
        ctx.fillText('REPETICIÓN', x + 30, y + 16);
        ctx.font = '600 12px Saira, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = 'rgba(255,255,255,.7)';
        ctx.fillText('Toca para saltar', estado.ancho / 2, estado.alto - barra / 2);
    }

    /** Sombreado suave en las orillas (viñeta) para que el centro destaque. */
    function vineta() {
        const v = ctx.createRadialGradient(estado.ancho / 2, estado.alto / 2, Math.min(estado.ancho, estado.alto) * 0.45,
            estado.ancho / 2, estado.alto / 2, Math.max(estado.ancho, estado.alto) * 0.75);
        v.addColorStop(0, 'rgba(0,0,0,0)');
        v.addColorStop(1, 'rgba(0,0,0,.35)');
        ctx.fillStyle = v;
        ctx.fillRect(0, 0, estado.ancho, estado.alto);
    }

    return {
        ajustar,
        /** Estado interno (lo lee dibujo3d.js: reloj, euforia, red, sacudida, clima, balón…). */
        get estado() { return estado; },
        /** Aviso flotante de puntos sobre la jugada. */
        flotante(x, y, texto, valor, color = null) { estado.flotantes.push({ x, y, texto, valor, color, vida: 1.4 }); },
        sacudir(segundos = 0.3) { estado.sacudida = segundos; },
        /** 'alta' o 'baja' (sin público, textura, luces ni viñeta; menos partículas). */
        calidad(c) { estado.calidad = c === 'baja' ? 'baja' : 'alta'; },
        /** Colores del balón (vestidor.js → BALONES). */
        estiloBalon(e) { if (e) estado.balonEstilo = e; },
        /** Cámara de la pausa: 'normal', 'cerca' o 'lejos'. */
        camara(c) { estado.zoomCamara = ZOOM_CAMARA[c] || 1; },
        /** Cámara fija que muestra la cancha completa (solo el partido por turnos del gacha). */
        completa(si = true) { estado.completa = !!si; },
        /** Colores propios del pasto [franja, franja] (canchas del gacha); null = los del clima. */
        pasto(colores = null) { estado.pasto = colores; },
        /** Racha de pases: onda dorada y chispas alrededor del balón. */
        racha(eq, balon) {
            estado.ondas.push({ x: balon.x, y: balon.y, t: 0.6, dura: 0.6, radio: 3.5, color: eq === 0 ? '#facc15' : '#f87171' });
            for (let n = 0; n < 18; n++) {
                const a = Math.random() * Math.PI * 2, v = 2 + Math.random() * 3;
                estado.particulas.push({ x: balon.x, y: balon.y, z: 0.5, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: 1 + Math.random() * 2, vida: 0.5 + Math.random() * 0.3, color: n % 2 ? '#fde047' : '#ffffff', flota: true, tam: 0.09 });
            }
        },
        centrar(partido) {
            estado.camU = LARGO - partido.balon.y; estado.camY = 0;
            estado.arbitro = nuevoArbitro();
            if (partido.clima) estado.clima = partido.clima;
        },
        /** Pedacitos de pasto que salen volando (barrida o tiro fuerte). */
        polvo(x, y) {
            for (let n = 0; n < 10; n++) {
                estado.particulas.push({
                    x, y, z: 0.05, vx: (Math.random() - 0.5) * 4, vy: (Math.random() - 0.5) * 4, vz: 2 + Math.random() * 3,
                    vida: 0.5 + Math.random() * 0.3, color: Math.random() < 0.5 ? '#4ade80' : '#7c5a2c',
                });
            }
        },
        /** Tiro con poder: destello y aura del color del poder, más su efecto especial. */
        poder(poder, x, y) {
            const c = { fuego: '249,115,22', chanfle: '34,211,238', rayo: '253,224,71', fantasma: '196,181,253', canon: '239,68,68', hielo: '147,197,253', gigante: '244,114,182' }[poder] || '255,255,255';
            estado.colorDestello = c;
            estado.destello = Math.max(estado.destello, 0.22);
            estado.aura = { color: `rgba(${c},A)`, t: 1.4 };
            const rnd = Math.random;
            if (poder === 'rayo') estado.rayos.push({ x, y, t: 0.35, semilla: rnd() });
            if (poder === 'canon' || poder === 'gigante') {
                estado.ondas.push({ x, y, t: 0.6, dura: 0.6, radio: 6, color: poder === 'canon' ? '#fca5a5' : '#bfdbfe' });
                estado.sacudida = Math.max(estado.sacudida, 0.5);
            }
            if (poder === 'hielo') estado.escarcha = 1.2;
            const colores = { fuego: ['#ff4a35', '#fde047'], hielo: ['#ffffff', '#bfdbfe'], fantasma: ['#bfdbfe', '#eff6ff'], chanfle: ['#22d3ee', '#a5f3fc'], canon: ['#ef4444', '#9ca3af'], rayo: ['#fde047', '#ffffff'], gigante: ['#4ade80', '#bbf7d0'] }[poder] || ['#fff', '#fff'];
            for (let n = 0; n < 24; n++) {
                const a = rnd() * Math.PI * 2, v = 2 + rnd() * 4;
                estado.particulas.push({ x, y, z: 0.4, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: 1 + rnd() * 3, vida: 0.4 + rnd() * 0.4, color: colores[n % 2], flota: true, tam: 0.1 });
            }
        },
        /** Poder defensivo: destello del color del poder y su efecto al activarse. */
        poderDefensa(poder, x, y) {
            const c = { guante: '251,191,36', iman: '239,68,68', viento: '110,231,183', lodo: '161,98,7', lento: '196,181,253' }[poder] || '255,255,255';
            estado.colorDestello = c;
            estado.destello = Math.max(estado.destello, 0.18);
            const rnd = Math.random;
            if (poder === 'viento') {
                estado.ondas.push({ x, y, t: 0.6, dura: 0.6, radio: PODERES_DEFENSA.viento.radio, color: '#a7f3d0' });
                estado.ondas.push({ x, y, t: 0.45, dura: 0.45, radio: PODERES_DEFENSA.viento.radio * 0.6, color: '#ecfdf5' });
                estado.sacudida = Math.max(estado.sacudida, 0.3);
            }
            const colores = { guante: ['#fbbf24', '#fef3c7'], iman: ['#ef4444', '#e5e7eb'], viento: ['#6ee7b7', '#ffffff'], lodo: ['#7c5223', '#a16207'], lento: ['#bfdbfe', '#eff6ff'] }[poder] || ['#fff', '#fff'];
            for (let n = 0; n < 22; n++) {
                const a = rnd() * Math.PI * 2, v = poder === 'viento' ? 5 + rnd() * 5 : 1.5 + rnd() * 3.5;
                estado.particulas.push({ x, y, z: poder === 'lodo' ? 0.05 : 0.6, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: 1 + rnd() * 3, vida: 0.4 + rnd() * 0.4, color: colores[n % 2], flota: poder !== 'lodo', tam: 0.1 });
            }
        },
        /** Súper poder: destello, partículas de su color y su efecto especial. */
        superPoder(e) {
            const d = SUPER[e.poder];
            if (!d) return;
            const hex = d.color.slice(1);
            const c = [0, 2, 4].map(i => parseInt(hex.slice(i, i + 2), 16)).join(',');
            estado.colorDestello = c;
            estado.destello = Math.max(estado.destello, 0.28);
            estado.aura = { color: `rgba(${c},A)`, t: 1.2 };
            const rnd = Math.random;
            const chispas = (x, y, n, v = 4) => {
                for (let i = 0; i < n; i++) {
                    const a = rnd() * Math.PI * 2, r = 1 + rnd() * v;
                    estado.particulas.push({ x, y, z: 0.6 + rnd(), vx: Math.cos(a) * r, vy: Math.sin(a) * r, vz: 1 + rnd() * 3, vida: 0.5 + rnd() * 0.4, color: i % 2 ? d.color : '#ffffff', flota: true, tam: 0.11 });
                }
            };
            chispas(e.x, e.y, 26);
            if (e.poder === 'teletransporte' && e.x2 !== undefined) {
                chispas(e.x2, e.y2, 30, 3);
                estado.ondas.push({ x: e.x, y: e.y, t: 0.5, dura: 0.5, radio: 2.5, color: d.color });
                estado.ondas.push({ x: e.x2, y: e.y2, t: 0.5, dura: 0.5, radio: 2.5, color: '#bfdbfe' });
            } else if (e.poder === 'terremoto') {
                estado.sacudida = Math.max(estado.sacudida, 1.3);
                for (let n = 0; n < 5; n++) estado.grietas.push({ x: e.x + (rnd() - 0.5) * 14, y: e.y + (rnd() - 0.5) * 20, t: 2.5, semilla: rnd() });
                estado.ondas.push({ x: e.x, y: e.y, t: 0.9, dura: 0.9, radio: 14, color: '#fbbf24' });
            } else if (e.poder === 'meteoro' && e.x2 !== undefined) {
                estado.meteoros.push({ x: e.x2, y: e.y2, t: 0.35, dura: 0.35 });
                setTimeout(() => { estado.sacudida = Math.max(estado.sacudida, 0.5); estado.ondas.push({ x: e.x2, y: e.y2, t: 0.6, dura: 0.6, radio: 4, color: '#fb7185' }); }, 340);
            } else if (e.poder === 'barrida' || e.poder === 'coloso') {
                estado.ondas.push({ x: e.x, y: e.y, t: 0.6, dura: 0.6, radio: 4, color: d.color });
                estado.sacudida = Math.max(estado.sacudida, 0.35);
            } else if (e.poder === 'muralla') {
                estado.sacudida = Math.max(estado.sacudida, 0.3);
            }
        },
        /** Un poder le pegó a un jugador: congelar, electrocutar o aplastar. */
        efecto(tipo, x, y) {
            const rnd = Math.random;
            if (tipo === 'electrocutar') {
                estado.rayos.push({ x, y, t: 0.45, semilla: rnd() });
                estado.colorDestello = '253,224,71';
                estado.destello = Math.max(estado.destello, 0.3);
                estado.sacudida = Math.max(estado.sacudida, 0.35);
            } else if (tipo === 'congelar') {
                estado.escarcha = Math.max(estado.escarcha, 1.5);
                estado.colorDestello = '191,219,254';
                estado.destello = Math.max(estado.destello, 0.25);
                for (let n = 0; n < 26; n++) {
                    const a = rnd() * Math.PI * 2, v = 1.5 + rnd() * 4;
                    estado.particulas.push({ x, y, z: 0.9, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: 1 + rnd() * 3, vida: 0.6 + rnd() * 0.4, color: rnd() < 0.5 ? '#ffffff' : '#93c5fd', tam: 0.09 });
                }
            } else if (tipo === 'aplastar') {
                estado.ondas.push({ x, y, t: 0.5, dura: 0.5, radio: 3, color: '#bbf7d0' });
                estado.sacudida = Math.max(estado.sacudida, 0.4);
                for (let n = 0; n < 14; n++) {
                    const a = rnd() * Math.PI * 2;
                    estado.particulas.push({ x, y, z: 0.05, vx: Math.cos(a) * 3, vy: Math.sin(a) * 3, vz: 2 + rnd() * 2, vida: 0.5, color: rnd() < 0.5 ? '#7c5a2c' : '#facc15', tam: 0.1 });
                }
            }
        },
        /** Gol: la red se infla, destello, el público brinca y, si es tuyo, confeti. */
        gol(eq, balon) {
            estado.tGol = estado.reloj;
            estado.red = { y: balon.y < LARGO / 2 ? 0 : LARGO, t: 0.7 };
            estado.euforia = eq === 0 ? 3.5 : 1.2;
            estado.colorDestello = '255,255,255';
            estado.destello = eq === 0 ? 0.35 : 0.15;
            if (eq !== 0) return;
            const colores = ['#facc15', '#d22a2d', '#ffffff', '#22c55e', '#3b82f6'];
            for (let n = 0; n < 90; n++) {
                estado.particulas.push({
                    x: Math.random() * ANCHO, y: balon.y + (balon.y < LARGO / 2 ? 1 : -1) * Math.random() * 16, z: 5 + Math.random() * 3,
                    vx: (Math.random() - 0.5) * 1.5, vy: (Math.random() - 0.5) * 1.5, vz: 0,
                    vida: 2 + Math.random() * 1.5, color: colores[n % colores.length], confeti: true,
                });
            }
        },
        dibujar(partido, dt, uniformes) {
            if (!estado.ancho) ajustar();
            estado.reloj += dt;
            estado.euforia = Math.max(0, estado.euforia - dt);
            if (partido.clima) estado.clima = partido.clima;
            if (!capa) moverArbitro(estado.arbitro, partido.balon, dt);
            if (estado.marcas.length) estado.marcas = estado.marcas.filter(m => (m.t -= dt) > 0);
            if (estado.red && (estado.red.t -= dt) <= 0) estado.red = null;
            // Se acerca un poco cuando el balón llega a un área (y mucho en la repetición)
            const b = partido.balon;
            const cercaArco = Math.min(b.y, LARGO - b.y) < 11 && partido.fase !== 'saque';
            const zoomMeta = estado.completa ? 1 : partido.repeticion ? 1.35 : partido.fase === 'gol' ? 1.25 : cercaArco ? 1.1 : 1;
            estado.zoom += (zoomMeta - estado.zoom) * Math.min(1, dt * 3);
            if (!capa) moverCamara(partido, dt);
            const g = geometria();
            ctx.setTransform(estado.dpr, 0, 0, estado.dpr, 0, 0);
            // En 3D la sacudida mueve la cámara (dibujo3d.js) y esta capa la sigue al proyectar
            if (estado.sacudida > 0 && !capa) {
                estado.sacudida -= dt;
                ctx.translate((Math.random() - 0.5) * 8 * estado.sacudida, (Math.random() - 0.5) * 8 * estado.sacudida);
            }
            ctx.clearRect(-20, -20, estado.ancho + 40, estado.alto + 40);
            if (capa) marcasPasto(g);
            else { cancha(g); logoCentral(g); }
            for (const d of partido.defensa || []) if (defensaActiva(d, 'lodo')) lodazal(g, d);
            if (!capa) { porteria(g, 0, -1, false); porteria(g, LARGO, 1, false); }
            estado.grietas = estado.grietas.filter(q => (q.t -= dt) > 0);
            for (const q of estado.grietas) grieta(g, q);
            if (!capa) (partido.super || []).forEach((s, eq) => { if (s.t > 0 && s.poder === 'muralla') muralla(g, s, eq); });
            // En línea no se ve hacia dónde apunta el pase del amigo (cada quien ve solo la suya)
            if (!partido.repeticion) { flechaPase(g, partido, 0); if (partido.humanos?.[1] && !partido.enLinea) flechaPase(g, partido, 1); }
            // De atrás (lado lejano) hacia adelante
            const cosas = partido.jugadores.filter(j => !(j.fuera > 0)).map(j => ({ x: j.x, dibujar: () => jugador(g, j, partido, uniformes) }));
            cosas.push({ x: partido.balon.x + 0.01, dibujar: () => { trazoBalon(g, partido.balon, dt); balon(g, partido.balon, dt); } });
            if (!capa) cosas.push({ x: estado.arbitro.x, dibujar: () => arbitro(g, partido) });
            cosas.sort((a, c) => a.x - c.x).forEach(c => c.dibujar());
            if (!capa) { porteria(g, 0, -1, true); porteria(g, LARGO, 1, true); }
            if (!partido.repeticion) { mira(g, partido, 0); if (partido.humanos?.[1] && !partido.enLinea) mira(g, partido, 1); }
            if (!capa) paredCercana(g);
            // Expulsados en la banca
            for (const j of partido.jugadores) if (j.fuera > 0) jugador(g, j, partido, uniformes, true);
            for (const s of partido.super || []) if (s.t > 0 && s.poder === 'humo') humo(g, s);
            estado.meteoros = estado.meteoros.filter(m => (m.t -= dt) > 0);
            for (const m of estado.meteoros) meteoroCayendo(g, m);
            estado.ondas = estado.ondas.filter(o => (o.t -= dt) > 0);
            for (const o of estado.ondas) onda(g, o);
            if (!alta() && estado.particulas.length > 60) estado.particulas.splice(0, estado.particulas.length - 60);
            particulas(g, dt);
            estado.rayos = estado.rayos.filter(r => (r.t -= dt) > 0);
            for (const r of estado.rayos) rayoDelCielo(g, r);
            for (const d of partido.defensa || []) if (defensaActiva(d, 'iman')) rayoIman(g, partido, d);
            flotantes(g, dt);
            if ((partido.defensa || []).some(d => defensaActiva(d, 'lento'))) {
                // Cámara lenta: tinte lila y franjas que bajan despacio
                ctx.fillStyle = 'rgba(96,165,250,.2)';
                ctx.fillRect(0, 0, estado.ancho, estado.alto);
                const orilla = ctx.createRadialGradient(estado.ancho / 2, estado.alto / 2, estado.alto * 0.35, estado.ancho / 2, estado.alto / 2, estado.ancho * 0.7);
                orilla.addColorStop(0, 'rgba(23,70,196,0)'); orilla.addColorStop(1, 'rgba(23,70,196,.45)');
                ctx.fillStyle = orilla;
                ctx.fillRect(0, 0, estado.ancho, estado.alto);
                ctx.fillStyle = 'rgba(255,255,255,.07)';
                for (let y = (estado.reloj * 12) % 24 - 24; y < estado.alto; y += 24) ctx.fillRect(0, y, estado.ancho, 2);
            }
            if (!capa) precipitacion(g, dt);   // en 3D llueve y nieva en la escena
            const tinte = paleta().tinte;
            if (tinte) { ctx.fillStyle = tinte; ctx.fillRect(0, 0, estado.ancho, estado.alto); }
            if (alta()) vineta();
            efectosPantalla(dt);
            if (partido.lento < 1) camaraLenta(partido.lento);
            if (estado.destello > 0) {
                estado.destello -= dt;
                ctx.fillStyle = `rgba(${estado.colorDestello},${Math.max(0, estado.destello) * 1.4})`;
                ctx.fillRect(0, 0, estado.ancho, estado.alto);
            }
            if (partido.repeticion) marcoRepeticion();
            else {
                if (partido.loco && !capa) cajasLocas(g, partido);
                if (!partido.sinRadar) radar(partido, uniformes);   // por turnos se ve toda la cancha
                indicadorFuera(g, partido, 0);
                if (partido.humanos?.[1] && !partido.enLinea) indicadorFuera(g, partido, 1);
            }
        },
    };
}

/** "Juan Pérez López" → "Juan P." para que quepa sobre el jugador. */
export function corto(nombre) {
    const partes = String(nombre || '').trim().split(/\s+/);
    if (partes.length < 2) return partes[0] || '';
    return `${partes[0]} ${partes[1][0]}.`;
}
