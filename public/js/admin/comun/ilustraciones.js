// Panel web: ilustraciones en lugar de iconos sólidos (inicio de sesión, «Sin acceso», editor vacío de Torneos).
// Espejo de la app: ui/components/Ilustraciones.kt dibuja las mismas figuras con las mismas coordenadas.
// Los colores salen de las variables del tema (--primary, --gold, --win, --local, --visitor, --acento),
// así que se ven bien en claro y en oscuro. Se usan con <ilustracion nombre="cancha|candado|trofeo">.

let n = 0;

/** Confeti de adorno: [x, y, forma, variable de color, tamaño, giro]. Mismas piezas en Ilustraciones.kt. */
function confeti(piezas) {
    return piezas.map(([x, y, forma, color, t, giro = 0]) => forma === 'c'
        ? `<circle class="ilu-flota" cx="${x}" cy="${y}" r="${t}" style="fill:var(${color})"/>`
        : `<rect class="ilu-flota" x="${x - t / 2}" y="${y - t / 2}" width="${t}" height="${t}" rx="1.5" transform="rotate(${giro} ${x} ${y})" style="fill:var(${color})"/>`).join('');
}

const DIBUJOS = {
    /** Cancha vista desde arriba con el balón en movimiento. viewBox 320 × 190. */
    cancha: (id) => `
<svg viewBox="0 0 320 190" class="ilu ilu-cancha" aria-hidden="true">
  <defs>
    <linearGradient id="${id}p" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#22c55e"/><stop offset="1" stop-color="#15803d"/></linearGradient>
  </defs>
  <ellipse cx="160" cy="178" rx="130" ry="9" fill="#000" opacity=".14"/>
  <rect x="30" y="30" width="260" height="140" rx="18" fill="url(#${id}p)"/>
  ${[0, 2, 4, 6, 8].map(i => `<rect x="${30 + i * 26}" y="30" width="26" height="140" fill="#fff" opacity=".06"/>`).join('')}
  <g fill="none" stroke="#fff" stroke-opacity=".85" stroke-width="2.5">
    <rect x="44" y="44" width="232" height="112" rx="6"/><line x1="160" y1="44" x2="160" y2="156"/>
    <circle cx="160" cy="100" r="20"/><rect x="44" y="76" width="22" height="48"/><rect x="254" y="76" width="22" height="48"/>
  </g>
  <g class="ilu-balon">
    <g stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".7"><line x1="160" y1="78" x2="182" y2="78"/><line x1="166" y1="88" x2="184" y2="88"/></g>
    <circle cx="205" cy="82" r="13" fill="#fff"/>
    <path d="M205 76 l5.7 4.1 -2.2 6.7 h-7 l-2.2 -6.7 z" fill="#171717"/>
    <circle cx="205" cy="82" r="13" fill="none" stroke="#171717" stroke-opacity=".25" stroke-width="1.5"/>
  </g>
  ${confeti([[22, 26, 'c', '--primary', 5], [298, 22, 'r', '--gold', 9, 20], [306, 150, 'c', '--local', 4], [14, 140, 'r', '--visitor', 8, -15], [250, 14, 'c', '--win', 3]])}
</svg>`,

    /** Escudo oscuro con candado rojo. viewBox 200 × 190. */
    candado: (id) => `
<svg viewBox="0 0 200 190" class="ilu ilu-candado" aria-hidden="true">
  <defs>
    <linearGradient id="${id}e" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#52525b"/><stop offset="1" stop-color="#18181b"/></linearGradient>
  </defs>
  <circle cx="100" cy="92" r="70" style="fill:var(--live)" opacity=".12"/>
  <ellipse cx="100" cy="178" rx="46" ry="7" fill="#000" opacity=".14"/>
  <path d="M100 22 L156 40 V92 C156 130 130 156 100 168 C70 156 44 130 44 92 V40 Z" fill="url(#${id}e)"/>
  <path d="M100 34 L146 49 V92 C146 124 125 146 100 156 C75 146 54 124 54 92 V49 Z" fill="none" stroke="#fff" stroke-opacity=".14" stroke-width="2"/>
  <path d="M84 92 V80 C84 70 91 63 100 63 C109 63 116 70 116 80 V92" fill="none" stroke="#e5e7eb" stroke-width="7" stroke-linecap="round"/>
  <rect x="76" y="90" width="48" height="38" rx="8" style="fill:var(--primary)"/>
  <circle cx="100" cy="105" r="5" fill="#fff"/><rect x="98" y="107" width="4" height="12" rx="2" fill="#fff"/>
  ${confeti([[34, 40, 'c', '--gold', 4], [168, 36, 'r', '--primary', 8, 25], [170, 140, 'c', '--local', 4], [28, 128, 'r', '--visitor', 7, -20]])}
</svg>`,

    /** Copa dorada con estrella. El halo toma el acento de la sección. viewBox 200 × 190. */
    trofeo: (id) => `
<svg viewBox="0 0 200 190" class="ilu ilu-trofeo" aria-hidden="true">
  <defs>
    <linearGradient id="${id}o" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fde68a"/><stop offset=".5" stop-color="#f59e0b"/><stop offset="1" stop-color="#b45309"/></linearGradient>
  </defs>
  <circle cx="100" cy="88" r="70" style="fill:var(--acento, var(--gold))" opacity=".14"/>
  <circle class="ilu-gira" cx="100" cy="88" r="82" fill="none" style="stroke:var(--acento, var(--gold))" stroke-opacity=".35" stroke-width="2" stroke-dasharray="4 8"/>
  <ellipse cx="100" cy="176" rx="50" ry="7" fill="#000" opacity=".14"/>
  <path d="M60 52 C36 52 36 90 66 94 M140 52 C164 52 164 90 134 94" fill="none" stroke="#f59e0b" stroke-width="9" stroke-linecap="round"/>
  <rect x="92" y="120" width="16" height="32" fill="#d97706"/>
  <rect x="64" y="150" width="72" height="18" rx="4" fill="#78350f"/><rect x="80" y="155" width="40" height="8" rx="2" fill="#fbbf24"/>
  <path d="M58 40 H142 V70 C142 100 124 122 100 122 C76 122 58 100 58 70 Z" fill="url(#${id}o)"/>
  <path d="M72 50 V70 C72 86 79 98 87 104" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="6" stroke-linecap="round"/>
  <path d="M100 64 l4.1 8.4 9.2 1.3 -6.7 6.5 1.6 9.2 -8.2 -4.3 -8.2 4.3 1.6 -9.2 -6.7 -6.5 9.2 -1.3 z" fill="#fff" opacity=".92"/>
  ${confeti([[30, 40, 'c', '--primary', 5], [164, 30, 'r', '--local', 8, 20], [172, 112, 'c', '--win', 4], [24, 122, 'r', '--visitor', 7, -15], [152, 162, 'c', '--gold', 3]])}
</svg>`,
};

export const NOMBRES_ILUSTRACION = Object.keys(DIBUJOS);

/** SVG de la ilustración [nombre] (cadena vacía si no existe). */
export function ilustracion(nombre) {
    const dibujo = DIBUJOS[nombre];
    return dibujo ? dibujo(`ilu${++n}`).trim() : '';
}

/** <ilustracion nombre="trofeo"></ilustracion> → Ilustracion(Dibujo.Trofeo) en la app. */
export function registrarIlustraciones(app) {
    app.component('ilustracion', {
        props: { nombre: String },
        computed: { svg() { return ilustracion(this.nombre); } },
        template: `<span class="ilustracion" v-html="svg"></span>`,
    });
}
