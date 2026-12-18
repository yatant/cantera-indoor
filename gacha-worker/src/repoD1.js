// Acceso a D1 del Worker del juego gacha (tablas en migrations/0001_inicial.sql). La misma interfaz que
// repoMemoria.js, que usan las pruebas y el servidor local.

const filaSubasta = (r) => ({ evento: r.evento, uid: r.uid, nombre: r.nombre, cartas: r.cartas, objetivo: r.objetivo, mvpFrag: r.mvp_frag, actualizado: r.actualizado, premiado: r.premiado ?? null });

export function repoD1(db) {
    const filaUsuario = (r) => (r ? {
        uid: r.uid, version: r.version, ultimaSync: r.ultima_sync, bloqueado: !!r.bloqueado,
        // La llave vive en la tabla claves (se cambia sin tocar los datos); se pone al leer
        datos: { ...JSON.parse(r.datos), claveAcceso: r.llave || null },
    } : null);

    return {
        async obtenerUsuario(uid) {
            const r = await db.prepare('SELECT u.uid, u.version, u.ultima_sync, u.datos, u.bloqueado, (SELECT llave FROM claves WHERE uid = u.uid LIMIT 1) AS llave FROM usuarios u WHERE u.uid = ?')
                .bind(uid).first();
            return filaUsuario(r);
        },
        async uidDeLlave(llave) {
            const r = await db.prepare('SELECT uid FROM claves WHERE llave = ?').bind(llave).first();
            return r?.uid || null;
        },
        async crearUsuario({ uid, llave, datos, ahora }) {
            await db.batch([
                db.prepare('INSERT INTO usuarios (uid, version, ultima_sync, datos) VALUES (?, 0, NULL, ?)').bind(uid, JSON.stringify(datos)),
                db.prepare('INSERT INTO claves (llave, uid, creada) VALUES (?, ?, ?)').bind(llave, uid, ahora),
            ]);
        },
        async cambiarLlave({ uid, nueva, ahora }) {
            await db.batch([
                db.prepare('DELETE FROM claves WHERE uid = ?').bind(uid),
                db.prepare('INSERT INTO claves (llave, uid, creada) VALUES (?, ?, ?)').bind(nueva, uid, ahora),
            ]);
        },
        /** Guarda solo si nadie subió antes (version = la anterior); usuarios y perfil público en un batch. */
        async guardarSync({ uid, versionAnterior, version, ahora, datos, perfil }) {
            const [r] = await db.batch([
                db.prepare('UPDATE usuarios SET version = ?, ultima_sync = ?, datos = ? WHERE uid = ? AND version = ?')
                    .bind(version, ahora, JSON.stringify(datos), uid, versionAnterior),
                db.prepare(`INSERT INTO perfiles_publicos (uid, ultima_sync, perfil)
                    SELECT ?, ?, ? WHERE EXISTS (SELECT 1 FROM usuarios WHERE uid = ? AND version = ? AND ultima_sync = ?)
                    ON CONFLICT(uid) DO UPDATE SET ultima_sync = excluded.ultima_sync, perfil = excluded.perfil`)
                    .bind(uid, ahora, JSON.stringify(perfil), uid, version, ahora),
            ]);
            return (r?.meta?.changes || 0) > 0;
        },
        /** Estado de los sobres de la cuenta (null si nunca abrió uno). */
        async obtenerSobres(uid) {
            const r = await db.prepare('SELECT contador, gastado, gratis_dia, abiertos FROM sobres WHERE uid = ?').bind(uid).first();
            return r ? { contador: r.contador, gastado: r.gastado, gratisDia: r.gratis_dia, abiertos: r.abiertos } : null;
        },
        async guardarSobres(uid, s) {
            await db.prepare(`INSERT INTO sobres (uid, contador, gastado, gratis_dia, abiertos) VALUES (?, ?, ?, ?, ?)
                ON CONFLICT(uid) DO UPDATE SET contador = excluded.contador, gastado = excluded.gastado, gratis_dia = excluded.gratis_dia, abiertos = excluded.abiertos`)
                .bind(uid, s.contador, s.gastado, s.gratisDia, s.abiertos).run();
        },
        // ---- Fase 5: resumen diario
        async perfilesDesde(desde, hasta) {
            const r = await db.prepare('SELECT uid, perfil FROM perfiles_publicos WHERE ultima_sync > ? AND ultima_sync <= ? ORDER BY ultima_sync LIMIT 6000').bind(desde, hasta).all();
            return (r.results || []).map(x => ({ uid: x.uid, perfil: JSON.parse(x.perfil) }));
        },
        async perfilesDe(uids) {
            if (!uids.length) return [];
            const r = await db.prepare(`SELECT uid, perfil FROM perfiles_publicos WHERE uid IN (${uids.map(() => '?').join(',')})`).bind(...uids).all();
            return (r.results || []).map(x => ({ uid: x.uid, perfil: JSON.parse(x.perfil) }));
        },
        async guardarResumen(fecha, paginas) {
            await db.batch([
                db.prepare('DELETE FROM resumenes WHERE fecha = ?').bind(fecha),
                ...paginas.map((p, n) => db.prepare('INSERT INTO resumenes (fecha, n, json) VALUES (?, ?, ?)').bind(fecha, n, JSON.stringify(p))),
            ]);
        },
        async obtenerResumen(fecha, n) {
            const r = await db.prepare('SELECT json, (SELECT COUNT(*) FROM resumenes WHERE fecha = ?) AS paginas FROM resumenes WHERE fecha = ? AND n = ?').bind(fecha, fecha, n).first();
            return r ? { paginas: r.paginas, perfiles: JSON.parse(r.json) } : null;
        },
        async leerMeta(clave) {
            const r = await db.prepare('SELECT valor FROM meta WHERE clave = ?').bind(clave).first();
            return r ? JSON.parse(r.valor) : null;
        },
        /** Guarda solo si la versión guardada es `versionAnterior` (null = que no exista o no tenga versión). */
        async guardarMetaSi(clave, valor, versionAnterior) {
            const texto = JSON.stringify(valor);
            const r = versionAnterior === null
                ? await db.prepare("INSERT INTO meta (clave, valor) VALUES (?, ?) ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor WHERE json_extract(meta.valor, '$.version') IS NULL").bind(clave, texto).run()
                : await db.prepare("UPDATE meta SET valor = ? WHERE clave = ? AND json_extract(valor, '$.version') = ?").bind(texto, clave, versionAnterior).run();
            return (r?.meta?.changes || 0) > 0;
        },
        async guardarMeta(clave, valor) {
            await db.prepare('INSERT INTO meta (clave, valor) VALUES (?, ?) ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor').bind(clave, JSON.stringify(valor)).run();
        },
        // ---- Fase 5: clubes
        async crearClub(club, uid, ahora) {
            try {
                await db.batch([
                    db.prepare('INSERT INTO clubes (id, nombre, lider, creado, datos) VALUES (?, ?, ?, ?, ?)').bind(club.id, club.nombre, club.lider, club.creado, JSON.stringify(club.datos)),
                    db.prepare('INSERT INTO club_miembros (uid, club, desde) VALUES (?, ?, ?)').bind(uid, club.id, ahora),
                ]);
                return true;
            } catch { return false; }
        },
        async obtenerClub(id) {
            const r = await db.prepare('SELECT id, nombre, lider, creado, datos FROM clubes WHERE id = ?').bind(id).first();
            return r ? { id: r.id, nombre: r.nombre, lider: r.lider, creado: r.creado, datos: JSON.parse(r.datos) } : null;
        },
        async guardarClub(club) {
            await db.prepare('UPDATE clubes SET nombre = ?, lider = ?, datos = ? WHERE id = ?').bind(club.nombre, club.lider, JSON.stringify(club.datos), club.id).run();
        },
        async borrarClub(id) { await db.prepare('DELETE FROM clubes WHERE id = ?').bind(id).run(); },
        async clubDe(uid) {
            const r = await db.prepare('SELECT club FROM club_miembros WHERE uid = ?').bind(uid).first();
            return r?.club || null;
        },
        async miembrosDe(id) {
            const r = await db.prepare('SELECT uid FROM club_miembros WHERE club = ? ORDER BY desde').bind(id).all();
            return (r.results || []).map(x => x.uid);
        },
        async unirClub(uid, id, ahora) { await db.prepare('INSERT INTO club_miembros (uid, club, desde) VALUES (?, ?, ?)').bind(uid, id, ahora).run(); },
        async salirClub(uid) { await db.prepare('DELETE FROM club_miembros WHERE uid = ?').bind(uid).run(); },
        async idsClubes() {
            const r = await db.prepare('SELECT id FROM clubes').all();
            return (r.results || []).map(x => x.id);
        },
        // ---- Administrador del juego
        async estadisticas(ahora) {
            const dia = 86400000;
            const u = await db.prepare(`SELECT COUNT(*) AS total, SUM(ultima_sync > ?) AS hoy, SUM(ultima_sync > ?) AS semana,
                SUM(json_extract(datos, '$.creado') > ?) AS nuevos, SUM(bloqueado) AS bloqueados FROM usuarios`).bind(ahora - dia, ahora - 7 * dia, ahora - 7 * dia).first();
            const c = await db.prepare('SELECT COUNT(*) AS n FROM clubes').first();
            const s = await db.prepare('SELECT COALESCE(SUM(abiertos), 0) AS cartas FROM sobres').first();
            return { usuarios: u?.total || 0, activosHoy: u?.hoy || 0, activosSemana: u?.semana || 0, nuevosSemana: u?.nuevos || 0, bloqueados: u?.bloqueados || 0, clubes: c?.n || 0, cartasSobres: s?.cartas || 0 };
        },
        async buscarUsuarios(texto, n = 50) {
            const q = `%${texto}%`;
            const r = await db.prepare(`SELECT uid, version, ultima_sync, bloqueado, json_extract(datos, '$.nombre') AS nombre, json_extract(datos, '$.nivelCuenta') AS nivel,
                json_extract(datos, '$.recursos.monedas') AS monedas, json_extract(datos, '$.recursos.diamantes') AS diamantes, json_extract(datos, '$.creado') AS creado
                FROM usuarios WHERE ? = '' OR uid LIKE ? OR json_extract(datos, '$.nombre') LIKE ? ORDER BY COALESCE(ultima_sync, json_extract(datos, '$.creado'), 0) DESC LIMIT ?`)
                .bind(texto, q, q, n).all();
            return (r.results || []).map(x => ({ uid: x.uid, nombre: x.nombre || '', nivelCuenta: x.nivel || 1, monedas: x.monedas || 0, diamantes: x.diamantes || 0, ultimaSync: x.ultima_sync, creado: x.creado, version: x.version, bloqueado: !!x.bloqueado }));
        },
        async bloquearUsuario(uid, bloqueado) {
            const r = await db.prepare('UPDATE usuarios SET bloqueado = ? WHERE uid = ?').bind(bloqueado ? 1 : 0, uid).run();
            return (r?.meta?.changes || 0) > 0;
        },
        async borrarUsuario(uid) {
            await db.batch(['usuarios', 'claves', 'perfiles_publicos', 'sobres', 'club_miembros', 'regalos'].map(t => db.prepare(`DELETE FROM ${t} WHERE uid = ?`).bind(uid)));
        },
        async listarClubes(n = 200) {
            const r = await db.prepare(`SELECT c.id, c.nombre, c.lider, c.creado, (SELECT COUNT(*) FROM club_miembros m WHERE m.club = c.id) AS miembros
                FROM clubes c ORDER BY miembros DESC, c.creado DESC LIMIT ?`).bind(n).all();
            return (r.results || []).map(x => ({ id: x.id, nombre: x.nombre, lider: x.lider, creado: x.creado, miembros: x.miembros }));
        },
        async borrarClubCompleto(id) {
            await db.batch([db.prepare('DELETE FROM club_miembros WHERE club = ?').bind(id), db.prepare('DELETE FROM clubes WHERE id = ?').bind(id)]);
        },
        // ---- Regalos del administrador (migración 0006)
        async crearRegalo({ uid, recursos, mensaje, creado }) {
            const r = await db.prepare('INSERT INTO regalos (uid, recursos, mensaje, creado) VALUES (?, ?, ?, ?)').bind(uid, JSON.stringify(recursos), mensaje, creado).run();
            return r.meta?.last_row_id ?? null;
        },
        async regalosDe(uid, n = 30) {
            const r = await db.prepare('SELECT id, recursos, mensaje, creado, cobrado FROM regalos WHERE uid = ? ORDER BY id DESC LIMIT ?').bind(uid, n).all();
            return (r.results || []).map(x => ({ id: x.id, recursos: JSON.parse(x.recursos), mensaje: x.mensaje, creado: x.creado, cobrado: x.cobrado }));
        },
        async regalosPendientes(uid) {
            const r = await db.prepare('SELECT id, recursos, mensaje, creado FROM regalos WHERE uid = ? AND cobrado IS NULL ORDER BY id').bind(uid).all();
            return (r.results || []).map(x => ({ id: x.id, recursos: JSON.parse(x.recursos), mensaje: x.mensaje, creado: x.creado }));
        },
        async cobrarRegalo(uid, id, ahora) {
            const r = await db.prepare('UPDATE regalos SET cobrado = ? WHERE id = ? AND uid = ? AND cobrado IS NULL RETURNING id, recursos').bind(ahora, id, uid).first();
            return r ? { id: r.id, recursos: JSON.parse(r.recursos) } : null;
        },
        async regalosSinSincronizar(uid) {
            const r = await db.prepare('SELECT id, recursos FROM regalos WHERE uid = ? AND cobrado IS NOT NULL AND sincronizado = 0').bind(uid).all();
            return (r.results || []).map(x => ({ id: x.id, recursos: JSON.parse(x.recursos) }));
        },
        async marcarRegalosSincronizados(ids) {
            if (!ids.length) return;
            await db.batch(ids.map(id => db.prepare('UPDATE regalos SET sincronizado = 1 WHERE id = ?').bind(id)));
        },
        // ---- Catálogo de jugadores y eventos MVP (migración 0005)
        async leerCatalogo() {
            const r = await db.prepare('SELECT datos FROM catalogo ORDER BY id').all();
            return (r.results || []).map(x => JSON.parse(x.datos));
        },
        async idsCatalogo() {
            const r = await db.prepare('SELECT id FROM catalogo').all();
            return new Set((r.results || []).map(x => x.id));
        },
        async guardarCatalogo(lista, ahora, soloNuevos = false) {
            const sql = soloNuevos
                ? 'INSERT INTO catalogo (id, datos, actualizado) VALUES (?, ?, ?) ON CONFLICT(id) DO NOTHING'
                : 'INSERT INTO catalogo (id, datos, actualizado) VALUES (?, ?, ?) ON CONFLICT(id) DO UPDATE SET datos = excluded.datos, actualizado = excluded.actualizado';
            if (!lista.length) return 0;
            const r = await db.batch(lista.map(j => db.prepare(sql).bind(j.id, JSON.stringify(j), ahora)));
            return r.reduce((t, x) => t + (x.meta?.changes || 0), 0);
        },
        async listarEventosMvp() {
            const r = await db.prepare('SELECT datos FROM eventos_mvp ORDER BY creado DESC').all();
            return (r.results || []).map(x => JSON.parse(x.datos));
        },
        async guardarEventoMvp(e, ahora) {
            await db.prepare('INSERT INTO eventos_mvp (id, datos, creado) VALUES (?, ?, ?) ON CONFLICT(id) DO UPDATE SET datos = excluded.datos').bind(e.id, JSON.stringify(e), ahora).run();
        },
        async borrarEventoMvp(id) {
            await db.prepare('DELETE FROM eventos_mvp WHERE id = ?').bind(id).run();
        },
        // ---- Subasta del evento MVP (migración 0007)
        async filaSubasta(evento, uid) {
            const r = await db.prepare('SELECT evento, uid, nombre, cartas, objetivo, mvp_frag, actualizado, premiado FROM subasta WHERE evento = ? AND uid = ?').bind(evento, uid).first();
            return r ? filaSubasta(r) : null;
        },
        async guardarSubasta(f) {
            await db.prepare(`INSERT INTO subasta (evento, uid, nombre, cartas, objetivo, mvp_frag, actualizado) VALUES (?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(evento, uid) DO UPDATE SET nombre = excluded.nombre, cartas = excluded.cartas, mvp_frag = excluded.mvp_frag, actualizado = excluded.actualizado`)
                .bind(f.evento, f.uid, f.nombre, f.cartas, f.objetivo, f.mvpFrag, f.actualizado).run();
        },
        /** Todas las filas de un evento (para el lugar y el reparto): uid, cartas y actualizado. */
        async filasSubasta(evento) {
            const r = await db.prepare('SELECT evento, uid, nombre, cartas, objetivo, mvp_frag, actualizado, premiado FROM subasta WHERE evento = ?').bind(evento).all();
            return (r.results || []).map(filaSubasta);
        },
        /** Marca el premio como mandado; false si ya estaba (para no mandarlo dos veces). */
        async marcarPremiado(evento, uid, ahora) {
            const r = await db.prepare('UPDATE subasta SET premiado = ? WHERE evento = ? AND uid = ? AND premiado IS NULL RETURNING uid').bind(ahora, evento, uid).first();
            return !!r;
        },
        async registrarAdmin({ cuando, usuario, accion, detalle = '' }) {
            await db.prepare('INSERT INTO admin_registro (cuando, usuario, accion, detalle) VALUES (?, ?, ?, ?)').bind(cuando, usuario, accion, String(detalle).slice(0, 500)).run();
        },
        async leerRegistro(n = 100) {
            const r = await db.prepare('SELECT cuando, usuario, accion, detalle FROM admin_registro ORDER BY id DESC LIMIT ?').bind(n).all();
            return r.results || [];
        },
        async contarIntentos(clave, ventana) {
            const r = await db.prepare('SELECT conteo FROM intentos WHERE clave = ? AND ventana = ?').bind(clave, ventana).first();
            return r?.conteo || 0;
        },
        async sumarIntento(clave, ventana) {
            await db.batch([
                db.prepare('INSERT INTO intentos (clave, ventana, conteo) VALUES (?, ?, 1) ON CONFLICT(clave, ventana) DO UPDATE SET conteo = conteo + 1').bind(clave, ventana),
                // Limpia las ventanas de hace más de un día
                db.prepare('DELETE FROM intentos WHERE ventana < ?').bind(ventana - 24),
            ]);
        },
    };
}
