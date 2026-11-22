// Copa Cantera: dibuja el partido en un canvas con vista lateral en perspectiva (cancha horizontal,
// un poco inclinada) y cámara que sigue al balón. El equipo del participante ataca a la derecha.
// Solo lee el estado de motor.js; no lo cambia.
import { ANCHO, LARGO, POSTE_IZQ, POSTE_DER, RADIO_AREA } from './cancha.js';

const VISTA_LARGO = 22;     // metros de cancha que se ven a lo ancho de la pantalla
const INCLINACION = 0.42;   // cuánto se "aplasta" la profundidad (vista de lado)
const ALTO_ARCO = 2.1;
const COLORES = {
    pasto1: '#2f8f3a', pasto2: '#35a043', linea: 'rgba(255,255,255,.88)', pared: '#1b1f2a',
    paredBorde: '#d22a2d', red: 'rgba(255,255,255,.55)', sombra: 'rgba(0,0,0,.28)',
};

/** Colores de cada equipo: 0 = participante; rivales por nivel. */
export const UNIFORMES = [
    { camisa: '#d22a2d', short: '#ffffff', numero: '#ffffff', portero: '#f59e0b' },
    { camisa: '#16a34a', short: '#14532d', numero: '#ffffff', portero: '#a855f7' },
    { camisa: '#2563eb', short: '#1e3a8a', numero: '#ffffff', portero: '#f97316' },
    { camisa: '#7c3aed', short: '#2e1065', numero: '#ffffff', portero: '#22c55e' },
    { camisa: '#111827', short: '#111827', numero: '#facc15', portero: '#ef4444' },
    { camisa: '#facc15', short: '#ffffff', numero: '#111827', portero: '#0ea5e9' },
];
const PIEL = ['#f1c27d', '#e0ac69', '#c68642', '#8d5524', '#ffdbac'];
const PELO = ['#1f1308', '#3b2414', '#5a3a1e', '#111111', '#7a5230'];

