#!/usr/bin/env node
/**
 * Construye la web para publicarla: copia `public/` a `dist/`, minifica JS y CSS, y pone una copia de
 * `js/`, `css/` y `fonts/` en `/v/<hash>/`, que se sirve con caché de un año (`immutable`).
 *
 * - Los HTML (que siguen con `no-cache`) apuntan a `/v/<hash>/…`: el navegador ya no vuelve a preguntar
 *   por cada archivo en cada visita; al publicar algo nuevo cambia el hash y se descarga todo una vez.
 * - `<hash>` sale del contenido de `js/`, `css/` y `fonts/`: si solo cambió un HTML, no cambia.
 * - Las rutas de siempre (`/js/…`, `/css/…`) siguen existiendo (minificadas y con `no-cache`) para las
 *   pestañas abiertas y el service worker de antes.
 * - Dentro de la copia versionada, las rutas absolutas (`'/js/…'`, `url('/fonts/…')`) apuntan también a
 *   `/v/<hash>/`; los imports relativos ya caen solos ahí.
 * - `sw.js` lleva la lista de esenciales con las rutas nuevas y su VERSION con el hash.
 *
 * Uso: `npm run construir` (solo arma `dist/`) o `npm run desplegar:web` (arma y publica el hosting con
 * `.firebase-produccion.json`, que es `firebase.json` con `"public": "dist"`). En local se sigue usando
 * `public/` tal cual. Pruebas de las reglas de reescritura: `scripts/construir-web.test.mjs`.
 */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

/** Carpetas que van a `/v/<hash>/`. */
export const CARPETAS_VERSIONADAS = ['js', 'css', 'fonts'];

/** Hash corto del contenido (rutas y bytes) de los archivos dados, en orden fijo. */
export function hashDeArchivos(archivos) {
    const h = createHash('sha256');
    for (const { ruta, bytes } of [...archivos].sort((a, b) => (a.ruta < b.ruta ? -1 : a.ruta > b.ruta ? 1 : 0))) {
        h.update(ruta);
        h.update('\0');
        h.update(bytes);
        h.update('\0');
    }
    return h.digest('hex').slice(0, 10);
}

const CARPETAS = CARPETAS_VERSIONADAS.join('|');

/** En un HTML: `src="/js/…"` y `href="/css/…"`, `href="/fonts/…"` → `/v/<hash>/…`. */
export function reescribirHtml(html, prefijo) {
    return html.replace(new RegExp(`(\\s(?:src|href)=["'])/(${CARPETAS})/`, 'g'), `$1${prefijo}/$2/`);
}

/**
 * En JS o CSS de la copia versionada: cadenas y `url()` que empiezan con `/js/`, `/css/` o `/fonts/`
 * (`'/js/tv.js'`, `import("/js/…")`, `url('/fonts/…')`, `url(/fonts/…)`).
 */
export function reescribirCodigo(texto, prefijo) {
    return texto.replace(new RegExp(`(['"\`(])/(${CARPETAS})/`, 'g'), `$1${prefijo}/$2/`);
}

/** `sw.js`: VERSION con el hash y las rutas versionadas en la lista de esenciales. */
export function reescribirSw(texto, prefijo, hash) {
    const conVersion = texto.replace(/const VERSION = '([^']+)';/, (_, v) => `const VERSION = '${v}-${hash}';`);
    if (conVersion === texto) throw new Error('sw.js: no encontré «const VERSION = \'…\';»');
    return conVersion.replace(/const ESENCIALES = \[[^\]]*\]/, (lista) => reescribirCodigo(lista, prefijo));
}

// ------------------------------------------------------------------------------------------- Construir

function archivosDe(dir, base = dir) {
    const salida = [];
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        const completo = path.join(dir, e.name);
        if (e.name.startsWith('.')) continue;
        if (e.isDirectory()) salida.push(...archivosDe(completo, base));
        else salida.push(path.relative(base, completo));
    }
    return salida;
}

