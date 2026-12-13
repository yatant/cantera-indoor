-- Juego gacha de la Copa Cantera: tablas de D1 (pestaña «Guardado y sync», regla 2).
-- usuarios.datos es el JSON de la pestaña «Esquema usuario» (sin la llave: esa vive en claves).

CREATE TABLE IF NOT EXISTS usuarios (
    uid TEXT PRIMARY KEY,
    version INTEGER NOT NULL DEFAULT 0,
    ultima_sync INTEGER,
    datos TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS claves (
    llave TEXT PRIMARY KEY,
    uid TEXT NOT NULL,
    creada INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS claves_uid ON claves (uid);

CREATE TABLE IF NOT EXISTS perfiles_publicos (
    uid TEXT PRIMARY KEY,
    ultima_sync INTEGER NOT NULL,
    perfil TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS perfiles_sync ON perfiles_publicos (ultima_sync);

CREATE TABLE IF NOT EXISTS resumenes (
    fecha TEXT NOT NULL,
    n INTEGER NOT NULL,
    json TEXT NOT NULL,
    PRIMARY KEY (fecha, n)
);

CREATE TABLE IF NOT EXISTS intentos (
    clave TEXT NOT NULL,
    ventana INTEGER NOT NULL,
    conteo INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (clave, ventana)
);
CREATE INDEX IF NOT EXISTS intentos_ventana ON intentos (ventana);
