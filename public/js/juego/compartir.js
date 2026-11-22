// Copa Cantera: compartir el resultado del torneo (imagen + texto) por WhatsApp u otras apps.
// textoCompartir y resumenTorneo son puros (pruebas en scripts/juego.test.mjs); la imagen usa canvas.

const fmt = (n) => Math.round(n).toLocaleString('es-MX');

/** Partidos jugados con su ronda, rival, marcador y si se ganó. */
export function resumenTorneo(t, rondas) {
    return t.partidos.map((p, i) => ({
        ronda: rondas[i], rival: t.rivales[i]?.nombre || '', marcador: p.marcador || '', gano: !!p.gano,
    }));
}

/** Hasta dónde llegó: «Campeón», «Final», «Semifinal»… (la ronda del último partido jugado). */
export function hastaDonde(t, rondas, campeon) {
    if (campeon) return 'Campeón';
    return rondas[Math.max(0, t.partidos.length - 1)] || rondas[0];
}

/** Texto que acompaña la imagen. */
export function textoCompartir({ campeon, ronda, puntos, url }) {
    const donde = { 'Ronda 1': 'la Ronda 1', Octavos: 'octavos', Cuartos: 'cuartos', Semifinal: 'la semifinal', Final: 'la final' }[ronda] || ronda;
    const logro = campeon ? '🏆 ¡Gané la Copa Cantera y vencí a las Leyendas!' : `⚽ Llegué a ${donde} de la Copa Cantera.`;
    return `${logro} Hice ${fmt(puntos)} puntos. ¿Me superas? ${url}`;
}

function cargarImagen(src) {
    return new Promise((ok) => {
        const img = new Image();
        img.onload = () => ok(img);
        img.onerror = () => ok(null);
        img.src = src;
    });
}

/** Imagen 1080 × 1350 (formato de historia/publicación) con el resultado del torneo. */
export async function imagenResultado({ campeon, ronda, puntos, partidos, equipo }) {
    try { await document.fonts?.ready; } catch { /* sin fuentes */ }
    const W = 1080, H = 1350;
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const x = c.getContext('2d');
    const fondo = x.createLinearGradient(0, 0, 0, H);
    fondo.addColorStop(0, '#1b2130');
    fondo.addColorStop(1, '#0b0d12');
    x.fillStyle = fondo; x.fillRect(0, 0, W, H);
    // Franjas de cancha y rayos dorados
    x.save();
    x.globalAlpha = 0.07;
    for (let i = 0; i < 12; i += 2) { x.fillStyle = '#22c55e'; x.fillRect(0, 700 + i * 55, W, 55); }
    x.restore();
    x.save();
    x.translate(W / 2, 420);
    for (let i = 0; i < 24; i++) {
        x.rotate(Math.PI / 12);
        x.fillStyle = campeon ? 'rgba(250,204,21,.08)' : 'rgba(226,59,62,.06)';
        x.beginPath(); x.moveTo(0, 0); x.lineTo(900, -60); x.lineTo(900, 60); x.fill();
    }
    x.restore();
    const logo = await cargarImagen('/icons/logo.svg');
    if (logo) x.drawImage(logo, W / 2 - 80, 60, 160, 160);
    x.textAlign = 'center';
    x.fillStyle = '#fff';
    x.font = "italic 900 92px 'Barlow Condensed', Inter, sans-serif";
    x.fillText('COPA ', W / 2 - 110, 320);
    x.fillStyle = '#e23b3e';
    x.fillText('CANTERA', W / 2 + 120, 320);
    // Logro
    x.font = "italic 900 150px 'Barlow Condensed', Inter, sans-serif";
    const titulo = campeon ? '¡CAMPEÓN!' : ronda.toUpperCase();
    const grad = x.createLinearGradient(0, 360, 0, 520);
    grad.addColorStop(0, campeon ? '#fff7c2' : '#ffffff');
    grad.addColorStop(1, campeon ? '#f59e0b' : '#cbd5e1');
    x.fillStyle = grad;
    x.fillText(titulo, W / 2, 500);
    x.font = "600 40px Inter, sans-serif";
    x.fillStyle = '#b6bcc8';
    x.fillText(campeon ? 'Venció a las Leyendas' : 'Hasta aquí llegó', W / 2, 560);
    // Puntos
    x.font = "italic 900 130px 'Barlow Condensed', Inter, sans-serif";
    x.fillStyle = '#facc15';
    x.fillText(fmt(puntos), W / 2, 700);
    x.font = "700 36px Inter, sans-serif";
    x.fillStyle = '#b6bcc8';
    x.fillText('PUNTOS', W / 2, 750);
    // Partidos
    let y = 830;
    x.font = "700 38px Inter, sans-serif";
    for (const p of partidos) {
        x.fillStyle = 'rgba(255,255,255,.06)';
        x.fillRect(120, y - 46, W - 240, 64);
        x.textAlign = 'left';
        x.fillStyle = '#7b8394'; x.fillText(p.ronda, 150, y);
        x.fillStyle = '#fff'; x.fillText(p.rival, 420, y);
        x.textAlign = 'right';
        x.fillStyle = p.gano ? '#22c55e' : '#f87171';
        x.fillText(p.marcador.replace('-', ' – '), W - 150, y);
        y += 78;
    }
    // Equipo
    x.textAlign = 'center';
    x.font = "600 30px Inter, sans-serif";
    x.fillStyle = '#b6bcc8';
    x.fillText(equipo.slice(0, 120), W / 2, H - 120);
    x.font = "700 32px Inter, sans-serif";
    x.fillStyle = '#e23b3e';
    x.fillText('¿Me superas? cantera-indoor.web.app/juego', W / 2, H - 60);
    return new Promise((ok) => c.toBlob(ok, 'image/png'));
}

/**
 * Comparte con el menú del teléfono (imagen + texto). Si no se puede, descarga la imagen y copia
 * el texto. Regresa 'compartido' | 'descargado' | 'cancelado'.
 */
export async function compartirResultado(datos, url) {
    const texto = textoCompartir({ ...datos, url });
    const blob = await imagenResultado(datos);
    const archivo = blob ? new File([blob], 'copa-cantera.png', { type: 'image/png' }) : null;
    try {
        if (archivo && navigator.canShare?.({ files: [archivo] })) {
            await navigator.share({ files: [archivo], text: texto, title: 'Copa Cantera' });
            return 'compartido';
        }
        if (navigator.share && !archivo) {
            await navigator.share({ text: texto, title: 'Copa Cantera' });
            return 'compartido';
        }
    } catch (e) {
        if (e?.name === 'AbortError') return 'cancelado';
    }
    if (blob) {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = 'copa-cantera.png';
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    }
    try { await navigator.clipboard?.writeText(texto); } catch { /* sin portapapeles */ }
    return 'descargado';
}
