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
    return {
        piel: PIELES[hash(id, PIELES.length, 1)], pelo: PELOS[hash(id, PELOS.length, 2)], peinado: hash(id, 6, 3),
        barba: hash(id, 6, 4) === 0, botas: hash(id, 3, 6) === 0 ? '#111827' : '#f8fafc',
    };
}

const LINEA = '#0b1324';   // contorno de caricatura, el mismo en figura y busto
const T = `stroke="${LINEA}" stroke-linejoin="round" stroke-linecap="round"`;

/** Mezcla un color #rrggbb con negro (f < 0) o blanco (f > 0) para sombras y brillos. */
function tono(hex, f) {
    const n = parseInt(hex.slice(1), 16), c = [n >> 16, (n >> 8) & 255, n & 255];
    const m = c.map(v => Math.round(f < 0 ? v * (1 + f) : v + (255 - v) * f));
    return `#${m.map(v => v.toString(16).padStart(2, '0')).join('')}`;
}

// Peinados en las coordenadas de la cabeza (cara de x 38 a 82, frente en y 14)
function pelo(r) {
    const c = r.pelo, sombra = tono(c, -.35), brillo = tono(c, .25);
    const capa = (d) => `<path d="${d}" fill="${c}" ${T} stroke-width="1.6"/>`;
    switch (r.peinado) {
        case 0: return capa('M37 37C34 18 46 8 60 8s26 10 23 29c-3-8-9-12-17-11-6-3-14 1-20 0-4 2-7 5-9 11z')            // corto
            + `<path d="M48 13c6-3 16-3 22 1" stroke="${brillo}" stroke-width="2" fill="none" stroke-linecap="round"/>`;
        case 1: return capa('M37 37l-2-15 7 2 1-13 7 6 5-11 6 9 7-9 3 10 8-4-1 10 6 1-1 14c-5-8-13-11-23-10-10-1-18 2-23 10z'); // picos
        case 2: return capa('M36 41C33 16 46 7 60 7s27 9 24 34v13c-2-6-3-13-4-19-8-8-32-8-40 0-1 6-2 13-4 19z')           // con cinta
            + `<path d="M38 29c14-5 30-5 44 0l-1 5c-13-4-29-4-42 0z" fill="#f8fafc" ${T} stroke-width="1.2"/>`;
        case 3: return `<path d="M39 33C40 19 49 12 60 12s20 7 21 21c-5-6-11-8-21-8s-16 2-21 8z" fill="${c}" opacity=".85"/>`; // rapado
        case 4: return [[44, 22, 8], [52, 15, 8], [61, 12, 8.5], [70, 15, 8], [77, 22, 8], [39.5, 31, 5.5], [80.5, 31, 5.5]]  // rizos
            .map(([x, y, rr]) => `<circle cx="${x}" cy="${y}" r="${rr}" fill="${c}" ${T} stroke-width="1.4"/>`).join('')
            + `<path d="M41 27c10-6 28-6 38 0" stroke="${sombra}" stroke-width="3" fill="none"/>`;
        default: return capa('M37 37C33 22 42 10 56 9c8-6 22-4 26 7 4 6 3 14 1 21-3-8-11-14-21-12-8-2-18 4-25 12z')       // copete
            + `<path d="M58 12c7-3 15-2 20 4" stroke="${brillo}" stroke-width="2.2" fill="none" stroke-linecap="round"/>`;
    }
}

