// Juego gacha: avatar de cada jugador. Sin arte propio se usa la imagen del modelo 3D del partido
// (avatar3d.js); mientras carga, o sin WebGL, se dibuja uno por defecto en SVG
// (muñequito con piel, peinado y color de pelo sacados de su id; el portero con otro uniforme).
// Para poner el arte de un jugador: agrega su id y la ruta de la imagen en AVATARES
// (p. ej. '/img/jugadores/abc123.webp'); idealmente PNG/WebP con fondo transparente, de cuerpo
// completo, vertical (3:5).

import { imagenAvatar3d } from './avatar3d.js';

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
        case 1: return capa('M37 37C35 31 35.5 25 37.5 21.5Q39 15.5 44.5 17.5Q45 10.5 51.5 11.5Q54.5 5.5 60.5 8.5Q66.5 5 69.5 11.5Q76 10 77.5 17Q83 16.5 82.5 22.5C84.5 27 84.5 32 83 37C78 29 70 26 60 26S42 29 37 37z')   // picos
            + `<path d="M50 15q5-3 10-2" stroke="${brillo}" stroke-width="1.8" fill="none" stroke-linecap="round"/>`;
        case 2: return capa('M36 41C33 16 46 7 60 7s27 9 24 34v13c-2-6-3-13-4-19-8-8-32-8-40 0-1 6-2 13-4 19z')           // con cinta
            + `<path d="M38 29c14-5 30-5 44 0l-1 5c-13-4-29-4-42 0z" fill="#f8fafc" ${T} stroke-width="1.2"/>`;
        case 3: return `<path d="M39 33C40 19 49 12 60 12s20 7 21 21c-5-6-11-8-21-8s-16 2-21 8z" fill="${c}" opacity=".85"/>`; // rapado
        case 4: return capa('M36.5 38A6 6 0 0 1 36 27A7 7 0 0 1 42 17.5A8 8 0 0 1 52 11A8.5 8.5 0 0 1 64 9.5A8 8 0 0 1 74 13.5A7.5 7.5 0 0 1 81 21A6.5 6.5 0 0 1 84 31A5.5 5.5 0 0 1 83.5 38C78 29 70 25.5 60 25.5S42 29 36.5 38z')   // rizos
            + `<path d="M44 20.5a5 5 0 0 1 6-3M57 14a5 5 0 0 1 7 0M70 17a5 5 0 0 1 5.5 4" stroke="${brillo}" stroke-width="1.8" fill="none" stroke-linecap="round"/>`
            + `<path d="M41 29c10-5.5 28-5.5 38 0" stroke="${sombra}" stroke-width="2.4" fill="none" stroke-linecap="round" opacity=".7"/>`;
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
// Cada brazo es [hombro, codo, mano].
const POSES = [
    [[[34, 81], [22, 100], [38, 115]], [[86, 81], [98, 100], [82, 115]]],
    [[[86, 81], [93, 102], [47, 100]], [[34, 81], [27, 101], [74, 96]]],
    [[[34, 81], [22, 100], [38, 115]], [[86, 81], [103, 66], [100, 44]]],
];

const f1 = (v) => Math.round(v * 10) / 10;

/** Forma alargada que se afina de `a` (ancho wa) a `b` (ancho wb), con las dos puntas redondas. */
function afinada(a, b, wa, wb) {
    const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L;
    const p = (q, w, s) => `${f1(q[0] + nx * w * s)} ${f1(q[1] + ny * w * s)}`;
    return `M${p(a, wa, 1)}L${p(b, wb, 1)}A${wb} ${wb} 0 0 0 ${p(b, wb, -1)}L${p(a, wa, -1)}A${wa} ${wa} 0 0 0 ${p(a, wa, 1)}z`;
}

/**
 * Dibuja piezas en dos pasadas: primero todas con contorno grueso y luego los rellenos encima.
 * Así las uniones (hombro, codo, muñeca, rodilla) no dejan rayas: el contorno queda solo por fuera.
 * Cada pieza es { d, fill } (un path) o { el, fill } (otro elemento con sus medidas).
 */
