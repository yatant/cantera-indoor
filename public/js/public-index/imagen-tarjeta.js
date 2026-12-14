/**
 * Tarjetas para compartir (1080×1350, vertical) con el mismo estilo que la imagen del resultado:
 * campeón, tabla, goleadores, lo mejor de la semana y Mi quiniela. Los datos salen de las funciones
 * tarjeta* de historia-web.js (con pruebas); aquí solo se dibujan en un canvas, sin servidor.
 * Solo web pública: no tiene espejo en la app.
 */
import { estrella, lineas, recortar, redondeado, mezclar } from './imagen-resultado.js';

const ANCHO = 1080;
const ALTO = 1350;
const MARGEN = 80;
const ORO = '#fbbf24';
const DISPLAY = '"Saira Condensed", "Arial Narrow", sans-serif';
const TEXTO = 'Saira, system-ui, sans-serif';

/**
 * @param {object} t  { color, etiqueta, titulo, subtitulo, destacado?, cifras?, filas? } (historia-web.js)
 * @returns {Promise<Blob>} JPEG
 */
export async function imagenTarjeta(t) {
    await Promise.all([
        document.fonts.load(`900 italic 100px "Saira Condensed"`),
        document.fonts.load(`800 100px "Saira Condensed"`),
        document.fonts.load(`700 40px Saira`),
    ]).catch(() => { /* sin fuentes: se usan las del sistema */ });

    const c = document.createElement('canvas');
    c.width = ANCHO;
    c.height = ALTO;
    const g = c.getContext('2d');
    const color = /^#[0-9a-f]{6}$/i.test(t.color || '') ? t.color : '#d22a2d';

    // Fondo: color hacia negro y brillo arriba a la derecha
    const fondo = g.createLinearGradient(0, 0, ANCHO, ALTO);
    fondo.addColorStop(0, color);
    fondo.addColorStop(0.55, mezclar(color, '#0a0a0a', 0.7));
    fondo.addColorStop(1, '#0a0a0a');
    g.fillStyle = fondo;
    g.fillRect(0, 0, ANCHO, ALTO);
    const brillo = g.createRadialGradient(ANCHO, 0, 0, ANCHO, 0, 700);
    brillo.addColorStop(0, 'rgba(255,255,255,.18)');
    brillo.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = brillo;
    g.fillRect(0, 0, ANCHO, ALTO);

    // Marca
    g.textBaseline = 'alphabetic';
    g.textAlign = 'left';
    g.font = `900 italic 56px ${DISPLAY}`;
    g.fillStyle = '#fff';
    g.fillText('CANTERA', MARGEN, 130);
    g.fillStyle = 'rgba(255,255,255,.7)';
    g.fillText('INDOOR', MARGEN + g.measureText('CANTERA ').width, 130);

    // Etiqueta
    let y = 190;
    g.font = `700 26px ${TEXTO}`;
    g.letterSpacing = '4px';
    const etiqueta = (t.etiqueta || '').toUpperCase();
    const anchoEt = g.measureText(etiqueta).width + 48;
    redondeado(g, MARGEN, y, anchoEt, 52, 26);
    g.fillStyle = 'rgba(255,255,255,.16)';
    g.fill();
    g.fillStyle = '#fff';
    g.fillText(etiqueta, MARGEN + 24, y + 36);
    g.letterSpacing = '0px';

    // Título y subtítulo
    y += 140;
    g.font = `900 italic 84px ${DISPLAY}`;
    lineas(g, (t.titulo || '').toUpperCase(), ANCHO - MARGEN * 2, 2).forEach((l, i) => g.fillText(l, MARGEN, y + i * 84));
    y += (lineas(g, (t.titulo || '').toUpperCase(), ANCHO - MARGEN * 2, 2).length - 1) * 84;
    if (t.subtitulo) {
        g.font = `600 34px ${TEXTO}`;
        g.fillStyle = 'rgba(255,255,255,.7)';
        g.fillText(recortar(g, t.subtitulo, ANCHO - MARGEN * 2), MARGEN, y + 56);
        y += 56;
    }
    y += 50;

    // Destacado (campeón, figura…)
    if (t.destacado?.nombre) {
        const alto = 200;
        redondeado(g, MARGEN, y, ANCHO - MARGEN * 2, alto, 32);
        g.fillStyle = 'rgba(251,191,36,.14)';
        g.fill();
        g.strokeStyle = 'rgba(251,191,36,.5)';
        g.lineWidth = 2;
        g.stroke();
        if (t.destacado.icono === 'trofeo') copa(g, MARGEN + 100, y + alto / 2, ORO);
        else estrella(g, MARGEN + 100, y + alto / 2, 52, ORO);
        g.textAlign = 'left';
        g.fillStyle = '#fff';
        g.font = `900 italic 72px ${DISPLAY}`;
        g.fillText(recortar(g, t.destacado.nombre.toUpperCase(), ANCHO - MARGEN * 2 - 230), MARGEN + 190, y + 100);
        if (t.destacado.sub) {
            g.fillStyle = ORO;
            g.font = `600 30px ${TEXTO}`;
            g.fillText(recortar(g, t.destacado.sub, ANCHO - MARGEN * 2 - 230), MARGEN + 190, y + 148);
        }
        y += alto + 40;
    }

    // Cifras (hasta 3 cajas)
    const cifras = (t.cifras || []).slice(0, 3);
    if (cifras.length) {
        const hueco = 24, alto = 160;
        const ancho = (ANCHO - MARGEN * 2 - hueco * (cifras.length - 1)) / cifras.length;
        cifras.forEach((cf, i) => {
            const x = MARGEN + i * (ancho + hueco);
            redondeado(g, x, y, ancho, alto, 28);
            g.fillStyle = 'rgba(255,255,255,.1)';
            g.fill();
            g.textAlign = 'center';
            g.fillStyle = '#fff';
            g.font = `900 italic 76px ${DISPLAY}`;
            g.fillText(recortar(g, String(cf.valor), ancho - 30), x + ancho / 2, y + 88);
            g.fillStyle = 'rgba(255,255,255,.7)';
            g.font = `600 26px ${TEXTO}`;
            g.fillText(recortar(g, cf.texto, ancho - 30), x + ancho / 2, y + 130);
        });
        y += alto + 40;
    }

    // Filas (tabla, goleadores, destacados): las que quepan antes del pie
    const filas = t.filas?.lista || [];
    if (filas.length) {
        g.textAlign = 'left';
        g.fillStyle = 'rgba(255,255,255,.6)';
        g.font = `700 24px ${TEXTO}`;
        g.letterSpacing = '3px';
        g.fillText((t.filas.titulo || '').toUpperCase(), MARGEN, y + 10);
        g.letterSpacing = '0px';
        y += 30;
        const alto = 76, cabe = Math.max(0, Math.floor((ALTO - 150 - y) / alto));
        filas.slice(0, cabe).forEach((f, i) => {
            const yf = y + i * alto;
            if (i % 2 === 0) {
                redondeado(g, MARGEN - 16, yf + 4, ANCHO - MARGEN * 2 + 32, alto - 8, 18);
                g.fillStyle = 'rgba(255,255,255,.06)';
                g.fill();
            }
            let x = MARGEN;
            if (f.n !== '' && f.n != null) {
                g.textAlign = 'center';
                g.fillStyle = f.n <= 3 ? ORO : 'rgba(255,255,255,.7)';
                g.font = `900 italic 40px ${DISPLAY}`;
                g.fillText(String(f.n), x + 22, yf + 52);
                x += 70;
            }
            g.textAlign = 'right';
            g.fillStyle = '#fff';
            g.font = `900 italic 46px ${DISPLAY}`;
            const valor = String(f.valor ?? '');
            g.fillText(valor, ANCHO - MARGEN, yf + 54);
            const libre = ANCHO - MARGEN - x - g.measureText(valor).width - 30;
            g.textAlign = 'left';
            g.font = `800 38px ${DISPLAY}`;
            const nombre = recortar(g, (f.nombre || '').toUpperCase(), f.detalle ? libre * 0.62 : libre);
            g.fillText(nombre, x, yf + 52);
            if (f.detalle) {
                const xd = x + g.measureText(nombre).width + 18;
                g.fillStyle = 'rgba(255,255,255,.6)';
                g.font = `600 26px ${TEXTO}`;
                g.fillText(recortar(g, f.detalle, x + libre - xd), xd, yf + 50);
            }
        });
    }

    // Pie
    g.textAlign = 'center';
    g.fillStyle = 'rgba(255,255,255,.55)';
    g.font = `600 28px ${TEXTO}`;
    g.fillText('cantera-indoor.web.app', ANCHO / 2, ALTO - 70);

    return new Promise((ok, mal) => c.toBlob(b => b ? ok(b) : mal(new Error('No se pudo crear la imagen')), 'image/jpeg', 0.92));
}

/** Copa sencilla centrada en (x, y). */
function copa(g, x, y, color) {
    g.fillStyle = color;
    g.strokeStyle = color;
    g.lineWidth = 9;
    // Asas
    g.beginPath(); g.arc(x - 42, y - 22, 22, Math.PI * 0.5, Math.PI * 1.5); g.stroke();
    g.beginPath(); g.arc(x + 42, y - 22, 22, Math.PI * 1.5, Math.PI * 0.5); g.stroke();
    // Copa
    g.beginPath();
    g.moveTo(x - 46, y - 50);
    g.lineTo(x + 46, y - 50);
    g.quadraticCurveTo(x + 44, y + 12, x, y + 16);
    g.quadraticCurveTo(x - 44, y + 12, x - 46, y - 50);
    g.fill();
    // Pie y base
    g.fillRect(x - 8, y + 14, 16, 22);
    redondeado(g, x - 34, y + 34, 68, 18, 6);
    g.fill();
}