/** Cabeza con cuello (coordenadas 0..120). */
function cabeza(r) {
    const sombra = tono(r.piel, -.18);
    return `
      <path d="M52 58h16v16c-3 3-13 3-16 0z" fill="${sombra}" ${T} stroke-width="1.6"/>
      <ellipse cx="37.5" cy="43" rx="4.5" ry="6.5" fill="${r.piel}" ${T} stroke-width="1.6"/><ellipse cx="82.5" cy="43" rx="4.5" ry="6.5" fill="${r.piel}" ${T} stroke-width="1.6"/>
      <path d="M38.5 37C38.5 21 48 13 60 13s21.5 8 21.5 24c0 17-9 30-21.5 30S38.5 54 38.5 37z" fill="${r.piel}" ${T} stroke-width="1.8"/>
      <path d="M71 18c6 4 10.5 10 10.5 19 0 14-6.5 25-15 28.5 5-6 8-15 8-25 0-9-1.5-16-3.5-22.5z" fill="${sombra}" opacity=".55"/>
      ${pelo(r)}
      ${r.barba ? `<path d="M39.5 42c1 15 9 25 20.5 25s19.5-10 20.5-25c-2 7-6 11-11 11-3-2-16-2-19 0-5 0-9-4-11-11z" fill="${r.pelo}" ${T} stroke-width="1.2"/>` : ''}
      <path d="M44 33.5q6.5-4.5 13 0M63 33.5q6.5-4.5 13 0" stroke="${tono(r.pelo, -.2)}" stroke-width="3.2" fill="none" stroke-linecap="round"/>
      <ellipse cx="51" cy="41.5" rx="5" ry="5.6" fill="#fff" ${T} stroke-width="1.2"/><ellipse cx="69" cy="41.5" rx="5" ry="5.6" fill="#fff" ${T} stroke-width="1.2"/>
      <circle cx="51.8" cy="42.2" r="3.3" fill="#4a2c17"/><circle cx="68.2" cy="42.2" r="3.3" fill="#4a2c17"/>
      <circle cx="51.8" cy="42.4" r="1.8" fill="#0b0b0b"/><circle cx="68.2" cy="42.4" r="1.8" fill="#0b0b0b"/>
      <circle cx="52.9" cy="41" r="1.1" fill="#fff"/><circle cx="69.3" cy="41" r="1.1" fill="#fff"/>
      <path d="M60 45c-1.5 3.5-2.5 6 0 7 1.5.5 3 0 3.5-1" stroke="${tono(r.piel, -.4)}" stroke-width="1.5" fill="none" stroke-linecap="round"/>
      <ellipse cx="45" cy="51" rx="3.6" ry="2.2" fill="#f87171" opacity=".22"/><ellipse cx="75" cy="51" rx="3.6" ry="2.2" fill="#f87171" opacity=".22"/>
      <path d="M51.5 55.5q8.5 8 17 0q-8.5 3.4-17 0z" fill="#7f1d1d" ${T} stroke-width="1.3"/>
      <path d="M53.3 56.4q6.7 2 13.4 0l-.8 1.6q-5.9 1.4-11.8 0z" fill="#fff"/>`;
}

// Poses de pie (fija por jugador): manos en la cintura, brazos cruzados o puño arriba.
// Cada brazo es [hombro, codo, mano]: manga, brazo y antebrazo con contorno, y el puño.
const POSES = [
    [[[34, 80], [21, 101], [39, 117]], [[86, 80], [99, 101], [81, 117]]],
    [[[86, 80], [92, 103], [45, 101]], [[34, 80], [28, 101], [76, 97]]],
    [[[34, 80], [21, 101], [39, 117]], [[86, 80], [104, 66], [101, 42]]],
];

function brazo([h, c, m], r, u, puno) {
    const d = `M${h[0]} ${h[1]}L${c[0]} ${c[1]}L${m[0]} ${m[1]}`;
    const manga = [h[0] + (c[0] - h[0]) * .6, h[1] + (c[1] - h[1]) * .6];
    return `<path d="${d}" stroke="${LINEA}" stroke-width="14" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="${d}" stroke="${r.piel}" stroke-width="10.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M${h[0]} ${h[1]}L${manga[0]} ${manga[1]}" stroke="${LINEA}" stroke-width="18" stroke-linecap="round"/>
      <path d="M${h[0]} ${h[1]}L${manga[0]} ${manga[1]}" stroke="${u.camisa}" stroke-width="14.6" stroke-linecap="round"/>
      <circle cx="${m[0]}" cy="${m[1]}" r="7" fill="${puno}" ${T} stroke-width="1.8"/>
      <path d="M${m[0] - 3.5} ${m[1] - 1.5}h7M${m[0] - 3.5} ${m[1] + 1.5}h7" stroke="${tono(puno, -.3)}" stroke-width="1"/>`;
}

