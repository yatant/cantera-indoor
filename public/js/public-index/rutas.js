// Direcciones limpias de la web pública (sin ?s=…&c=…): lo que se ve ↔ su ruta.
//   /                                  portada (fútbol rápido, esta semana)
//   /cancha/{c}[/semana/{domingo}]     partidos de una cancha (y de otra semana)
//   /partido/{c}/{partido}[/semana/{domingo}]
//   /vivo/{c}  ·  /quiniela/{c}
//   /torneos/{c}[/{torneo}[/resultado/{clave}]]
//   /jugadores  ·  /salon  ·  /actividad  ·  /renta
//   /jugador/{id}  ·  /jugador/{a}/vs/{b}  ·  /equipo/{torneo}/{equipo}  ·  /torneo/{id}   (comparar.js, equipo.js y historia-web.js)
// Los enlaces de antes (?s=torneos&c=f7&t=…, ?p=…, ?vivo…) se siguen leyendo para no romper lo compartido.
// Solo existe en la web pública: no tiene espejo en la app. Pruebas: scripts/rutas.test.mjs.

export const SECCIONES_RUTA = ['partidos', 'torneos', 'jugadores', 'salon', 'actividad', 'renta'];
const CANCHA_INICIAL = 'rapido';
const FECHA = /^\d{4}-\d{2}-\d{2}$/;

const e = (t) => encodeURIComponent(t);
const d = (t) => { try { return decodeURIComponent(t); } catch { return t; } };

/**
 * Ruta de lo que se ve.
 * @param {object} v
 * @param {string} [v.seccion]  'partidos' | 'torneos' | 'jugadores' | 'salon' | 'actividad' | 'renta'
 * @param {string} [v.cancha]   id de la cancha (rapido, mini6, f7)
 * @param {string|null} [v.torneo]  torneo elegido en Torneos
 * @param {string|null} [v.semana]  domingo de la semana vista (YYYY-MM-DD) si no es la actual
 * @param {object|null} [v.detalle]  hoja abierta: partido, resultado, vivo o quiniela
 */
export function rutaDe({ seccion = 'partidos', cancha = CANCHA_INICIAL, torneo = null, semana = null, detalle = null } = {}) {
    const c = e(cancha || CANCHA_INICIAL);
    const sem = semana && FECHA.test(semana) ? `/semana/${semana}` : '';
    if (detalle?.tipo === 'partido') return `/partido/${c}/${e(detalle.key)}${sem}`;
    if (detalle?.tipo === 'resultado') return `/torneos/${c}/${e(detalle.torneoId)}/resultado/${e(detalle.clave)}`;
    if (detalle?.tipo === 'vivo') return `/vivo/${c}`;
    if (detalle?.tipo === 'quiniela') return `/quiniela/${c}`;
    if (seccion === 'torneos') return `/torneos/${c}${torneo ? '/' + e(torneo) : ''}`;
    if (['jugadores', 'salon', 'actividad', 'renta'].includes(seccion)) return `/${seccion}`;
    if (sem) return `/cancha/${c}${sem}`;
    return cancha && cancha !== CANCHA_INICIAL ? `/cancha/${c}` : '/';
}

/**
 * Lo que pide una dirección: { seccion, cancha, torneo, semana, detalle } (cancha, torneo y semana
 * en null si no vienen). Las fichas de jugador, comparar y equipo las lee public-app con sus rutas.
 * @param {string} pathname
 * @param {string} [search]  para los enlaces de antes (?s=…)
 */
export function leerRuta(pathname, search = '') {
    const r = { seccion: null, cancha: null, torneo: null, semana: null, detalle: null };
    const p = (pathname || '/').split('/').filter(Boolean).map(d);
    // …/semana/{domingo} al final
    if (p.length >= 2 && p[p.length - 2] === 'semana' && FECHA.test(p[p.length - 1])) { r.semana = p.pop(); p.pop(); }
    const [raiz, a, b, c, x] = p;
    if (raiz === 'cancha' && a) { r.seccion = 'partidos'; r.cancha = a; }
    else if (raiz === 'partido' && a && b) { r.seccion = 'partidos'; r.cancha = a; r.detalle = { tipo: 'partido', key: b }; }
    else if (raiz === 'vivo') { r.seccion = 'partidos'; r.cancha = a || null; r.detalle = { tipo: 'vivo' }; }
    else if (raiz === 'quiniela') { r.seccion = 'partidos'; r.cancha = a || null; r.detalle = { tipo: 'quiniela' }; }
    else if (raiz === 'torneos') {
        r.seccion = 'torneos'; r.cancha = a || null; r.torneo = b || null;
        if (b && c === 'resultado' && x) r.detalle = { tipo: 'resultado', torneoId: b, clave: x };
    } else if (['jugadores', 'salon', 'actividad', 'renta'].includes(raiz) && !a) r.seccion = raiz;
    if (r.seccion || p.length) return r;
    return leerConsulta(search, r);
}

/** Enlaces de antes: ?s=torneos&c=f7&t=…&p=…&r=…&j=…&sem=…&vivo&quiniela. */
function leerConsulta(search, r) {
    const q = new URLSearchParams(search || '');
    if (SECCIONES_RUTA.includes(q.get('s'))) r.seccion = q.get('s');
    if (q.get('c')) r.cancha = q.get('c');
    if (q.get('t')) r.torneo = q.get('t');
    if (FECHA.test(q.get('sem') || '')) r.semana = q.get('sem');
    if (q.get('p')) r.detalle = { tipo: 'partido', key: q.get('p') };
    else if (q.get('r') && q.get('t')) r.detalle = { tipo: 'resultado', torneoId: q.get('t'), clave: q.get('r') };
    else if (q.get('j')) { r.seccion = 'jugadores'; r.detalle = { tipo: 'jugador', id: q.get('j') }; }
    else if (q.has('vivo')) r.detalle = { tipo: 'vivo' };
    else if (q.has('quiniela')) r.detalle = { tipo: 'quiniela' };
    if (r.detalle && r.detalle.tipo !== 'jugador' && !r.seccion) r.seccion = r.detalle.tipo === 'resultado' ? 'torneos' : 'partidos';
    return r;
}

const RUTA_TV = /^\/tv\/([^/]+)(\/sin-nocturno)?\/?$/;

/** /tv/{cancha} (o el ?cancha= de antes); null si no viene. */
export function canchaDeTV(pathname, search = '') {
    const m = RUTA_TV.exec(pathname || '');
    if (m) return d(m[1]);
    return new URLSearchParams(search || '').get('cancha');
}

/** /tv/{cancha}/sin-nocturno (o el ?nocturno=no de antes): la TV no entra en modo nocturno. */
export const sinNocturnoTV = (pathname, search = '') =>
    !!RUTA_TV.exec(pathname || '')?.[2] || new URLSearchParams(search || '').get('nocturno') === 'no';

/** Dirección de la TV de una cancha. */
export const rutaTV = (cancha, sinNocturno = false) => `/tv/${e(cancha)}${sinNocturno ? '/sin-nocturno' : ''}`;
