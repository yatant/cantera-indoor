// Rutas del Worker del juego gacha (pestañas «Inicio y acceso» y «Guardado y sync» del Excel). No sabe de
// D1: recibe un `repo` (repoD1.js en Cloudflare, repoMemoria.js en las pruebas y en local), así que se
// prueba con Node en scripts/gacha.test.mjs.
//
//   POST /cuenta/crear          → { uid, llave, token, version: 0, ultimaSync: null, datos }
//   POST /cuenta/entrar         { llave, dispositivo } → { uid, token, version, ultimaSync, datos }
//   POST /cuenta/cambiar-llave  (token) → { llave }
//   GET  /usuario               (token) → { version, ultimaSync, datos }
//   POST /sync                  (token) { version, datos } → { version, ultimaSync }
//        429 si no han pasado 2 h · 409 { version, ultimaSync, datos } si la versión no es la guardada + 1
//        422 { motivo } si los datos no son posibles
//   GET  /sobre/estado          (token) → { contador, gastado, gratisDia }
//   POST /sobre/abrir           (token) { tipo: 'gratis'|'uno'|'diez'|'cien', diamantes } → { cartas, contador, gastado, costo, gratisDia }
//        El sorteo y la garantía los hace el Worker (fase 4, anti-trampas fuerte); el /sync revisa que los
//        diamantes gastados y la garantía del teléfono cuadren con esto.
//   Fase 5:
//   GET  /resumen/{fecha}/{n}   (sin token, caché 24 h) → { fecha, n, paginas, perfiles: [{ uid, perfil }] }
//   GET  /club                  (token) → { club: null } o { club: { id, nombre, lider, miembros, jefe, guerra } }
//   POST /club/crear            (token) { nombre } · POST /club/unirse { codigo } · POST /club/salir
//   POST /club/jefe             (token) { gano, goles } → 1 golpe al día: { dano, jefe, premio }
//   POST /club/jefe/cobrar      (token) → bono si el club derrotó al jefe de la semana
//   GET  /club/guerra           (token) → { rival, puntos, puntosRival, semana }
//   POST /club/guerra           (token) { gano } → máx. 3 al día: { puntos, premio }
//   Guerra de recursos (guerraRecursos.js; todos los clubes contra todos en un mapa de 100 posiciones):
//   GET  /guerra-recursos               (token) → vistaGuerra: mapa, tu club, tus estadísticas, pendiente y ranking
//   POST /guerra-recursos/atacar        (token) { posicion, cual: 'A'|'B' } → { gano, ataque, defensa, vista }
//   POST /guerra-recursos/cobrar        (token) → { regalo: { id, recursos } | null, vista } (se cobra con /buzon/cobrar)
//   POST /guerra-recursos/mejorar       (token) { stat } → { vista } (estadísticas que solo cuentan en esta guerra)
//   POST /guerra-recursos/reforzar      (token) { posicion, cual } → { dejo, vista } (tu equipo entra a una posición de tu club)
//   POST /guerra-recursos/comprar       (token) { articulo: 'ataque'|'escudo', posicion? } → { vista } (tienda de insignias)
//   GET  /buzon                 (token) → { regalos: [{ id, recursos, mensaje, creado }] } regalos del administrador sin cobrar
//   POST /buzon/cobrar          (token) { id } → { id, recursos } (una sola vez; el /sync deja pasar lo cobrado)
//   El Cron Trigger (index.js → armarResumen) junta 1 vez al día los perfiles públicos que cambiaron.
import {
    nuevoUsuario, generarLlave, limpiarLlave, llaveValida, validarSync, perfilPublico, ESPERA_SYNC_MS, HORA_MS, TAMANO_MAXIMO,
} from '../../public/js/juego/gacha/reglas.js';
import { firmarToken, verificarToken, esAdmin } from './token.js';
import { crearAdmin } from './admin.js';
import { SOBRES, sortearSobre } from '../../public/js/juego/gacha/economia.js';
import {
    paginar, diaUtc as diaResumen, limpiarNombreClub, generarCodigoClub, codigoValido, CLUB, JEFE, jefeDe, danoJefe, premioJefe,
    PREMIO_JEFE_DERROTADO, GUERRA, guerraDe, rivalGuerra, premioGuerra, semanaDe,
} from '../../public/js/juego/gacha/social.js';
import { desbloqueado, textoCandado } from '../../public/js/juego/gacha/progreso.js';
import {
    guerraVigente, conJugador, quitarJugador, atacar, reforzar, comprarGuerra, cobrar, mejorarStatGuerra, vistaGuerra, poderEquipo, liquidar, PREMIO_TEMPORADA, GUERRA_RECURSOS,
} from '../../public/js/juego/gacha/guerraRecursos.js';
import { jugadorMvp, mvpActivo, PREFIJO_MVP, probMvpLeyenda, MVP } from '../../public/js/juego/gacha/mvp.js';
import { sumarRegalos, FRAGMENTOS_REGALO } from '../../public/js/juego/gacha/regalos.js';
import {
    SOBRE_EVENTO, sortearObjetivo, fragmentosMvpPorCartas, premioSubasta, ordenarSubasta, PREMIOS_SUBASTA, TOP_SUBASTA, textoLugares,
} from '../../public/js/juego/gacha/subasta.js';