/** Jugador de cuerpo completo (SVG 120×200), estilo caricatura con contorno. `portero` cambia el uniforme y le pone guantes. */
export function figuraPorDefecto(id, { portero = false, dorsal = '' } = {}) {
    const r = rasgos(id), u = portero ? UNIFORME.portero : UNIFORME.campo;
    const puno = portero ? '#f8fafc' : r.piel;
    const pose = POSES[hash(id, POSES.length, 5)];
    const pierna = (x, lado) => `
      <path d="M${x} 138h14l-1 14h-12z" fill="${r.piel}" ${T} stroke-width="1.6"/>
      <path d="M${x + .5} 150h13l-.6 31h-11.8z" fill="${u.media}" ${T} stroke-width="1.6"/>
      <path d="M${x + .8} 155h12.4v3.4h-12.4z" fill="#fff" opacity=".9"/>
      <path d="M${x + 9.5} 151v29" stroke="#000" stroke-width="2.4" opacity=".14"/>
      ${lado < 0
        ? `<path d="M${x + 13} 179v7c0 3-1.5 5-4.5 5H${x - 6}c-3.5 0-4.5-4.5-1-6l5.5-2.5V179z" fill="${r.botas}" ${T} stroke-width="1.6"/>`
        : `<path d="M${x + 1} 179v7c0 3 1.5 5 4.5 5H${x + 20}c3.5 0 4.5-4.5 1-6l-5.5-2.5V179z" fill="${r.botas}" ${T} stroke-width="1.6"/>`}`;
    return `<svg class="gh-figura-svg" viewBox="0 0 120 200" aria-hidden="true">
      <ellipse cx="60" cy="193" rx="34" ry="5.5" fill="#000" opacity=".35"/>
      ${pierna(42, -1)}${pierna(64, 1)}
      <path d="M37 114h46l3 26H64.5L60 134l-4.5 6H34z" fill="${u.short}" ${T} stroke-width="1.8"/>
      <path d="M71 114h12l3 26h-7z" fill="#000" opacity=".22"/>
      <text x="45" y="134" text-anchor="middle" font-size="10" font-weight="900" font-style="italic" fill="#fff" font-family="system-ui, sans-serif">${dorsal}</text>
      <text x="76" y="134" text-anchor="middle" font-size="10" font-weight="900" font-style="italic" fill="#fff" font-family="system-ui, sans-serif">${dorsal}</text>
      <path d="M33 79c8-6 17-8 27-8s19 2 27 8l-3 37H36z" fill="${u.camisa}" ${T} stroke-width="1.8"/>
      <path d="M68 72c8 1 14 3 19 7l-3 37H73c2-14 0-30-5-44z" fill="#000" opacity=".16"/>
      <path d="M38 82c4-3 8-4.5 12-5" stroke="#fff" stroke-width="2" opacity=".25" fill="none" stroke-linecap="round"/>
      <path d="M51 71.5l9 10 9-10" fill="${tono(r.piel, -.18)}" stroke="${u.franja}" stroke-width="2.6" stroke-linejoin="round"/>
      <path d="M69 86h8v5.5c0 3-2 5-4 5.8-2-.8-4-2.8-4-5.8z" fill="${u.franja}" ${T} stroke-width="1"/>
      <path d="M71.5 89h3v3h-3z" fill="${u.camisa}"/>
      ${pose.map(b => brazo(b, r, u, puno)).join('')}
      ${cabeza(r)}
    </svg>`;
}

/** Busto (cabeza y hombros) para avatares redondos. */
export function bustoPorDefecto(id, { portero = false } = {}) {
    const r = rasgos(id), u = portero ? UNIFORME.portero : UNIFORME.campo;
    return `<svg class="gh-busto-svg" viewBox="22 4 76 76" aria-hidden="true">
      <path d="M24 82c2-8 14-12 36-12s34 4 36 12z" fill="${u.camisa}" ${T} stroke-width="1.8"/>
      <path d="M51 71.5l9 9 9-9" fill="${tono(r.piel, -.18)}" stroke="${u.franja}" stroke-width="2.6" stroke-linejoin="round"/>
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
