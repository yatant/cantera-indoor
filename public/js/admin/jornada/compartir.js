// Jornada para compartir en Facebook (o WhatsApp): una imagen tipo póster y el texto para la publicación.
// Facebook no deja que una página ponga el texto de la publicación, así que el texto se copia para pegarlo
// y la imagen se comparte (celular) o se descarga (computadora). Mismo formato que JornadaCompartir.kt de la app.
import { DIAS, diaDeSlot, horaDeSlot } from '../comun/horarios.js';

export const SITIO = 'https://cantera-indoor.web.app';
const SITIO_CORTO = SITIO.replace('https://', '');

/** "15:50" → "3:50 pm" (más claro para el público). */
export const hora12 = (h) => {
    const [hh, mm] = h.split(':').map(Number);
    return `${hh % 12 || 12}:${String(mm).padStart(2, '0')} ${hh < 12 ? 'am' : 'pm'}`;
};
const mes = (f) => f.toLocaleDateString('es-MX', { month: 'long' });
const corta = (f) => `${f.getDate()} ${f.toLocaleDateString('es-MX', { month: 'short' }).replace('.', '')}`;

/**
 * Partidos agrupados por día, en orden de hora. [partidos]: { "Lunes-15:00": { local, visitor, nombreTorneo } }.
 * [fechas]: { Lunes: Date, … }. Solo los días con partidos.
 */
export function porDia(partidos, fechas) {
    const lista = Object.entries(partidos).filter(([, p]) => p?.local);
    const torneos = new Set(lista.map(([, p]) => p.nombreTorneo).filter(Boolean));
    const dias = ['Domingo', ...DIAS].map(dia => ({
        dia, fecha: fechas[dia],
        partidos: lista.filter(([k]) => diaDeSlot(k) === dia)
            .map(([k, p]) => ({ hora: horaDeSlot(k), local: p.local, visitor: p.visitor || 'Por definir', torneo: p.nombreTorneo || '' }))
            .sort((a, b) => a.hora.localeCompare(b.hora)),
    })).filter(d => d.partidos.length);
    return { dias, torneos: [...torneos], total: lista.length };
}

/** Del lunes 9 al sábado 14 de noviembre (o "del lunes 28 de octubre al sábado 2 de noviembre"). */
function rango(dias) {
    const a = dias[0].fecha, b = dias[dias.length - 1].fecha;
    const nom = (d) => d.toLocaleDateString('es-MX', { weekday: 'long' });
    if (a.getTime() === b.getTime()) return `${cap(nom(a))} ${a.getDate()} de ${mes(a)}`;
    return mes(a) === mes(b) ? `Del ${nom(a)} ${a.getDate()} al ${nom(b)} ${b.getDate()} de ${mes(b)}`
        : `Del ${nom(a)} ${a.getDate()} de ${mes(a)} al ${nom(b)} ${b.getDate()} de ${mes(b)}`;
}
const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);

/** Texto para la publicación. Con un solo torneo, el torneo va arriba; con varios, en cada partido. */
export function textoJornada({ dias, torneos }, cancha) {
    const varios = torneos.length > 1;
    const l = [`⚽ JORNADA DE LA SEMANA · ${cancha.nombre}`];
    if (torneos.length === 1) l.push(`🏆 ${torneos[0]}`);
    l.push(rango(dias), '');
    for (const d of dias) {
        l.push(`📅 ${d.dia.toUpperCase()} ${d.fecha.getDate()} DE ${mes(d.fecha).toUpperCase()}`);
        for (const p of d.partidos) l.push(`${hora12(p.hora)} · ${p.local} vs ${p.visitor}${varios && p.torneo ? ` (${p.torneo})` : ''}`);
        l.push('');
    }
    l.push('📍 La Cantera Indoor', `Tabla, resultados y partidos en vivo: ${SITIO}`);
    return l.join('\n');
}

// ---------- Imagen ----------