/**
 * Cron diario (regla 18): junta en resumenes(fecha) los perfiles públicos que cambiaron desde la corrida
 * anterior, en páginas de 600. Si corre dos veces el mismo día, rehace ese día desde el mismo punto.
 */
export async function armarResumen(repo, ahora) {
    const fecha = diaResumen(ahora);
    const m = (await repo.leerMeta('resumen')) || { fecha: null, desde: 0, hasta: 0 };
    const desde = m.fecha === fecha ? m.desde : m.hasta;
    const perfiles = await repo.perfilesDesde(desde, ahora);
    const paginas = paginar(perfiles);
    await repo.guardarResumen(fecha, paginas);
    await repo.guardarMeta('resumen', { fecha, desde, hasta: ahora });
    return { fecha, perfiles: perfiles.length, paginas: paginas.length };
}

/** Días que se sigue mostrando la subasta de un evento que ya terminó (con sus resultados). */
export const DIAS_RESULTADOS_SUBASTA = 7;

/**
 * Reparte los premios de las subastas de los eventos MVP que ya terminaron (subasta.js): un regalo al buzón por
 * cuenta, una sola vez (marcarPremiado). Lo corre el cron diario y también /subasta al ver un evento terminado.
 */
export async function repartirSubastas(repo, ahora, eventos = null) {
    const hechos = new Set((await repo.leerMeta('subastas'))?.hechos || []);
    const lista = (eventos || await repo.listarEventosMvp()).filter(e => e.fin <= ahora && !hechos.has(e.id));
    let mandados = 0;
    for (const e of lista) {
        const reclutar = MVP[e.categoria]?.reclutar || 0;
        for (const f of ordenarSubasta(await repo.filasSubasta(e.id))) {
            if (f.premiado !== null) continue;
            const p = premioSubasta(f.lugar, f.cartas, reclutar);
            if (!(await repo.marcarPremiado(e.id, f.uid, ahora)) || !p) continue;
            const recursos = { ...(p.diamantes ? { diamantes: p.diamantes } : {}), [FRAGMENTOS_REGALO]: { [`${PREFIJO_MVP}${e.id}`]: p.fragmentos } };
            const mensaje = `Subasta «${e.nombre}»: quedaste ${f.lugar}.º con ${f.cartas} cartas${p.bajo ? ` (premio de ${textoLugares(p.fila)} por el mínimo de cartas)` : ''}`;
            await repo.crearRegalo({ uid: f.uid, recursos, mensaje: mensaje.slice(0, 140), creado: ahora });
            mandados++;
        }
        hechos.add(e.id);
    }
    if (lista.length) await repo.guardarMeta('subastas', { hechos: [...hechos].slice(-200) });
    return { eventos: lista.length, mandados };
}

/**
 * Catálogo que baja el juego: los jugadores que subió el administrador y los MVP de los eventos (cada MVP
 * es su jugador original con id mvp-<evento>). `version` cambia cada vez que el administrador sube o edita.
 */
export async function catalogoPublico(repo) {
    const [lista, eventos, meta, bases] = await Promise.all([repo.leerCatalogo(), repo.listarEventosMvp(), repo.leerMeta('catalogo'), repo.leerMeta('bases')]);
    // Categoría base de cada jugador (la pone el administrador; se guarda aparte para que «Guardar todos» no la borre)
    const jugadores = lista.map(j => ({ ...j, base: bases?.mapa?.[j.id] || 'C' }));
    const porId = new Map(jugadores.map(j => [j.id, j]));
    const mvps = eventos.filter(e => porId.has(e.jugador)).map(e => jugadorMvp(porId.get(e.jugador), e));
    return { version: meta?.version || 0, jugadores, mvps };
}
/** id del jugador → su categoría base (sin base = C), para validar el /sync. */
export const mapaBases = (meta) => new Map(Object.entries(meta?.mapa || {}));
/** id del MVP → su categoría, para validar el /sync. */
export const mapaMvps = (eventos) => new Map(eventos.map(e => [`${PREFIJO_MVP}${e.id}`, e.categoria]));

/** Clave de meta donde vive el mapa de la guerra de recursos (guerraRecursos.js). */
export const CLAVE_GUERRA_RECURSOS = 'guerraRecursos';

/**
 * Cierre de una temporada de la guerra de recursos: cada miembro de los 3 clubes con más puntos recibe su
 * premio en el buzón (PREMIO_TEMPORADA). Una sola vez por temporada (meta guerraRecursosCierres).
 */
export async function premiarTemporada(repo, cierre, ahora) {
    const hechos = (await repo.leerMeta('guerraRecursosCierres'))?.temporadas || [];
    if (hechos.includes(cierre.temporada)) return 0;
    await repo.guardarMeta('guerraRecursosCierres', { temporadas: [...hechos, cierre.temporada].slice(-60) });
    let mandados = 0;
    for (const [i, c] of cierre.clubes.slice(0, PREMIO_TEMPORADA.length).entries()) {
        if (!(c.puntos > 0)) continue;
        for (const uid of await repo.miembrosDe(c.id)) {
            await repo.crearRegalo({ uid, recursos: PREMIO_TEMPORADA[i], mensaje: `Guerra de recursos: ${c.nombre} quedó ${i + 1}.º de la temporada`, creado: ahora });
            mandados++;
        }
    }
    return mandados;
}