function dosPasadas(piezas, grosor = 3.6) {
    const pieza = (x, attrs) => x.d ? `<path d="${x.d}" ${attrs}/>` : `<${x.el} ${attrs}/>`;
    return piezas.map(x => pieza(x, `fill="${LINEA}" stroke="${LINEA}" stroke-width="${grosor}" stroke-linejoin="round"`)).join('')
        + piezas.map(x => pieza(x, `fill="${x.fill}"`)).join('');
}

const nxH = (a, b) => -(b[1] - a[1]) / (Math.hypot(b[0] - a[0], b[1] - a[1]) || 1);
const nyH = (a, b) => (b[0] - a[0]) / (Math.hypot(b[0] - a[0], b[1] - a[1]) || 1);

/** Línea curva del borde de la manga, de lado a lado en la punta `b`. */
function dobladillo(a, b, w, color) {
    const nx = nxH(a, b), ny = nyH(a, b), L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L;
    const p1 = [f1(b[0] + nx * w - ux * 1.2), f1(b[1] + ny * w - uy * 1.2)], p2 = [f1(b[0] - nx * w - ux * 1.2), f1(b[1] - ny * w - uy * 1.2)];
    return `<path d="M${p1[0]} ${p1[1]}Q${f1(b[0] + ux * 2.2)} ${f1(b[1] + uy * 2.2)} ${p2[0]} ${p2[1]}" stroke="${color}" stroke-width="1.8" fill="none" stroke-linecap="round"/>`;
}

function brazo([h, c, m], r, u, puno, portero) {
    const ang = Math.atan2(m[1] - c[1], m[0] - c[0]) * 180 / Math.PI;
    const manga = [h[0] + (c[0] - h[0]) * .55, h[1] + (c[1] - h[1]) * .55];
    const rx = portero ? 7.6 : 6.4, ry = portero ? 6.6 : 5.4;
    const mano = { el: `ellipse cx="${m[0]}" cy="${m[1]}" rx="${rx}" ry="${ry}" transform="rotate(${f1(ang)} ${m[0]} ${m[1]})"`, fill: puno };
    // Pulgar: un óvalo chico del lado de arriba de la mano
    const nx = -Math.sin(ang * Math.PI / 180), ny = Math.cos(ang * Math.PI / 180);
    const pul = [f1(m[0] - nx * ry * .8 - Math.cos(ang * Math.PI / 180) * 1.5), f1(m[1] - ny * ry * .8 - Math.sin(ang * Math.PI / 180) * 1.5)];
    const pulgar = { el: `ellipse cx="${pul[0]}" cy="${pul[1]}" rx="${portero ? 3.4 : 2.8}" ry="${portero ? 2.6 : 2.1}" transform="rotate(${f1(ang)} ${pul[0]} ${pul[1]})"`, fill: puno };
    const sombraPiel = tono(r.piel, -.16);
    return dosPasadas([
        { d: afinada(h, c, 6, 5), fill: r.piel },
        { d: afinada(c, m, 5, 4.3), fill: r.piel },
        pulgar, mano,
        { d: afinada(h, manga, 9.2, 7.6), fill: u.camisa },
    ]) + `<path d="${afinada(c, m, 1.6, 1.4)}" fill="${sombraPiel}" opacity=".5" transform="translate(${f1(nx * 2.2)} ${f1(ny * 2.2)})"/>
      ${dobladillo(h, manga, 7.6, tono(u.camisa, -.3))}
      <path d="${afinada(h, manga, 2, 1.6)}" fill="#fff" opacity=".22" transform="translate(${f1(-nxH(h, c) * 3.5)} ${f1(-nyH(h, c) * 3.5)})"/>
      <ellipse cx="${f1(m[0] + nx * 1.6)}" cy="${f1(m[1] + ny * 1.6)}" rx="${rx * .45}" ry="${ry * .35}" fill="#fff" opacity="${portero ? .5 : .18}" transform="rotate(${f1(ang)} ${f1(m[0] + nx * 1.6)} ${f1(m[1] + ny * 1.6)})"/>`;
}

