// Rutas del administrador del juego gacha (panel en /juego/admin/). Todas con el token de administrador
// salvo /admin/entrar. La contraseña nunca se guarda en texto: se compara contra la huella ADMIN_HASH.
//
//   POST /admin/entrar                 { usuario, password } → { token, usuario, vence }   (5 intentos por hora)
//   GET  /admin/estado                 → números generales y el último resumen diario
//   GET  /admin/usuarios?q=texto       → hasta 50 cuentas (por nombre, uid o llave exacta)
//   GET  /admin/usuario/{uid}          → la cuenta completa, su club y sus sobres
//   POST /admin/usuario/{uid}/bloquear { bloqueado, motivo } → la cuenta no puede entrar ni subir
//   POST /admin/usuario/{uid}/borrar   { confirmar: uid }    → borra la cuenta, su llave, perfil, sobres y club
//   POST /admin/usuario/{uid}/regalo   { recursos, mensaje } → deja un regalo en su buzón (lo cobra al abrir el gacha)
//   GET  /admin/clubes                 → clubes con número de miembros
//   POST /admin/club/{id}/borrar       { confirmar: id }
//   POST /admin/resumen                → arma el resumen diario ahora (como el Cron)
//   GET  /admin/registro               → lo último que hizo el administrador
//   GET  /admin/catalogo               → versión, jugadores que hay en Cloudflare y eventos MVP
//   POST /admin/catalogo               { jugadores, modo: 'todos'|'nuevos' } → { guardados, total, version } (en lotes de ≤ 60)
//   POST /admin/evento                 { id, nombre, jugador, categoria: 'SP'|'SS'|'SSS', poderes, inicio, fin } → crea o edita
//   POST /admin/evento/{id}/terminar   → lo termina ahora (los que ya tienen al MVP lo conservan)
//   POST /admin/evento/{id}/borrar     → solo si todavía no empieza
import { firmarTokenAdmin, verificarToken, esAdmin, PREFIJO_ADMIN, DURACION_ADMIN_MS } from './token.js';
import { claveCorrecta } from './clave.js';
import { limpiarLlave, llaveValida } from '../../public/js/juego/gacha/reglas.js';
import { codigoValido } from '../../public/js/juego/gacha/social.js';
import { validarEventoMvp, esIdMvp } from '../../public/js/juego/gacha/mvp.js';
import { limpiarRegalo, textoRegalo } from '../../public/js/juego/gacha/regalos.js';
import { BASES, baseValida } from '../../public/js/juego/gacha/progreso.js';

export const LOTE_CATALOGO = 60;
const STATS = ['tiro', 'velocidad', 'pase', 'defensa', 'control', 'porteria'];
const esNum = (v) => typeof v === 'number' && Number.isFinite(v);

/** Revisa un jugador del catálogo que manda el panel (sale de armarCatalogo con los datos de Firebase). */
export function limpiarJugadorCatalogo(j) {
    if (!j || typeof j !== 'object' || typeof j.id !== 'string' || !/^[\w-]{1,64}$/.test(j.id) || esIdMvp(j.id)) return null;
    if (typeof j.nombre !== 'string' || !j.nombre.trim() || j.nombre.length > 60) return null;
    if (STATS.some(k => !esNum(j[k]) || j[k] < 1 || j[k] > 99) || !esNum(j.media)) return null;
    const { mvp, baseId, ...resto } = j;
    const texto = JSON.stringify(resto);
    return texto.length <= 8000 ? JSON.parse(texto) : null;
}

/** Nueva versión del catálogo (el juego baja el catálogo otra vez cuando cambia). */
const subirVersion = async (repo, t) => repo.guardarMeta('catalogo', { version: t, actualizado: t });

export const LIMITES_ADMIN = { entrarIp: 5, entrarTotal: 30 };

/**
 * `ctx`: { repo, secreto, adminUsuario, adminHash, armarResumen(repo, ahora) }. Regresa
 * `manejarAdmin(request, ruta, { json, error, leerCuerpo, ip, ventana, t })` o null si la ruta no es /admin.
 */
