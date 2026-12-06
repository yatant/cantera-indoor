-- Catálogo de jugadores del gacha en Cloudflare (el administrador lo sube desde /juego/admin/; el juego ya
-- no lo saca de Firebase) y eventos MVP (un jugador existente en versión SP/SS/SSS con poderes especiales).
CREATE TABLE IF NOT EXISTS catalogo (
    id TEXT PRIMARY KEY,
    datos TEXT NOT NULL,
    actualizado INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS eventos_mvp (
    id TEXT PRIMARY KEY,
    datos TEXT NOT NULL,
    creado INTEGER NOT NULL
);