const kb = (n) => `${(n / 1024).toFixed(0)} KB`;

async function construir() {
    const { transform } = await import('esbuild');
    const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
    const origen = path.join(raiz, 'public');
    const destino = path.join(raiz, 'dist');

    fs.rmSync(destino, { recursive: true, force: true });
    fs.cpSync(origen, destino, { recursive: true, filter: (f) => !path.basename(f).startsWith('.') });

    // 1. Minificar JS y CSS (en su lugar de siempre). Sin `format`, esbuild no renombra lo de primer nivel
    //    (los scripts clásicos como tema.js siguen definiendo sus globales).
    let antes = 0, despues = 0;
    for (const rel of archivosDe(destino)) {
        const ext = path.extname(rel);
        if (!['.js', '.css', '.mjs'].includes(ext) || rel.endsWith('.min.js') || rel === 'sw.js') continue;  // sw.js: al final
        const f = path.join(destino, rel);
        const fuente = fs.readFileSync(f, 'utf8');
        const { code } = await transform(fuente, {
            loader: ext === '.css' ? 'css' : 'js', minify: true, legalComments: 'none', charset: 'utf8', sourcefile: rel,
        }).catch((e) => { throw new Error(`No se pudo minificar ${rel}: ${e.message}`); });
        antes += Buffer.byteLength(fuente);
        despues += Buffer.byteLength(code);
        fs.writeFileSync(f, code);
    }

    // 2. Hash de lo versionado (ya minificado) y copia en /v/<hash>/ con sus rutas absolutas reescritas
    const versionables = CARPETAS_VERSIONADAS.flatMap((c) => archivosDe(path.join(destino, c)).map((r) => path.join(c, r)));
    const hash = hashDeArchivos(versionables.map((ruta) => ({ ruta, bytes: fs.readFileSync(path.join(destino, ruta)) })));
    const prefijo = `/v/${hash}`;
    for (const rel of versionables) {
        const de = path.join(destino, rel);
        const a = path.join(destino, 'v', hash, rel);
        fs.mkdirSync(path.dirname(a), { recursive: true });
        if (/\.(m?js|css)$/.test(rel)) fs.writeFileSync(a, reescribirCodigo(fs.readFileSync(de, 'utf8'), prefijo));
        else fs.copyFileSync(de, a);
    }

    // 3. HTML hacia /v/<hash>/ y service worker con la versión nueva
    let htmls = 0;
    for (const rel of archivosDe(destino)) {
        if (!rel.endsWith('.html') || rel.startsWith('v' + path.sep)) continue;
        const f = path.join(destino, rel);
        const texto = fs.readFileSync(f, 'utf8');
        const nuevo = reescribirHtml(texto, prefijo);
        if (nuevo !== texto) { fs.writeFileSync(f, nuevo); htmls++; }
    }
    const sw = path.join(destino, 'sw.js');
    const swNuevo = reescribirSw(fs.readFileSync(sw, 'utf8'), prefijo, hash);
    fs.writeFileSync(sw, (await transform(swNuevo, { loader: 'js', minify: true, legalComments: 'none', charset: 'utf8' })).code);

    // 4. Configuración de despliegue: la misma de firebase.json, sirviendo dist/
    const config = JSON.parse(fs.readFileSync(path.join(raiz, 'firebase.json'), 'utf8'));
    config.hosting.public = 'dist';
    fs.writeFileSync(path.join(raiz, '.firebase-produccion.json'), JSON.stringify(config, null, 2) + '\n');

    console.log(`dist/ listo · versión ${hash}`);
    console.log(`  JS y CSS: ${kb(antes)} → ${kb(despues)} (−${Math.round((1 - despues / antes) * 100)} %)`);
    console.log(`  ${versionables.length} archivos en ${prefijo}/ · ${htmls} HTML apuntan ahí`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
    construir().catch((e) => { console.error(e.message); process.exit(1); });
}
