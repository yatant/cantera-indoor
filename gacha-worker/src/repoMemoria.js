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
    const bloqueados = new Set(); // uid de cuentas bloqueadas
    const registro = [];          // lo que hizo el administrador
    const catalogo = new Map();   // id → jugador del catálogo
    const eventosMvp = new Map(); // id → evento MVP
    const regalos = [];           // { id, uid, recursos, mensaje, creado, cobrado, sincronizado }
    const subasta = new Map();    // `${evento}|${uid}` → { evento, uid, nombre, cartas, objetivo, mvpFrag, actualizado, premiado }
    const copia = (o) => JSON.parse(JSON.stringify(o));
    const llaveDe = (uid) => [...claves].find(([, u]) => u === uid)?.[0] || null;

    return {
        usuarios, claves, perfiles, sobres, clubes, miembros, resumenes, catalogo, eventosMvp, regalos,
        async obtenerSobres(uid) { return sobres.has(uid) ? copia(sobres.get(uid)) : null; },
        async guardarSobres(uid, s) { sobres.set(uid, copia(s)); },
        async obtenerUsuario(uid) {
            const u = usuarios.get(uid);
            return u ? { ...copia(u), bloqueado: bloqueados.has(uid), datos: { ...copia(u.datos), claveAcceso: llaveDe(uid) } } : null;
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
        /** Guarda solo si la versión guardada es `versionAnterior` (null = que no exista todavía). */
        async guardarMetaSi(clave, valor, versionAnterior) {
            const actual = meta.has(clave) ? meta.get(clave) : null;
            const v = Number.isInteger(actual?.version) ? actual.version : null;
            if (versionAnterior === null ? actual !== null && v !== null : v !== versionAnterior) return false;
            meta.set(clave, copia(valor));
            return true;
        },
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
        // Administrador del juego
        async estadisticas(ahora) {
            const dia = 86400000, lista = [...usuarios.values()];
            return {
                usuarios: lista.length, activosHoy: lista.filter(u => u.ultimaSync > ahora - dia).length, activosSemana: lista.filter(u => u.ultimaSync > ahora - 7 * dia).length,
                nuevosSemana: lista.filter(u => u.datos.creado > ahora - 7 * dia).length, bloqueados: bloqueados.size, clubes: clubes.size,
                cartasSobres: [...sobres.values()].reduce((t, x) => t + (x.abiertos || 0), 0),
            };
        },
        async buscarUsuarios(texto, n = 50) {
            const q = String(texto).toLowerCase();
            return [...usuarios.values()].filter(u => !q || u.uid.toLowerCase().includes(q) || String(u.datos.nombre || '').toLowerCase().includes(q))
                .sort((a, b) => (b.ultimaSync || b.datos.creado || 0) - (a.ultimaSync || a.datos.creado || 0)).slice(0, n)
                .map(u => ({ uid: u.uid, nombre: u.datos.nombre || '', nivelCuenta: u.datos.nivelCuenta || 1, monedas: u.datos.recursos?.monedas || 0, diamantes: u.datos.recursos?.diamantes || 0, ultimaSync: u.ultimaSync, creado: u.datos.creado, version: u.version, bloqueado: bloqueados.has(u.uid) }));
        },
        async bloquearUsuario(uid, bloqueado) {
            if (!usuarios.has(uid)) return false;
            if (bloqueado) bloqueados.add(uid); else bloqueados.delete(uid);
            return true;
        },
        async borrarUsuario(uid) {
            usuarios.delete(uid); perfiles.delete(uid); sobres.delete(uid); miembros.delete(uid); sincronias.delete(uid); bloqueados.delete(uid);
            for (const [k, u] of claves) if (u === uid) claves.delete(k);
            for (let i = regalos.length - 1; i >= 0; i--) if (regalos[i].uid === uid) regalos.splice(i, 1);
        },
        async listarClubes() {
            return [...clubes.values()].map(c => ({ id: c.id, nombre: c.nombre, lider: c.lider, creado: c.creado, miembros: [...miembros.values()].filter(m => m.club === c.id).length }))
                .sort((a, b) => b.miembros - a.miembros || b.creado - a.creado);
        },
        async borrarClubCompleto(id) {
            clubes.delete(id);
            for (const [uid, m] of miembros) if (m.club === id) miembros.delete(uid);
        },
        async crearRegalo({ uid, recursos, mensaje, creado }) {
            const id = regalos.length + 1;
            regalos.push({ id, uid, recursos: copia(recursos), mensaje, creado, cobrado: null, sincronizado: false });
            return id;
        },
        async regalosDe(uid, n = 30) {
            return regalos.filter(r => r.uid === uid).reverse().slice(0, n).map(({ id, recursos, mensaje, creado, cobrado }) => copia({ id, recursos, mensaje, creado, cobrado }));
        },
        async regalosPendientes(uid) {
            return regalos.filter(r => r.uid === uid && r.cobrado === null).map(({ id, recursos, mensaje, creado }) => copia({ id, recursos, mensaje, creado }));
        },
        async cobrarRegalo(uid, id, ahora) {
            const r = regalos.find(x => x.id === id && x.uid === uid && x.cobrado === null);
            if (!r) return null;
            r.cobrado = ahora;
            return copia({ id: r.id, recursos: r.recursos });
        },
        async regalosSinSincronizar(uid) {
            return regalos.filter(r => r.uid === uid && r.cobrado !== null && !r.sincronizado).map(r => copia({ id: r.id, recursos: r.recursos }));
        },
        async marcarRegalosSincronizados(ids) { for (const r of regalos) if (ids.includes(r.id)) r.sincronizado = true; },
        async leerCatalogo() { return [...catalogo.keys()].sort().map(id => copia(catalogo.get(id))); },
        async idsCatalogo() { return new Set(catalogo.keys()); },
        async guardarCatalogo(lista, ahora, soloNuevos = false) {
            let n = 0;
            for (const j of lista) if (!soloNuevos || !catalogo.has(j.id)) { catalogo.set(j.id, copia(j)); n++; }
            return n;
        },
        async listarEventosMvp() { return [...eventosMvp.values()].reverse().map(copia); },
        async guardarEventoMvp(e) { eventosMvp.set(e.id, copia(e)); },
        async borrarEventoMvp(id) { eventosMvp.delete(id); },
        async filaSubasta(evento, uid) { const f = subasta.get(`${evento}|${uid}`); return f ? copia(f) : null; },
        async guardarSubasta(f) {
            const antes = subasta.get(`${f.evento}|${f.uid}`);
            subasta.set(`${f.evento}|${f.uid}`, copia({ ...f, objetivo: antes?.objetivo ?? f.objetivo, premiado: antes?.premiado ?? null }));
        },
        async filasSubasta(evento) { return [...subasta.values()].filter(f => f.evento === evento).map(copia); },
        async marcarPremiado(evento, uid, ahora) {
            const f = subasta.get(`${evento}|${uid}`);
            if (!f || f.premiado !== null) return false;
            f.premiado = ahora;
            return true;
        },
        async registrarAdmin(e) { registro.unshift({ ...e, detalle: String(e.detalle || '').slice(0, 500) }); },
        async leerRegistro(n = 100) { return registro.slice(0, n); },
        async contarIntentos(clave, ventana) { return intentos.get(`${clave}|${ventana}`) || 0; },
        async sumarIntento(clave, ventana) { intentos.set(`${clave}|${ventana}`, (intentos.get(`${clave}|${ventana}`) || 0) + 1); },
    };
}