export function crearDibujo(canvas) {
    const ctx = canvas.getContext('2d');
    const estado = { camU: LARGO / 2, ancho: 0, alto: 0, dpr: 1, flotantes: [], estela: [], sacudida: 0 };

    function ajustar() {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const r = canvas.getBoundingClientRect();
        estado.ancho = r.width; estado.alto = r.height; estado.dpr = dpr;
        canvas.width = Math.round(r.width * dpr);
        canvas.height = Math.round(r.height * dpr);
    }

    /** Escala (px por metro) y posiciones de las líneas de fondo y frente en pantalla. */
    function geometria() {
        const { ancho, alto } = estado;
        const s = Math.min(ancho / VISTA_LARGO, (alto * 0.74) / (ANCHO * INCLINACION * 1.05));
        const altoCancha = ANCHO * INCLINACION * s;
        const yLejos = (alto - altoCancha) * 0.62;
        return { s, yLejos, yCerca: yLejos + altoCancha };
    }

    /** Proyecta un punto de la cancha (x lateral, y a lo largo, z altura) a la pantalla. */
    function proyectar(g, x, y, z = 0) {
        const d = x / ANCHO;                       // 0 = lado lejano, 1 = lado cercano
        const k = g.s * (0.8 + 0.2 * d);
        const u = LARGO - y;                       // a la derecha ataca el participante
        return {
            x: estado.ancho / 2 + (u - estado.camU) * k,
            y: g.yLejos + (g.yCerca - g.yLejos) * (d * (0.8 + 0.2 * d)) - z * k,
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
        const alto = 1.75 * k;
        const lado = -j.dir.y >= 0 ? 1 : -1;      // mirando a la derecha o a la izquierda
        const paso = Math.sin(j.carrera * 2.6);
        const corre = Math.hypot(j.vx, j.vy) > 0.8;

        // Sombra
        ctx.fillStyle = COLORES.sombra;
        ctx.beginPath(); ctx.ellipse(p.x, p.y, 0.45 * k, 0.16 * k, 0, 0, Math.PI * 2); ctx.fill();

        // Anillo del controlado
        if (j.controlado) {
            ctx.strokeStyle = '#facc15';
            ctx.lineWidth = Math.max(2, k * 0.08);
            ctx.beginPath(); ctx.ellipse(p.x, p.y, 0.62 * k, 0.24 * k, 0, 0, Math.PI * 2); ctx.stroke();
        }

        ctx.save();
        ctx.translate(p.x, p.y);
        if (j.barrida > 0) ctx.rotate(lado * 1.1);
        if (j.aturdido > 0.5) ctx.rotate(lado * 1.4);
        const camisa = j.rol === 'portero' ? u.portero : u.camisa;
        // Piernas
        ctx.strokeStyle = PIEL[j.slot % PIEL.length];
        ctx.lineWidth = Math.max(2, k * 0.14);
        ctx.lineCap = 'round';
        const zancada = corre ? paso * 0.32 * k : 0.08 * k;
        ctx.beginPath();
        ctx.moveTo(-0.08 * k, -alto * 0.45); ctx.lineTo(-0.08 * k + zancada, 0);
        ctx.moveTo(0.08 * k, -alto * 0.45); ctx.lineTo(0.08 * k - zancada, 0);
        ctx.stroke();
        // Short
        ctx.fillStyle = u.short;
        ctx.fillRect(-0.22 * k, -alto * 0.52, 0.44 * k, alto * 0.14);
        // Camisa
        ctx.fillStyle = camisa;
        redondeado(-0.25 * k, -alto * 0.86, 0.5 * k, alto * 0.37, 0.1 * k);
        // Brazos
        ctx.strokeStyle = camisa;
        ctx.lineWidth = Math.max(2, k * 0.12);
        ctx.beginPath();
        ctx.moveTo(-0.22 * k, -alto * 0.8); ctx.lineTo(-0.3 * k - zancada * 0.5, -alto * 0.55);
        ctx.moveTo(0.22 * k, -alto * 0.8); ctx.lineTo(0.3 * k + zancada * 0.5, -alto * 0.55);
        ctx.stroke();
        // Número
        if (k > 14) {
            ctx.fillStyle = u.numero;
            ctx.font = `800 ${Math.round(k * 0.26)}px Inter, sans-serif`;
            ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
            ctx.fillText(String(j.dorsal), 0, -alto * 0.68);
        }
        // Cabeza y pelo
        ctx.fillStyle = PIEL[(j.slot + j.eq * 2) % PIEL.length];
        ctx.beginPath(); ctx.arc(lado * 0.02 * k, -alto * 0.93, 0.15 * k, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = PELO[(j.slot * 3 + j.eq) % PELO.length];
        ctx.beginPath(); ctx.arc(lado * 0.0 * k, -alto * 0.96, 0.15 * k, Math.PI, Math.PI * 2); ctx.fill();
        ctx.restore();

        // Marcador del controlado y barra de carga del tiro
        if (j.controlado) {
            const top = p.y - alto - 0.35 * k;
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
                const bw = 1.2 * k, bh = Math.max(5, 0.14 * k), bx = p.x - bw / 2, by = p.y + 0.3 * k;
                ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(bx - 1, by - 1, bw + 2, bh + 2);
                ctx.fillStyle = nivel > 0.95 ? '#f97316' : nivel > 0.6 ? '#facc15' : '#4ade80';
                ctx.fillRect(bx, by, bw * nivel, bh);
            }
        }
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
        if (b.fuego) {
            estado.estela.push({ x: p.x, y: p.y, vida: 0.35 });
        }
        estado.estela = estado.estela.filter(e => (e.vida -= dt) > 0);
        for (const e of estado.estela) {
            ctx.fillStyle = `rgba(249,115,22,${e.vida * 2})`;
            ctx.beginPath(); ctx.arc(e.x, e.y, r * (0.6 + e.vida * 2.4), 0, Math.PI * 2); ctx.fill();
        }
        ctx.fillStyle = COLORES.sombra;
        ctx.beginPath(); ctx.ellipse(piso.x, piso.y, r * 1.1, r * 0.45, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#111';
        ctx.beginPath(); ctx.arc(p.x + r * 0.2, p.y - r * 0.15, r * 0.38, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.stroke();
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
        centrar(partido) { estado.camU = LARGO - partido.balon.y; },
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