const ANCHO = 1080, M = 64;
const C = { fondo: '#0d0d0e', fila: '#17171a', filaAlt: '#121214', rojo: '#d22a2d', blanco: '#ffffff', gris: '#a3a09d', tenue: '#6f6c69', linea: '#26262a' };
const DISPLAY = '"Saira Condensed", "Saira", sans-serif', TEXTO = '"Saira", system-ui, sans-serif';

const cargarImagen = (src) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });

/** Escribe [t] en [x,y] achicando la letra hasta [min] para que quepa en [ancho]; si no cabe, lo corta con «…». */
function ajustar(c, t, x, y, ancho, { tam, min = 26, peso = 700, fam = TEXTO, estilo = '' }) {
    let s = tam;
    const fuente = () => `${estilo} ${peso} ${s}px ${fam}`.trim();
    c.font = fuente();
    while (s > min && c.measureText(t).width > ancho) { s -= 2; c.font = fuente(); }
    let r = t;
    while (r.length > 1 && c.measureText(r).width > ancho) r = r.slice(0, -2) + '…';
    c.fillText(r, x, y);
}

/**
 * Una imagen por día (para subirlas juntas como álbum: en Facebook cada día se ve completo).
 * Regresa [{ dia, blob }] en orden.
 */
export async function imagenesPorDia(datos, cancha) {
    const semana = `${corta(datos.dias[0].fecha)} – ${corta(datos.dias[datos.dias.length - 1].fecha)}`;
    const r = [];
    for (const d of datos.dias) r.push({ dia: d.dia, blob: await imagenJornada({ dias: [d], torneos: datos.torneos }, cancha, semana) });
    return r;
}

