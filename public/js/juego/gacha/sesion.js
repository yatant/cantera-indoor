// Juego gacha: la cuenta en este teléfono. El juego siempre lee y escribe la copia de IndexedDB; a la nube
// (Worker de Cloudflare) se sube una vez al día y en momentos importantes, con al menos 2 h entre subidas
// (pestaña «Guardado y sync», reglas 4 a 10). Las decisiones están en reglas.js (decidirSync).
import * as almacen from './almacen.js';
import { crearServidor } from './servidor.js';
import { decidirSync, poderJugador, normalizarUsuario, diaDe } from './reglas.js';
import { aplicarSobre, darFragmentos } from './economia.js';
import { fechasParaBajar, mezclarPerfiles } from './social.js';
import { aplicarRegalo } from './regalos.js';

// pendiente = hay un evento importante por subir; sucio = hay cambios en el teléfono que la nube no tiene
const LOCALES = ['usuario', 'token', 'llave', 'pendiente', 'sucio', 'rechazo', 'perfiles', 'ultimaDescarga', 'intentoResumen', 'club'];
/** Si el resumen de hoy todavía no está, se vuelve a intentar a las 2 h. */
const REINTENTO_RESUMEN_MS = 2 * 60 * 60 * 1000;

export function crearSesion(urlBase) {
    const servidor = crearServidor(urlBase);
    let usuario = null, catalogo = [], subiendo = null, perfiles = {}, club = null;
    let mvps = [], versionCatalogo = 0;
    let subasta = null;   // última respuesta de /subasta (subasta.js)   // MVP de los eventos (mvp.js) y versión del catálogo de Cloudflare

    const porId = () => new Map([...catalogo, ...mvps].map(j => [j.id, j]));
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

    /** Llama al Worker con el token; si venció, vuelve a entrar con la llave guardada y reintenta. */
    async function conToken(fn) {
        let r = await fn(await almacen.leer('token'));
        if (r.status === 401) {
            const llave = await almacen.leer('llave');
            const e = llave ? await servidor.entrar(llave, await dispositivo()) : null;
            if (e?.ok) { await almacen.guardar('token', e.datos.token); r = await fn(e.datos.token); }
        }
        return r;
    }
    async function ponerClub(c) {
        club = c || null;
        await almacen.guardar('club', club);
        // El id del club lo pone el Worker al subir; aquí solo se refleja en la copia del teléfono
        if (usuario && (usuario.club?.id || null) !== (club?.id || null)) {
            usuario = { ...usuario, club: { id: club?.id || null } };
            await almacen.guardar('usuario', usuario);
        }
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
        /** Jugadores MVP de los eventos (no entran a sobres normales ni a rivales). */
        get mvps() { return mvps; },
        /** Perfiles públicos de otros usuarios bajados de los resúmenes diarios (fase 5). */
        get perfiles() { return perfiles; },
        get club() { return club; },
        porId,

        /** Lee la cuenta de este teléfono (null si no hay). */
        async cargar() {
            usuario = normalizarUsuario(await almacen.leer('usuario'));
            catalogo = (await almacen.leer('catalogo')) || [];
            mvps = (await almacen.leer('mvps')) || [];
            versionCatalogo = (await almacen.leer('versionCatalogo')) || 0;
            perfiles = (await almacen.leer('perfiles')) || {};
            club = (await almacen.leer('club')) || null;
            return usuario;
        },

        /**
         * Copia del catálogo armada con los jugadores que el juego ya leyó de Firebase. Solo mientras el
         * administrador no haya subido el catálogo a Cloudflare (versión 0).
         */
        async ponerCatalogo(lista) {
            if (versionCatalogo) return;
            catalogo = lista;
            await almacen.guardar('catalogo', lista);
        },

        /**
         * Baja el catálogo de Cloudflare si cambió (pregunta la versión, que es chiquita). Regresa
         * { ok, cambio, vacio }; vacio = el administrador todavía no lo sube.
         */
        async actualizarCatalogo() {
            const v = await servidor.versionCatalogo();
            if (!v.ok) return { ok: false };
            const version = v.datos?.version || 0;
            if (!version) return { ok: true, vacio: true };
            if (version === versionCatalogo && catalogo.length) return { ok: true, cambio: false };
            const r = await servidor.catalogo(version);
            if (!r.ok || !Array.isArray(r.datos?.jugadores) || !r.datos.jugadores.length) return { ok: false };
            catalogo = r.datos.jugadores;
            mvps = Array.isArray(r.datos.mvps) ? r.datos.mvps : [];
            versionCatalogo = version;
            await almacen.guardar('catalogo', catalogo);
            await almacen.guardar('mvps', mvps);
            await almacen.guardar('versionCatalogo', version);
            return { ok: true, cambio: true };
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
        /** Regalos del administrador sin cobrar (sin internet, lista vacía). */
        async buzon() {
            const r = await conToken((tk) => servidor.buzon(tk));
            return r.ok && Array.isArray(r.datos?.regalos) ? r.datos.regalos : [];
        },

        /** Cobra un regalo: el Worker lo marca y se suma a la cuenta (sin topes por día). */
        async cobrarRegalo(id) {
            const r = await conToken((tk) => servidor.cobrarRegalo(tk, id));
            if (!r.ok) return r;
            await this.guardarLocal(aplicarRegalo(usuario, r.datos.recursos), { evento: true });
            return { ok: true, recursos: r.datos.recursos };
        },

        async abrirSobre(tipo) {
            const r = await conToken((tk) => servidor.abrirSobre(tk, tipo, usuario.recursos.diamantes || 0));
            if (!r.ok) return r;
            const a = aplicarSobre(usuario, catalogo, r.datos);
            await this.guardarLocal(a.usuario, { evento: (r.datos.costo || 0) > 0 });
            return { ok: true, recibio: a.recibio };
        },

        /**
         * Sobre del evento MVP (×1 o ×10): las cartas como un sobre normal más los fragmentos del MVP que le tocan
         * (los cuenta el Worker). { ok, recibio, mvp: { id, fragmentos } } o el error del servidor.
         */
        async abrirSobreEvento(tipo) {
            const r = await conToken((tk) => servidor.abrirSobreEvento(tk, tipo, usuario.recursos.diamantes || 0));
            if (!r.ok) return r;
            const a = aplicarSobre(usuario, catalogo, r.datos);
            const mvp = r.datos.mvp || null;
            const n = mvp?.fragmentos > 0 ? darFragmentos(a.usuario, mvp.id, mvp.fragmentos) : a.usuario;
            await this.guardarLocal(n, { evento: true });
            subasta = null;
            return { ok: true, recibio: a.recibio, mvp };
        },

        /** Estado de la subasta del evento MVP (se guarda para el recuadro del home). */
        async leerSubasta() {
            const r = await conToken((tk) => servidor.subasta(tk));
            if (r.ok) subasta = { ...r.datos, leido: Date.now() };
            return r;
        },
        /** La última subasta leída (o null). */
        get subasta() { return subasta; },

        /**
         * Baja los resúmenes diarios que falten (máximo 3 días) y los junta en el teléfono (reglas 18 y 19).
         * Regresa cuántos perfiles nuevos llegaron. Sin internet o sin resumen todavía, no pasa nada.
         */
        async bajarResumen({ forzar = false } = {}) {
            if (!usuario) return 0;
            const ahora = Date.now();
            const intento = await almacen.leer('intentoResumen');
            if (!forzar && intento && ahora - intento < REINTENTO_RESUMEN_MS) return 0;
            await almacen.guardar('intentoResumen', ahora);
            let nuevos = 0;
            for (const fecha of fechasParaBajar(await almacen.leer('ultimaDescarga'), ahora)) {
                const r0 = await servidor.resumen(fecha, 0);
                if (r0.status === 404) continue;      // ese día no hubo resumen (o todavía no se arma)
                if (!r0.ok) break;                    // sin conexión: se intenta después
                const lista = [...r0.datos.perfiles];
                for (let n = 1; n < r0.datos.paginas; n++) {
                    const r = await servidor.resumen(fecha, n);
                    if (r.ok) lista.push(...r.datos.perfiles);
                }
                perfiles = mezclarPerfiles(perfiles, lista, usuario.uid);
                nuevos += lista.length;
                await almacen.guardar('perfiles', perfiles);
                await almacen.guardar('ultimaDescarga', fecha);
            }
            return nuevos;
        },

        // ---- Clubes (fase 5): viven en el Worker; aquí solo se guarda la última copia
        async leerClub() { const r = await conToken(tk => servidor.club(tk)); if (r.ok) await ponerClub(r.datos.club); return r; },
        async crearClub(nombre) { const r = await conToken(tk => servidor.crearClub(tk, nombre)); if (r.ok) await ponerClub(r.datos.club); return r; },
        async unirseClub(codigo) { const r = await conToken(tk => servidor.unirseClub(tk, codigo)); if (r.ok) await ponerClub(r.datos.club); return r; },
        async salirClub() { const r = await conToken(tk => servidor.salirClub(tk)); if (r.ok) await ponerClub(null); return r; },
        golpeJefe: (gano, goles) => conToken(tk => servidor.golpeJefe(tk, gano, goles)),
        cobrarJefe: () => conToken(tk => servidor.cobrarJefe(tk)),
        guerra: () => conToken(tk => servidor.guerra(tk)),
        combateGuerra: (gano) => conToken(tk => servidor.combateGuerra(tk, gano)),
        // ---- Guerra de recursos: el mapa vive en el Worker; lo cobrado llega como regalo del buzón
        guerraRecursos: () => conToken(tk => servidor.guerraRecursos(tk)),
        atacarPosicion: (posicion, cual) => conToken(tk => servidor.atacarPosicion(tk, posicion, cual)),
        mejorarStatGuerra: (stat) => conToken(tk => servidor.mejorarStatGuerra(tk, stat)),
        reforzarPosicion: (posicion, cual) => conToken(tk => servidor.reforzarPosicion(tk, posicion, cual)),
        comprarGuerra: (articulo, posicion) => conToken(tk => servidor.comprarGuerra(tk, articulo, posicion)),
        /** Cobra la producción del club: el Worker deja un regalo y aquí se cobra con el buzón (sin topes del /sync). */
        async cobrarGuerraRecursos() {
            const r = await conToken(tk => servidor.cobrarGuerraRecursos(tk));
            if (!r.ok || !r.datos.regalo) return r;
            const c = await this.cobrarRegalo(r.datos.regalo.id);
            return c.ok ? { ...r, cobrado: c.recursos } : { ...r, ok: false, status: c.status, datos: { ...r.datos, error: 'Quedó en tu buzón: cóbralo al volver a abrir el gacha' } };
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
            usuario = null; perfiles = {}; club = null;
        },
    };
}
