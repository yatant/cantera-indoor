// Repositorio en memoria con la misma interfaz que repoD1.js: para las pruebas (scripts/gacha.test.mjs)
// y para probar el juego en localhost sin Cloudflare (servidor-local.mjs).

export function repoMemoria() {
    const usuarios = new Map();   // uid → { uid, version, ultimaSync, datos }
    const claves = new Map();     // llave → uid
    const perfiles = new Map();   // uid → perfil
    const intentos = new Map();   // `${clave}|${ventana}` → conteo
    const sobres = new Map();     // uid → { contador, gastado, gratisDia, abiertos }
    const sincronias = new Map(); // uid → ultimaSync del perfil (para el resumen)
    const resumenes = new Map();  // `${fecha}|${n}` → json
    const meta = new Map();
    const clubes = new Map();     // id → { id, nombre, lider, creado, datos }
    const miembros = new Map();   // uid → club
    const copia = (o) => JSON.parse(JSON.stringify(o));
    const llaveDe = (uid) => [...claves].find(([, u]) => u === uid)?.[0] || null;

    return {
        usuarios, claves, perfiles, sobres, clubes, miembros, resumenes,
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
            sincronias.set(uid, ahora);
            return true;
        },
        // Fase 5: resumen diario
        async perfilesDesde(desde, hasta) {
            return [...perfiles].filter(([uid]) => sincronias.get(uid) > desde && sincronias.get(uid) <= hasta)
                .sort((a, b) => sincronias.get(a[0]) - sincronias.get(b[0])).map(([uid, perfil]) => ({ uid, perfil: copia(perfil) }));
        },
        async perfilesDe(uids) { return uids.filter(u => perfiles.has(u)).map(uid => ({ uid, perfil: copia(perfiles.get(uid)) })); },
        async guardarResumen(fecha, paginas) {
            for (const k of [...resumenes.keys()]) if (k.startsWith(`${fecha}|`)) resumenes.delete(k);
            paginas.forEach((p, n) => resumenes.set(`${fecha}|${n}`, JSON.stringify(p)));
        },
        async obtenerResumen(fecha, n) {
            const j = resumenes.get(`${fecha}|${n}`);
            if (j === undefined) return null;
            const paginas = [...resumenes.keys()].filter(k => k.startsWith(`${fecha}|`)).length;
            return { paginas, perfiles: JSON.parse(j) };
        },
        async leerMeta(clave) { return meta.has(clave) ? copia(meta.get(clave)) : null; },
        async guardarMeta(clave, valor) { meta.set(clave, copia(valor)); },
        // Fase 5: clubes
        async crearClub(club, uid, ahora) {
            if (clubes.has(club.id)) return false;
            clubes.set(club.id, copia(club));
            miembros.set(uid, { club: club.id, desde: ahora });
            return true;
        },
        async obtenerClub(id) { return clubes.has(id) ? copia(clubes.get(id)) : null; },
        async guardarClub(club) { clubes.set(club.id, copia(club)); },
        async borrarClub(id) { clubes.delete(id); },
        async clubDe(uid) { return miembros.get(uid)?.club || null; },
        async miembrosDe(id) { return [...miembros].filter(([, m]) => m.club === id).sort((a, b) => a[1].desde - b[1].desde).map(([uid]) => uid); },
        async unirClub(uid, id, ahora) { miembros.set(uid, { club: id, desde: ahora }); },
        async salirClub(uid) { miembros.delete(uid); },
        async idsClubes() { return [...clubes.keys()]; },
        async contarIntentos(clave, ventana) { return intentos.get(`${clave}|${ventana}`) || 0; },
        async sumarIntento(clave, ventana) { intentos.set(`${clave}|${ventana}`, (intentos.get(`${clave}|${ventana}`) || 0) + 1); },
    };
}
