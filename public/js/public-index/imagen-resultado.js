/**
 * Imagen del resultado de un partido para compartir en WhatsApp / Instagram (1080×1350, formato vertical).
 * Se dibuja en un canvas con las fuentes de la web; no necesita servidor.
 */

const ANCHO = 1080;
const ALTO = 1350;
const DISPLAY = '"Barlow Condensed", "Arial Narrow", sans-serif';
const TEXTO = 'Inter, system-ui, sans-serif';

/**
 * @param {object} d
 * @param {string} d.torneo     Nombre del torneo
 * @param {string} d.color      Color del torneo (#RRGGBB)
 * @param {string} d.fecha      Texto de la fecha, p. ej. "Miércoles 4 nov · 18:00"
 * @param {string} d.local
 * @param {string} d.visitor
 * @param {number[]} d.marcador [goles local, goles visitante]
 * @param {string|null} d.ganadorShootouts  ganador del desempate si hubo empate
 * @param {string} [d.desempate]  'shootouts' (fútbol rápido) o 'penales'
 * @param {{nombre: string, goles: number}[]} d.anotadoresLocal
 * @param {{nombre: string, goles: number}[]} d.anotadoresVisitor
 * @param {{nombre: string, equipo: string}|null} [d.mvp]  jugador del partido
 * @returns {Promise<Blob>} JPEG
 */
export async function imagenResultado(d) {
    await Promise.all([
        document.fonts.load(`900 italic 100px "Barlow Condensed"`),
        document.fonts.load(`800 100px "Barlow Condensed"`),
        document.fonts.load(`700 40px Inter`),
    ]).catch(() => { /* sin fuentes: se usan las del sistema */ });

    const c = document.createElement('canvas');
    c.width = ANCHO;
    c.height = ALTO;
    const g = c.getContext('2d');

    // Fondo: color del torneo hacia negro
    const fondo = g.createLinearGradient(0, 0, ANCHO, ALTO);
    fondo.addColorStop(0, d.color);
    fondo.addColorStop(0.55, mezclar(d.color, '#0a0a0a', 0.7));
    fondo.addColorStop(1, '#0a0a0a');
    g.fillStyle = fondo;
    g.fillRect(0, 0, ANCHO, ALTO);
    // Brillo suave arriba a la derecha
    const brillo = g.createRadialGradient(ANCHO, 0, 0, ANCHO, 0, 700);
    brillo.addColorStop(0, 'rgba(255,255,255,.18)');
    brillo.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = brillo;
    g.fillRect(0, 0, ANCHO, ALTO);

    // Marca
    g.fillStyle = '#fff';
    g.textBaseline = 'alphabetic';
    g.font = `900 italic 56px ${DISPLAY}`;
    g.textAlign = 'left';
    g.fillText('CANTERA', 80, 130);
    const anchoCantera = g.measureText('CANTERA ').width;
    g.fillStyle = 'rgba(255,255,255,.7)';
    g.fillText('INDOOR', 80 + anchoCantera, 130);

    // Torneo (píldora) a la derecha
    g.font = `800 34px ${DISPLAY}`;
    const textoTorneo = d.torneo.toUpperCase();
    const anchoPildora = g.measureText(textoTorneo).width + 56;
    redondeado(g, ANCHO - 80 - anchoPildora, 84, anchoPildora, 60, 30);
    g.fillStyle = 'rgba(255,255,255,.16)';
    g.fill();
    g.fillStyle = '#fff';
    g.textAlign = 'center';
    g.fillText(textoTorneo, ANCHO - 80 - anchoPildora / 2, 126);

    // Título
    g.fillStyle = 'rgba(255,255,255,.75)';
    g.font = `700 30px ${TEXTO}`;
    g.letterSpacing = '6px';
    g.fillText('RESULTADO FINAL', ANCHO / 2, 270);
    g.letterSpacing = '0px';
    g.font = `500 30px ${TEXTO}`;
    g.fillStyle = 'rgba(255,255,255,.6)';
    g.fillText(d.fecha, ANCHO / 2, 318);

    // Equipos y marcador
    const [gl, gv] = d.marcador;
    const ganador = gl > gv ? 'local' : gv > gl ? 'visitor' : (d.ganadorShootouts === d.local ? 'local' : d.ganadorShootouts === d.visitor ? 'visitor' : null);
    equipo(g, d.local, ANCHO * 0.2, 470, ganador === 'local', '#0ea5e9');
    equipo(g, d.visitor, ANCHO * 0.8, 470, ganador === 'visitor', '#d946ef');

    g.fillStyle = '#fff';
    g.font = `900 220px ${DISPLAY}`;
    g.textAlign = 'center';
    g.fillText(`${gl}`, ANCHO / 2 - 110, 600);
    g.fillText(`${gv}`, ANCHO / 2 + 110, 600);
    g.fillStyle = 'rgba(255,255,255,.35)';
    g.font = `900 110px ${DISPLAY}`;
    g.fillText('–', ANCHO / 2, 570);

    // Debajo de los nombres (que pueden ocupar dos líneas, hasta y≈660)
    let y = 730;
    if (d.ganadorShootouts) {
        g.font = `700 34px ${TEXTO}`;
        g.fillStyle = '#fde68a';
        g.textAlign = 'center';
        g.fillText(recortar(g, `${d.ganadorShootouts} gana en ${d.desempate || 'shootouts'}`, ANCHO - 160), ANCHO / 2, 735);
        y = 790;
    }

    // Goleadores
    const filas = Math.max(d.anotadoresLocal.length, d.anotadoresVisitor.length);
    if (filas > 0) {
        g.strokeStyle = 'rgba(255,255,255,.15)';
        g.lineWidth = 2;
        g.beginPath(); g.moveTo(80, y); g.lineTo(ANCHO - 80, y); g.stroke();
        g.fillStyle = 'rgba(255,255,255,.6)';
        g.font = `700 26px ${TEXTO}`;
        g.letterSpacing = '5px';
        g.fillText('GOLES', ANCHO / 2, y + 60);
        g.letterSpacing = '0px';
        // Con MVP quedan menos filas para que quepa su recuadro abajo
        const max = Math.min(filas, d.mvp ? 4 : 6);
        anotadores(g, d.anotadoresLocal.slice(0, max), 100, y + 130, 'left');
        anotadores(g, d.anotadoresVisitor.slice(0, max), ANCHO - 100, y + 130, 'right');
    }

    // Jugador del partido
    if (d.mvp?.nombre) {
        const yM = 1122, alto = 110;
        redondeado(g, 80, yM, ANCHO - 160, alto, 28);
        g.fillStyle = 'rgba(251,191,36,.14)';
        g.fill();
        g.strokeStyle = 'rgba(251,191,36,.45)';
        g.lineWidth = 2;
        g.stroke();
        estrella(g, 150, yM + alto / 2, 30, '#fbbf24');
        g.textAlign = 'left';
        g.fillStyle = '#fbbf24';
        g.font = `700 24px ${TEXTO}`;
        g.letterSpacing = '4px';
        g.fillText('JUGADOR DEL PARTIDO', 205, yM + 42);
        g.letterSpacing = '0px';
        g.fillStyle = '#fff';
        g.font = `900 italic 48px ${DISPLAY}`;
        const equipoTxt = d.mvp.equipo ? `  ·  ${d.mvp.equipo.toUpperCase()}` : '';
        g.fillText(recortar(g, d.mvp.nombre.toUpperCase() + equipoTxt, ANCHO - 160 - 150), 205, yM + 90);
    }

    // Pie
    g.fillStyle = 'rgba(255,255,255,.55)';
    g.font = `600 28px ${TEXTO}`;
    g.textAlign = 'center';
    g.fillText('cantera-indoor.web.app', ANCHO / 2, ALTO - 70);

    // JPEG: con los degradados un PNG pesa más de 1 MB; así queda en unos cientos de KB
    return new Promise((ok, mal) => c.toBlob(b => b ? ok(b) : mal(new Error('No se pudo crear la imagen')), 'image/jpeg', 0.92));
}