/** Pierna con media y botín redondeado; `lado` -1 apunta la punta a la izquierda, 1 a la derecha. */
function pierna(cx, lado, r, u) {
    const x = (dx) => f1(cx + dx * lado * -1);   // dx positivo = hacia el talón
    const bota = `M${x(6)} 175C${x(7)} 181 ${x(7.5)} 186 ${x(5)} 190L${x(-10)} 190C${x(-15.5)} 190 ${x(-15)} 183.5 ${x(-9.5)} 183C${x(-6)} 182.5 ${x(-5.5)} 179 ${x(-6)} 175Z`;
    return dosPasadas([
        { d: afinada([cx, 136], [cx, 156], 6.6, 5.6), fill: r.piel },
        { d: afinada([cx, 152], [cx, 178], 6.9, 5.8), fill: u.media },
        { d: bota, fill: r.botas },
    ], 3.4) + `
      <path d="M${f1(cx - 6.4)} 157.5Q${cx} 159.5 ${f1(cx + 6.4)} 157.5" stroke="#fff" stroke-width="3" fill="none" opacity=".9"/>
      <path d="M${f1(cx + 2.6)} 153c1.2 8 1.2 16 .6 23" stroke="#000" stroke-width="2.6" fill="none" stroke-linecap="round" opacity=".13"/>
      <path d="M${x(4.5)} 189.2L${x(-10)} 189.2" stroke="${tono(r.botas, -.35)}" stroke-width="1.8" stroke-linecap="round"/>
      <path d="M${x(-2)} 184.5q${-3 * lado * -1} -1.6 ${-6 * lado * -1} -.4" stroke="#fff" stroke-width="1.4" fill="none" stroke-linecap="round" opacity=".45"/>`;
}

/**
 * Jugador de cuerpo completo: la imagen del mismo modelo 3D del partido (avatar3d.js) y, mientras
 * no está lista o sin WebGL, el dibujo SVG.
 */
export function figuraPorDefecto(id, opciones = {}) {
    const img = imagenAvatar3d(id, 'figura', !!opciones.portero, opciones.dorsal || '', opciones.apariencia || null, opciones.categoria || '');
    return img ? `<img class="gh-figura-img gh-3d" src="${img}" alt="" decoding="async">` : figuraSvg(id, opciones);
}

/** Jugador de cuerpo completo (SVG 120×200), estilo caricatura con contorno. `portero` cambia el uniforme y le pone guantes. */
export function figuraSvg(id, { portero = false, dorsal = '', apariencia = null } = {}) {
    const r = { ...rasgos(id), ...(apariencia?.piel ? { piel: apariencia.piel } : {}), ...(apariencia?.pelo ? { pelo: apariencia.pelo } : {}) }, u = portero ? UNIFORME.portero : UNIFORME.campo;
    const puno = portero ? '#f8fafc' : r.piel;
    const pose = POSES[hash(id, POSES.length, 5)];
    const camisa = 'M34 80C41 73.5 50 71 60 71S79 73.5 86 80C88.5 92 87 104 84.5 116Q60 120.5 35.5 116C33 104 31.5 92 34 80z';
    const short = 'M36.5 112.5Q60 117 83.5 112.5C85.5 121 86.5 130 86.5 139.5Q76 142 65.5 140L60 132.5 54.5 140Q44 142 33.5 139.5C33.5 130 34.5 121 36.5 112.5z';
    const numero = (x) => `<text x="${x}" y="134" text-anchor="middle" font-size="10" font-weight="900" font-style="italic" fill="#fff" font-family="system-ui, sans-serif">${dorsal}</text>`;
    return `<svg class="gh-figura-svg" viewBox="0 0 120 200" aria-hidden="true">
      <ellipse cx="60" cy="192" rx="34" ry="5.5" fill="#000" opacity=".3"/>
      ${pierna(48.5, -1, r, u)}${pierna(71.5, 1, r, u)}
      <path d="${short}" fill="${u.short}" stroke="${LINEA}" stroke-width="1.8" stroke-linejoin="round"/>
      <path d="M72 114.5c5-.6 9-1.2 11.5-2 2 8.5 3 17.5 3 27-3 .8-6.5 1.2-10 1.2 1-9 -1.5-18 -4.5-26.2z" fill="#000" opacity=".22"/>
      <path d="M40 117c6 1 11 1.4 16 1.4" stroke="#fff" stroke-width="1.6" fill="none" stroke-linecap="round" opacity=".18"/>
      ${numero(45)}${numero(76)}
      <path d="${camisa}" fill="${u.camisa}" stroke="${LINEA}" stroke-width="1.8" stroke-linejoin="round"/>
      <path d="M68 72.5c7.5 1 13.5 3.5 18 7.5 2.5 12 1 24-1.5 36-3.5.7-7.5 1.2-11.5 1.6 3.5-15 2-31-5-45.1z" fill="#000" opacity=".15"/>
      <path d="M39 83c4-3.6 8.5-5.4 13-6.2" stroke="#fff" stroke-width="2.4" opacity=".28" fill="none" stroke-linecap="round"/>
      <path d="M50.5 71.8Q60 84 69.5 71.8" fill="${tono(r.piel, -.18)}" stroke="${u.franja}" stroke-width="2.6" stroke-linejoin="round"/>
      <path d="M69 86h8v5.5c0 3-2 5-4 5.8-2-.8-4-2.8-4-5.8z" fill="${u.franja}" ${T} stroke-width="1"/>
      <path d="M71.5 89h3v3h-3z" fill="${u.camisa}"/>
      ${pose.map(b => brazo(b, r, u, puno, portero)).join('')}
      ${cabeza(r)}
    </svg>`;
}

