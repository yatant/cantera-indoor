-- Subasta del evento MVP (subasta.js): cartas del evento que abrió cada cuenta, su objetivo de cartas (150 a 180),
-- los fragmentos del MVP que ya recibió por esas cartas y cuándo se le mandó el premio al buzón.
CREATE TABLE IF NOT EXISTS subasta (
    evento TEXT NOT NULL,
    uid TEXT NOT NULL,
    nombre TEXT NOT NULL DEFAULT '',
    cartas INTEGER NOT NULL DEFAULT 0,
    objetivo INTEGER NOT NULL,
    mvp_frag INTEGER NOT NULL DEFAULT 0,
    actualizado INTEGER NOT NULL,
    premiado INTEGER,
    PRIMARY KEY (evento, uid)
);
CREATE INDEX IF NOT EXISTS subasta_orden ON subasta (evento, cartas DESC, actualizado);
