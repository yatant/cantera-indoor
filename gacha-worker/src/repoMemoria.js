// Repositorio en memoria con la misma interfaz que repoD1.js: para las pruebas (scripts/gacha.test.mjs)
// y para probar el juego en localhost sin Cloudflare (servidor-local.mjs).

export function repoMemoria() {
    const usuarios = new Map();   // uid → { uid, version, ultimaSync, datos }
    const claves = new Map();     // llave → uid
    const perfiles = new Map();   // uid → perfil
    const intentos = new Map();   // `${clave}|${ventana}` → conteo
    const sobres = new Map();     // uid → { contador, gastado, gratisDia, abiertos }
    const copia = (o) => JSON.parse(JSON.stringify(o));
    const llaveDe = (uid) => [...claves].find(([, u]) => u === uid)?.[0] || null;

    return {
        usuarios, claves, perfiles, sobres,
        async obtenerSobres(uid) { return sobres.has(uid) ? copia(sobres.get(uid)) : null; },
        async guardarSobres(uid, s) { sobres.set(uid, copia(s)); },
        async obtenerUsuario(uid) {
            const u = usuarios.get(uid);
            return u ? { ...copia(u), datos: { ...copia(u.datos), claveAcceso: llaveDe(uid) } } : null;
        },
        async uidDeLlave(llave) { return claves.get(llave) || null; },
        async crearUsuario({ uid, llave, datos }) {
            usuarios.set(uid, { uid, version: 0, ultimaSync: null, datos: copia(datos) });
            claves.set(llave, uid);
        },
        async cambiarLlave({ uid, nueva }) {
            for (const [k, u] of claves) if (u === uid) claves.delete(k);
            claves.set(nueva, uid);
        },
        async guardarSync({ uid, versionAnterior, version, ahora, datos, perfil }) {
            const u = usuarios.get(uid);
            if (!u || u.version !== versionAnterior) return false;
            usuarios.set(uid, { uid, version, ultimaSync: ahora, datos: copia(datos) });
            perfiles.set(uid, copia(perfil));
            return true;
        },
        async contarIntentos(clave, ventana) { return intentos.get(`${clave}|${ventana}`) || 0; },
        async sumarIntento(clave, ventana) { intentos.set(`${clave}|${ventana}`, (intentos.get(`${clave}|${ventana}`) || 0) + 1); },
    };
}