/** Escudo con iniciales y nombre (hasta 2 líneas) centrado en x. */
function equipo(g, nombre, x, y, gano, color) {
    const r = 70;
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fillStyle = color;
    g.fill();
    if (gano) {
        g.lineWidth = 6;
        g.strokeStyle = '#fde68a';
        g.stroke();
    }
    g.fillStyle = '#fff';
    g.font = `900 64px ${DISPLAY}`;
    g.textAlign = 'center';
    g.fillText(iniciales(nombre), x, y + 22);

    g.font = `900 italic 50px ${DISPLAY}`;
    lineas(g, nombre.toUpperCase(), 300, 2).forEach((linea, i) => g.fillText(linea, x, y + r + 66 + i * 50));
}

/** Estrella de 5 puntas centrada en (x, y). */
export function estrella(g, x, y, r, color) {
    g.beginPath();
    for (let i = 0; i < 10; i++) {
        const radio = i % 2 === 0 ? r : r * 0.45;
        const a = -Math.PI / 2 + i * Math.PI / 5;
        g.lineTo(x + radio * Math.cos(a), y + radio * Math.sin(a));
    }
    g.closePath();
    g.fillStyle = color;
    g.fill();
}

function anotadores(g, lista, x, y, alinear) {
    g.textAlign = alinear;
    lista.forEach((j, i) => {
        const texto = `${recortar(g, j.nombre, 380)}${j.goles > 1 ? `  ×${j.goles}` : ''}`;
        g.fillStyle = '#fff';
        g.font = `700 34px ${TEXTO}`;
        g.fillText(texto, x, y + i * 56);
    });
}

export function iniciales(nombre) {
    return nombre.split(/\s+/).filter(Boolean).slice(0, 2).map(p => p[0]).join('').toUpperCase();
}

/** Parte el texto en líneas de [ancho] px como máximo; la última se recorta con "…". */
export function lineas(g, texto, ancho, max) {
    const res = [];
    let actual = '';
    for (const palabra of texto.split(/\s+/)) {
        const prueba = actual ? `${actual} ${palabra}` : palabra;
        if (g.measureText(prueba).width <= ancho || !actual) actual = prueba;
        else { res.push(actual); actual = palabra; }
    }
    if (actual) res.push(actual);
    if (res.length > max) res.splice(max - 1, res.length, res.slice(max - 1).join(' '));
    return res.map(l => recortar(g, l, ancho));
}

export function recortar(g, texto, ancho) {
    if (g.measureText(texto).width <= ancho) return texto;
    let t = texto;
    while (t.length > 1 && g.measureText(t + '…').width > ancho) t = t.slice(0, -1);
    return t + '…';
}

export function redondeado(g, x, y, w, h, r) {
    g.beginPath();
    g.moveTo(x + r, y);
    g.arcTo(x + w, y, x + w, y + h, r);
    g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r);
    g.arcTo(x, y, x + w, y, r);
    g.closePath();
}

/** Mezcla dos colores #RRGGBB (t = 0 → a, 1 → b). */
export function mezclar(a, b, t) {
    const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
    const canal = (s) => Math.round(((pa >> s) & 255) * (1 - t) + ((pb >> s) & 255) * t);
    return `rgb(${canal(16)}, ${canal(8)}, ${canal(0)})`;
}
