/**
 * Imagen de la ficha de un jugador para compartir (1080×1350, vertical), con el logo de Cantera
 * y el mismo resumen que la pestaña «Resumen» de su ficha. Se dibuja en un canvas; no necesita servidor.
 */
import { estrella, iniciales, lineas, recortar, redondeado, mezclar } from './imagen-resultado.js';

const ANCHO = 1080;
const ALTO = 1350;
const ROJO = '#d22a2d';
const DISPLAY = '"Barlow Condensed", "Arial Narrow", sans-serif';
const TEXTO = 'Inter, system-ui, sans-serif';

/**
 * @param {object} d
 * @param {string} d.nombre
 * @param {number|null} [d.edad]
 * @param {string} [d.equipo]          Equipo actual (o el más reciente)
 * @param {number} d.partidos
 * @param {number} d.goles
 * @param {string} d.promedioGoles     Ya formateado, p. ej. "1.75"
 * @param {number} d.faltas
 * @param {string} d.promedioFaltas
 * @param {number} d.torneos
 * @param {number} d.campeonatos
 * @param {number} d.campeonGoleador
 * @param {number} d.mvp               Veces jugador del partido
 * @returns {Promise<Blob>} JPEG
 */
export async function imagenJugador(d) {
    const [logo] = await Promise.all([
        cargarImagen('/icons/logo.svg').catch(() => null),   // sin logo: solo el texto
        Promise.all([
            document.fonts.load(`900 italic 100px "Barlow Condensed"`),
            document.fonts.load(`800 100px "Barlow Condensed"`),
            document.fonts.load(`700 40px Inter`),
        ]).catch(() => { /* sin fuentes: se usan las del sistema */ }),
    ]);

    const c = document.createElement('canvas');
    c.width = ANCHO;
    c.height = ALTO;
    const g = c.getContext('2d');

    // Fondo oscuro con el rojo de Cantera abajo, para que el logo (rojo) resalte arriba
    const fondo = g.createLinearGradient(0, 0, 0, ALTO);
    fondo.addColorStop(0, '#0d0d0f');
    fondo.addColorStop(0.55, mezclar(ROJO, '#0d0d0f', 0.85));
    fondo.addColorStop(1, mezclar(ROJO, '#0d0d0f', 0.35));
    g.fillStyle = fondo;
    g.fillRect(0, 0, ANCHO, ALTO);
    const brillo = g.createRadialGradient(ANCHO / 2, 330, 0, ANCHO / 2, 330, 520);
    brillo.addColorStop(0, 'rgba(210,42,45,.35)');
    brillo.addColorStop(1, 'rgba(210,42,45,0)');
    g.fillStyle = brillo;
    g.fillRect(0, 0, ANCHO, ALTO);

    // Marca: logo + CANTERA INDOOR
    g.textBaseline = 'alphabetic';
    let xMarca = 80;
    if (logo) {
        g.drawImage(logo, 80, 64, 104, 104);
        xMarca = 204;
    }
    g.font = `900 italic 56px ${DISPLAY}`;
    g.textAlign = 'left';
    g.fillStyle = '#fff';
    g.fillText('CANTERA', xMarca, 136);
    g.fillStyle = 'rgba(255,255,255,.7)';
    g.fillText('INDOOR', xMarca + g.measureText('CANTERA ').width, 136);

    // Píldora «Ficha de jugador» a la derecha
    g.font = `800 32px ${DISPLAY}`;
    const etiqueta = 'FICHA DE JUGADOR';
    const anchoPildora = g.measureText(etiqueta).width + 52;
    redondeado(g, ANCHO - 80 - anchoPildora, 88, anchoPildora, 58, 29);
    g.fillStyle = 'rgba(255,255,255,.12)';
    g.fill();
    g.fillStyle = '#fff';
    g.textAlign = 'center';
    g.fillText(etiqueta, ANCHO - 80 - anchoPildora / 2, 128);

    // Avatar con iniciales
    const yAvatar = 310, r = 92;
    g.beginPath();
    g.arc(ANCHO / 2, yAvatar, r, 0, Math.PI * 2);
    g.fillStyle = ROJO;
    g.fill();
    g.lineWidth = 6;
    g.strokeStyle = 'rgba(255,255,255,.85)';
    g.stroke();
    g.fillStyle = '#fff';
    g.font = `900 84px ${DISPLAY}`;
    g.fillText(iniciales(d.nombre), ANCHO / 2, yAvatar + 29);

    // Nombre (hasta 2 líneas)
    let y = yAvatar + r + 96;
    g.font = `900 italic 76px ${DISPLAY}`;
    const filasNombre = lineas(g, d.nombre.toUpperCase(), ANCHO - 160, 2);
    filasNombre.forEach((linea, i) => g.fillText(linea, ANCHO / 2, y + i * 72));
    y += (filasNombre.length - 1) * 72;

    // Edad · equipo
    const sub = [d.edad != null ? `${d.edad} años` : '', d.equipo || ''].filter(Boolean).join('  ·  ');
    if (sub) {
        y += 56;
        g.font = `500 32px ${TEXTO}`;
        g.fillStyle = 'rgba(255,255,255,.7)';
        g.fillText(recortar(g, sub, ANCHO - 160), ANCHO / 2, y);
    }

    // Títulos (campeón, goleador, MVP)
    const titulos = [
        d.campeonatos ? `${d.campeonatos}× CAMPEÓN` : '',
        d.campeonGoleador ? `${d.campeonGoleador}× GOLEADOR` : '',
        d.mvp ? `${d.mvp}× MVP` : '',
    ].filter(Boolean);
    if (titulos.length) {
        y += 34;
        g.font = `700 26px ${TEXTO}`;
        const anchos = titulos.map(t => g.measureText(t).width + 44);
        const sep = 14;
        let x = ANCHO / 2 - (anchos.reduce((s, a) => s + a, 0) + sep * (titulos.length - 1)) / 2;
        titulos.forEach((t, i) => {
            redondeado(g, x, y, anchos[i], 50, 25);
            g.fillStyle = 'rgba(251,191,36,.16)';
            g.fill();
            g.fillStyle = '#fbbf24';
            g.textAlign = 'center';
            g.fillText(t, x + anchos[i] / 2, y + 34);
            x += anchos[i] + sep;
        });
        y += 50;
    }

    // Resumen: 3 × 3 recuadros
    const stats = [
        [d.partidos, 'Partidos'],
        [d.goles, 'Goles'],
        [d.promedioGoles, 'Goles / partido'],
        [d.faltas, 'Faltas'],
        [d.promedioFaltas, 'Faltas / partido'],
        [d.torneos, 'Torneos'],
        [d.campeonatos, 'Campeonatos'],
        [d.campeonGoleador, 'Campeón goleador'],
        [d.mvp, 'Jugador del partido'],
    ];
    const gap = 22, cols = 3, altoCelda = 150;
    const anchoCelda = (ANCHO - 160 - gap * (cols - 1)) / cols;
    const altoRejilla = 3 * altoCelda + 2 * gap;
    // Centrada en el espacio libre entre los datos del jugador y el pie
    const yRejilla = Math.max(y + 48, y + 48 + (ALTO - 120 - (y + 48) - altoRejilla) / 2);
    stats.forEach(([valor, texto], i) => {
        const x = 80 + (i % cols) * (anchoCelda + gap);
        const yc = yRejilla + Math.floor(i / cols) * (altoCelda + gap);
        redondeado(g, x, yc, anchoCelda, altoCelda, 24);
        g.fillStyle = 'rgba(255,255,255,.08)';
        g.fill();
        g.strokeStyle = 'rgba(255,255,255,.12)';
        g.lineWidth = 2;
        g.stroke();
        g.fillStyle = '#fff';
        g.textAlign = 'center';
        g.font = `900 72px ${DISPLAY}`;
        g.fillText(String(valor ?? 0), x + anchoCelda / 2, yc + 78);
        g.fillStyle = 'rgba(255,255,255,.62)';
        g.font = `700 20px ${TEXTO}`;
        g.letterSpacing = '2px';
        const filas = lineas(g, texto.toUpperCase(), anchoCelda - 28, 2);
        filas.forEach((f, j) => g.fillText(f, x + anchoCelda / 2, yc + (filas.length > 1 ? 106 : 118) + j * 24));
        g.letterSpacing = '0px';
    });
    if (d.mvp) estrella(g, 80 + 2 * (anchoCelda + gap) + anchoCelda - 30, yRejilla + 2 * (altoCelda + gap) + 30, 14, '#fbbf24');

    // Pie
    g.fillStyle = 'rgba(255,255,255,.55)';
    g.font = `600 28px ${TEXTO}`;
    g.textAlign = 'center';
    g.fillText('cantera-indoor.web.app', ANCHO / 2, ALTO - 60);

    return new Promise((ok, mal) => c.toBlob(b => b ? ok(b) : mal(new Error('No se pudo crear la imagen')), 'image/jpeg', 0.92));
}

/**
 * Texto que acompaña la imagen al compartir: el mismo resumen y el enlace a la ficha.
 * Recibe los mismos datos que imagenJugador más [url].
 */
export function textoJugador(d, url) {
    const filas = [
        `⚽ ${d.nombre} · Cantera Indoor`,
        [d.edad != null ? `${d.edad} años` : '', d.equipo || ''].filter(Boolean).join(' · '),
        `Partidos: ${d.partidos} · Goles: ${d.goles} (${d.promedioGoles} por partido)`,
        `Faltas: ${d.faltas} (${d.promedioFaltas} por partido)`,
        `Torneos: ${d.torneos} · Campeonatos: ${d.campeonatos} · Campeón goleador: ${d.campeonGoleador}`,
        `Jugador del partido: ${d.mvp}`,
        url ? `Ver ficha: ${url}` : '',
    ];
    return filas.filter(Boolean).join('\n');
}

function cargarImagen(src) {
    return new Promise((ok, mal) => {
        const img = new Image();
        img.onload = () => ok(img);
        img.onerror = mal;
        img.src = src;
    });
}
