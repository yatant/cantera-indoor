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

function cabeza(r) {
    return `
      <ellipse cx="30" cy="25" rx="12.5" ry="13" fill="${r.piel}"/>
      <ellipse cx="17.6" cy="26" rx="2" ry="3" fill="${r.piel}"/><ellipse cx="42.4" cy="26" rx="2" ry="3" fill="${r.piel}"/>
      ${pelo(r)}
      <ellipse cx="25.5" cy="27" rx="1.6" ry="2.1" fill="#111"/><ellipse cx="34.5" cy="27" rx="1.6" ry="2.1" fill="#111"/>
      <circle cx="26" cy="26.3" r=".55" fill="#fff"/><circle cx="35" cy="26.3" r=".55" fill="#fff"/>
      <path d="M23 23.2l4.5-.8M37 23.2l-4.5-.8" stroke="${r.pelo}" stroke-width="1.3" stroke-linecap="round"/>
      ${r.barba ? `<path d="M20 30c2 7 6 9 10 9s8-2 10-9c-3 3-6 4-10 4s-7-1-10-4z" fill="${r.pelo}" opacity=".85"/>` : ''}
      <path d="M27 32.5c2 1.4 4 1.4 6 0" stroke="#7c2d12" stroke-width="1.2" fill="none" stroke-linecap="round"/>`;
}

/** Muñequito de cuerpo completo (SVG). `portero` cambia el uniforme y le pone guantes. */
export function figuraPorDefecto(id, { portero = false, dorsal = '' } = {}) {
    const r = rasgos(id), u = portero ? UNIFORME.portero : UNIFORME.campo;
    const guante = portero ? '#f8fafc' : r.piel;
    return `<svg class="gh-figura-svg" viewBox="0 0 60 100" aria-hidden="true">
      <ellipse cx="30" cy="96" rx="15" ry="3.2" fill="#000" opacity=".35"/>
      <rect x="21.5" y="70" width="7" height="20" rx="3" fill="${u.media}"/><rect x="31.5" y="70" width="7" height="20" rx="3" fill="${u.media}"/>
      <path d="M19 89h11v5H17.5c-1 0-1.4-1-.8-1.8z M30 89h11l2.3 3.2c.6.8.2 1.8-.8 1.8H30z" fill="#0f172a"/>
      <path d="M19 60h22l1.5 13h-10l-2.5-4-2.5 4h-10z" fill="${u.short}"/>
      <path d="M17 41c3-3 8-4 13-4s10 1 13 4l1 21H16z" fill="${u.camisa}"/>
      <path d="M27 37.5h6l-3 5z" fill="${r.piel}"/>
      <path d="M17 50h26v3H17z" fill="${u.franja}" opacity=".9"/>
      <text x="30" y="61" text-anchor="middle" font-size="8" font-weight="900" fill="${u.franja}" font-family="system-ui, sans-serif">${dorsal}</text>
      <path d="M17 41l-6 15 4.5 2 5-11z M43 41l6 15-4.5 2-5-11z" fill="${u.camisa}"/>
      <circle cx="12.5" cy="58.5" r="3.4" fill="${guante}"/><circle cx="47.5" cy="58.5" r="3.4" fill="${guante}"/>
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