export function crearAdmin({ repo, secreto, adminUsuario, adminHash, armarResumen }) {
    const anotar = (t, usuario, accion, detalle) => repo.registrarAdmin({ cuando: t, usuario, accion, detalle });

    return async function manejarAdmin(request, ruta, { json, error, leerCuerpo, ip, ventana, t }) {
        if (!ruta.startsWith('/admin/')) return null;
        if (!adminUsuario || !adminHash) return error(503, 'El administrador no está configurado (faltan ADMIN_USUARIO y ADMIN_HASH)');

        if (request.method === 'POST' && ruta === '/admin/entrar') {
            const claveIp = `admin:ip:${ip}`, claveTotal = 'admin:total';
            if (await repo.contarIntentos(claveIp, ventana) >= LIMITES_ADMIN.entrarIp || await repo.contarIntentos(claveTotal, ventana) >= LIMITES_ADMIN.entrarTotal) {
                return error(429, 'Demasiados intentos; espera una hora');
            }
            const { usuario, password } = await leerCuerpo();
            const usuarioOk = typeof usuario === 'string' && usuario.trim().toLowerCase() === adminUsuario.toLowerCase();
            // Siempre se calcula la huella (aunque el usuario esté mal) para no dar pistas por el tiempo
            const claveOk = await claveCorrecta(String(password || ''), adminHash);
            if (!usuarioOk || !claveOk) {
                await repo.sumarIntento(claveIp, ventana);
                await repo.sumarIntento(claveTotal, ventana);
                return error(401, 'Usuario o contraseña incorrectos');
            }
            await anotar(t, adminUsuario, 'entrar', `IP ${ip}`);
            return json({ token: await firmarTokenAdmin(adminUsuario, secreto, t), usuario: adminUsuario, vence: t + DURACION_ADMIN_MS });
        }

        const token = (request.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
        const quien = await verificarToken(token, secreto, t);
        if (!esAdmin(quien) || quien.slice(PREFIJO_ADMIN.length) !== adminUsuario) return error(401, 'Sesión de administrador vencida o inválida');
        const yo = adminUsuario;

        if (request.method === 'GET' && ruta === '/admin/estado') {
            return json({ ...(await repo.estadisticas(t)), resumen: await repo.leerMeta('resumen'), ahora: t });
        }

        if (request.method === 'GET' && ruta === '/admin/usuarios') {
            const q = String(new URL(request.url).searchParams.get('q') || '').trim().slice(0, 60);
            const llave = limpiarLlave(q);
            if (llaveValida(llave)) {
                const uid = await repo.uidDeLlave(llave);
                const lista = uid ? (await repo.buscarUsuarios(uid, 1)) : [];
                return json({ usuarios: lista });
            }
            return json({ usuarios: await repo.buscarUsuarios(q.replace(/[%_]/g, ''), 50) });
        }

        const mu = ruta.match(/^\/admin\/usuario\/([\w-]{1,64})(\/bloquear|\/borrar|\/regalo)?$/);
        if (mu) {
            const uid = mu[1], accion = mu[2];
            const fila = await repo.obtenerUsuario(uid);
            if (!fila) return error(404, 'No existe esa cuenta');
            if (request.method === 'GET' && !accion) {
                const club = await repo.clubDe(uid);
                const { claveAcceso: llave = '', ...datos } = fila.datos;   // la llave va aparte (el panel la oculta)
                return json({ ...fila, datos, llave, club: club ? await repo.obtenerClub(club) : null, sobres: await repo.obtenerSobres(uid), regalos: await repo.regalosDe(uid, 30) });
            }
            if (request.method === 'POST' && accion === '/bloquear') {
                const { bloqueado, motivo = '' } = await leerCuerpo();
                await repo.bloquearUsuario(uid, !!bloqueado);
                await anotar(t, yo, bloqueado ? 'bloquear' : 'desbloquear', `${uid} ${fila.datos.nombre || ''} ${String(motivo).slice(0, 200)}`.trim());
                return json({ ok: true, bloqueado: !!bloqueado });
            }
            if (request.method === 'POST' && accion === '/regalo') {
                const v = limpiarRegalo(await leerCuerpo());
                if (!v.ok) return error(400, v.motivo);
                const id = await repo.crearRegalo({ uid, recursos: v.recursos, mensaje: v.mensaje, creado: t });
                await anotar(t, yo, 'regalo', `${uid} ${fila.datos.nombre || ''}: ${textoRegalo(v.recursos)}${v.mensaje ? ` «${v.mensaje}»` : ''}`.trim());
                return json({ ok: true, id, recursos: v.recursos });
            }
            if (request.method === 'POST' && accion === '/borrar') {
                const { confirmar } = await leerCuerpo();
                if (confirmar !== uid) return error(400, 'Para borrar, confirma con el uid de la cuenta');
                // Si era de un club: sale como en /club/salir (el club se borra si queda vacío o pasa el liderazgo)
                const idClub = await repo.clubDe(uid);
                await repo.borrarUsuario(uid);
                if (idClub) {
                    const club = await repo.obtenerClub(idClub);
                    const quedan = await repo.miembrosDe(idClub);
                    if (club && !quedan.length) await repo.borrarClub(idClub);
                    else if (club && club.lider === uid) await repo.guardarClub({ ...club, lider: quedan[0] });
                }
                await anotar(t, yo, 'borrar cuenta', `${uid} ${fila.datos.nombre || ''}`.trim());
                return json({ ok: true });
            }
            return error(404, 'Ruta no encontrada');
        }

        if (request.method === 'GET' && ruta === '/admin/clubes') return json({ clubes: await repo.listarClubes(200) });

        const mc = ruta.match(/^\/admin\/club\/([^/]+)\/borrar$/);
        if (mc && request.method === 'POST' && codigoValido(mc[1])) {
            const { confirmar } = await leerCuerpo();
            if (confirmar !== mc[1]) return error(400, 'Para borrar, confirma con el código del club');
            const club = await repo.obtenerClub(mc[1]);
            if (!club) return error(404, 'No existe ese club');
            await repo.borrarClubCompleto(mc[1]);
            await anotar(t, yo, 'borrar club', `${club.id} ${club.nombre}`);
            return json({ ok: true });
        }

        if (request.method === 'POST' && ruta === '/admin/resumen') {
            const r = await armarResumen(repo, t);
            await anotar(t, yo, 'armar resumen', `${r.fecha}: ${r.perfiles} perfiles`);
            return json(r);
        }

        if (request.method === 'GET' && ruta === '/admin/registro') return json({ registro: await repo.leerRegistro(100) });

        // ---- Catálogo de jugadores en Cloudflare
        if (request.method === 'GET' && ruta === '/admin/catalogo') {
            const [lista, eventos, meta, bases] = await Promise.all([repo.leerCatalogo(), repo.listarEventosMvp(), repo.leerMeta('catalogo'), repo.leerMeta('bases')]);
            return json({
                version: meta?.version || 0, actualizado: meta?.actualizado || null, total: lista.length, eventos,
                jugadores: lista.map(j => ({ id: j.id, nombre: j.nombre, media: j.media, estilo: j.estilo, base: bases?.mapa?.[j.id] || 'C' })),
            });
        }
        // Categoría base de un jugador (C, B, A, S, SR, SSR o UR): marca hasta dónde asciende (UR o SSS)
        if (request.method === 'POST' && ruta === '/admin/catalogo/base') {
            const { id, base } = await leerCuerpo();
            if (!baseValida(base)) return error(400, `Base: ${BASES.join(', ')}`);
            if (typeof id !== 'string' || !(await repo.idsCatalogo()).has(id)) return error(404, 'Ese jugador no está en el catálogo de Cloudflare');
            const mapa = { ...((await repo.leerMeta('bases'))?.mapa || {}) };
            if (base === 'C') delete mapa[id]; else mapa[id] = base;
            await repo.guardarMeta('bases', { mapa });
            await subirVersion(repo, t);
            await anotar(t, yo, 'base de jugador', `${id} → ${base}`);
            return json({ ok: true, id, base });
        }
        if (request.method === 'POST' && ruta === '/admin/catalogo') {
            const { jugadores, modo } = await leerCuerpo();
            if (!Array.isArray(jugadores) || !jugadores.length || jugadores.length > LOTE_CATALOGO) return error(400, `Manda de 1 a ${LOTE_CATALOGO} jugadores por vez`);
            if (!['todos', 'nuevos'].includes(modo)) return error(400, 'Modo: todos o nuevos');
            const limpios = jugadores.map(limpiarJugadorCatalogo);
            const malo = limpios.findIndex(j => !j);
            if (malo >= 0) return error(400, `Jugador inválido: ${String(jugadores[malo]?.nombre || jugadores[malo]?.id || malo).slice(0, 60)}`);
            const guardados = await repo.guardarCatalogo(limpios, t, modo === 'nuevos');
            if (guardados) await subirVersion(repo, t);
            await anotar(t, yo, modo === 'nuevos' ? 'catálogo: nuevos' : 'catálogo: todos', `${guardados} de ${limpios.length} guardados`);
            return json({ guardados, total: (await repo.idsCatalogo()).size, version: (await repo.leerMeta('catalogo'))?.version || 0 });
        }

        // ---- Eventos MVP
        if (request.method === 'POST' && ruta === '/admin/evento') {
            const v = validarEventoMvp(await leerCuerpo(), await repo.idsCatalogo());
            if (!v.ok) return error(400, v.motivo);
            const antes = (await repo.listarEventosMvp()).find(e => e.id === v.evento.id);
            // Ya empezado: no se cambia el jugador ni la categoría (hay cuentas que ya lo tienen)
            if (antes && antes.inicio <= t && (antes.jugador !== v.evento.jugador || antes.categoria !== v.evento.categoria)) {
                return error(409, 'El evento ya empezó: no se puede cambiar el jugador ni la categoría');
            }
            await repo.guardarEventoMvp(v.evento, t);
            await subirVersion(repo, t);
            await anotar(t, yo, antes ? 'editar evento MVP' : 'crear evento MVP', `${v.evento.id} ${v.evento.categoria} ${v.evento.jugador} [${v.evento.poderes.join(', ')}]`);
            return json({ ok: true, evento: v.evento });
        }
        const me = ruta.match(/^\/admin\/evento\/([a-z0-9]{3,24})\/(terminar|borrar)$/);
        if (me && request.method === 'POST') {
            const e = (await repo.listarEventosMvp()).find(x => x.id === me[1]);
            if (!e) return error(404, 'No existe ese evento');
            if (me[2] === 'terminar') {
                if (e.fin <= t) return error(409, 'Ese evento ya terminó');
                await repo.guardarEventoMvp({ ...e, fin: Math.max(e.inicio + 1, t) }, t);
                await anotar(t, yo, 'terminar evento MVP', e.id);
            } else {
                if (e.inicio <= t) return error(409, 'Ya empezó: termínalo en vez de borrarlo (los que tienen al MVP lo conservan)');
                await repo.borrarEventoMvp(e.id);
                await anotar(t, yo, 'borrar evento MVP', e.id);
            }
            await subirVersion(repo, t);
            return json({ ok: true });
        }

        return error(404, 'Ruta no encontrada');
    };
}
