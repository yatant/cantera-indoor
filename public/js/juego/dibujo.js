// Copa Cantera: dibuja el partido en un canvas con vista lateral en perspectiva (cancha horizontal,
// un poco inclinada) y cámara que sigue al balón. El equipo del participante ataca a la derecha.
// Solo lee el estado de motor.js; no lo cambia.
import { ANCHO, LARGO, POSTE_IZQ, POSTE_DER, RADIO_AREA } from './cancha.js';
import { PODERES } from './poderes.js';

const LOGO = typeof Image !== 'undefined' ? Object.assign(new Image(), { src: '/icons/logo.svg' }) : {};

/** Oscurece un color #rrggbb (factor < 1) para dar volumen a brazos y piernas de atrás. */
function oscurecer(hex, f) {
    if (f >= 1 || !/^#[0-9a-f]{6}$/i.test(hex)) return hex;
    const n = parseInt(hex.slice(1), 16);
    const c = (v) => Math.round(v * f).toString(16).padStart(2, '0');
    return `#${c(n >> 16)}${c((n >> 8) & 255)}${c(n & 255)}`;
}

const VISTA_LARGO = 22;     // metros de cancha que se ven a lo ancho de la pantalla
const INCLINACION = 0.42;   // cuánto se "aplasta" la profundidad (vista de lado)
const ALTO_ARCO = 2.1;
const COLORES = {
    pasto1: '#2f8f3a', pasto2: '#35a043', linea: 'rgba(255,255,255,.88)', pared: '#1b1f2a',
    paredBorde: '#d22a2d', red: 'rgba(255,255,255,.55)', sombra: 'rgba(0,0,0,.28)',
};

/** Colores de cada equipo: 0 = participante; rivales por nivel. */
export const UNIFORMES = [
    { camisa: '#d22a2d', short: '#ffffff', medias: '#d22a2d', numero: '#ffffff', portero: '#f59e0b', franja: '#ffffff' },
    { camisa: '#16a34a', short: '#14532d', medias: '#ffffff', numero: '#ffffff', portero: '#a855f7' },
    { camisa: '#2563eb', short: '#1e3a8a', medias: '#1e3a8a', numero: '#ffffff', portero: '#f97316', franja: '#93c5fd' },
    { camisa: '#7c3aed', short: '#2e1065', medias: '#2e1065', numero: '#ffffff', portero: '#22c55e' },
    { camisa: '#111827', short: '#111827', medias: '#facc15', numero: '#facc15', portero: '#ef4444', franja: '#facc15' },
    { camisa: '#facc15', short: '#ffffff', medias: '#facc15', numero: '#111827', portero: '#0ea5e9', franja: '#111827' },
];
const PIEL = ['#f1c27d', '#e0ac69', '#c68642', '#8d5524', '#ffdbac'];
const PELO = ['#1f1308', '#3b2414', '#5a3a1e', '#111111', '#7a5230'];

export function crearDibujo(canvas) {
    const ctx = canvas.getContext('2d');
    const estado = { camU: LARGO / 2, camY: 0, ancho: 0, alto: 0, dpr: 1, flotantes: [], estela: [], sacudida: 0 };

    function ajustar() {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const r = canvas.getBoundingClientRect();
        estado.ancho = r.width; estado.alto = r.height; estado.dpr = dpr;
        canvas.width = Math.round(r.width * dpr);
        canvas.height = Math.round(r.height * dpr);
    }

    /**
     * Escala (px por metro) y posiciones de las líneas de fondo y frente en pantalla. Se ve como el
     * 75 % de la profundidad: la cámara también sube y baja con el balón para que los jugadores
     * se vean grandes.
     */
    function geometria() {
        const { ancho, alto } = estado;
        const s = Math.min(ancho / VISTA_LARGO, (alto * 0.86) / (ANCHO * INCLINACION * 0.75));
        const altoCancha = ANCHO * INCLINACION * s;
        const sobra = alto - altoCancha - 70;
        const yLejos = sobra > 0 ? 50 + sobra * 0.5 : 50;
        return { s, yLejos, yCerca: yLejos + altoCancha };
    }

    /** Proyecta un punto de la cancha (x lateral, y a lo largo, z altura) a la pantalla. */
    function proyectar(g, x, y, z = 0) {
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
        const b = partido.balon;
        const objetivo = LARGO - b.y + (b.vy ? -b.vy * 0.12 : 0);
        const mitad = (estado.ancho / geometria().s) / 2;
        const min = Math.min(mitad - 2.5, LARGO / 2), max = Math.max(LARGO - mitad + 2.5, LARGO / 2);
        const meta = Math.max(min, Math.min(max, objetivo));
        estado.camU += (meta - estado.camU) * Math.min(1, dt * 5);
        // Arriba y abajo: el balón cerca del centro, sin mostrar de más
        const g = geometria();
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

    function cancha(g) {
        // Tribuna / pared del fondo
        const fondo = proyectar(g, 0, 0, 0);
        ctx.fillStyle = '#0f1218';
        ctx.fillRect(0, 0, estado.ancho, fondo.y);
        poligono(g, [[0, -4, 0], [0, LARGO + 4, 0], [0, LARGO + 4, 1.2], [0, -4, 1.2]], COLORES.pared);
        linea(g, [[0, -4, 1.2], [0, LARGO + 4, 1.2]], 3, COLORES.paredBorde);
        // Franjas del pasto
        const franjas = 12;
        poligono(g, [[0, -3], [ANCHO, -3], [ANCHO, LARGO + 3], [0, LARGO + 3]], COLORES.pasto1);
        for (let i = 0; i < franjas; i += 2) {
            const y0 = i * LARGO / franjas, y1 = (i + 1) * LARGO / franjas;
            poligono(g, [[0, y0], [ANCHO, y0], [ANCHO, y1], [0, y1]], COLORES.pasto2);
        }
        // Líneas
        linea(g, [[0, 0], [ANCHO, 0], [ANCHO, LARGO], [0, LARGO], [0, 0]]);
        linea(g, [[0, LARGO / 2], [ANCHO, LARGO / 2]]);
        linea(g, arco(g, ANCHO / 2, LARGO / 2, 4, 0, Math.PI * 2, 40));
        linea(g, arco(g, ANCHO / 2, 0, RADIO_AREA, 0, Math.PI));
        linea(g, arco(g, ANCHO / 2, LARGO, RADIO_AREA, Math.PI, Math.PI * 2));
        for (const [x, y] of [[ANCHO / 2, LARGO / 2], [ANCHO / 2, 5], [ANCHO / 2, LARGO - 5]]) {
            const p = proyectar(g, x, y);
            ctx.fillStyle = COLORES.linea;
            ctx.beginPath(); ctx.ellipse(p.x, p.y, 3, 2, 0, 0, Math.PI * 2); ctx.fill();
        }
    }

    function porteria(g, yLinea, haciaAfuera, frente) {
        const fondo = yLinea + haciaAfuera * 1.6;
        const izq = POSTE_IZQ, der = POSTE_DER;
        if (!frente) {
            // Red del fondo y laterales (se dibujan antes que los jugadores)
            poligono(g, [[izq, fondo, 0], [der, fondo, 0], [der, fondo, ALTO_ARCO * 0.8], [izq, fondo, ALTO_ARCO * 0.8]], 'rgba(255,255,255,.12)');
            for (let i = 0; i <= 8; i++) {
                const x = izq + (der - izq) * i / 8;
                linea(g, [[x, fondo, 0], [x, fondo, ALTO_ARCO * 0.8], [x, yLinea, ALTO_ARCO]], 1, COLORES.red);
            }
            for (let h = 0; h <= 4; h++) {
                const z = ALTO_ARCO * 0.8 * h / 4;
                linea(g, [[izq, fondo, z], [der, fondo, z]], 1, COLORES.red);
            }
            linea(g, [[izq, yLinea, ALTO_ARCO], [izq, fondo, ALTO_ARCO * 0.8], [izq, fondo, 0]], 1.5, COLORES.red);
            linea(g, [[izq, yLinea, 0], [izq, yLinea, ALTO_ARCO], [der, yLinea, ALTO_ARCO]], 4, '#ffffff');
            return;
        }
        linea(g, [[der, yLinea, ALTO_ARCO], [der, fondo, ALTO_ARCO * 0.8], [der, fondo, 0]], 1.5, COLORES.red);
        linea(g, [[der, yLinea, 0], [der, yLinea, ALTO_ARCO]], 4, '#ffffff');
    }

    function paredCercana(g) {
        poligono(g, [[ANCHO, -4, 0], [ANCHO, LARGO + 4, 0], [ANCHO, LARGO + 4, 0.7], [ANCHO, -4, 0.7]], 'rgba(20,24,34,.55)');
        linea(g, [[ANCHO, -4, 0.7], [ANCHO, LARGO + 4, 0.7]], 3, COLORES.paredBorde);
        const p = proyectar(g, ANCHO, 0);
        ctx.fillStyle = '#0f1218';
        ctx.fillRect(0, p.y + 2, estado.ancho, estado.alto - p.y);
    }

    function jugador(g, j, partido, uniformes) {
        const p = proyectar(g, j.x, j.y);
        const k = p.k;
        const u = uniformes[j.eq];
        const H = 1.8 * k;
        const lado = -j.dir.y >= 0 ? 1 : -1;      // mirando a la derecha o a la izquierda
        const rapidez = Math.hypot(j.vx, j.vy);
        const corre = Math.min(1, rapidez / 6);
        const fase = j.carrera * 2.3;
        const portero = j.rol === 'portero';
        const camisa = portero ? u.portero : u.camisa;
        const piel = PIEL[(j.slot + j.eq * 2) % PIEL.length];
        const pelo = PELO[(j.slot * 3 + j.eq) % PELO.length];

        // Sombra
        ctx.fillStyle = COLORES.sombra;
        ctx.beginPath(); ctx.ellipse(p.x, p.y, 0.5 * k, 0.17 * k, 0, 0, Math.PI * 2); ctx.fill();
        if (j.controlado) {
            ctx.strokeStyle = '#facc15';
            ctx.lineWidth = Math.max(2, k * 0.08);
            ctx.beginPath(); ctx.ellipse(p.x, p.y, 0.68 * k, 0.26 * k, 0, 0, Math.PI * 2); ctx.stroke();
        }

        // Pose: inclinación al correr, barrida, estirada del portero o en el piso
        let giro = lado * corre * 0.14, alzado = 0, brazosArriba = false, piernasJuntas = false;
        if (j.barrida > 0) { giro = lado * 1.25; piernasJuntas = true; }
        else if (j.estirada > 0) { giro = (j.ladoEstirada >= 0 ? 1 : -1) * 1.35; alzado = 0.55 * k; brazosArriba = true; piernasJuntas = true; }
        else if (j.aturdido > 0.45 && !j.congelado) { giro = lado * 1.5; piernasJuntas = true; }
        else if (j.celebra > 0 && partido.fase === 'gol') brazosArriba = true;
        else if (j.entrando > 0) giro = lado * 0.35;

        ctx.save();
        ctx.translate(p.x, p.y - alzado);
        ctx.rotate(giro);
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        const cadera = { x: 0, y: -0.5 * H };
        const hombro = { x: lado * 0.02 * H, y: -0.8 * H };
        const muslo = 0.25 * H, pantorrilla = 0.25 * H;
        const grosor = Math.max(2, 0.07 * H);

        // Piernas (la de atrás primero, más oscura)
        for (const n of [1, 0]) {
            const ang = piernasJuntas ? (n ? -0.15 : 0.25) : Math.sin(fase + n * Math.PI) * 0.75 * corre;
            const doblez = piernasJuntas ? 0.1 : Math.max(0, -Math.cos(fase + n * Math.PI)) * 1.1 * corre + 0.08;
            const rodilla = { x: cadera.x + lado * Math.sin(ang) * muslo, y: cadera.y + Math.cos(ang) * muslo };
            const angP = ang - doblez;
            const pie = { x: rodilla.x + lado * Math.sin(angP) * pantorrilla, y: rodilla.y + Math.cos(angP) * pantorrilla };
            const tono = n ? 0.78 : 1;
            linea2(cadera, rodilla, grosor * 1.15, oscurecer(piel, tono));
            linea2(cadera, { x: (cadera.x + rodilla.x) / 2, y: (cadera.y + rodilla.y) / 2 }, grosor * 1.5, oscurecer(u.short, tono));
            const media = { x: rodilla.x + (pie.x - rodilla.x) * 0.15, y: rodilla.y + (pie.y - rodilla.y) * 0.15 };
            linea2(rodilla, media, grosor, oscurecer(piel, tono));
            linea2(media, pie, grosor * 1.05, oscurecer(u.medias || camisa, tono));
            // Taco
            ctx.fillStyle = n ? '#0b0b0b' : '#1f1f1f';
            ctx.beginPath(); ctx.ellipse(pie.x + lado * 0.05 * H, pie.y, 0.07 * H, 0.03 * H, 0, 0, Math.PI * 2); ctx.fill();
        }

        // Short y torso
        ctx.fillStyle = u.short;
        redondeado(-0.11 * H, -0.56 * H, 0.22 * H, 0.1 * H, 0.03 * H);
        const torso = new Path2D();
        torso.moveTo(-0.1 * H, -0.5 * H);
        torso.lineTo(0.1 * H, -0.5 * H);
        torso.lineTo(0.13 * H + hombro.x, -0.8 * H);
        torso.quadraticCurveTo(hombro.x, -0.85 * H, -0.13 * H + hombro.x, -0.8 * H);
        torso.closePath();
        ctx.fillStyle = camisa; ctx.fill(torso);
        // Sombreado y franja del uniforme
        ctx.save(); ctx.clip(torso);
        ctx.fillStyle = 'rgba(0,0,0,.18)';
        ctx.fillRect(lado > 0 ? -0.14 * H : 0.04 * H, -0.86 * H, 0.1 * H, 0.4 * H);
        if (u.franja) { ctx.fillStyle = u.franja; ctx.fillRect(-0.16 * H, -0.7 * H, 0.32 * H, 0.04 * H); }
        ctx.restore();
        if (k > 13) {
            ctx.fillStyle = u.numero;
            ctx.font = `800 ${Math.round(H * 0.13)}px Inter, sans-serif`;
            ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
            ctx.fillText(String(j.dorsal), hombro.x * 0.5, -0.66 * H);
        }

        // Brazos (balanceo contrario a las piernas)
        for (const n of [1, 0]) {
            const ang = brazosArriba ? Math.PI * (n ? 0.85 : 1.1) : -Math.sin(fase + n * Math.PI) * 0.8 * corre + 0.1;
            const codo = { x: hombro.x + lado * Math.sin(ang) * 0.16 * H, y: hombro.y + Math.cos(ang) * 0.16 * H };
            const angA = brazosArriba ? ang : ang + 0.6;
            const mano = { x: codo.x + lado * Math.sin(angA) * 0.15 * H, y: codo.y + Math.cos(angA) * 0.15 * H };
            const tono = n ? 0.78 : 1;
            linea2(hombro, codo, grosor * 1.05, oscurecer(camisa, tono));
            linea2(codo, mano, grosor * 0.9, oscurecer(portero ? camisa : piel, tono));
            ctx.fillStyle = portero ? '#f8fafc' : oscurecer(piel, tono);
            ctx.beginPath(); ctx.arc(mano.x, mano.y, grosor * (portero ? 0.85 : 0.55), 0, Math.PI * 2); ctx.fill();
        }

        // Cuello, cabeza, pelo, oreja y nariz
        linea2({ x: hombro.x, y: -0.82 * H }, { x: hombro.x, y: -0.87 * H }, grosor * 0.9, piel);
        const cabeza = { x: hombro.x + lado * 0.01 * H, y: -0.93 * H };
        const r = 0.075 * H;
        ctx.fillStyle = piel;
        ctx.beginPath(); ctx.arc(cabeza.x, cabeza.y, r, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(cabeza.x + lado * r * 0.95, cabeza.y + r * 0.1, r * 0.22, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = pelo;
        ctx.beginPath();
        ctx.arc(cabeza.x - lado * r * 0.1, cabeza.y - r * 0.05, r * 1.02, lado > 0 ? Math.PI * 0.95 : -Math.PI * 0.05, lado > 0 ? Math.PI * 2.05 : Math.PI * 1.05);
        ctx.fill();
        ctx.fillStyle = oscurecer(piel, 0.8);
        ctx.beginPath(); ctx.arc(cabeza.x - lado * r * 0.15, cabeza.y + r * 0.1, r * 0.2, 0, Math.PI * 2); ctx.fill();
        ctx.restore();

        // Congelado: bloque de hielo
        if (j.congelado > 0) {
            ctx.fillStyle = 'rgba(147,197,253,.38)';
            ctx.strokeStyle = 'rgba(219,234,254,.9)';
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            if (ctx.roundRect) ctx.roundRect(p.x - 0.32 * H, p.y - 1.05 * H, 0.64 * H, 1.08 * H, 0.06 * H); else ctx.rect(p.x - 0.32 * H, p.y - 1.05 * H, 0.64 * H, 1.08 * H);
            ctx.fill(); ctx.stroke();
        }

        // Marcador del controlado y barra de carga del tiro (con el color de su poder)
        if (j.controlado) {
            const top = p.y - H - 0.3 * k;
            ctx.fillStyle = '#facc15';
            ctx.beginPath();
            ctx.moveTo(p.x, top + 0.18 * k); ctx.lineTo(p.x - 0.16 * k, top - 0.06 * k); ctx.lineTo(p.x + 0.16 * k, top - 0.06 * k);
            ctx.fill();
            ctx.font = `700 ${Math.max(10, Math.round(k * 0.28))}px Inter, sans-serif`;
            ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
            ctx.fillStyle = 'rgba(0,0,0,.55)';
            const nombre = corto(j.nombre);
            const w = ctx.measureText(nombre).width + 10;
            ctx.fillRect(p.x - w / 2, top - 0.1 * k - Math.max(12, k * 0.34), w, Math.max(12, k * 0.34));
            ctx.fillStyle = '#fff';
            ctx.fillText(nombre, p.x, top - 0.12 * k);
            if (partido.cargaTiro !== null && partido.balon.dueno === j.i) {
                const nivel = Math.min(1, partido.cargaTiro / 0.9);
                const poder = PODERES[j.poder] || PODERES.fuego;
                const bw = 1.4 * k, bh = Math.max(6, 0.16 * k), bx = p.x - bw / 2, by = p.y + 0.32 * k;
                ctx.fillStyle = 'rgba(0,0,0,.65)'; ctx.fillRect(bx - 1, by - 1, bw + 2, bh + 2);
                ctx.fillStyle = nivel > 0.95 ? poder.color : nivel > 0.6 ? '#facc15' : '#4ade80';
                ctx.fillRect(bx, by, bw * nivel, bh);
                if (nivel > 0.95) {
                    ctx.font = `800 ${Math.max(11, Math.round(k * 0.3))}px 'Barlow Condensed', Inter, sans-serif`;
                    ctx.textBaseline = 'top';
                    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.7)';
                    ctx.strokeText(poder.nombre.toUpperCase(), p.x, by + bh + 2);
                    ctx.fillStyle = poder.color;
                    ctx.fillText(poder.nombre.toUpperCase(), p.x, by + bh + 2);
                }
            }
        }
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

    function balon(g, b, dt) {
        const piso = proyectar(g, b.x, b.y, 0);
        const p = proyectar(g, b.x, b.y, b.z + 0.22);
        const r = Math.max(3, 0.22 * p.k);
        const efecto = b.efecto || (b.fuego ? { poder: 'fuego', t: 0 } : null);
        const color = efecto ? (PODERES[efecto.poder] || PODERES.fuego).color : null;
        if (efecto) estado.estela.push({ x: p.x, y: p.y, vida: 0.35, color, rayo: efecto.poder === 'rayo' });
        estado.estela = estado.estela.filter(e => (e.vida -= dt) > 0);
        for (const e of estado.estela) {
            ctx.globalAlpha = Math.min(1, e.vida * 2.4);
            ctx.fillStyle = e.color;
            ctx.beginPath(); ctx.arc(e.x, e.y, r * (0.6 + e.vida * 2.4), 0, Math.PI * 2); ctx.fill();
            if (e.rayo) {
                ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5;
                ctx.beginPath(); ctx.moveTo(e.x - r * 2, e.y - r); ctx.lineTo(e.x, e.y + r); ctx.lineTo(e.x + r * 2, e.y - r); ctx.stroke();
            }
        }
        ctx.globalAlpha = efecto && efecto.poder === 'fantasma' && efecto.t > 0.08 && efecto.t < 0.5 ? 0.12 : 1;
        ctx.fillStyle = COLORES.sombra;
        ctx.beginPath(); ctx.ellipse(piso.x, piso.y, r * 1.1, r * 0.45, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#111';
        ctx.beginPath(); ctx.arc(p.x + r * 0.2, p.y - r * 0.15, r * 0.38, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.stroke();
        ctx.globalAlpha = 1;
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
            const p = aR(j);
            ctx.fillStyle = j.controlado ? '#facc15' : uniformes[j.eq].camisa;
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
            ctx.font = `800 ${Math.round(Math.max(12, g.s * 0.5))}px 'Barlow Condensed', Inter, sans-serif`;
            ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
            ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,.6)';
            ctx.strokeText(f.texto, p.x, p.y);
            ctx.fillStyle = f.valor >= 0 ? '#facc15' : '#f87171';
            ctx.fillText(f.texto, p.x, p.y);
            ctx.globalAlpha = 1;
        }
    }

    return {
        ajustar,
        /** Aviso flotante de puntos sobre la jugada. */
        flotante(x, y, texto, valor) { estado.flotantes.push({ x, y, texto, valor, vida: 1.4 }); },
        sacudir(segundos = 0.3) { estado.sacudida = segundos; },
        centrar(partido) { estado.camU = LARGO - partido.balon.y; estado.camY = 0; },
        dibujar(partido, dt, uniformes) {
            if (!estado.ancho) ajustar();
            moverCamara(partido, dt);
            const g = geometria();
            ctx.setTransform(estado.dpr, 0, 0, estado.dpr, 0, 0);
            if (estado.sacudida > 0) {
                estado.sacudida -= dt;
                ctx.translate((Math.random() - 0.5) * 8 * estado.sacudida, (Math.random() - 0.5) * 8 * estado.sacudida);
            }
            ctx.clearRect(-20, -20, estado.ancho + 40, estado.alto + 40);
            cancha(g);
            logoCentral(g);
            porteria(g, 0, -1, false);
            porteria(g, LARGO, 1, false);
            // De atrás (lado lejano) hacia adelante
            const cosas = partido.jugadores.map(j => ({ x: j.x, dibujar: () => jugador(g, j, partido, uniformes) }));
            cosas.push({ x: partido.balon.x + 0.01, dibujar: () => balon(g, partido.balon, dt) });
            cosas.sort((a, c) => a.x - c.x).forEach(c => c.dibujar());
            porteria(g, 0, -1, true);
            porteria(g, LARGO, 1, true);
            paredCercana(g);
            flotantes(g, dt);
            radar(partido, uniformes);
        },
    };
}

/** "Juan Pérez López" → "Juan P." para que quepa sobre el jugador. */
export function corto(nombre) {
    const partes = String(nombre || '').trim().split(/\s+/);
    if (partes.length < 2) return partes[0] || '';
    return `${partes[0]} ${partes[1][0]}.`;
}