/**
 * Lee el mapa de la guerra de recursos, aplica `fn(estado)` y, si pide `guardar`, lo escribe solo si nadie
 * más lo cambió mientras tanto (versión); si alguien lo cambió, lo vuelve a leer y reintenta. Si la temporada
 * cambió, guarda la nueva y reparte los premios de la anterior. Regresa lo de `fn` con el estado final.
 */
export async function operarGuerra(repo, ahora, fn) {
    for (let intento = 0; intento < 5; intento++) {
        const guardado = await repo.leerMeta(CLAVE_GUERRA_RECURSOS);
        const version = Number.isInteger(guardado?.version) ? guardado.version : null;
        const { estado, cierre } = guerraVigente(guardado, ahora);
        const r = fn(estado);
        if (r.ok === false) return r;
        if (!r.guardar && !cierre) return { ok: true, ...r };
        const nuevo = { ...r.estado, version: (version || 0) + 1 };
        if (await repo.guardarMetaSi(CLAVE_GUERRA_RECURSOS, nuevo, version)) {
            if (cierre) await premiarTemporada(repo, cierre, ahora);
            return { ok: true, ...r, estado: nuevo };
        }
    }
    return { ok: false, conflicto: true, motivo: 'Mucha gente atacando a la vez; inténtalo otra vez' };
}

/** Topes de intentos por hora (tabla intentos). */
export const LIMITES = { entrarDispositivo: 5, entrarIp: 50, crearIp: 10, sobresHora: 60, clubHora: 120, guerraHora: 240, resumenIp: 300, catalogoIp: 120 };

/** Día UTC del servidor (para el sobre gratis). */
export const diaUtc = (ms) => new Date(ms).toISOString().slice(0, 10);

/** Entero 0..n-1 con crypto (sin sesgo). */
export function aleatorioSeguro(n) {
    const tope = Math.floor(0x100000000 / n) * n;
    const b = new Uint32Array(1);
    do crypto.getRandomValues(b); while (b[0] >= tope);
    return b[0] % n;
}

