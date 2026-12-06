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
//   POST /sobre/abrir           (token) { tipo: 'gratis'|'uno'|'diez', diamantes } → { cartas, contador, gastado, costo, gratisDia }
//        El sorteo y la garantía los hace el Worker (fase 4, anti-trampas fuerte); el /sync revisa que los
//        diamantes gastados y la garantía del teléfono cuadren con esto.
import {
    nuevoUsuario, generarLlave, limpiarLlave, llaveValida, validarSync, perfilPublico, ESPERA_SYNC_MS, HORA_MS, TAMANO_MAXIMO,
} from '../../public/js/juego/gacha/reglas.js';
import { firmarToken, verificarToken } from './token.js';
import { SOBRES, sortearSobre } from '../../public/js/juego/gacha/economia.js';

/** Topes de intentos por hora (tabla intentos). */
export const LIMITES = { entrarDispositivo: 5, entrarIp: 50, crearIp: 10, sobresHora: 60 };

/** Día UTC del servidor (para el sobre gratis). */
export const diaUtc = (ms) => new Date(ms).toISOString().slice(0, 10);

/** Entero 0..n-1 con crypto (sin sesgo). */
export function aleatorioSeguro(n) {
    const tope = Math.floor(0x100000000 / n) * n;
    const b = new Uint32Array(1);
    do crypto.getRandomValues(b); while (b[0] >= tope);
    return b[0] % n;
}

export function crearManejador({ repo, secreto, origenes, ahora = () => Date.now(), aleatorio = aleatorioSeguro }) {
    const permitidos = new Set(origenes);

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
                return json({ uid, token: await firmarToken(uid, secreto, t), ...respuestaUsuario(fila) });
            }

            const token = (request.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '');
            const uid = await verificarToken(token, secreto, t);
            if (!uid) return error(401, 'Sesión vencida o inválida');
            const fila = await repo.obtenerUsuario(uid);
            if (!fila) return error(404, 'La cuenta ya no existe');

            if (request.method === 'GET' && ruta === '/usuario') return json(respuestaUsuario(fila));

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
                const nuevo = { contador: r.contador, gastado: s.gastado + costo, gratisDia: tipo === 'gratis' ? hoy : s.gratisDia, abiertos: s.abiertos + SOBRES[tipo].cartas };
                await repo.guardarSobres(uid, nuevo);
                await repo.sumarIntento(`sobre:${uid}`, ventana);
                return json({ cartas: r.cartas, contador: nuevo.contador, gastado: nuevo.gastado, costo, gratisDia: nuevo.gratisDia });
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
                const v = validarSync(fila.datos, cuerpo.datos, { ahora: t, referencia: fila.ultimaSync || fila.datos.creado || t, sobres: await repo.obtenerSobres(uid) });
                if (!v.ok) return error(422, v.motivo);
                const guardado = await repo.guardarSync({
                    uid, versionAnterior: fila.version, version: cuerpo.version, ahora: t, datos: v.datos, perfil: perfilPublico(v.datos, t),
                });
                if (!guardado) return error(409, 'Hay una versión más nueva en la nube', respuestaUsuario(await repo.obtenerUsuario(uid)));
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
