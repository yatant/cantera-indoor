// Contraste AA (WCAG 2.1) de los colores de los temas claro y oscuro, en la web (public/css/cantera.css) y en la
// app (ui/theme/Color.kt + Theme.kt). Solo pares que de verdad se usan como texto sobre fondo.
// Texto normal: 4.5:1. Si cambias un color y algo baja de 4.5, ajusta el tono (no la prueba).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const leer = (...p) => fs.readFileSync(path.join(RAIZ, ...p), 'utf8');
const AA = 4.5;

/** Luminancia relativa de un color #rrggbb. */
function luminancia(hex) {
    const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
        .map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export function contraste(a, b) {
    const [x, y] = [luminancia(a), luminancia(b)].sort((p, q) => q - p);
    return (x + 0.05) / (y + 0.05);
}

/**
 * Pares que todavía no llegan a AA y están pendientes de una decisión de diseño. La prueba exige que sigan
 * fallando: cuando se arreglen, hay que quitarlos de aquí (así no se quedan olvidados).
 */
const PENDIENTES = new Set([
    // Ninguno por ahora. Los botones del tema oscuro (blanco sobre #f0484c, 3.7:1) se arreglaron con un relleno
    // aparte: --primary-fill en la web y RellenoPrimario en la app.
]);

// ------------------------------------------------------------------------------------------------ Web

/** Variables --x: #rrggbb del primer bloque que empieza con [selector] en el CSS. */
function variables(css, selector) {
    const i = css.indexOf(selector);
    assert.ok(i >= 0, `No encontré ${selector}`);
    const bloque = css.slice(i, css.indexOf('}', i));
    return Object.fromEntries([...bloque.matchAll(/--([a-z0-9-]+):\s*(#[0-9a-f]{6})\b/gi)].map(m => [m[1], m[2].toLowerCase()]));
}

const CSS = leer('public', 'css', 'cantera.css');
const WEB = {
    claro: variables(CSS, ':root {'),
    oscuro: { ...variables(CSS, ':root {'), ...variables(CSS, ':root[data-theme="dark"] {') },
};
const WEB_PARES = [
    ['text', 'bg'], ['text', 'surface'], ['text', 'surface-2'],
    ['text-2', 'bg'], ['text-2', 'surface'], ['text-2', 'surface-2'],
    ['text-3', 'bg'], ['text-3', 'surface'], ['text-3', 'surface-2'],
    ['on-primary', 'primary-fill'],                  // botones, chips y pestañas elegidos (el relleno, no --primary)
    ['primary', 'bg'], ['primary', 'surface'],       // enlaces y acentos
    ['primary', 'primary-soft'],                     // pestaña y menú elegidos
    ['live', 'bg'], ['live', 'surface'], ['live', 'live-soft'],   // errores (al pie del diálogo, sobre rojo suave)
    ['win', 'surface'], ['win', 'win-soft'],
    ['gold', 'surface'], ['gold', 'gold-soft'],
];

test('web: el tema oscuro por preferencia del sistema es el mismo que el elegido a mano', () => {
    const i = CSS.indexOf('@media (prefers-color-scheme: dark)');
    const porSistema = variables(CSS.slice(i), ':root:not([data-theme="light"]) {');
    assert.deepEqual(porSistema, variables(CSS, ':root[data-theme="dark"] {'));
});

for (const tema of ['claro', 'oscuro']) {
    test(`web ${tema}: texto sobre fondo con contraste AA`, () => {
        const v = WEB[tema];
        const fallan = [];
        for (const [texto, fondo] of WEB_PARES) {
            assert.ok(v[texto] && v[fondo], `Falta --${texto} o --${fondo}`);
            const nombre = `web ${tema}: ${texto} sobre ${fondo}`;
            const c = contraste(v[texto], v[fondo]);
            if (PENDIENTES.has(nombre)) assert.ok(c < AA, `${nombre} ya cumple (${c.toFixed(2)}): quítalo de PENDIENTES`);
            else if (c < AA) fallan.push(`${nombre} = ${c.toFixed(2)}`);
        }
        assert.deepEqual(fallan, []);
    });
}
// Color de cada cancha en la web pública (index.css): cambia --primary, --primary-fill y --primary-soft
const INDEX = leer('public', 'css', 'index.css');
for (const cancha of ['rapido', 'mini6', 'f7']) {
    const temas = {
        claro: { ...WEB.claro, ...variables(INDEX, `:root[data-cancha="${cancha}"]`) },
        oscuro: { ...WEB.oscuro, ...variables(INDEX, `:root[data-theme="dark"][data-cancha="${cancha}"]`) },
    };
    test(`web, cancha ${cancha}: el oscuro por sistema es el mismo que el elegido a mano`, () => {
        const i = INDEX.indexOf('@media (prefers-color-scheme: dark)', INDEX.indexOf(`[data-cancha="${cancha}"]`));
        assert.deepEqual(variables(INDEX.slice(i), `:root:not([data-theme="light"])[data-cancha="${cancha}"]`),
            variables(INDEX, `:root[data-theme="dark"][data-cancha="${cancha}"]`));
    });
    for (const [tema, v] of Object.entries(temas)) {
        test(`web ${tema}, cancha ${cancha}: botones, enlaces y elegidos con contraste AA`, () => {
            const fallan = [];
            for (const [texto, fondo] of [['on-primary', 'primary-fill'], ['primary', 'bg'], ['primary', 'surface'], ['primary', 'primary-soft']]) {
                const nombre = `web ${tema}, cancha ${cancha}: ${texto} sobre ${fondo}`;
                const c = contraste(v[texto], v[fondo]);
                if (PENDIENTES.has(nombre)) assert.ok(c < AA, `${nombre} ya cumple (${c.toFixed(2)}): quítalo de PENDIENTES`);
                else if (c < AA) fallan.push(`${nombre} = ${c.toFixed(2)}`);
            }
            assert.deepEqual(fallan, []);
        });
    }
}

test('web: la píldora de la sección elegida usa el relleno (texto blanco con AA), no el degradado de acentos', () => {
    const regla = INDEX.slice(INDEX.indexOf('.tabs .pildora, .bottom-nav .pildora {'));
    const cuerpo = regla.slice(0, regla.indexOf('}'));
    assert.match(cuerpo, /var\(--pildora, var\(--primary-fill\)\)/);
    assert.doesNotMatch(cuerpo, /--acento/);
    // Jugadores no tiene cancha: su píldora va en morado
    const jugadores = variables(INDEX, ':root[data-seccion="jugadores"] {').pildora;
    assert.ok(contraste('#ffffff', jugadores) >= AA, `blanco sobre --pildora de Jugadores = ${contraste('#ffffff', jugadores).toFixed(2)}`);
});

test('web: blanco sobre el rojo de los avisos de error (toast)', () => {
    assert.ok(contraste('#ffffff', WEB.claro.live) >= AA);
});

// ------------------------------------------------------------------------------------------------ App

const TEMA = path.join('CanteraAndroid', 'app', 'src', 'main', 'java', 'com', 'blacklabs', 'cantera', 'admin', 'ui', 'theme');
const COLORES = Object.fromEntries([...leer(TEMA, 'Color.kt').matchAll(/val (\w+) = Color\(0xFF([0-9A-Fa-f]{6})\)/g)].map(m => [m[1], '#' + m[2].toLowerCase()]));
COLORES['androidx.compose.ui.graphics.Color.White'] = '#ffffff';
// Alias como `val RellenoPrimario = Rojo600`
for (const m of leer(TEMA, 'Color.kt').matchAll(/^val (\w+) = (\w+)$/gm)) COLORES[m[1]] = COLORES[m[2]];

function esquema(kt, nombre) {
    const i = kt.indexOf(`private val ${nombre} =`);
    const bloque = kt.slice(i, kt.indexOf('\n)', i));
    return Object.fromEntries([...bloque.matchAll(/^\s*(\w+) = ([\w.]+),/gm)].map(m => [m[1], COLORES[m[2]]]));
}
const THEME = leer(TEMA, 'Theme.kt');
const APP = { claro: esquema(THEME, 'LightColors'), oscuro: esquema(THEME, 'DarkColors') };
const APP_PARES = [
    ['onPrimaryContainer', 'primaryContainer'],
    ['onSecondary', 'secondary'], ['onSecondaryContainer', 'secondaryContainer'],
    ['onTertiaryContainer', 'tertiaryContainer'],
    ['onBackground', 'background'], ['onSurface', 'surface'], ['onSurfaceVariant', 'surface'],
    ['onSurface', 'surfaceContainerHigh'], ['onSurfaceVariant', 'surfaceContainer'],
    ['primary', 'surface'], ['error', 'surface'], ['inverseOnSurface', 'inverseSurface'],
];

for (const tema of ['claro', 'oscuro']) {
    test(`app ${tema}: texto sobre fondo con contraste AA`, () => {
        const v = APP[tema];
        const fallan = [];
        for (const [texto, fondo] of APP_PARES) {
            if (!v[texto] || !v[fondo]) continue;   // el esquema no lo define (usa el de Material)
            const nombre = `app ${tema}: ${texto} sobre ${fondo}`;
            const c = contraste(v[texto], v[fondo]);
            if (PENDIENTES.has(nombre)) assert.ok(c < AA, `${nombre} ya cumple (${c.toFixed(2)}): quítalo de PENDIENTES`);
            else if (c < AA) fallan.push(`${nombre} = ${c.toFixed(2)}`);
        }
        assert.deepEqual(fallan, []);
    });
}

test('app: texto blanco sobre el relleno de los botones (RellenoPrimario) en los dos temas', () => {
    assert.ok(COLORES.RellenoPrimario, 'Falta RellenoPrimario en Color.kt');
    for (const tema of ['claro', 'oscuro']) {
        const c = contraste(APP[tema].onPrimary, COLORES.RellenoPrimario);
        assert.ok(c >= AA, `app ${tema}: onPrimary sobre RellenoPrimario = ${c.toFixed(2)}`);
    }
});

// El relleno solo sirve si se usa: los botones con texto blanco no deben pintar su fondo con el primario de texto.
test('web: los rellenos con texto blanco usan --primary-fill, no --primary', () => {
    const malas = [];
    for (const archivo of fs.readdirSync(path.join(RAIZ, 'public', 'css')).filter(f => f.endsWith('.css'))) {
        for (const regla of leer('public', 'css', archivo).split('}')) {
            const textoBlanco = /(^|[;{\s])color:\s*(var\(--on-primary\)|#fff\b|#ffffff\b)/i.test(regla);
            const fondoPrimario = /background(-color)?:[^;]*var\(--primary\)/.test(regla);
            if (textoBlanco && fondoPrimario) malas.push(`${archivo}: ${regla.trim().split('{')[0].trim()}`);
        }
    }
    assert.deepEqual(malas, []);
});

test('app: las pantallas usan el Button con relleno (components/Boton.kt), no el de Material', () => {
    const raiz = path.join(RAIZ, TEMA, '..');
    const malas = fs.readdirSync(raiz, { recursive: true })
        .filter(f => f.endsWith('.kt') && !f.endsWith('Boton.kt'))
        .filter(f => /^import androidx\.compose\.material3\.Button$/m.test(fs.readFileSync(path.join(raiz, f), 'utf8')));
    assert.deepEqual(malas, []);
});

test('contraste: blanco y negro dan 21, iguales dan 1', () => {
    assert.equal(contraste('#ffffff', '#000000').toFixed(0), '21');
    assert.equal(contraste('#d22a2d', '#d22a2d'), 1);
});