export function crearManejador({ repo, secreto, origenes, ahora = () => Date.now(), aleatorio = aleatorioSeguro, cache = null, adminUsuario = '', adminHash = '' }) {
    const permitidos = new Set(origenes);
    const manejarAdmin = crearAdmin({ repo, secreto, adminUsuario, adminHash, armarResumen });

    const cabecerasCors = (origen) => ({
        'Access-Control-Allow-Origin': origen,
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization',
        'Access-Control-Max-Age': '86400',
        Vary: 'Origin',
    });

    const llaveLibre = async () => {
        for (let i = 0; i < 8; i++) {
            const candidata = generarLlave(aleatorio);
            if (!(await repo.uidDeLlave(candidata))) return candidata;
        }
        return null;
    };

    return async function manejar(request) {
        const origen = request.headers.get('Origin') || '';
        if (!permitidos.has(origen)) return new Response('Origen no permitido', { status: 403 });
        const cors = cabecerasCors(origen);
        const json = (cuerpo, status = 200) => new Response(JSON.stringify(cuerpo), { status, headers: { ...cors, 'Content-Type': 'application/json; charset=utf-8' } });
        const error = (status, mensaje, extra = {}) => json({ error: mensaje, ...extra }, status);
        if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
        if (!secreto) return error(500, 'Falta configurar SECRETO_TOKEN');

        const ruta = new URL(request.url).pathname.replace(/\/+$/, '');
        const t = ahora();
        const ip = request.headers.get('CF-Connecting-IP') || 'local';
        const ventana = Math.floor(t / HORA_MS);

        const leerCuerpo = async () => {
            const texto = await request.text();
            if (texto.length > TAMANO_MAXIMO + 10 * 1024) throw Object.assign(new Error('Demasiado grande'), { status: 413 });
            try { return texto ? JSON.parse(texto) : {}; } catch { throw Object.assign(new Error('JSON inválido'), { status: 400 }); }
        };
        const respuestaUsuario = (fila) => ({ version: fila.version, ultimaSync: fila.ultimaSync, datos: fila.datos });

        try {
            // Administrador del juego (panel /juego/admin/, ver admin.js)
            if (ruta.startsWith('/admin/')) return await manejarAdmin(request, ruta, { json, error, leerCuerpo, ip, ventana, t });

            if (request.method === 'POST' && ruta === '/cuenta/crear') {
                if (await repo.contarIntentos(`crear:${ip}`, ventana) >= LIMITES.crearIp) return error(429, 'Demasiadas cuentas nuevas; espera una hora');
                await repo.sumarIntento(`crear:${ip}`, ventana);
                const llave = await llaveLibre();
                if (!llave) return error(503, 'No se pudo generar la llave; inténtalo otra vez');
                const uid = crypto.randomUUID();
                const datos = nuevoUsuario(uid, llave, t);
                await repo.crearUsuario({ uid, llave, datos, ahora: t });
                return json({ uid, llave, token: await firmarToken(uid, secreto, t), version: 0, ultimaSync: null, datos });
            }

            if (request.method === 'POST' && ruta === '/cuenta/entrar') {
                const cuerpo = await leerCuerpo();
                const dispositivo = String(cuerpo.dispositivo || '').slice(0, 64) || 'sin-id';
                const claveDisp = `entrar:d:${dispositivo}`, claveIp = `entrar:ip:${ip}`;
                if (await repo.contarIntentos(claveDisp, ventana) >= LIMITES.entrarDispositivo
                    || await repo.contarIntentos(claveIp, ventana) >= LIMITES.entrarIp) {
                    return error(429, 'Demasiados intentos; espera una hora');
                }
                const llave = limpiarLlave(cuerpo.llave);
                const uid = llaveValida(llave) ? await repo.uidDeLlave(llave) : null;
                const fila = uid ? await repo.obtenerUsuario(uid) : null;
                if (!fila) {
                    await repo.sumarIntento(claveDisp, ventana);
                    await repo.sumarIntento(claveIp, ventana);
                    return error(404, 'Llave no válida');
                }
                if (fila.bloqueado) return error(403, 'Esta cuenta está bloqueada');
                return json({ uid, token: await firmarToken(uid, secreto, t), ...respuestaUsuario(fila) });
            }

            // Fase 5: resumen diario de perfiles públicos (sin token; Cloudflare lo guarda 24 h)
            const mr = request.method === 'GET' && ruta.match(/^\/resumen\/(\d{4}-\d{2}-\d{2})\/(\d{1,3})$/);
            if (mr) {
                const guardada = cache ? await cache.match(request.url) : null;
                if (guardada) {
                    const r = new Response(guardada.body, guardada);
                    for (const [k, v] of Object.entries(cors)) r.headers.set(k, v);
                    return r;
                }
                if (await repo.contarIntentos(`resumen:${ip}`, ventana) >= LIMITES.resumenIp) return error(429, 'Demasiadas descargas; espera un rato');
                await repo.sumarIntento(`resumen:${ip}`, ventana);
                const r = await repo.obtenerResumen(mr[1], Number(mr[2]));
                if (!r) return error(404, 'Todavía no hay resumen de ese día');
                const cuerpo = JSON.stringify({ fecha: mr[1], n: Number(mr[2]), paginas: r.paginas, perfiles: r.perfiles });
                const cab = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'public, max-age=86400' };
                if (cache) await cache.put(request.url, new Response(cuerpo, { headers: cab }));
                return new Response(cuerpo, { status: 200, headers: { ...cors, ...cab } });
            }

            // Catálogo de jugadores (sin token). /catalogo/version es chiquito (1 min de caché); el completo va
            // con ?v=<version> para que la caché de Cloudflare (24 h) cambie sola cuando el administrador sube.
            if (request.method === 'GET' && (ruta === '/catalogo' || ruta === '/catalogo/version')) {
                const guardada = cache ? await cache.match(request.url) : null;
                if (guardada) {
                    const r = new Response(guardada.body, guardada);
                    for (const [k, v] of Object.entries(cors)) r.headers.set(k, v);
                    return r;
                }
                if (await repo.contarIntentos(`catalogo:${ip}`, ventana) >= LIMITES.catalogoIp) return error(429, 'Demasiadas descargas; espera un rato');
                await repo.sumarIntento(`catalogo:${ip}`, ventana);
                const cuerpo = ruta === '/catalogo' ? await catalogoPublico(repo) : { version: (await repo.leerMeta('catalogo'))?.version || 0 };
                const texto = JSON.stringify(cuerpo);
                const cab = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': `public, max-age=${ruta === '/catalogo' ? 86400 : 60}` };
                if (cache) await cache.put(request.url, new Response(texto, { headers: cab }));
                return new Response(texto, { status: 200, headers: { ...cors, ...cab } });
            }

            const token = (request.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
            const uid = await verificarToken(token, secreto, t);
            if (!uid || esAdmin(uid)) return error(401, 'Sesión vencida o inválida');
            const fila = await repo.obtenerUsuario(uid);
            if (!fila) return error(404, 'La cuenta ya no existe');
            if (fila.bloqueado) return error(403, 'Esta cuenta está bloqueada');

            if (request.method === 'GET' && ruta === '/usuario') return json(respuestaUsuario(fila));

            // Buzón: regalos del administrador
            if (request.method === 'GET' && ruta === '/buzon') return json({ regalos: await repo.regalosPendientes(uid) });
            if (request.method === 'POST' && ruta === '/buzon/cobrar') {
                const { id } = await leerCuerpo();
                if (!Number.isInteger(id)) return error(400, 'Regalo inválido');
                const r = await repo.cobrarRegalo(uid, id, t);
                return r ? json(r) : error(404, 'Ese regalo ya se cobró o no existe');
            }

            const estadoSobres = async () => (await repo.obtenerSobres(uid)) || {
                contador: Math.max(0, Math.floor(fila.datos.gacha?.contadorGarantia || 0)), gastado: Math.max(0, Math.floor(fila.datos.gacha?.gastado || 0)), gratisDia: null, abiertos: 0,
            };
            if (request.method === 'GET' && ruta === '/sobre/estado') {
                const s = await estadoSobres();
                return json({ contador: s.contador, gastado: s.gastado, gratisDia: s.gratisDia });
            }
            if (request.method === 'POST' && ruta === '/sobre/abrir') {
                const cuerpo = await leerCuerpo();
                const tipo = cuerpo.tipo;
                if (!SOBRES[tipo]) return error(400, 'Sobre inválido');
                if (await repo.contarIntentos(`sobre:${uid}`, ventana) >= LIMITES.sobresHora) return error(429, 'Demasiados sobres seguidos; espera un rato');
                const s = await estadoSobres();
                const hoy = diaUtc(t);
                if (tipo === 'gratis' && s.gratisDia === hoy) return error(409, 'Ya abriste el sobre gratis de hoy');
                const costo = SOBRES[tipo].diamantes;
                if (costo && !(Number.isInteger(cuerpo.diamantes) && cuerpo.diamantes >= costo)) return error(400, 'No te alcanzan los diamantes');
                const r = sortearSobre(tipo, s.contador, () => aleatorio(1e9) / 1e9);
                // Evento MVP corriendo: parte de las leyendas son fragmentos de su MVP
                const eventoMvp = mvpActivo((await repo.listarEventosMvp()).map(e => ({ id: `${PREFIJO_MVP}${e.id}`, mvp: e })), t);
                if (eventoMvp) for (const c of r.cartas) if (c.rareza === 'leyenda' && aleatorio(1000) < probMvpLeyenda(eventoMvp.mvp.categoria) * 1000) c.mvp = eventoMvp.id;
                const nuevo = { contador: r.contador, gastado: s.gastado + costo, gratisDia: tipo === 'gratis' ? hoy : s.gratisDia, abiertos: s.abiertos + SOBRES[tipo].cartas };
                await repo.guardarSobres(uid, nuevo);
                await repo.sumarIntento(`sobre:${uid}`, ventana);
                return json({ cartas: r.cartas, contador: nuevo.contador, gastado: nuevo.gastado, costo, gratisDia: nuevo.gratisDia });
            }

            // ---------------- Subasta del evento MVP (subasta.js)
            const eventosMvp = async () => (await repo.listarEventosMvp()).map(e => ({ id: `${PREFIJO_MVP}${e.id}`, mvp: e }));
            if (request.method === 'POST' && ruta === '/sobre/evento') {
                const cuerpo = await leerCuerpo();
                const tipo = cuerpo.tipo;
                if (!SOBRE_EVENTO[tipo]) return error(400, 'Sobre inválido');
                const activo = mvpActivo(await eventosMvp(), t);
                if (!activo) return error(409, 'No hay ningún evento MVP corriendo');
                if (await repo.contarIntentos(`sobre:${uid}`, ventana) >= LIMITES.sobresHora) return error(429, 'Demasiados sobres seguidos; espera un rato');
                const costo = SOBRE_EVENTO[tipo].diamantes;
                if (!(Number.isInteger(cuerpo.diamantes) && cuerpo.diamantes >= costo)) return error(400, 'No te alcanzan los diamantes');
                const s = await estadoSobres();
                // Mismas cartas que el sobre normal (y la misma garantía); sus leyendas no se vuelven el MVP
                const r = sortearSobre(tipo, s.contador, () => aleatorio(1e9) / 1e9);
                const ev = activo.mvp, reclutar = MVP[ev.categoria].reclutar;
                const antes = await repo.filaSubasta(ev.id, uid);
                const objetivo = antes?.objetivo || sortearObjetivo(() => aleatorio(1e9) / 1e9);
                const cartas = (antes?.cartas || 0) + SOBRE_EVENTO[tipo].cartas;
                const total = fragmentosMvpPorCartas(cartas, reclutar, objetivo);
                const fragmentos = Math.max(0, total - (antes?.mvpFrag || 0));
                const nuevo = { contador: r.contador, gastado: s.gastado + costo, gratisDia: s.gratisDia, abiertos: s.abiertos + SOBRE_EVENTO[tipo].cartas };
                await repo.guardarSobres(uid, nuevo);
                await repo.guardarSubasta({ evento: ev.id, uid, nombre: String(fila.datos.nombre || '').slice(0, 20), cartas, objetivo, mvpFrag: total, actualizado: t });
                await repo.sumarIntento(`sobre:${uid}`, ventana);
                return json({ cartas: r.cartas, contador: nuevo.contador, gastado: nuevo.gastado, costo, gratisDia: nuevo.gratisDia, mvp: { id: activo.id, fragmentos } });
            }
            if (request.method === 'GET' && ruta === '/subasta') {
                const lista = await repo.listarEventosMvp();
                const conId = lista.map(e => ({ id: `${PREFIJO_MVP}${e.id}`, mvp: e }));
                // El que corre ahora o, si no hay, el último que terminó hace menos de 7 días (con sus resultados)
                const elegido = mvpActivo(conId, t) || conId.filter(m => m.mvp.fin <= t && t - m.mvp.fin < DIAS_RESULTADOS_SUBASTA * 86400000).sort((a, b) => b.mvp.fin - a.mvp.fin)[0];
                if (!elegido) return json({ evento: null });
                const ev = elegido.mvp, terminado = ev.fin <= t;
                if (terminado) await repartirSubastas(repo, t, lista);
                const reclutar = MVP[ev.categoria]?.reclutar || 0;
                const filas = ordenarSubasta(await repo.filasSubasta(ev.id));
                const mia = filas.find(f => f.uid === uid) || null;
                return json({
                    evento: { id: ev.id, nombre: ev.nombre, categoria: ev.categoria, jugador: elegido.id, inicio: ev.inicio, fin: ev.fin, terminado },
                    reclutar, total: filas.length,
                    premios: PREMIOS_SUBASTA.map(p => ({ desde: p.desde, hasta: p.hasta === Infinity ? null : p.hasta, minimo: p.minimo, parte: p.parte, diamantes: p.diamantes })),
                    mio: mia ? { lugar: mia.lugar, cartas: mia.cartas, objetivo: mia.objetivo, mvpFrag: mia.mvpFrag, premiado: mia.premiado } : null,
                    top: filas.slice(0, TOP_SUBASTA).map(f => ({ lugar: f.lugar, nombre: f.nombre || 'Jugador', cartas: f.cartas, mio: f.uid === uid })),
                });
            }

            // ---------------- Fase 5: clubes, jefe y guerra
            if (ruta === '/club' || ruta.startsWith('/club/')) {
                if (await repo.contarIntentos(`club:${uid}`, ventana) >= LIMITES.clubHora) return error(429, 'Demasiadas acciones del club; espera un rato');
                await repo.sumarIntento(`club:${uid}`, ventana);
                const nivel = fila.datos.nivelCuenta || 1;
                const pide = (clave) => (desbloqueado(nivel, clave) ? null : error(403, `${textoCandado(clave)} (sube tu progreso a la nube si ya llegaste)`));
                const idClub = await repo.clubDe(uid);
                const club = idClub ? await repo.obtenerClub(idClub) : null;
                const conMiembros = async (c) => {
                    const uids = await repo.miembrosDe(c.id);
                    const perfiles = new Map((await repo.perfilesDe(uids)).map(x => [x.uid, x.perfil]));
                    return {
                        id: c.id, nombre: c.nombre, lider: c.lider, soyLider: c.lider === uid,
                        miembros: uids.map(u => ({ uid: u, perfil: perfiles.get(u) || null })),
                        jefe: jefeDe(c.datos, t), guerra: guerraDe(c.datos, t),
                    };
                };

                if (request.method === 'GET' && ruta === '/club') return json({ club: club ? await conMiembros(club) : null });

                if (request.method === 'POST' && ruta === '/club/crear') {
                    const no = pide('club'); if (no) return no;
                    if (club) return error(409, 'Ya estás en un club');
                    const nombre = limpiarNombreClub((await leerCuerpo()).nombre);
                    if (!nombre) return error(400, 'El nombre del club lleva de 3 a 20 letras');
                    for (let i = 0; i < 8; i++) {
                        const nuevo = { id: generarCodigoClub(aleatorio), nombre, lider: uid, creado: t, datos: {} };
                        if (await repo.crearClub(nuevo, uid, t)) return json({ club: await conMiembros(nuevo) });
                    }
                    return error(503, 'No se pudo crear el club; inténtalo otra vez');
                }

                if (request.method === 'POST' && ruta === '/club/unirse') {
                    const no = pide('club'); if (no) return no;
                    if (club) return error(409, 'Ya estás en un club');
                    const codigo = String((await leerCuerpo()).codigo || '').toUpperCase().replace(/\s/g, '');
                    const destino = codigoValido(codigo) ? await repo.obtenerClub(codigo) : null;
                    if (!destino) return error(404, 'No hay ningún club con ese código');
                    if ((await repo.miembrosDe(destino.id)).length >= CLUB.maxMiembros) return error(409, `El club está lleno (${CLUB.maxMiembros})`);
                    await repo.unirClub(uid, destino.id, t);
                    return json({ club: await conMiembros(destino) });
                }

                if (!club) return error(404, 'No estás en ningún club');

                if (request.method === 'POST' && ruta === '/club/salir') {
                    await repo.salirClub(uid);
                    // Sus equipos dejan el mapa de la guerra de recursos
                    await operarGuerra(repo, t, (estado) => ({ ok: true, estado: quitarJugador(estado, uid), guardar: !!estado.jugadores?.[uid] }));
                    const quedan = await repo.miembrosDe(club.id);
                    if (!quedan.length) await repo.borrarClub(club.id);
                    else if (club.lider === uid) await repo.guardarClub({ ...club, lider: quedan[0] });
                    return json({ club: null });
                }

                if (request.method === 'POST' && ruta === '/club/jefe') {
                    const no = pide('jefeClub'); if (no) return no;
                    const cuerpo = await leerCuerpo();
                    const jefe = jefeDe(club.datos, t);
                    const hoy = diaUtc(t);
                    if (jefe.dias[uid] === hoy) return error(409, 'Ya le pegaste al jefe hoy');
                    if (jefe.vida <= 0) return error(409, 'El jefe de esta semana ya cayó');
                    const goles = Math.max(0, Math.min(30, Math.floor(Number(cuerpo.goles) || 0)));
                    const dano = Math.min(jefe.vida, danoJefe({ gano: cuerpo.gano === true, goles }));
                    const nuevo = { ...jefe, vida: jefe.vida - dano, danos: { ...jefe.danos, [uid]: (jefe.danos[uid] || 0) + dano }, dias: { ...jefe.dias, [uid]: hoy } };
                    await repo.guardarClub({ ...club, datos: { ...club.datos, jefe: nuevo } });
                    return json({ dano, jefe: nuevo, premio: premioJefe({ goles }) });
                }

                if (request.method === 'POST' && ruta === '/club/jefe/cobrar') {
                    const jefe = jefeDe(club.datos, t);
                    if (jefe.vida > 0) return error(409, 'El jefe sigue en pie');
                    if (!jefe.danos[uid]) return error(409, 'Solo cobran los que le pegaron');
                    if (jefe.cobrados[uid]) return error(409, 'Ya cobraste este jefe');
                    const nuevo = { ...jefe, cobrados: { ...jefe.cobrados, [uid]: true } };
                    await repo.guardarClub({ ...club, datos: { ...club.datos, jefe: nuevo } });
                    return json({ jefe: nuevo, premio: PREMIO_JEFE_DERROTADO });
                }

                if (ruta === '/club/guerra') {
                    const no = pide('guerra'); if (no) return no;
                    const semana = semanaDe(t);
                    const idRival = rivalGuerra(await repo.idsClubes(), club.id, semana);
                    const rival = idRival ? await repo.obtenerClub(idRival) : null;
                    if (request.method === 'GET') {
                        return json({
                            semana, puntos: guerraDe(club.datos, t).puntos,
                            rival: rival ? { ...(await conMiembros(rival)), puntos: guerraDe(rival.datos, t).puntos } : null,
                        });
                    }
                    if (request.method === 'POST') {
                        if (!rival) return error(409, 'Esta semana tu club no tiene rival (hacen falta al menos 2 clubes)');
                        const gano = (await leerCuerpo()).gano === true;
                        const g = guerraDe(club.datos, t);
                        const hoy = diaUtc(t);
                        const mios = g.combates[uid]?.dia === hoy ? g.combates[uid].n : 0;
                        if (mios >= GUERRA.combatesDia) return error(409, `Ya jugaste tus ${GUERRA.combatesDia} combates de guerra de hoy`);
                        const nuevo = { ...g, puntos: g.puntos + (gano ? GUERRA.puntosGana : GUERRA.puntosPierde), combates: { ...g.combates, [uid]: { dia: hoy, n: mios + 1 } } };
                        await repo.guardarClub({ ...club, datos: { ...club.datos, guerra: nuevo } });
                        return json({ puntos: nuevo.puntos, premio: premioGuerra(gano), quedan: GUERRA.combatesDia - mios - 1 });
                    }
                }
                return error(404, 'Ruta no encontrada');
            }

            // ---------------- Guerra de recursos: el mapa vive en meta('guerraRecursos') con versión (sin pisarse)
            if (ruta === '/guerra-recursos' || ruta.startsWith('/guerra-recursos/')) {
                if (await repo.contarIntentos(`guerra:${uid}`, ventana) >= LIMITES.guerraHora) return error(429, 'Demasiadas acciones en la guerra; espera un rato');
                await repo.sumarIntento(`guerra:${uid}`, ventana);
                const nivel = fila.datos.nivelCuenta || 1;
                if (!desbloqueado(nivel, 'guerraRecursos')) return error(403, `${textoCandado('guerraRecursos')} (sube tu progreso a la nube si ya llegaste)`);
                const idClub = await repo.clubDe(uid);
                const club = idClub ? await repo.obtenerClub(idClub) : null;
                // Poder de tus dos equipos: lo calcula el servidor con tu perfil público y el catálogo
                const perfil = (await repo.perfilesDe([uid]))[0]?.perfil || null;
                const cat = await catalogoPublico(repo);
                const medias = new Map([...cat.jugadores, ...cat.mvps].map(j => [j.id, j.media]));
                const mediaDe = (id) => (medias.has(id) ? medias.get(id) : null);
                const poderes = Object.fromEntries(GUERRA_RECURSOS.equipos.map(c => [c, perfil ? poderEquipo(perfil, c, mediaDe) : 0]));
                // Sin catálogo en el Worker (solo pasa en local) se usa el poder que subió el teléfono para el equipo A
                if (!cat.jugadores.length && perfil) poderes.A = Math.max(0, Math.min(1e9, Number(perfil.poderTotal) || 0));
                const preparar = (estado) => (club ? conJugador(liquidar(estado, t), uid, club.id, club.nombre) : estado);

                if (request.method === 'GET' && ruta === '/guerra-recursos') {
                    const r = await operarGuerra(repo, t, (estado) => ({ estado: preparar(estado), guardar: false }));
                    return json(vistaGuerra(r.estado, uid, t, poderes));
                }
                if (request.method !== 'POST') return error(404, 'Ruta no encontrada');
                if (!club) return error(409, 'Necesitas estar en un club para la guerra de recursos');
                const cuerpo = await leerCuerpo();
                if (ruta === '/guerra-recursos/atacar') {
                    const cual = cuerpo.cual === 'B' ? 'B' : 'A';
                    const r = await operarGuerra(repo, t, (estado) => {
                        const a = atacar(preparar(estado), { uid, nombre: perfil?.nombre || fila.datos.nombre, club: club.id, nombreClub: club.nombre, cual, poder: poderes[cual], posicion: Number(cuerpo.posicion), ahora: t });
                        return a.ok ? { ...a, guardar: true } : a;
                    });
                    if (!r.ok) return error(r.conflicto ? 503 : 409, r.motivo);
                    return json({ gano: r.gano, ataque: r.ataque, defensa: r.defensa, antes: r.antes, primeraZona: r.primeraZona, vista: vistaGuerra(r.estado, uid, t, poderes) });
                }
                if (ruta === '/guerra-recursos/reforzar') {
                    const cual = cuerpo.cual === 'B' ? 'B' : 'A';
                    const r = await operarGuerra(repo, t, (estado) => {
                        const a = reforzar(preparar(estado), { uid, nombre: perfil?.nombre || fila.datos.nombre, club: club.id, nombreClub: club.nombre, cual, poder: poderes[cual], posicion: Number(cuerpo.posicion), ahora: t });
                        return a.ok ? { ...a, guardar: true } : a;
                    });
                    if (!r.ok) return error(r.conflicto ? 503 : 409, r.motivo);
                    return json({ dejo: r.dejo, vista: vistaGuerra(r.estado, uid, t, poderes) });
                }
                if (ruta === '/guerra-recursos/comprar') {
                    const r = await operarGuerra(repo, t, (estado) => {
                        const a = comprarGuerra(preparar(estado), uid, String(cuerpo.articulo || ''), { posicion: Number(cuerpo.posicion) || 0, ahora: t });
                        return a.ok ? { ...a, guardar: true } : a;
                    });
                    if (!r.ok) return error(r.conflicto ? 503 : 409, r.motivo);
                    return json({ vista: vistaGuerra(r.estado, uid, t, poderes) });
                }
                if (ruta === '/guerra-recursos/cobrar') {
                    const r = await operarGuerra(repo, t, (estado) => {
                        const c = cobrar(preparar(estado), uid, t);
                        return { ok: true, ...c, guardar: Object.keys(c.recursos).length > 0 };
                    });
                    if (!r.ok) return error(503, r.motivo);
                    let regalo = null;
                    if (Object.keys(r.recursos).length) {
                        const id = await repo.crearRegalo({ uid, recursos: r.recursos, mensaje: `Guerra de recursos: producción de ${club.nombre}`.slice(0, 140), creado: t });
                        regalo = { id, recursos: r.recursos };
                    }
                    return json({ regalo, vista: vistaGuerra(r.estado, uid, t, poderes) });
                }
                if (ruta === '/guerra-recursos/mejorar') {
                    const r = await operarGuerra(repo, t, (estado) => {
                        const m = mejorarStatGuerra(preparar(estado), uid, String(cuerpo.stat || ''));
                        return m.ok ? { ...m, guardar: true } : m;
                    });
                    if (!r.ok) return error(r.conflicto ? 503 : 409, r.motivo);
                    return json({ vista: vistaGuerra(r.estado, uid, t, poderes) });
                }
                return error(404, 'Ruta no encontrada');
            }

            if (request.method === 'POST' && ruta === '/cuenta/cambiar-llave') {
                const llave = await llaveLibre();
                if (!llave) return error(503, 'No se pudo generar la llave; inténtalo otra vez');
                await repo.cambiarLlave({ uid, nueva: llave, ahora: t });
                return json({ llave });
            }

            if (request.method === 'POST' && ruta === '/sync') {
                const cuerpo = await leerCuerpo();
                if (fila.ultimaSync && t - fila.ultimaSync < ESPERA_SYNC_MS) {
                    return error(429, 'Espera 2 horas entre subidas', { faltaMs: fila.ultimaSync + ESPERA_SYNC_MS - t });
                }
                if (cuerpo.version !== fila.version + 1) return error(409, 'Hay una versión más nueva en la nube', respuestaUsuario(fila));
                const cobrados = await repo.regalosSinSincronizar(uid);   // regalos del administrador ya cobrados en el teléfono
                const v = validarSync(fila.datos, cuerpo.datos, { ahora: t, referencia: fila.ultimaSync || fila.datos.creado || t, sobres: await repo.obtenerSobres(uid), club: await repo.clubDe(uid), mvps: mapaMvps(await repo.listarEventosMvp()), regalos: sumarRegalos(cobrados), bases: mapaBases(await repo.leerMeta('bases')) });
                if (!v.ok) return error(422, v.motivo);
                const guardado = await repo.guardarSync({
                    uid, versionAnterior: fila.version, version: cuerpo.version, ahora: t, datos: v.datos, perfil: perfilPublico(v.datos, t),
                });
                if (!guardado) return error(409, 'Hay una versión más nueva en la nube', respuestaUsuario(await repo.obtenerUsuario(uid)));
                await repo.marcarRegalosSincronizados(cobrados.map(r => r.id));
                return json({ version: cuerpo.version, ultimaSync: t });
            }

            return error(404, 'Ruta no encontrada');
        } catch (e) {
            if (e.status) return error(e.status, e.message);
            console.error(e);
            return error(500, 'Error del servidor');
        }
    };
}
