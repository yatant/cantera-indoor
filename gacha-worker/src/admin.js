// Rutas del administrador del juego gacha (panel en /juego/admin/). Todas con el token de administrador
// salvo /admin/entrar. La contraseña nunca se guarda en texto: se compara contra la huella ADMIN_HASH.
//
//   POST /admin/entrar                 { usuario, password } → { token, usuario, vence }   (5 intentos por hora)
//   GET  /admin/estado                 → números generales y el último resumen diario
//   GET  /admin/usuarios?q=texto       → hasta 50 cuentas (por nombre, uid o llave exacta)
//   GET  /admin/usuario/{uid}          → la cuenta completa, su club y sus sobres
//   POST /admin/usuario/{uid}/bloquear { bloqueado, motivo } → la cuenta no puede entrar ni subir
//   POST /admin/usuario/{uid}/borrar   { confirmar: uid }    → borra la cuenta, su llave, perfil, sobres y club
//   GET  /admin/clubes                 → clubes con número de miembros
//   POST /admin/club/{id}/borrar       { confirmar: id }
//   POST /admin/resumen                → arma el resumen diario ahora (como el Cron)
//   GET  /admin/registro               → lo último que hizo el administrador
import { firmarTokenAdmin, verificarToken, esAdmin, PREFIJO_ADMIN, DURACION_ADMIN_MS } from './token.js';
import { claveCorrecta } from './clave.js';
import { limpiarLlave, llaveValida } from '../../public/js/juego/gacha/reglas.js';
import { codigoValido } from '../../public/js/juego/gacha/social.js';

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

        const mu = ruta.match(/^\/admin\/usuario\/([\w-]{1,64})(\/bloquear|\/borrar)?$/);
        if (mu) {
            const uid = mu[1], accion = mu[2];
            const fila = await repo.obtenerUsuario(uid);
            if (!fila) return error(404, 'No existe esa cuenta');
            if (request.method === 'GET' && !accion) {
                const club = await repo.clubDe(uid);
                const { claveAcceso: llave = '', ...datos } = fila.datos;   // la llave va aparte (el panel la oculta)
                return json({ ...fila, datos, llave, club: club ? await repo.obtenerClub(club) : null, sobres: await repo.obtenerSobres(uid) });
            }
            if (request.method === 'POST' && accion === '/bloquear') {
                const { bloqueado, motivo = '' } = await leerCuerpo();
                await repo.bloquearUsuario(uid, !!bloqueado);
                await anotar(t, yo, bloqueado ? 'bloquear' : 'desbloquear', `${uid} ${fila.datos.nombre || ''} ${String(motivo).slice(0, 200)}`.trim());
                return json({ ok: true, bloqueado: !!bloqueado });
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

        return error(404, 'Ruta no encontrada');
    };
}