/**
 * Busto para avatares redondos: el del modelo 3D del partido y, mientras no está, el SVG.
 * `opciones.apariencia` = lo que la cuenta eligió para su avatar (Perfil → Avatar).
 */
export function bustoPorDefecto(id, opciones = {}) {
    const img = imagenAvatar3d(id, 'busto', !!opciones.portero, '', opciones.apariencia || null, opciones.categoria || '');
    return img ? `<img class="gh-busto-img gh-3d" src="${img}" alt="" decoding="async">` : bustoSvg(id, opciones);
}

/** Busto SVG (cabeza y hombros). */
export function bustoSvg(id, { portero = false, apariencia = null } = {}) {
    const r = { ...rasgos(id), ...(apariencia?.piel ? { piel: apariencia.piel } : {}), ...(apariencia?.pelo ? { pelo: apariencia.pelo } : {}) }, u = portero ? UNIFORME.portero : UNIFORME.campo;
    return `<svg class="gh-busto-svg" viewBox="22 4 76 76" aria-hidden="true">
      <path d="M24 82c2-8 14-12 36-12s34 4 36 12z" fill="${u.camisa}" ${T} stroke-width="1.8"/>
      <path d="M51 71.5l9 9 9-9" fill="${tono(r.piel, -.18)}" stroke="${u.franja}" stroke-width="2.6" stroke-linejoin="round"/>
      ${cabeza(r)}
    </svg>`;
}

/** Un MVP de evento siempre se ve con el uniforme de su categoría, aunque no se pase en las opciones. */
const conCategoria = (base, o) => (o.categoria || !base?.mvp ? o : { ...o, categoria: base.mvp.categoria });

/** Figura de cuerpo completo: su arte si lo tiene, si no el muñequito. */
export function figuraJugador(base, opciones = {}) {
    const url = AVATARES[base?.id] || base?.avatar;
    if (url) return `<img class="gh-figura-img" src="${encodeURI(url)}" alt="" loading="lazy" decoding="async">`;
    return figuraPorDefecto(base?.id || 'x', conCategoria(base, opciones));
}

/** Avatar redondo (busto): su arte si lo tiene, si no el busto por defecto. */
export function bustoJugador(base, opciones = {}) {
    const url = AVATARES[base?.id] || base?.avatar;
    if (url) return `<img class="gh-busto-img" src="${encodeURI(url)}" alt="" loading="lazy" decoding="async">`;
    return bustoPorDefecto(base?.id || 'x', conCategoria(base, opciones));
}

/** Busto de una cuenta (la tuya o la de otro en rankings, arena y club) con la apariencia que eligió. */
export const bustoCuenta = (uid, apariencia = null) => bustoPorDefecto(uid || 'yo', { apariencia });
/** Cuerpo completo de una cuenta con su apariencia (Perfil y ajustes). */
export const figuraCuenta = (uid, apariencia = null) => figuraPorDefecto(uid || 'yo', { apariencia });
