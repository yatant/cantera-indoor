// Juego gacha: la cuenta en este teléfono. El juego siempre lee y escribe la copia de IndexedDB; a la nube
// (Worker de Cloudflare) se sube una vez al día y en momentos importantes, con al menos 2 h entre subidas
// (pestaña «Guardado y sync», reglas 4 a 10). Las decisiones están en reglas.js (decidirSync).
import * as almacen from './almacen.js';
import { crearServidor } from './servidor.js';
import { decidirSync, poderJugador, normalizarUsuario, diaDe } from './reglas.js';
import { aplicarSobre } from './economia.js';

// pendiente = hay un evento importante por subir; sucio = hay cambios en el teléfono que la nube no tiene
const LOCALES = ['usuario', 'token', 'llave', 'pendiente', 'sucio', 'rechazo'];

export function crearSesion(urlBase) {
    const servidor = crearServidor(urlBase);
    let usuario = null, catalogo = [], subiendo = null;

    const porId = () => new Map(catalogo.map(j => [j.id, j]));
    /** Poder total del equipo titular (sale en el perfil público). */
    function poderTotal(u) {
        const m = porId();
        return (u.alineacion || []).reduce((t, id) => t + (m.get(id) ? poderJugador(m.get(id).media, u.jugadores[id]) : 0), 0);
    }

    async function dispositivo() {
        let d = await almacen.leer('dispositivo');
        if (!d) { d = crypto.randomUUID?.() || `${Date.now()}-${Math.random()}`; await almacen.guardar('dispositivo', d); }
        return d;
    }

    async function guardarDeServidor(r, llave) {
        usuario = normalizarUsuario({ ...r.datos, version: r.version, ultimaSync: r.ultimaSync });
        await almacen.guardar('usuario', usuario);
        if (r.token) await almacen.guardar('token', r.token);
        if (llave) await almacen.guardar('llave', llave);
        await almacen.guardar('pendiente', false);
        await almacen.guardar('sucio', false);
        await almacen.borrar('rechazo');
    }

    return {
        get usuario() {
            // Al cambiar de día se renuevan las misiones y los topes del día
            if (usuario && usuario.diario?.fecha !== diaDe(Date.now())) usuario = normalizarUsuario(usuario);
            return usuario;
        },
        get catalogo() { return catalogo; },
        porId,

        /** Lee la cuenta de este teléfono (null si no hay). */
        async cargar() {
            usuario = normalizarUsuario(await almacen.leer('usuario'));
            catalogo = (await almacen.leer('catalogo')) || [];
            return usuario;
        },

        /** Guarda la copia del catálogo (solo al crear la cuenta o si este teléfono no la tiene). */
        async ponerCatalogo(lista) {
            catalogo = lista;
            await almacen.guardar('catalogo', lista);
        },

        async crearCuenta() {
            const r = await servidor.crear();
            if (!r.ok) return r;
            await guardarDeServidor(r.datos, r.datos.llave);
            return r;
        },

        async entrar(llave) {
            const r = await servidor.entrar(llave, await dispositivo());
            if (!r.ok) return r;
            await guardarDeServidor(r.datos, llave);
            return r;
        },

        /** Guarda en el teléfono después de cada acción. `evento` = algo importante que conviene subir pronto. */
        async guardarLocal(nuevo, { evento = false } = {}) {
            usuario = { ...nuevo, poderTotal: poderTotal(nuevo) };
            await almacen.guardar('usuario', usuario);
            await almacen.guardar('sucio', true);
            if (evento) await almacen.guardar('pendiente', true);
        },

        /** Estado de la nube para mostrar: { ultimaSync, pendiente, sinSubir, rechazo }. */
        async estadoNube() {
            const pendiente = !!(await almacen.leer('pendiente'));
            return { ultimaSync: usuario?.ultimaSync || null, pendiente, sinSubir: pendiente || !!(await almacen.leer('sucio')), rechazo: await almacen.leer('rechazo') };
        },

        /**
         * Sube a la nube si toca. Regresa { resultado: 'subido' | 'nada' | 'esperar' | 'sinConexion' |
         * 'conflicto' | 'rechazado' | 'error', servidor?, motivo? }. Nunca bloquea el juego.
         */
        async sincronizar({ manual = false } = {}) {
            if (subiendo) return subiendo;
            subiendo = (async () => {
                if (!usuario) return { resultado: 'nada' };
                const pendiente = !!(await almacen.leer('pendiente'));
                const decision = decidirSync({ ultimaSync: usuario.ultimaSync, pendiente, manual, ahora: Date.now() });
                if (decision !== 'subir') {
                    if (decision === 'esperar' && manual) await almacen.guardar('pendiente', true);
                    return { resultado: decision };
                }
                // Los sobres los lleva el Worker: antes de subir se copia su garantía y lo gastado
                const est = await servidor.estadoSobres(await almacen.leer('token'));
                if (est.ok) usuario = { ...usuario, gacha: { ...usuario.gacha, contadorGarantia: est.datos.contador, gastado: est.datos.gastado, gratisDia: est.datos.gratisDia } };
                const subir = async () => {
                    const { version, ultimaSync, ...datos } = usuario;
                    return servidor.sync(await almacen.leer('token'), version + 1, datos);
                };
                let r = await subir();
                if (r.status === 401) {
                    // Sesión vencida: se vuelve a entrar con la llave guardada y se reintenta una vez
                    const llave = await almacen.leer('llave');
                    const e = llave ? await servidor.entrar(llave, await dispositivo()) : null;
                    if (e?.ok) { await almacen.guardar('token', e.datos.token); r = await subir(); }
                }
                if (r.ok) {
                    usuario = { ...usuario, version: r.datos.version, ultimaSync: r.datos.ultimaSync };
                    await almacen.guardar('usuario', usuario);
                    await almacen.guardar('pendiente', false);
                    await almacen.guardar('sucio', false);
                    await almacen.borrar('rechazo');
                    return { resultado: 'subido' };
                }
                if (r.status === 0) { await almacen.guardar('pendiente', true); return { resultado: 'sinConexion' }; }
                if (r.status === 429) { await almacen.guardar('pendiente', true); return { resultado: 'esperar' }; }
                if (r.status === 409) return { resultado: 'conflicto', servidor: r.datos };
                if (r.status === 422) { await almacen.guardar('rechazo', r.datos?.error || 'Datos no válidos'); return { resultado: 'rechazado', motivo: r.datos?.error }; }
                return { resultado: 'error' };
            })();
            try { return await subiendo; } finally { subiendo = null; }
        },

        /** Conflicto con otro teléfono: 'nube' usa lo de la nube; 'local' se queda con este y lo sube cuando se pueda. */
        async resolverConflicto(eleccion, servidorDatos) {
            if (eleccion === 'nube') {
                await guardarDeServidor(servidorDatos);
            } else {
                usuario = { ...usuario, version: servidorDatos.version, ultimaSync: servidorDatos.ultimaSync };
                await almacen.guardar('usuario', usuario);
                await almacen.guardar('pendiente', true);
                await almacen.guardar('sucio', true);
            }
        },

        /** Reemplaza la copia del teléfono con la de la nube. */
        async bajarDeNube() {
            const r = await servidor.usuario(await almacen.leer('token'));
            if (r.ok) await guardarDeServidor(r.datos);
            return r;
        },

        /**
         * Abre un sobre en el Worker (fase 4: el sorteo y la garantía son del servidor). Regresa
         * { ok, recibio: [{ id, rareza, cantidad }] } o el error del servidor.
         */
        async abrirSobre(tipo) {
            let r = await servidor.abrirSobre(await almacen.leer('token'), tipo, usuario.recursos.diamantes || 0);
            if (r.status === 401) {
                const llave = await almacen.leer('llave');
                const e = llave ? await servidor.entrar(llave, await dispositivo()) : null;
                if (e?.ok) { await almacen.guardar('token', e.datos.token); r = await servidor.abrirSobre(e.datos.token, tipo, usuario.recursos.diamantes || 0); }
            }
            if (!r.ok) return r;
            const a = aplicarSobre(usuario, catalogo, r.datos);
            await this.guardarLocal(a.usuario, { evento: (r.datos.costo || 0) > 0 });
            return { ok: true, recibio: a.recibio };
        },

        async cambiarLlave() {
            const r = await servidor.cambiarLlave(await almacen.leer('token'));
            if (!r.ok) return r;
            await almacen.guardar('llave', r.datos.llave);
            usuario = { ...usuario, claveAcceso: r.datos.llave };
            await almacen.guardar('usuario', usuario);
            return r;
        },

        /** Quita la cuenta de este teléfono (sigue en la nube; se vuelve a entrar con la llave). */
        async salir() {
            for (const c of LOCALES) await almacen.borrar(c);
            usuario = null;
        },
    };
}
