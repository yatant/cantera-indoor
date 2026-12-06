// Acceso a D1 del Worker del juego gacha (tablas en migrations/0001_inicial.sql). La misma interfaz que
// repoMemoria.js, que usan las pruebas y el servidor local.

export function repoD1(db) {
    const filaUsuario = (r) => (r ? {
        uid: r.uid, version: r.version, ultimaSync: r.ultima_sync,
        // La llave vive en la tabla claves (se cambia sin tocar los datos); se pone al leer
        datos: { ...JSON.parse(r.datos), claveAcceso: r.llave || null },
    } : null);

    return {
        async obtenerUsuario(uid) {
            const r = await db.prepare('SELECT u.uid, u.version, u.ultima_sync, u.datos, (SELECT llave FROM claves WHERE uid = u.uid LIMIT 1) AS llave FROM usuarios u WHERE u.uid = ?')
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
