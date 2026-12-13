-- Regalos del administrador (buzón): el teléfono los cobra al abrir el gacha y el /sync deja pasar lo cobrado.
CREATE TABLE IF NOT EXISTS regalos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    uid TEXT NOT NULL,
    recursos TEXT NOT NULL,
    mensaje TEXT NOT NULL DEFAULT '',
    creado INTEGER NOT NULL,
    cobrado INTEGER,
    sincronizado INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS regalos_uid ON regalos (uid, cobrado);
