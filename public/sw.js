/**
 * Service worker de Cantera Indoor: permite instalar la web como app y abrirla sin conexión.
 *
 * - Archivos propios (HTML, JS, CSS, íconos): primero la red, así siempre se ve la última versión;
 *   si no hay conexión se usa la copia guardada.
 * - Librerías externas con versión fija (Vue, Firebase, fuentes, íconos): primero la copia guardada.
 * - Archivos versionados (`/v/<hash>/…`, ver herramientas/construir-web.mjs): nunca cambian, así que primero
 *   la copia guardada, igual que las librerías externas.
 * - Firestore no pasa por aquí: sus datos sin conexión los guarda el propio SDK (firebase-config.js).
 *
 * Cambia VERSION para borrar las copias guardadas de versiones anteriores.
 */
const VERSION = 'cantera-v58';
const ESENCIALES = ['/', '/css/cantera.css', '/css/fuentes.css', '/fonts/saira.woff2', '/fonts/saira-italica.woff2', '/css/index.css', '/css/rediseno.css', '/css/sitio.css', '/css/splash.css', '/css/tv.css', '/js/public-app.js', '/js/splash.js', '/js/tv.js', '/js/firebase-config.js', '/js/firebase-datos.js', '/js/errores-web.js',
    '/js/public-index/utils.js', '/js/public-index/stats-engine.js', '/js/public-index/imagen-resultado.js', '/js/public-index/imagen-jugador.js', '/js/public-index/canchas.js', '/js/public-index/partidos-compactos.js', '/js/public-index/torneo-corto.js', '/js/public-index/versiones.js', '/js/public-index/calendario.js', '/js/public-index/patrocinadores.js', '/js/public-index/tv-pantalla.js', '/js/public-index/seo.js', '/js/public-index/portada.js', '/js/public-index/renta.js', '/js/public-index/contacto.js', '/js/public-index/resultados-torneo.js', '/js/public-index/equipo.js', '/js/public-index/comparar.js', '/js/public-index/buscador.js', '/js/public-index/salon.js', '/js/public-index/resumenes-torneo.js', '/js/public-index/quiniela.js', '/js/public-index/votos-mvp.js', '/js/public-index/escuchas.js', '/js/public-index/aficion.js', '/js/public-index/partes-jugadores.js', '/js/public-index/jugadores-web.js', '/js/public-index/rutas.js', '/js/public-index/en-vivo.js', '/js/public-index/cifras-web.js', '/js/public-index/historia-web.js', '/js/public-index/imagen-tarjeta.js', '/js/tema.js', '/js/admin/comun/horarios.js', '/js/admin/comun/interaccion.js', '/manifest.webmanifest', '/icons/icono-192.png', '/icons/logo.svg'];
const EXTERNOS = ['unpkg.com', 'cdn.jsdelivr.net', 'cdnjs.cloudflare.com', 'fonts.googleapis.com', 'fonts.gstatic.com', 'www.gstatic.com'];

self.addEventListener('install', (e) => {
    e.waitUntil(caches.open(VERSION).then(c => c.addAll(ESENCIALES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
    e.waitUntil(caches.keys()
        .then(claves => Promise.all(claves.filter(k => k !== VERSION).map(k => caches.delete(k))))
        .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
    const req = e.request;
    if (req.method !== 'GET') return;
    const url = new URL(req.url);

    if (url.origin === location.origin) {
        e.respondWith(url.pathname.startsWith('/v/') ? copiaPrimero(req) : redPrimero(req));
    } else if (EXTERNOS.includes(url.hostname)) {
        e.respondWith(copiaPrimero(req));
    }
});

async function redPrimero(req) {
    const cache = await caches.open(VERSION);
    try {
        const res = await fetch(req);
        if (res.ok) cache.put(req, res.clone());
        return res;
    } catch {
        const guardada = await cache.match(req, { ignoreSearch: req.mode === 'navigate' });
        // Cualquier página de la web (/torneos/…, /cancha/…, /jugador/…) abre con la copia de la portada
        return guardada || (req.mode === 'navigate' && await cache.match('/')) || Response.error();
    }
}

async function copiaPrimero(req) {
    const cache = await caches.open(VERSION);
    const guardada = await cache.match(req);
    // Una copia opaca (pedida sin CORS) no sirve para una petición con CORS: el navegador la rechaza
    // (p. ej. el CSS de los íconos, que se pide con crossorigin + integrity) y no se ve nada.
    const sirve = guardada && !(guardada.type === 'opaque' && req.mode === 'cors');
    if (sirve) return guardada;
    try {
        const res = await fetch(req);
        if (res.ok || (res.type === 'opaque' && req.mode !== 'cors')) cache.put(req, res.clone());
        return res;
    } catch {
        return guardada || Response.error();
    }
}
