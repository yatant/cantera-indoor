// Juego gacha: avatar de cada jugador. Mientras no tenga arte propio se dibuja uno por defecto en SVG
// (muñequito con piel, peinado y color de pelo sacados de su id; el portero con otro uniforme).
// Para poner el arte de un jugador: agrega su id y la ruta de la imagen en AVATARES
// (p. ej. '/img/jugadores/abc123.webp'); idealmente PNG/WebP con fondo transparente, de cuerpo
// completo, vertical (3:5).

/** Arte propio por id de jugador (vacío por ahora). */
export const AVATARES = {};

const PIELES = ['#f7d7b5', '#eec39a', '#d9a066', '#b97a4a', '#8d5a3b', '#6b4329'];
const PELOS = ['#1f1611', '#3b2416', '#6b3f1f', '#a4642d', '#d9b26b', '#121212', '#5b5b5b'];
const UNIFORME = { campo: { camisa: '#dc2626', franja: '#ffffff', short: '#111827', media: '#dc2626' }, portero: { camisa: '#facc15', franja: '#111827', short: '#111827', media: '#facc15' } };

/** Número estable 0..n-1 a partir de un texto. */
function hash(texto, n, sal = 0) {
    let h = 2166136261 ^ sal;
    for (const c of String(texto)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); }
    return Math.abs(h) % n;
}

/** Rasgos del muñequito por defecto (siempre los mismos para el mismo id). */
export function rasgos(id) {
    return { piel: PIELES[hash(id, PIELES.length, 1)], pelo: PELOS[hash(id, PELOS.length, 2)], peinado: hash(id, 5, 3), barba: hash(id, 6, 4) === 0 };
}

function pelo(r) {
    const c = r.pelo;
    switch (r.peinado) {
        case 0: return `<path d="M17 21c0-9 6-14 13-14s13 5 13 14c-3-4-7-6-13-6s-10 2-13 6z" fill="${c}"/>`;                       // corto
        case 1: return `<path d="M16 23c-1-11 5-17 14-17s15 6 14 17l-3-6-4 3-3-5-4 4-4-4-3 5-4-3z" fill="${c}"/>`;                 // picos
        case 2: return `<path d="M16 24c-2-12 5-18 14-18s16 6 14 18c-2-6-6-9-14-9s-12 3-14 9z" fill="${c}"/><path d="M15 22c-1 6 0 10 2 12l1-10z M45 22c1 6 0 10-2 12l-1-10z" fill="${c}"/>`; // largo
        case 3: return `<path d="M22 12c2-5 14-5 16 0l-3 4h-10z" fill="${c}"/>`;                                                     // casi rapado
        default: return `<circle cx="30" cy="15" r="11" fill="${c}"/><circle cx="21" cy="19" r="6" fill="${c}"/><circle cx="39" cy="19" r="6" fill="${c}"/>`; // rizos
    }
}

const LINEA = '#0b1324';   // contorno de caricatura, el mismo en figura y busto

function cabeza(r) {
    return `
      <ellipse cx="17.6" cy="26" rx="2.2" ry="3.1" fill="${r.piel}" stroke="${LINEA}" stroke-width=".9"/><ellipse cx="42.4" cy="26" rx="2.2" ry="3.1" fill="${r.piel}" stroke="${LINEA}" stroke-width=".9"/>
      <ellipse cx="30" cy="25" rx="12.5" ry="13" fill="${r.piel}" stroke="${LINEA}" stroke-width="1.1"/>
      <path d="M36 14.5c4 2.5 6.5 6.5 6.5 10.5s-2.5 9-7 11.5c2.5-3 3.6-6.6 3.6-10.5S38 17 36 14.5z" fill="#000" opacity=".1"/>
      ${pelo(r)}
      <ellipse cx="25.3" cy="27" rx="2.3" ry="2.7" fill="#fff"/><ellipse cx="34.7" cy="27" rx="2.3" ry="2.7" fill="#fff"/>
      <ellipse cx="25.7" cy="27.4" rx="1.5" ry="1.9" fill="#111"/><ellipse cx="34.3" cy="27.4" rx="1.5" ry="1.9" fill="#111"/>
      <circle cx="26.2" cy="26.6" r=".6" fill="#fff"/><circle cx="34.8" cy="26.6" r=".6" fill="#fff"/>
      <path d="M22.4 23.1l4.8-1M37.6 23.1l-4.8-1" stroke="${r.pelo}" stroke-width="1.6" stroke-linecap="round"/>
      ${r.barba ? `<path d="M20 30c2 7 6 9 10 9s8-2 10-9c-3 3-6 4-10 4s-7-1-10-4z" fill="${r.pelo}" opacity=".85"/>` : ''}
      <path d="M26.6 32.2c2.2 1.9 4.6 1.9 6.8 0" stroke="#7c2d12" stroke-width="1.3" fill="none" stroke-linecap="round"/>`;
}

// Poses de pie (fija por jugador): manos en la cintura, brazos cruzados o puño arriba.
// Cada brazo es [hombro, codo, mano]; se dibuja con trazos redondos (contorno, piel, manga y mano).
const POSES = [
    [[[18.5, 42], [12, 50.5], [17, 57.5]], [[41.5, 42], [48, 50.5], [43, 57.5]]],
    [[[41.5, 42], [45, 50], [24, 51.5]], [[18.5, 42], [15, 50], [36, 49.5]]],
    [[[18.5, 42], [12, 50.5], [17, 57.5]], [[41.5, 42], [47.5, 37], [46, 29]]],
];