/** Dibuja los [dias] y regresa un PNG (Blob). Alto según el número de partidos. [semana]: "9 nov – 14 nov". */
export async function imagenJornada({ dias, torneos }, cancha, semana = `${corta(dias[0].fecha)} – ${corta(dias[dias.length - 1].fecha)}`) {
    await Promise.all([`italic 900 100px ${DISPLAY}`, `italic 800 40px ${DISPLAY}`, `600 40px ${DISPLAY}`, `700 36px ${TEXTO}`, `500 26px ${TEXTO}`]
        .map(f => document.fonts.load(f).catch(() => {})));
    const logo = await cargarImagen('/icons/logo.svg');
    const varios = torneos.length > 1;
    const ENC = 330, DIA = 90, SEP = 24, PIE = 190;
    const X = M + 230, ANCHO_EQ = ANCHO - M - 28 - X;
    // Cada partido en un renglón si cabe con letra de 32 o más; si no, local arriba y «vs visitante» abajo
    const medida = document.createElement('canvas').getContext('2d');
    const tamUnaLinea = (p) => {
        for (let t = 38; t >= 32; t -= 2) {
            medida.font = `700 ${t}px ${TEXTO}`; let a = medida.measureText(p.local).width + medida.measureText(p.visitor).width;
            medida.font = `500 ${t * .8}px ${TEXTO}`; a += medida.measureText('  vs  ').width;
            if (a <= ANCHO_EQ) return t;
        }
        return 0;
    };
    for (const d of dias) for (const p of d.partidos) { p.tam = tamUnaLinea(p); p.alto = (p.tam ? 80 : 124) + (varios && p.torneo ? 34 : 0); }
    const alto = ENC + dias.reduce((a, d) => a + DIA + d.partidos.reduce((x, p) => x + p.alto, 0) + SEP, 0) + PIE;

    const cv = document.createElement('canvas');
    cv.width = ANCHO; cv.height = alto;
    const c = cv.getContext('2d');
    c.fillStyle = C.fondo; c.fillRect(0, 0, ANCHO, alto);
    c.textBaseline = 'alphabetic';

    // Encabezado: logo, JORNADA, cancha · fechas y torneo
    c.fillStyle = C.rojo; c.fillRect(0, 0, ANCHO, 14);
    if (logo) c.drawImage(logo, M, 62, 150, 150);
    const xT = logo ? M + 180 : M;
    c.fillStyle = C.blanco; c.font = `italic 900 118px ${DISPLAY}`; c.fillText('JORNADA', xT, 168);
    c.fillStyle = C.rojo; ajustar(c, `${cancha.nombre} · ${semana}`.toUpperCase(), xT, 222, ANCHO - xT - M, { tam: 44, peso: 800, fam: DISPLAY, estilo: 'italic' });
    c.fillStyle = C.gris;
    ajustar(c, torneos.length === 1 ? torneos[0] : `${torneos.length} torneos · La Cantera Indoor`, M, 290, ANCHO - 2 * M, { tam: 34, peso: 600 });

    let y = ENC;
    for (const d of dias) {
        // Día: barra roja con el nombre y la fecha
        c.fillStyle = C.rojo; c.beginPath(); c.roundRect(M, y, ANCHO - 2 * M, DIA - 16, 14); c.fill();
        c.fillStyle = C.blanco; c.font = `italic 800 46px ${DISPLAY}`;
        c.fillText(`${d.dia.toUpperCase()} ${d.fecha.getDate()} ${mes(d.fecha).toUpperCase()}`, M + 28, y + 53);
        c.textAlign = 'right'; c.font = `600 32px ${DISPLAY}`;
        c.fillText(d.partidos.length === 1 ? '1 PARTIDO' : `${d.partidos.length} PARTIDOS`, ANCHO - M - 28, y + 51);
        c.textAlign = 'left';
        y += DIA;
        d.partidos.forEach((p, i) => {
            c.fillStyle = i % 2 ? C.filaAlt : C.fila; c.fillRect(M, y - 4, ANCHO - 2 * M, p.alto - 6);
            const base = y + 50;
            c.fillStyle = C.blanco; c.font = `600 42px ${DISPLAY}`; c.fillText(hora12(p.hora).toUpperCase(), M + 28, base);
            const colorVis = p.visitor === 'Por definir' ? C.gris : C.blanco;
            let yTorneo = base + 38;
            if (p.tam) {
                let xx = X;
                c.font = `700 ${p.tam}px ${TEXTO}`; c.fillStyle = C.blanco; c.fillText(p.local, xx, base); xx += c.measureText(p.local).width;
                c.font = `500 ${p.tam * .8}px ${TEXTO}`; c.fillStyle = C.tenue; c.fillText('  vs  ', xx, base); xx += c.measureText('  vs  ').width;
                c.font = `700 ${p.tam}px ${TEXTO}`; c.fillStyle = colorVis; c.fillText(p.visitor, xx, base);
            } else {
                c.fillStyle = C.blanco; ajustar(c, p.local, X, base, ANCHO_EQ, { tam: 36, min: 30 });
                c.font = `500 29px ${TEXTO}`; c.fillStyle = C.tenue; c.fillText('vs ', X, base + 44);
                const w = c.measureText('vs ').width;
                c.fillStyle = colorVis; ajustar(c, p.visitor, X + w, base + 44, ANCHO_EQ - w, { tam: 36, min: 30 });
                yTorneo = base + 82;
            }
            if (varios && p.torneo) { c.fillStyle = C.gris; ajustar(c, p.torneo, X, yTorneo, ANCHO_EQ, { tam: 26, min: 22, peso: 500 }); }
            y += p.alto;
        });
        y += SEP;
    }

    // Pie: dónde ver tabla y resultados
    c.fillStyle = C.linea; c.fillRect(M, y + 10, ANCHO - 2 * M, 2);
    c.textAlign = 'center';
    c.fillStyle = C.blanco; c.font = `italic 900 52px ${DISPLAY}`; c.fillText('LA CANTERA INDOOR', ANCHO / 2, y + 88);
    c.fillStyle = C.gris; c.font = `500 30px ${TEXTO}`; c.fillText(`Tabla, resultados y partidos en vivo · ${SITIO_CORTO}`, ANCHO / 2, y + 140);
    c.textAlign = 'left';

    return new Promise((ok) => cv.toBlob(ok, 'image/png'));
}