function brazo([h, c, m], piel, manga, mano) {
    const d = `M${h[0]} ${h[1]}L${c[0]} ${c[1]}L${m[0]} ${m[1]}`;
    const medio = [h[0] + (c[0] - h[0]) * .5, h[1] + (c[1] - h[1]) * .5];
    return `<path d="${d}" stroke="${LINEA}" stroke-width="6.8" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="${d}" stroke="${piel}" stroke-width="4.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M${h[0]} ${h[1]}L${medio[0]} ${medio[1]}" stroke="${manga}" stroke-width="5.6" stroke-linecap="round"/>
      <circle cx="${m[0]}" cy="${m[1]}" r="3" fill="${mano}" stroke="${LINEA}" stroke-width="1"/>`;
}

/** Muñequito de cuerpo completo (SVG), estilo caricatura con contorno. `portero` cambia el uniforme y le pone guantes. */
export function figuraPorDefecto(id, { portero = false, dorsal = '' } = {}) {
    const r = rasgos(id), u = portero ? UNIFORME.portero : UNIFORME.campo;
    const guante = portero ? '#f8fafc' : r.piel;
    const pose = POSES[hash(id, POSES.length, 5)];
    const pierna = (x) => `<rect x="${x}" y="66" width="6" height="9" fill="${r.piel}" stroke="${LINEA}" stroke-width="1"/>
      <rect x="${x - .5}" y="73" width="7" height="15" rx="2.5" fill="${u.media}" stroke="${LINEA}" stroke-width="1"/>
      <rect x="${x - .5}" y="76" width="7" height="1.6" fill="#fff" opacity=".9"/>`;
    return `<svg class="gh-figura-svg" viewBox="0 0 60 100" aria-hidden="true">
      <ellipse cx="30" cy="95.5" rx="16" ry="3.2" fill="#000" opacity=".35"/>
      ${pierna(22)}${pierna(32)}
      <path d="M18.5 86.5h10v4.6c0 1.2-.8 2-2 2h-9.6c-1.5 0-2.1-1.7-1-2.7z" fill="#f8fafc" stroke="${LINEA}" stroke-width="1" stroke-linejoin="round"/>
      <path d="M31.5 86.5h10l2.6 3.9c1.1 1-.4 2.7-1.9 2.7h-8.7c-1.2 0-2-.8-2-2z" fill="#f8fafc" stroke="${LINEA}" stroke-width="1" stroke-linejoin="round"/>
      <path d="M16.5 91.4h12M31.5 91.4h12" stroke="#94a3b8" stroke-width="1"/>
      <path d="M18.5 58h23l1.8 12.5h-10.3l-3-4-3 4H16.7z" fill="${u.short}" stroke="${LINEA}" stroke-width="1.1" stroke-linejoin="round"/>
      <text x="23" y="68.4" text-anchor="middle" font-size="5.6" font-weight="900" font-style="italic" fill="#fff" font-family="system-ui, sans-serif">${dorsal}</text>
      <path d="M17 40.5c3.5-3 8-4 13-4s9.5 1 13 4l.8 19.5H16.2z" fill="${u.camisa}" stroke="${LINEA}" stroke-width="1.1" stroke-linejoin="round"/>
      <path d="M33.5 37c4 .6 7.2 1.7 9.5 3.5l.8 19.5H37z" fill="#000" opacity=".14"/>
      <path d="M26 37.2l4 4.6 4-4.6" fill="${r.piel}" stroke="${u.franja}" stroke-width="1.4" stroke-linejoin="round"/>
      <path d="M35 44h4.4v3.2c0 1.7-1.1 2.8-2.2 3.2-1.1-.4-2.2-1.5-2.2-3.2z" fill="${u.franja}" stroke="${LINEA}" stroke-width=".6"/>
      <text x="30" y="56" text-anchor="middle" font-size="7.5" font-weight="900" fill="${u.franja}" opacity=".9" font-family="system-ui, sans-serif">${dorsal}</text>
      ${pose.map(b => brazo(b, r.piel, u.camisa, guante)).join('')}
      ${cabeza(r)}
    </svg>`;
}

/** Busto (cabeza y hombros) para avatares redondos. */
export function bustoPorDefecto(id, { portero = false } = {}) {
    const r = rasgos(id), u = portero ? UNIFORME.portero : UNIFORME.campo;
    return `<svg class="gh-busto-svg" viewBox="6 4 48 48" aria-hidden="true">
      <path d="M10 52c1-9 8-14 20-14s19 5 20 14z" fill="${u.camisa}"/><path d="M27 38h6l-3 5z" fill="${r.piel}"/>
      ${cabeza(r)}
    </svg>`;
}

/** Figura de cuerpo completo: su arte si lo tiene, si no el muñequito. */
export function figuraJugador(base, opciones = {}) {
    const url = AVATARES[base?.id] || base?.avatar;
    if (url) return `<img class="gh-figura-img" src="${encodeURI(url)}" alt="" loading="lazy" decoding="async">`;
    return figuraPorDefecto(base?.id || 'x', opciones);
}

/** Avatar redondo (busto): su arte si lo tiene, si no el busto por defecto. */
export function bustoJugador(base, opciones = {}) {
    const url = AVATARES[base?.id] || base?.avatar;
    if (url) return `<img class="gh-busto-img" src="${encodeURI(url)}" alt="" loading="lazy" decoding="async">`;
    return bustoPorDefecto(base?.id || 'x', opciones);
}
